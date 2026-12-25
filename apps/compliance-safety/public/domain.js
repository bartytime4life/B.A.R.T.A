export function localDay(date = new Date()) {
  return new Date(date - date.getTimezoneOffset()*60000).toISOString().slice(0,10)
}

export function shift(day, days) {
  const date = new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+days)
  return date.toISOString().slice(0,10)
}
export const kinds=['Incident','Near miss','Hazard','Inspection','Obligation','Action']
export const priorities=['High','Medium','Low']
export const roles={owner:'Everything, and manages accounts',injuries:'Everything, with injuries',member:'Everything except injuries'}
