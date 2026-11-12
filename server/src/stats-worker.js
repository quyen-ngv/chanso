// Worker thread tính huy hiệu xác minh cho src/statscache.js, để phép tính dài không chặn máy chủ.
import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { Store } from './db.js';
import { listStats } from './repeats.js';

const db = new DatabaseSync(workerData.path, { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000;');
const store = new Store(db);

parentPort.on('message', ({ id, country }) => {
  try {
    const stats = listStats(store, store.listsForCountry(country).filter((l) => !l.hidden));
    parentPort.postMessage({ id, stats: [...stats] });
  } catch (e) {
    parentPort.postMessage({ id, error: e.message });
  }
});
