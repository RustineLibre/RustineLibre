import {City} from '@interfaces/City';

export interface CityCoordinates {
  lat: number;
  lon: number;
}

const toCoordinate = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }

  const coordinate = Number(value);

  return Number.isFinite(coordinate) ? coordinate : null;
};

/**
 * Returns the coordinates of a city selected in the search autocomplete,
 * or null when the city is not usable for a geographic filter (free text typed
 * by the user, missing or non numeric latitude/longitude).
 */
export const getCityCoordinates = (
  city: City | string | null | undefined
): CityCoordinates | null => {
  if (!city || typeof city !== 'object') {
    return null;
  }

  const lat = toCoordinate(city.lat);
  const lon = toCoordinate(city.lon);

  if (lat === null || lon === null) {
    return null;
  }

  return {lat, lon};
};
