// Asks a local port what is there: nothing, the expected app, or some other program.
import { get } from 'node:http';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const limit = 256 * 1024;

export function probe(port, title, { path = '/', timeout = 2500, hops = 3 } = {}) {
  return new Promise(done => {
    let body = '';
    const request = get({ host: '127.0.0.1', port, path, timeout, agent: false, headers: { Accept: 'text/html' } }, reply => {
      const next = reply.headers.location;
      if (reply.statusCode >= 300 && reply.statusCode < 400 && next && hops) {
        reply.resume();
        const target = URL.parse(next, `http://127.0.0.1:${port}${path}`);
        if (target?.hostname === '127.0.0.1' && Number(target.port) === port)
          return done(probe(port, title, { path: target.pathname + target.search, timeout, hops: hops - 1 }));
        return done('other');
      }
      reply.setEncoding('utf8');
      const judge = () => {
        const found = /<title>([^<]*)<\/title>/i.exec(body)?.[1].replace(/&(#?\w+);/g, (all, name) => entities[name] ?? all).trim();
        done(found && title.test(found) ? 'app' : 'other');
      };
      reply.on('data', chunk => {
        body += chunk;
        if (body.length > limit || /<\/title>/i.test(body)) { judge(); request.destroy(); }
      });
      reply.on('end', judge);
      reply.on('error', judge);
    });
    request.on('timeout', () => { done('other'); request.destroy(); });
    request.on('error', error => done(error.code === 'ECONNREFUSED' ? 'free' : 'other'));
  });
}
