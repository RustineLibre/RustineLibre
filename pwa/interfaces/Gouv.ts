export interface CityAddress {
  geometry: Geometry;
  properties: Properties;
}

export interface Properties {
  id: string;
  city: string;
  postcode: string;
  label: string;
  name: string;
}

export interface Geometry {
  coordinates: number[];
}

export interface City {
  id: string;
  code_commune_INSEE: string;
  code_postal: string;
  latitude: number;
  longitude: number;
  nom_commune_complet: string;
}
