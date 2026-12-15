import { readdirSync, readFileSync, openSync, writeSync, closeSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = readdirSync(inDir);
let inName = names[0];
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith('.in')) { inName = names[i]; break; }
}
const stem = inName.endsWith('.in') ? inName.slice(0, -3) : inName;
const rows = JSON.parse(readFileSync(inDir + '/' + inName, 'utf8'));

// Escape one CSV field: quote only for comma, quote, LF or CR; double quotes.
// Short fields scan by hand; long ones use native indexOf searches.
function esc(s) {
  const n = s.length;
  if (n > 16) {
    if (s.indexOf(',') < 0 && s.indexOf('"') < 0 &&
        s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  let quote = false;
  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i);
    if (c === 44 || c === 10 || c === 13) {
      return '"' + (s.indexOf('"') < 0 ? s : s.replaceAll('"', '""')) + '"';
    }
    if (c === 34) quote = true;
  }
  return quote ? '"' + s.replaceAll('"', '""') + '"' : s;
}

// An array's JSON text holds no literal LF/CR, so only comma/quote matter.
function escArray(s) {
  if (s.indexOf(',') < 0 && s.indexOf('"') < 0) return s;
  return '"' + s.replaceAll('"', '""') + '"';
}

const seen = Object.create(null); // column name -> first-seen index
const cols = [];
const sparseRows = new Array(rows.length);

function walk(obj, prefix, sparse) {
  for (const key in obj) {
    const v = obj[key];
    const name = prefix === '' ? key : prefix + '.' + key;
    const t = typeof v;
    if (t === 'object') {
      if (v === null) {
        let idx = seen[name];
        if (idx === undefined) { idx = cols.length; seen[name] = idx; cols.push(name); }
        sparse.push(idx, '');
      } else if (Array.isArray(v)) {
        let idx = seen[name];
        if (idx === undefined) { idx = cols.length; seen[name] = idx; cols.push(name); }
        sparse.push(idx, escArray(JSON.stringify(v)));
      } else {
        walk(v, name, sparse);
      }
    } else if (t === 'string') {
      let idx = seen[name];
      if (idx === undefined) { idx = cols.length; seen[name] = idx; cols.push(name); }
      sparse.push(idx, esc(v));
    } else {
      // number or boolean: String() matches JSON.stringify here
      let idx = seen[name];
      if (idx === undefined) { idx = cols.length; seen[name] = idx; cols.push(name); }
      sparse.push(idx, String(v));
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  const sparse = [];
  walk(rows[r], '', sparse);
  sparseRows[r] = sparse;
}

// Sorted header order (JS default sort = UTF-16 code units) and the
// remap from first-seen index to sorted position.
const order = cols.slice().sort();
const remap = new Array(cols.length);
for (let i = 0; i < order.length; i++) remap[seen[order[i]]] = i;

const fd = openSync(outDir + '/' + stem + '.out', 'w');
// Accumulate lines into one rope string, flushing in ~256 KB pieces so
// the output is written in chunks without joining arrays of lines.
let buf = '';
function emit(line) {
  buf += line + '\n';
  if (buf.length >= 262144) {
    writeSync(fd, buf);
    buf = '';
  }
}

const headerCells = new Array(order.length);
for (let i = 0; i < order.length; i++) headerCells[i] = esc(order[i]);
emit(headerCells.join(','));

const ncols = cols.length;
const cells = new Array(ncols);
let posBuf = new Int32Array(1024);
for (let r = 0; r < sparseRows.length; r++) {
  const sparse = sparseRows[r];
  const k = sparse.length / 2;
  if (k > posBuf.length) posBuf = new Int32Array(k * 2);
  for (let j = 0; j < k; j++) {
    const pos = remap[sparse[j * 2]];
    posBuf[j] = pos;
    cells[pos] = sparse[j * 2 + 1];
  }
  let line;
  if (k * 3 < ncols) {
    // Sparse row: sort touched positions natively and fill the gaps
    // with comma runs instead of joining a mostly-empty cell array.
    const sorted = posBuf.subarray(0, k).sort();
    line = '';
    let prev = -1;
    for (let j = 0; j < k; j++) {
      const i = sorted[j];
      line += ','.repeat(prev < 0 ? i : i - prev) + cells[i];
      prev = i;
    }
    line += ','.repeat(prev < 0 ? Math.max(ncols - 1, 0) : ncols - 1 - prev);
  } else {
    line = cells.join(',');
  }
  emit(line);
  for (let j = 0; j < k; j++) cells[posBuf[j]] = undefined;
}
if (buf) writeSync(fd, buf);
closeSync(fd);
