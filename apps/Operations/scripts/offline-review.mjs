import { readFileSync } from 'node:fs';

// Bundle only synthetic reports, without an HTTP server or app sessions.
export function offlineReview(report) {
  if (report.demo !== true) throw Error('Expected a sample report.');
  const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const logo = 'data:image/svg+xml;base64,' + Buffer.from(read('mark.svg')).toString('base64');
  const sample = JSON.stringify(report).replaceAll('<', '\\u003c');
  return read('index.html').replaceAll('/mark.svg', logo)
    .replace('<script defer src="/qwen.js"></script>', '')
    .replace('<script defer src="/suite-menu.js"></script>', '')
    .replace('<link rel="stylesheet" href="/style.css">', () => '<style>' + read('style.css') + '</style>')
    .replace('<script src="/app.js"></script>',
      () => '<script>window.operationsDemo=' + sample + ';\n' + read('app.js') + '</script>');
}
