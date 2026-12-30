import {jwtDecode} from '@helpers/JWTDecoder';

const AUTH_TOKEN = 'rustinelibre_token';
const AUTH_REFRESH_TOKEN = 'rustinelibre_refresh_token';

// Reading window.localStorage throws a SecurityError when the browser blocks site data
export const getLocalStorage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const setToken = (token: string): void => {
  getLocalStorage()?.setItem(AUTH_TOKEN, token);
};

export const getToken = (): string | null => {
  return getLocalStorage()?.getItem(AUTH_TOKEN) || null;
};

export const getRoles = (): string[] | null => {
  const parseJwt = jwtDecode(getToken());
  return 'roles' in parseJwt ? parseJwt.roles : null;
};

export const removeToken = (): void => {
  getLocalStorage()?.removeItem(AUTH_TOKEN);
};

export const setRefreshToken = (token: string): void => {
  getLocalStorage()?.setItem(AUTH_REFRESH_TOKEN, token);
};

export const getRefreshToken = (): string | null => {
  return getLocalStorage()?.getItem(AUTH_REFRESH_TOKEN) || null;
};

export const removeRefreshToken = (): void => {
  getLocalStorage()?.removeItem(AUTH_REFRESH_TOKEN);
};
