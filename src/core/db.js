import { openDB } from 'idb';

export const DB_NAME = 'speedr';
export const DB_VERSION = 1;

/**
 * Open the IndexedDB. Migrations live in `upgrade`, one block per version.
 * @param {string} [name]
 */
export function openSpeedrDb(name = DB_NAME) {
  return openDB(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const results = db.createObjectStore('results', { keyPath: 'id' });
        results.createIndex('exerciseId', 'exerciseId');
        results.createIndex('timestamp', 'timestamp');
        db.createObjectStore('seenContent', { keyPath: 'contentId' });
      }
      // if (oldVersion < 2) { ... future migrations ... }
    },
  });
}
