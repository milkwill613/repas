// Petit module IndexedDB maison, à base de promesses.
const DB_NAME = 'repas-semaine';
const DB_VERSION = 1;
export const STORES = { stores: 'id', ingredients: 'id', meals: 'id', ideas: 'id', weeks: 'weekStart', meta: 'key' };

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, keyPath] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('Transaction annulée'));
});

const request = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export async function getAll(name) {
  const db = await openDB();
  return request(db.transaction(name).objectStore(name).getAll());
}

export async function put(name, value) {
  const db = await openDB();
  const tx = db.transaction(name, 'readwrite');
  tx.objectStore(name).put(value);
  return done(tx);
}

export async function remove(name, key) {
  const db = await openDB();
  const tx = db.transaction(name, 'readwrite');
  tx.objectStore(name).delete(key);
  return done(tx);
}

export async function getMeta(key) {
  const db = await openDB();
  const row = await request(db.transaction('meta').objectStore('meta').get(key));
  return row ? row.value : undefined;
}

export function setMeta(key, value) {
  return put('meta', { key, value });
}

/** Remplace tout le contenu en une seule transaction (import, vidage, données d'exemple). */
export async function replaceAll(state, meta) {
  const db = await openDB();
  const names = Object.keys(STORES);
  const tx = db.transaction(names, 'readwrite');
  for (const name of names) {
    if (name === 'meta') continue;
    const os = tx.objectStore(name);
    os.clear();
    for (const item of state[name] || []) os.put(item);
  }
  const metaStore = tx.objectStore('meta');
  for (const [key, value] of Object.entries(meta)) metaStore.put({ key, value });
  return done(tx);
}
