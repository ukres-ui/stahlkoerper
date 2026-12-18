/**
 * Beta only: gives localStorage its own key space, so the beta never reads or overwrites the settings of the real app
 * (same web address, same storage). Import this file first in main.tsx, before any module that reads localStorage.
 */
import { IS_BETA, STORAGE_PREFIX } from './channel';

if (IS_BETA && typeof Storage !== 'undefined') {
  const proto = Storage.prototype;
  const own = (storage: Storage) => {
    try {
      return storage === window.localStorage;
    } catch {
      return false;
    }
  };
  const getItem = proto.getItem;
  const setItem = proto.setItem;
  const removeItem = proto.removeItem;
  const clear = proto.clear;
  proto.getItem = function (this: Storage, key: string) {
    return getItem.call(this, own(this) ? STORAGE_PREFIX + key : key);
  };
  proto.setItem = function (this: Storage, key: string, value: string) {
    setItem.call(this, own(this) ? STORAGE_PREFIX + key : key, value);
  };
  proto.removeItem = function (this: Storage, key: string) {
    removeItem.call(this, own(this) ? STORAGE_PREFIX + key : key);
  };
  // "Clear" in the beta only clears the beta's keys, never those of the real app.
  proto.clear = function (this: Storage) {
    if (!own(this)) return clear.call(this);
    for (const key of Object.keys(this)) if (key.startsWith(STORAGE_PREFIX)) removeItem.call(this, key);
  };
}
