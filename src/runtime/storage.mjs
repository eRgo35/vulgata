export function makeStorage(window) {
  const session = new Map();
  const unpersisted = new Set();

  return {
    getItem(key) {
      key = String(key);
      if (unpersisted.has(key)) return session.get(key) ?? null;
      try {
        const value = window.localStorage.getItem(key);
        session.set(key, value);
        return value;
      } catch {
        return session.get(key) ?? null;
      }
    },

    setItem(key, value) {
      key = String(key);
      value = String(value);
      session.set(key, value);
      try {
        window.localStorage.setItem(key, value);
        unpersisted.delete(key);
      } catch {
        unpersisted.add(key);
      }
    },

    removeItem(key) {
      key = String(key);
      session.set(key, null);
      try {
        window.localStorage.removeItem(key);
        unpersisted.delete(key);
      } catch {
        unpersisted.add(key);
      }
    },
  };
}
