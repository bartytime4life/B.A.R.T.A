// Self-contained demonstrations. Never read a site root or a real report.
import { mkdirSync, writeFileSync } from 'node:fs';
import { demoSnapshot } from '../src/demo.mjs';
import { buildReport } from '../src/report.mjs';

import { offlineReview } from './offline-review.mjs';
mkdirSync('dist', { recursive: true });
for (const [file, followUp] of [['Operations-Demo.html',false], ['Operations-Pickup-Review.html',true]]) {
  const html = offlineReview(buildReport(demoSnapshot({followUp}), {demo:true}));
  writeFileSync('dist/' + file, html);
  console.log('Created dist/' + file);
}
