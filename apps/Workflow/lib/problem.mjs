// An error whose message is safe to show to the person who made the request.
export class Problem extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function requireThat(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}
