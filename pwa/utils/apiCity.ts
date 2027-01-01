import {Street} from '@interfaces/Street';
import {CityAddress} from '@interfaces/Gouv';
import {City} from '@interfaces/City';
import {searchGeoCities} from '@utils/geoApi';

export const searchCity = async (
  search: string,
  useNominatim: boolean = false
) => {
  return useNominatim ? nominatimCities(search) : searchGeoCities(search);
};

const nominatimCities = async (search: string) => {
  search = encodeURIComponent(search);
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?city=${search}&addressdetails=1&format=json`
    );
    return await response.json();
  } catch (e) {
    return [];
  }
};

export const searchStreet = async (search: string, city: City | null) => {
  if (city) {
    search = encodeURIComponent(`${search} ${city.name}`);
  }
  try {
    const response = await fetch(
      `https://api-adresse.data.gouv.fr/search/?q=${search}&type=street&limit=15${
        city && '&citycode=' + city.cityCode
      }`
    );
    const apiFeatures = await response.json().then((data) => {
      return data['features'];
    });

    const data: Street[] = [];
    apiFeatures.map((feature: CityAddress) => {
      return data.push({
        name: feature.properties.name,
        city: feature.properties.city,
        postcode: feature.properties.postcode,
        lat: feature.geometry.coordinates[1],
        lon: feature.geometry.coordinates[0],
      });
    });
    return data;
  } catch (e) {
    return [];
  }
};
