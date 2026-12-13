/** One cached connection per store. An abandoned open request can still succeed. */
export function createDatabase(name: string, store: string, options?: IDBObjectStoreParameters) {
  let pending: Promise<IDBDatabase> | undefined;
  let connection: IDBDatabase | undefined;

  function close(): void {
    pending = undefined;
    const db = connection;
    connection = undefined;
    db?.close();
  }

  function open(): Promise<IDBDatabase> {
    if (pending) return pending;
    const attempt = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, options);
      };
      request.onerror = () => reject(request.error ?? new Error(`Failed to open ${name}`));
      request.onblocked = () => {
        if (pending === attempt) pending = undefined;
        reject(new Error(`Opening ${name} is blocked`));
      };
      request.onsuccess = () => {
        const db = request.result;
        if (pending !== attempt) {
          db.close();
          reject(new Error(`Opening ${name} was cancelled`));
          return;
        }
        connection = db;
        db.onversionchange = () => {
          if (connection === db) close();
        };
        db.onclose = () => {
          if (connection === db) {
            connection = undefined;
            pending = undefined;
          }
        };
        resolve(db);
      };
    });
    pending = attempt;
    attempt.catch(() => {
      if (pending === attempt) pending = undefined;
    });
    return attempt;
  }

  return { open, close };
}

/** A successful request is not a commit: the transaction can still abort. */
export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}
