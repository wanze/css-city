/* css-city — minimal promise-wrapped IndexedDB (no dependencies).
 *
 * One database, one object store keyed by a save slot string. Generic enough
 * for the single save game we persist today. */

const DB_NAME = 'css-city'
const DB_VERSION = 1
const STORE = 'saves'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'slot' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = run(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

/** Stored record shape: the payload plus its slot key. */
interface Record<T> {
  slot: string
  data: T
}

export async function dbGet<T>(slot: string): Promise<T | null> {
  const rec = await tx<Record<T> | undefined>('readonly', (s) => s.get(slot) as IDBRequest<Record<T> | undefined>)
  return rec ? rec.data : null
}

export async function dbPut<T>(slot: string, data: T): Promise<void> {
  await tx('readwrite', (s) => s.put({ slot, data }))
}
