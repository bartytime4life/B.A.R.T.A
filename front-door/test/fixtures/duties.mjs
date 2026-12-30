// The inspections and obligations of a made-up workshop, in a layout of our own with planted mistakes. No real export.
import { csv } from './workshop.mjs';

export const date = '2026-11-30';
export const sheets = () => ({ 'Compliance calendar.csv': [['Type', 'Title', 'Location', 'Owner', 'Priority', 'Due date', 'Frequency', 'Reference', 'Notes', 'Status'],
  ['Inspection', 'Press guard inspection', 'Press shop', 'Maya Example', 'High', '11/20/2026', 'Monthly', 'PR-01', 'Check bolts and interlock.', 'Open'],
  ['Permit', 'Air permit renewal', 'Office', 'Jordan Example', 'Medium', '03/31/2027', 'Annual', 'AP-7', '', 'Open'],
  ['Hazard', 'Faded aisle markings', 'Warehouse', '', 'Low', '12/15/2026', '', '', 'Repaint the west aisle.', 'In progress'],   // 1. No owner
  ['Action', 'Fit a glove rack', 'Press shop', 'Maya Example', 'High', '', '', '', '', 'Open'],                              // 2. No due date
  ['Inspection', 'Fire extinguisher check', 'All areas', 'Sam Example', '', '12/28/2026', 'Every 5 years', '', '', 'Open'],  // 3. Can't repeat that way
  ['Other', 'Review the evacuation map', 'Office', 'Sam Example', 'Low', '01/29/2027', '', '', '', 'Open'],                  // 4. Unclear type
  ['Inspection', 'press guard  inspection', 'Press Shop', 'Maya Example', 'High', '12/20/2026', 'Monthly', '', '', 'Open'],  // 5. Twice
  ['Incident', 'Made-up hand injury', 'Press shop', 'Maya Example', 'High', '12/01/2026', '', '', 'Made-up person was hurt', 'Open'],
  ['Inspection', 'Old ladder check', 'Warehouse', 'Sam Example', 'Low', '05/01/2026', '', '', '', 'Closed']] });
export const answers = { 'duties:owner': { choice: 'usual' }, 'duties:due': { choice: 'enter', value: '12/18/2026' }, 'duties:often': { choice: 'm12' }, 'duties:kind': { choice: 'Obligation' }, 'duties:twice': { choice: 'skip' } };
export const files = () => Object.fromEntries(Object.entries(sheets()).map(([name, rows]) => [name, csv(rows)]));
