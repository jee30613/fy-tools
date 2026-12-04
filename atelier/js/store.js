// Designs are kept on this device in IndexedDB.
const DB = 'atelier-doudou';
const STORE = 'designs';
let dbp;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

function run(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const listDesigns = () => run('readonly', (s) => s.getAll())
  .then((all) => (all || []).sort((a, b) => b.updated - a.updated));
export const getDesign = (id) => run('readonly', (s) => s.get(id));
export const putDesign = (d) => run('readwrite', (s) => s.put(d));
export const deleteDesign = (id) => run('readwrite', (s) => s.delete(id));

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function askPersistence() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
