import {createCities} from '@interfaces/City';
import {searchCity} from '@utils/apiCity';

const geoCity = (
  nom: string,
  code: string,
  codesPostaux: string[],
  type = 'commune-actuelle'
) => ({
  nom,
  code,
  codesPostaux,
  type,
  centre: {type: 'Point', coordinates: [3.0468, 50.6311]},
});

const lille = geoCity('Lille', '59350', ['59000', '59160', '59800']);
const ok = (body: unknown) => ({ok: true, json: async () => body});

const fetchMock = jest.fn();
const requestedUrl = (call = 0) => new URL(fetchMock.mock.calls[call][0]);
const labels = async (search: string) =>
  createCities(await searchCity(search), false).map(
    ({name, postcode}) => `${name} ${postcode}`
  );

describe('Testing the searchCity function with geo.api.gouv.fr', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('Should return cities in the format used by the autocompletes', async () => {
    fetchMock.mockResolvedValue(ok([lille]));

    expect(createCities(await searchCity('Lille'), false)).toEqual([
      {
        id: '59350',
        cityCode: '59350',
        name: 'Lille',
        postcode: '59000',
        formatted_name: 'Lille, 59000, France',
        lat: 50.6311,
        lon: 3.0468,
      },
    ]);
    expect(requestedUrl().origin).toBe('https://geo.api.gouv.fr');
    expect(requestedUrl().searchParams.get('nom')).toBe('Lille');
  });

  test('Should only keep names starting with the search, sorted by postcode', async () => {
    fetchMock.mockResolvedValue(
      ok([
        lille,
        geoCity('Marquette-lez-Lille', '59386', ['59520']),
        geoCity('Lillemer', '35153', ['35111']),
      ])
    );

    expect(await labels('lil')).toEqual(['Lillemer 35111', 'Lille 59000']);
  });

  test.each([
    ['saint etienne', 'Saint-Étienne'],
    ['SAINT-ÉTIENNE', 'Saint-Étienne'],
    ["villeneuve-d'a", "Villeneuve-d'Ascq"],
    ['rochelle', 'La Rochelle'],
    ['hay les', "L'Haÿ-les-Roses"],
    ['annoeullin', 'Annœullin'],
  ])('Should match "%s" with %s', async (search, name) => {
    fetchMock.mockResolvedValue(ok([geoCity(name, '00000', ['00000'])]));

    expect(await labels(search)).toEqual([`${name} 00000`]);
  });

  test('Should return the searched postcode when a city has several', async () => {
    fetchMock.mockResolvedValue(ok([lille]));

    expect(await labels('59800')).toEqual(['Lille 59800']);
    expect(requestedUrl().searchParams.get('codePostal')).toBe('59800');
  });

  test('Should search a partial postcode in its department', async () => {
    fetchMock.mockResolvedValue(
      ok([lille, geoCity('Roubaix', '59512', ['59100'])])
    );

    expect(await labels('591')).toEqual(['Roubaix 59100', 'Lille 59160']);
    expect(requestedUrl().searchParams.get('codeDepartement')).toBe('59');
  });

  test.each([
    ['200', ['2A', '2B']],
    ['974', ['974']],
    ['97', []],
  ])('Should search postcode %s in departments %s', async (search, codes) => {
    fetchMock.mockResolvedValue(ok([]));

    await searchCity(search);
    expect(
      fetchMock.mock.calls.map((_, i) =>
        requestedUrl(i).searchParams.get('codeDepartement')
      )
    ).toEqual(codes);
  });

  test('Should propose Paris by district, named as before', async () => {
    fetchMock.mockResolvedValue(
      ok([
        geoCity('Paris', '75056', ['75001', '75011']),
        geoCity(
          'Paris 11e Arrondissement',
          '75111',
          ['75011'],
          'arrondissement-municipal'
        ),
        geoCity(
          'Paris 1er Arrondissement',
          '75101',
          ['75001'],
          'arrondissement-municipal'
        ),
      ])
    );

    expect(await labels('paris')).toEqual(['Paris 01 75001', 'Paris 11 75011']);
  });

  test('Should return an empty list when the API is unavailable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await searchCity('Lille')).toEqual([]);

    fetchMock.mockResolvedValue({ok: false, status: 503});
    expect(await searchCity('Lille')).toEqual([]);
  });

  test('Should send the request again when the first one is too slow', async () => {
    jest.useFakeTimers();
    fetchMock
      .mockImplementationOnce(
        (_, {signal}) =>
          new Promise((_, reject) =>
            signal.addEventListener('abort', () => reject(new Error('aborted')))
          )
      )
      .mockResolvedValueOnce(ok([lille]));

    const result = labels('Lille');
    await jest.advanceTimersByTimeAsync(2000);

    expect(await result).toEqual(['Lille 59000']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('Should not return outdated suggestions when a newer search was made', async () => {
    let answerFirst: (value: unknown) => void = () => {};
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(ok([geoCity('Lillers', '62516', ['62190'])]));

    const first = labels('lil');
    const second = labels('lillers');
    expect(await second).toEqual(['Lillers 62190']);

    answerFirst(ok([lille]));
    expect(await first).toEqual(['Lillers 62190']);
  });
});
