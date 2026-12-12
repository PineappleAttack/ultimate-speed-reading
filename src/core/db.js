import { openDB } from 'idb';

export const DB_NAME = 'speedr';
export const DB_VERSION = 2;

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
      if (oldVersion < 2) {
        // Lesehelfer: own texts (metadata and bodies apart, so the library list stays light), position, sessions.
        const texts = db.createObjectStore('texts', { keyPath: 'id' });
        texts.createIndex('addedAt', 'addedAt');
        db.createObjectStore('textBodies', { keyPath: 'id' });
        db.createObjectStore('readingProgress', { keyPath: 'textId' });
        const sessions = db.createObjectStore('helperSessions', { keyPath: 'id' });
        sessions.createIndex('textId', 'textId');
      }
      // if (oldVersion < 3) { ... future migrations ... }
    },
  });
}
