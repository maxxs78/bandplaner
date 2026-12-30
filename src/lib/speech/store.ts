/**
 * Speicher im Browser fuer Stimmen und fertige Ansagen. IndexedDB statt Cache
 * Storage, weil die Buehne im Bandnetz oft ohne HTTPS laeuft.
 */
const DATABASE = "bandplaner-speech";
const STORE = "entries";

let opening: Promise<IDBDatabase> | null = null;

function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const transaction = (await open()).transaction(STORE, mode);
  const request = action(transaction.objectStore(STORE));
  return new Promise<T>((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

/** undefined auch dann, wenn der Browser den Speicher sperrt (privates Fenster). */
export const readEntry = <T>(key: string): Promise<T | undefined> =>
  run<T | undefined>("readonly", (store) => store.get(key)).catch(() => undefined);

export const hasEntry = (key: string) => run("readonly", (store) => store.count(key)).then(Boolean, () => false);

/** Reicht der Platz nicht, entsteht der Eintrag beim naechsten Mal eben neu. */
export const writeEntry = (key: string, value: unknown) =>
  run("readwrite", (store) => store.put(value, key)).then(
    () => true,
    () => false
  );

export const deleteEntry = (key: string) => run("readwrite", (store) => store.delete(key)).catch(() => {});

export async function deleteEntries(matches: (key: string) => boolean) {
  const keys = await run("readonly", (store) => store.getAllKeys());
  await Promise.all(keys.map(String).filter(matches).map(deleteEntry));
}
