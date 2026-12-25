import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { project } from './project.mjs';
import { readSales } from './sales.mjs';
import { readWaiting } from './waiting.mjs';
import { demoSnapshot } from './demo.mjs';
import { buildReport } from '../src/report.mjs';

export async function sourceFor(config) {
  let read;
  if (config.demo) {
    const snapshot = demoSnapshot();
    const data = {snapshot,report:buildReport(snapshot,{demo:true})};
    read = () => data;
  } else {
    // Load the bundled Operations modules or an explicit trusted checkout.
    // No scripts are ever loaded from the site's data or from request parameters.
    const base = config.operations ?? join(import.meta.dirname,'..');
    const load = file => import(pathToFileURL(join(base,'src',file)));
    let reader, builder;
    try {
      [reader, builder] = await Promise.all([load('reader.mjs'), load('report.mjs')]);
    } catch {
      throw Error('Cannot load Operations. Check the reader and docs/alignment files in the selected checkout.');
    }
    read = () => {
      const snapshot = reader.readSnapshot(config.root);
      return {snapshot,report:builder.buildReport(snapshot)};
    };
  }
  let bound;
  return () => {
    const {snapshot,report} = read();
    if (report.schema !== 'operations.report/1') throw Error('Unsupported Operations report.');
    const {site,today,feeds,checks,findings} = report;
    bound ??= site.site;
    if (site.site !== bound) throw Error('The site changed. Restore the configured site.');
    const {tasks,orders,salesCount,salesExport,outcomes} = projectSuite(snapshot,report,config.demo ? {} : config);
    return {site,today,feeds,checks,findings:findings.length,tasks,orders,outcomes,salesCount,salesExport,readAt:new Date().toISOString()};
  };
}

export function projectSuite(snapshot,report,{root,salesFile} = {}) {
  const {tasks,orders,salesCount,outcomes} = project(snapshot,report);
  // The list Sales keeps current replaces an export that somebody saved by hand.
  const waiting = root ? readWaiting(root,snapshot.site.site) : null;
  if (waiting) tasks.push(...waiting.tasks);
  let salesExport = null;
  if (salesFile && waiting?.state !== 'loaded') {
    try {
      const csv = readSales(salesFile,true);
      const linked = new Set(orders.map(row=>row.reference).filter(Boolean));
      for (const task of csv.tasks) {
        if (task.evidence[0].value === 'confirmed' && linked.has(task.refs[0])) {
          task.title = 'Check an older Sales confirmation';
          task.detail = 'Demand Desk already shows activity for this reference. The export may be out of date or the booking incomplete.';
          task.action = 'Check each line in Sales and Demand Desk before any retry. Refresh the Sales export.';
        }
        tasks.push(task);
      }
      salesExport = {state:'loaded',count:csv.count,final:csv.final};
    } catch {
      salesExport = {state:'invalid'};
      tasks.push({id:'feed:sales-export',app:'sales',priority:'high',title:'Replace the Sales export',
        detail:'Workflow could not read a valid Sales order export.',due:null,refs:[],evidence:[],
        action:'Check the configured file on the host. Export the correct site again in Sales and refresh.'});
    }
  }
  return {tasks,orders,salesCount,salesExport,waiting,outcomes};
}
