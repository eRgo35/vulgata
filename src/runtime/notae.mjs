// The reader's own data. "loci": { id: "lc/1/28", color, note, time }; "historia": { id: "lc/1", time }.
export const COLORS = ["burgundy", "gold", "olive", "slate", "plum"];
const STORES = ["loci", "historia"];

function settle(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function openDatabase(indexedDB) {
  const request = indexedDB.open("vulgata", 1);
  request.onupgradeneeded = () => {
    for (const name of STORES) request.result.createObjectStore(name, { keyPath: "id" });
  };
  const database = await settle(request);
  const store = (name, mode) => database.transaction(name, mode).objectStore(name);
  return {
    all: (name) => settle(store(name, "readonly").getAll()),
    // Reads and writes one record in a single transaction, so other tabs cannot slip between.
    async change(name, id, edit) {
      const objects = store(name, "readwrite");
      const next = edit(await settle(objects.get(id)));
      await settle(next ? objects.put(next) : objects.delete(id));
      return next;
    },
    put: (name, value) => settle(store(name, "readwrite").put(value)),
    remove: (name, id) => settle(store(name, "readwrite").delete(id)),
  };
}

function openMemory() {
  const stores = Object.fromEntries(STORES.map((name) => [name, new Map()]));
  return {
    all: async (name) => [...stores[name].values()],
    async change(name, id, edit) {
      const next = edit(stores[name].get(id));
      if (next) stores[name].set(id, next);
      else stores[name].delete(id);
      return next;
    },
    put: async (name, value) => void stores[name].set(value.id, value),
    remove: async (name, id) => void stores[name].delete(id),
  };
}

// When storage is denied everything still works, but only until the page closes.
export async function openNotae(indexedDB) {
  let database;
  try {
    database = await openDatabase(indexedDB);
  } catch {
    database = openMemory();
  }
  return {
    ...database,
    // Changes only the given fields; a verse left without colour or note is removed.
    editLocus(id, change) {
      return database.change("loci", id, (stored) => {
        const locus = { color: null, note: "", ...stored, ...change, id, time: Date.now() };
        return locus.color || locus.note ? locus : null;
      });
    },
    async backup() {
      const [loci, historia] = await Promise.all(STORES.map((name) => database.all(name)));
      return { opus: "vulgata", editio: 1, loci, historia };
    },
    async restore(backup) {
      for (const name of STORES) {
        const times = new Map((await database.all(name)).map(({ id, time }) => [id, time]));
        for (const record of backup[name]) {
          if (record.time >= (times.get(record.id) ?? 0)) await database.put(name, record);
        }
      }
    },
  };
}

function isLocus(locus) {
  return (
    /^[0-9a-z]+\/\d+\/\d+$/.test(locus?.id) &&
    (locus.color === null || COLORS.includes(locus.color)) &&
    typeof locus.note === "string" &&
    Number.isFinite(locus.time)
  );
}

const isVisit = (visit) => /^[0-9a-z]+\/\d+$/.test(visit?.id) && Number.isFinite(visit.time);

export function parseBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    // Reported below.
  }
  const valid =
    backup?.opus === "vulgata" &&
    backup.editio === 1 &&
    Array.isArray(backup.loci) &&
    backup.loci.every(isLocus) &&
    Array.isArray(backup.historia) &&
    backup.historia.every(isVisit);
  if (!valid) throw new Error("Tabella Vulgatæ non est.");
  return backup;
}
