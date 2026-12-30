// The machines and spare parts of a made-up workshop, in a layout of our own with planted mistakes. No real export.
import { csv } from './workshop.mjs';

export const date = '2026-11-30';
export const sheets = () => ({
  'Equipment.csv': [['Asset tag', 'Equipment name', 'Location', 'PM task', 'Frequency', 'Next PM date'],
    ['PRESS-1', 'Hydraulic press', 'Forming', 'Check hoses', '90', '11/20/2026'],
    ['van', 'Delivery van', 'Yard', 'Oil change', 'Every 6 months', '12/04/2026'],
    ['', 'Air compressor', 'Utilities', 'Drain tank', 'Monthly', '01/15/2027'],       // 1. No tag
    ['SAW-2', 'Panel saw', '', 'Replace blade', 'Quarterly', '02/28/2027'],             // 2. No area
    ['MILL-4', 'Vertical mill', 'Machining', '', '250 hours', '03/09/2027']],           // 3. No task, 4. hours
  'Spare parts.csv': [['Part number', 'Description', 'On hand', 'Min', 'Unit cost'],
    ['BR-6205', 'Sealed bearing', '6', '4', '$18.50'], ['FT-12', 'Return filter', '9', '2', '42.90'],
    ['BELT 40', 'Drive belt', '12', '3', '1.25'],                                       // 5. A code with a space
    ['HOSE-3', 'Hydraulic hose', '-2', '1', '31.00']],                                  // 6. Less than nothing
});
export const answers = { 'machines:nocode': { choice: 'idea' }, 'machines:zone': { choice: 'usual' }, 'machines:plan': { choice: 'usual' }, 'machines:interval': { choice: 'd90' }, 'spares:badcode': { choice: 'idea' }, 'spares:qty': { choice: 'zero' } };
export const files = () => Object.fromEntries(Object.entries(sheets()).map(([name, rows]) => [name, csv(rows)]));
