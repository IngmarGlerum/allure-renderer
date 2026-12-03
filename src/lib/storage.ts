// Remembers the most recently opened archive in IndexedDB, so a page reload
// does not require uploading the zip again. Everything stays in the browser.

const DB = 'allure-renderer'
const STORE = 'files'
const KEY = 'last'

export interface StoredArchive {
  name: string
  size: number
  savedAt: number
  data: Blob
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export async function saveLastArchive(file: StoredArchive): Promise<void> {
  try {
    await tx('readwrite', (s) => s.put(file, KEY))
  } catch (e) {
    console.warn('Could not store archive', e)
  }
}

export async function loadLastArchive(): Promise<StoredArchive | undefined> {
  try {
    return (await tx<StoredArchive | undefined>('readonly', (s) => s.get(KEY))) ?? undefined
  } catch {
    return undefined
  }
}

export async function clearLastArchive(): Promise<void> {
  try {
    await tx('readwrite', (s) => s.delete(KEY))
  } catch {
    /* ignore */
  }
}
