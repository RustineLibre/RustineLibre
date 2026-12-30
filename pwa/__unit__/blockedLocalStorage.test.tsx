import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {A2HS} from '@components/banner/A2HS';
import {A2HSIOS} from '@components/banner/A2HSIOS';
import {
  getRefreshToken,
  getRoles,
  getToken,
  removeRefreshToken,
  removeToken,
  setRefreshToken,
  setToken,
} from '@helpers/localHelper';

// The theme imports a font stylesheet, which jest cannot parse
jest.mock('styles/theme', () =>
  jest.requireActual('@mui/material/styles').createTheme()
);

const mount = (element: JSX.Element): void => {
  const root = createRoot(document.createElement('div'));
  act(() => root.render(element));
  act(() => root.unmount());
};

beforeAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  // Not implemented by jsdom
  window.matchMedia = jest.fn().mockReturnValue({
    matches: false,
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
});

// When site data is blocked, reading window.localStorage itself throws
describe('Testing that a blocked local storage is handled as a logged out visitor', () => {
  beforeEach(() => {
    jest.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Should read no token and no role', () => {
    expect(getToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(getRoles()).toBeNull();
  });

  test('Should ignore writes and removals', () => {
    expect(() => setToken('token')).not.toThrow();
    expect(() => setRefreshToken('refresh')).not.toThrow();
    expect(() => removeToken()).not.toThrow();
    expect(() => removeRefreshToken()).not.toThrow();
  });

  test.each([
    ['A2HS', <A2HS key="a2hs" />],
    ['A2HSIOS', <A2HSIOS key="a2hsios" />],
  ])('Should mount the %s banner', (_name, banner) => {
    expect(() => mount(banner)).not.toThrow();
  });
});

describe('Testing that an available local storage is still used', () => {
  afterEach(() => {
    localStorage.clear();
  });

  test('Should store, read and remove the tokens under the same keys', () => {
    setToken('token');
    setRefreshToken('refresh');

    expect(localStorage.getItem('rustinelibre_token')).toBe('token');
    expect(localStorage.getItem('rustinelibre_refresh_token')).toBe('refresh');
    expect(getToken()).toBe('token');
    expect(getRefreshToken()).toBe('refresh');

    removeToken();
    removeRefreshToken();

    expect(getToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});
