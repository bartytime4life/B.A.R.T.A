import {parentPort, workerData} from 'node:worker_threads';
import {readSnapshot} from './reader.mjs';
import {buildReport} from '../src/report.mjs';

// No database, account context, credentials or outbound integrations.
parentPort.on('message',generation=>{
  try {
    const snapshot=readSnapshot(workerData);
    const report=buildReport(snapshot);
    parentPort.postMessage({generation,snapshot,report});
  } catch {
    // The normal reader owns error handling and safe user-facing messages.
    parentPort.postMessage({generation});
  }
});
