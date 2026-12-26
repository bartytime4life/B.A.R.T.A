export class Invalid extends Error {}
export const channels = ['Search', 'Social', 'Email', 'Print', 'Events', 'Other'];
export const stages = ['Draft', 'In review', 'Scheduled', 'Active', 'Paused', 'Complete'];
export function apply(old, input, now = new Date()) {
  const row = {};
  for (const [key, limit] of Object.entries({title:90, owner:60, audience:120, message:320, date:10})) {
    if (typeof input[key] !== 'string' || !input[key].trim() || input[key].length > limit)
      throw new Invalid('Check the ' + key + ' field.');
    row[key] = input[key].trim();
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) ||
      new Date(row.date).toISOString().slice(0,10) !== row.date) throw new Invalid('Choose a launch date.');
  if (!channels.includes(input.channel) || !stages.includes(input.stage)) throw new Invalid('Choose a channel and stage.');
  row.channel = input.channel;
  row.stage = input.stage;
  for (const key of ['budget','spend','leads']) {
    if (!Number.isSafeInteger(input[key]) || input[key] < 0 || input[key] > 1e11)
      throw new Invalid('Check ' + key + '.');
    row[key] = input[key];
  }
  return {...row,history:[...(old?.history ?? []), {...row, at:now.toISOString()}]};
}
export function examples() {
  return ['Winter service clinic','Spring dealer preview'].map((title,i)=>({
    ...apply(null,{title,owner:i?'Jamie':'Alex',audience:'Regional bike shops',message:i?'Reserve a demo ride.':'Book a free tune-up workshop.',
      date:i?'2027-03-04':'2026-12-15',stage:i?'In review':'Active',channel:i?'Email':'Social',
      budget:i?60000:150000,spend:i?0:52500,leads:i?0:21}), id:i+1
  }));
}
