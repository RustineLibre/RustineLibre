import {City} from '@interfaces/Gouv';

// Inlined at build time, empty when the build arg is not provided.
const GEO_API_URL =
  process.env.NEXT_PUBLIC_GEO_API_URL || 'https://geo.api.gouv.fr';

const COMMON_PARAMS =
  'type=commune-actuelle,arrondissement-municipal&fields=nom,code,codesPostaux,centre,type';

// The API ranks by similarity: ask for more than needed, then keep the names starting with the search.
const MAX_CITIES = 100;

// The API occasionally takes several seconds to answer while the same request sent again is fast.
const FIRST_ATTEMPT_TIMEOUT = 2000;
const SECOND_ATTEMPT_TIMEOUT = 10000;

// Paris, Lyon and Marseille are only proposed by "arrondissement".
const CITIES_WITH_DISTRICTS = ['75056', '69123', '13055'];

interface GeoCity {
  nom: string;
  code: string;
  codesPostaux?: string[];
  centre?: {coordinates: [number, number]};
  type: 'commune-actuelle' | 'arrondissement-municipal';
}

const fetchWithTimeout = async (
  url: string,
  timeout: number
): Promise<GeoCity[]> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {signal: controller.signal});
    if (!response.ok) {
      throw new Error(`City search failed with status ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

const fetchGeoCities = async (params: string): Promise<GeoCity[]> => {
  const url = `${GEO_API_URL}/communes?${params}&${COMMON_PARAMS}`;
  try {
    return await fetchWithTimeout(url, FIRST_ATTEMPT_TIMEOUT);
  } catch (e) {
    return fetchWithTimeout(url, SECOND_ATTEMPT_TIMEOUT);
  }
};

const normalize = (name: string): string =>
  name
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-'’\s]+/g, ' ')
    .trim();

const nameStartsWith = (name: string, search: string): boolean => {
  const normalizedName = normalize(name);
  const normalizedSearch = normalize(search);
  return (
    normalizedName.startsWith(normalizedSearch) ||
    normalizedName.replace(/^(le|la|les|l) /, '').startsWith(normalizedSearch)
  );
};

// "Paris 1er Arrondissement" => "Paris 01": the name already saved on existing repairers.
const getCityName = ({nom, type}: GeoCity): string =>
  type === 'arrondissement-municipal'
    ? nom.replace(
        /^(\D+) (\d+)\S* Arrondissement$/,
        (_, city, district) => `${city} ${district.padStart(2, '0')}`
      )
    : nom;

// The API only filters on full postcodes: partial ones are searched in their department.
const getDepartmentCodes = (postcode: string): string[] => {
  if (postcode.startsWith('20')) return ['2A', '2B'];
  if (/^9[78]/.test(postcode)) {
    return postcode.length > 2 ? [postcode.slice(0, 3)] : [];
  }
  return [postcode.slice(0, 2)];
};

const findGeoCities = async (search: string): Promise<GeoCity[]> => {
  if (/^\d{5}$/.test(search)) {
    return fetchGeoCities(`codePostal=${search}`);
  }
  if (/^\d{2,4}$/.test(search)) {
    const cities = await Promise.all(
      getDepartmentCodes(search).map((code) =>
        fetchGeoCities(`codeDepartement=${code}`)
      )
    );
    return cities.flat();
  }
  return fetchGeoCities(
    `nom=${encodeURIComponent(search)}&boost=population&limit=${MAX_CITIES}`
  );
};

const findCities = async (search: string): Promise<City[]> => {
  const isPostcode = /^\d+$/.test(search);
  const cities: City[] = [];

  try {
    (await findGeoCities(search)).forEach((geoCity) => {
      const name = getCityName(geoCity);
      const postcode = geoCity.codesPostaux?.find(
        (code) => !isPostcode || code.startsWith(search)
      );

      if (
        !postcode ||
        !geoCity.centre ||
        CITIES_WITH_DISTRICTS.includes(geoCity.code) ||
        (!isPostcode && !nameStartsWith(name, search))
      ) {
        return;
      }

      cities.push({
        id: geoCity.code,
        code_commune_INSEE: geoCity.code,
        code_postal: postcode,
        latitude: geoCity.centre.coordinates[1],
        longitude: geoCity.centre.coordinates[0],
        nom_commune_complet: name,
      });
    });
  } catch (e) {
    console.error(e);
    return [];
  }

  return cities
    .sort((a, b) => a.code_postal.localeCompare(b.code_postal))
    .slice(0, MAX_CITIES);
};

let latestSearch: Promise<City[]>;

// A slow answer must not replace the suggestions of a more recent search:
// an outdated search resolves with the result of the latest one.
export const searchGeoCities = async (search: string): Promise<City[]> => {
  let current = findCities(search.trim());
  latestSearch = current;
  let cities = await current;

  while (current !== latestSearch) {
    current = latestSearch;
    cities = await current;
  }

  return cities;
};
