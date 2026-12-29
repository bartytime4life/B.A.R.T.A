// Reads the files a person drops into the Switch to B.A.R.T.A guide: CSV, Excel workbooks, and a ZIP of either.
// Everything happens in this page. Nothing is sent anywhere, and no package is needed.

const most = { file: 20e6, unpacked: 120e6, rows: 20000, columns: 200 };
const text = bytes => {
  // Excel on Windows often saves CSV in the older Windows encoding.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
};

export function csv(source) {
  const raw = source.replace(/^\ufeff/, '');
  const first = raw.split(/\r?\n/).slice(0, 10).join('\n').replace(/"[^"]*"/g, '');
  const mark = [',', ';', '\t'].map(c => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (raw[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === '\n' || c === '\r') {
      if (c === '\r' && raw[i + 1] === '\n') i++;
      rows.at(-1).push(cell.trim());
      cell = '';
      if (c !== mark) rows.push([]);
      if (rows.length > most.rows) throw Error(`This file has more than ${most.rows.toLocaleString('en-US')} rows.`);
    } else cell += c;
  }
  if (quoted) throw Error('A quotation mark in this file is never closed, so its rows can’t be told apart. Save it as CSV again.');
  rows.at(-1).push(cell.trim());
  return rows;
}

async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error('This file is damaged. Export it again.');
  const files = new Map();
  let at = view.getUint32(end + 16, true), size = 0;
  for (let n = view.getUint16(end + 10, true); n; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw Error('This file is damaged. Export it again.');
    const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true);
    const [name, extra, note] = [28, 30, 32].map(o => view.getUint16(at + o, true));
    const start = view.getUint32(at + 42, true), path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name));
    at += 46 + name + extra + note;
    if (flags & 1) throw Error('This file has a password. Save a copy without one.');
    if (path.endsWith('/')) continue;
    files.set(path, async () => {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const body = bytes.subarray(from, from + packed);
      if (method === 0) return body;
      if (method !== 8) throw Error('This file is packed in a way the guide can’t read. Save it again from Excel.');
      const parts = [];
      let length = 0;
      // The size is counted while unpacking, because what the file says about itself can be wrong.
      for await (const part of new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))) {
        length += part.length;
        if ((size += part.length) > most.unpacked) throw Error('This file is too large to open here.');
        parts.push(part);
      }
      const whole = new Uint8Array(length);
      length = 0;
      for (const part of parts) { whole.set(part, length); length += part.length; }
      return whole;
    });
  }
  return files;
}

const names = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, c) => c[0] !== '#' ? names[c] ?? all
  : String.fromCodePoint(Math.min(0x10ffff, c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : Number(c.slice(1)))));
const attribute = (tag, name) => { const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return found && plain(found[1]); };
const tags = (xml, name) => xml.matchAll(new RegExp(`<(?:\\w+:)?${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g'));
const words = xml => [...tags(xml.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(t => plain(t[2] ?? '')).join('');
const column = ref => [.../^[A-Z]+/.exec(ref)?.[0] ?? 'A'].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function dateFormat(code) {
  const bare = code.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
  return /[dy]/i.test(bare) && !/[#0?]/.test(bare);
}
function day(serial, from1904) {
  const time = Date.UTC(1899, 11, 30) + (Math.floor(serial) + (from1904 ? 1462 : 0)) * 86400000;
  return new Date(time).toISOString().slice(0, 10);
}

// Some systems save amounts as formulas and leave the working out to Excel, so until someone opens and saves the
// file every amount in it reads 0. This works out plain numbers, sums and differences. Anything else gives null.
function worker(rows, formulas) {
  const known = new Map(), busy = new Set();
  const cell = ref => {
    const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref), at = `${row}:${column(letters)}`;
    if (!formulas.has(at)) { const v = rows[row - 1]?.[column(letters)] ?? ''; return v === '' ? 0 : Number(v); }
    if (known.has(at)) return known.get(at);
    if (busy.has(at)) return NaN;
    busy.add(at);
    const n = sum(formulas.get(at));
    busy.delete(at);
    known.set(at, n);
    return n;
  };
  const sum = text => {
    const parts = text.replace(/[$\s]/g, '').toUpperCase().match(/SUM\(|[A-Z]+\d+:[A-Z]+\d+|[A-Z]+\d+|\d+\.?\d*|\.\d+|[-+(),]|./g) ?? [];
    let i = 0, depth = 0;
    const one = () => {
      const t = parts[i++];
      if (t === '-') return -one();
      if (t === '+') return one();
      if (/^[\d.]/.test(t ?? '')) return Number(t);
      if (/^[A-Z]+\d+$/.test(t ?? '')) return cell(t);
      if ((t !== '(' && t !== 'SUM(') || ++depth > 200) return NaN;
      let n = 0;
      do {
        const range = t === 'SUM(' && /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(parts[i] ?? '');
        if (!range) { n += all(); continue; }
        i++;
        const [a, b] = [column(range[1]), column(range[3])], [from, to] = [Number(range[2]), Math.min(Number(range[4]), rows.length)];
        for (let r = from; r <= to; r++) for (let c = a; c <= Math.min(b, most.columns); c++) {
          const v = formulas.has(`${r}:${c}`) || Number.isFinite(Number(rows[r - 1]?.[c] ?? '')) ? cell(letters(c) + r) : 0;
          n += v;
        }
      } while (t === 'SUM(' && parts[i] === ',' && ++i);
      depth--;
      return parts[i++] === ')' ? n : NaN;
    };
    const all = () => { let n = one(); while (parts[i] === '+' || parts[i] === '-') n += parts[i++] === '-' ? -one() : one(); return n; };
    const n = all();
    return i === parts.length ? n : NaN;
  };
  return at => { const [row, c] = at.split(':'), n = cell(letters(Number(c)) + row); return Number.isFinite(n) ? n : null; };
}
const letters = n => (n > 25 ? letters(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);

async function workbook(files) {
  const read = async path => files.has(path) ? new TextDecoder().decode(await files.get(path)()) : '';
  const book = await read('xl/workbook.xml'), links = await read('xl/_rels/workbook.xml.rels');
  const strings = [...tags(await read('xl/sharedStrings.xml'), 'si')].map(s => words(s[2] ?? ''));
  const styles = await read('xl/styles.xml');
  const custom = new Map([...tags(styles, 'numFmt')].map(f => [attribute(f[1], 'numFmtId'), attribute(f[1], 'formatCode') ?? '']));
  const formats = [...tags([...tags(styles, 'cellXfs')][0]?.[2] ?? '', 'xf')].map(x => {
    const id = attribute(x[1] ?? '', 'numFmtId') ?? '0', code = custom.get(id);
    if (code !== undefined ? dateFormat(code) : (id >= 14 && id <= 17) || id === '22') return { date: true };
    return { zeros: /^0{2,}$/.test(code ?? '') ? code.length : 0 };
  });
  const from1904 = /date1904="(1|true)"/.test(book), sheets = [];
  for (const sheet of tags(book, 'sheet')) {
    if (/hidden/i.test(attribute(sheet[1], 'state') ?? '')) continue;
    const id = attribute(sheet[1], '\\w+:id');
    const link = [...tags(links, 'Relationship')].find(r => attribute(r[1], 'Id') === id);
    if (!link) continue;
    const target = attribute(link[1], 'Target'), path = target[0] === '/' ? target.slice(1) : 'xl/' + target;
    const rows = [], formulas = new Map();
    let count = 0, worked = false;
    for (const row of tags(await read(path), 'row')) {
      if (++count > most.rows) throw Error(`A sheet in this file has more than ${most.rows.toLocaleString('en-US')} rows.`);
      const at = Number(attribute(row[1] ?? '', 'r')) || rows.length + 1, cells = [];
      for (const c of tags(row[2] ?? '', 'c')) {
        const ref = attribute(c[1] ?? '', 'r'), n = ref ? column(ref) : cells.length;
        if (n >= most.columns) continue;
        const type = attribute(c[1] ?? '', 't'), value = plain([...tags(c[2] ?? '', 'v')][0]?.[2] ?? '');
        const formula = plain([...tags(c[2] ?? '', 'f')][0]?.[2] ?? '');
        if (formula && type !== 'str' && type !== 'b' && type !== 'e') {
          formulas.set(`${at}:${n}`, formula);
          if (Number(value)) worked = true;
        }
        const format = formats[attribute(c[1] ?? '', 's') ?? 0] ?? {};
        let shown = value;
        if (type === 's') shown = strings[value] ?? '';
        else if (type === 'inlineStr') shown = words(c[2] ?? '');
        else if (type === 'b') shown = value === '1' ? 'Yes' : 'No';
        else if (type === 'e') shown = value;
        else if (type !== 'str' && type !== 'd' && value !== '' && Number.isFinite(Number(value))) {
          // 27540.090000000001 is how a computer keeps 27540.09.
          if (format.date) shown = day(Number(value), from1904);
          else {
            const n = Number(Number(value).toPrecision(15));
            shown = Math.abs(n) >= 1e-6 && Math.abs(n) < 1e21 || !n ? String(n) : value;
            if (format.zeros) shown = shown.padStart(format.zeros, '0');
          }
        }
        while (cells.length < n) cells.push('');
        cells[n] = shown.trim();
      }
      if (at <= most.rows) while (rows.length < at - 1) rows.push([]);
      rows.push(cells);
    }
    // Once one formula has a result, Excel has worked them all out and the zeros are real.
    if (formulas.size && !worked) {
      const work = worker(rows.map(r => [...r]), formulas);
      for (const at of formulas.keys()) {
        const [row, c] = at.split(':'), n = work(at);
        if (n === null) throw Error('The amounts in this workbook are not worked out yet, so they would all read 0. Open it in Excel, choose Enable Editing, save it, and add it again.');
        rows[row - 1][c] = String(Number(n.toPrecision(15)));
      }
    }
    if (rows.some(r => r.some(Boolean))) sheets.push({ sheet: attribute(sheet[1], 'name') ?? '', rows });
  }
  if (!sheets.length) throw Error('This workbook is empty.');
  return sheets;
}

// Gives [{name, sheet, rows}], one for each sheet that holds anything.
export async function readFile(name, bytes, inside = false) {
  if (bytes.length > most.file) throw Error(`${name} is larger than 20 MB. Export fewer records at a time.`);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = await unzip(bytes);
    if (files.has('xl/workbook.xml')) return (await workbook(files)).map((s, i, all) => ({ name, sheet: all.length > 1 ? s.sheet : '', rows: s.rows }));
    const wanted = [...files.keys()].filter(path => /\.(xlsx|csv)$/i.test(path) && !/(^|\/)(\.|__MACOSX)/.test(path));
    if (inside || !wanted.length) throw Error(`${name} holds no Excel or CSV files.`);
    if (wanted.length > 60) throw Error(`${name} holds more than 60 files. Add only the ones you need.`);
    const found = [], short = path => path.split('/').at(-1);
    for (const path of wanted) found.push(...await readFile(wanted.filter(p => short(p) === short(path)).length > 1 ? path : short(path), await files.get(path)(), true));
    return found;
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw Error(`${name} is an older Excel file, or has a password. Open it in Excel and save it as .xlsx.`);
  if (bytes[0] === 0x25 && bytes[1] === 0x50) throw Error(`${name} is a PDF. Export it as Excel or CSV instead.`);
  const body = bytes[0] === 0xff && bytes[1] === 0xfe ? new TextDecoder('utf-16le').decode(bytes) : text(bytes);
  if (body.includes('\0')) throw Error(`${name} isn’t a CSV or Excel file.`);
  const rows = csv(body);
  if (!rows.some(r => r.some(Boolean))) throw Error(`${name} is empty.`);
  return [{ name, sheet: '', rows }];
}
