import {getCityCoordinates} from '@helpers/cityCoordinatesHelper';
import {City} from '@interfaces/City';

const buildCity = (lat: unknown, lon: unknown): City =>
  ({
    id: 1,
    name: 'Lille',
    formatted_name: 'Lille, 59000, France',
    lat,
    lon,
  }) as City;

describe('Testing the getCityCoordinates function', () => {
  test('Should return numeric coordinates for a city with string coordinates', () => {
    expect(getCityCoordinates(buildCity('50.6365654', '3.0635282'))).toEqual({
      lat: 50.6365654,
      lon: 3.0635282,
    });
  });

  test('Should return coordinates for a city with number coordinates', () => {
    expect(getCityCoordinates(buildCity(50.63, 3.06))).toEqual({
      lat: 50.63,
      lon: 3.06,
    });
  });

  test('Should return null for free text typed in the autocomplete', () => {
    expect(getCityCoordinates('Lille')).toBeNull();
  });

  test('Should return null when there is no city', () => {
    expect(getCityCoordinates(null)).toBeNull();
    expect(getCityCoordinates(undefined)).toBeNull();
  });

  test('Should return null when coordinates are missing or invalid', () => {
    expect(getCityCoordinates(buildCity(undefined, undefined))).toBeNull();
    expect(getCityCoordinates(buildCity('undefined', '3.06'))).toBeNull();
    expect(getCityCoordinates(buildCity('50.63', ''))).toBeNull();
    expect(getCityCoordinates(buildCity(NaN, 3.06))).toBeNull();
  });
});
