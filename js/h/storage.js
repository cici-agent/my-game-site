import { homesteadSavePrefix } from './access.js';

const keyFor = key => homesteadSavePrefix(globalThis.__ME) + key;
export const homesteadStorage = {
  getItem(key) { return globalThis.localStorage.getItem(keyFor(key)); },
  setItem(key, value) { globalThis.localStorage.setItem(keyFor(key), value); },
  removeItem(key) { globalThis.localStorage.removeItem(keyFor(key)); },
};
