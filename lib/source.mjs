import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { project } from './project.mjs';
import { readSales } from './sales.mjs';
import { sample } from './demo.mjs';

export async function sourceFor(config) {
  let read;
  if (config.demo) {
    const data = sample();
    read = () => data;
  } else {
    // Execute only the trusted Operations checkout selected on the server.
    // No scripts are ever loaded from the site's data or from request parameters.
    const load = file => import(pathToFileURL(join(config.operations,'src',file)));
    let reader, builder;
    try {
      [reader, builder] = await Promise.all([load('reader.mjs'), load('report.mjs')]);
    } catch {
      throw Error('Cannot load Operations. Set WORKFLOW_OPERATIONS to a trusted Operations checkout with its docs/alignment folder.');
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
    const {tasks,orders,salesCount} = project(snapshot,report);
    let salesExport = null;
    if (!config.demo && config.salesFile) {
      try {
        const csv = readSales(config.salesFile);
        const linked = new Set(orders.map(row=>row.reference).filter(Boolean));
        for (const task of csv.tasks) {
          if (task.evidence[0].value === 'confirmed' && linked.has(task.refs[0])) {
            task.title = 'Check an older Sales confirmation';
            task.detail = 'Demand Desk already shows activity for this reference. The export may be out of date or the booking incomplete.';
            task.action = 'Check each line in Sales and Demand Desk before any retry. Refresh the Sales export.';
          }
          tasks.push(task);
        }
        salesExport = {state:'loaded',count:csv.count};
      } catch {
        salesExport = {state:'invalid'};
        tasks.push({id:'feed:sales-export',app:'sales',priority:'high',title:'Replace the Sales export',
          detail:'Workflow could not read a valid Sales order export.',due:null,refs:[],evidence:[],
          action:'Check the configured file on the host. Export the correct site again in Sales and refresh.'});
      }
    }
    return {site,today,feeds,checks,findings:findings.length,tasks,orders,salesCount,salesExport,readAt:new Date().toISOString()};
  };
}
