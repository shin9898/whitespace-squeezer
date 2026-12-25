// SPDX-License-Identifier: MIT
// Whitespace Squeezer: reads /input/<id>.in, writes /output/<id>.out.
// One pass over the raw bytes, compacting in place. Only 0x20, 0x09 and 0x0A
// matter; every other byte (UTF-8 continuation bytes are >= 0x80) is copied.
const fs = require('node:fs');

const IN_DIR = '/input';
const OUT_DIR = '/output';

const name = fs.readdirSync(IN_DIR)[0];
const buf = fs.readFileSync(IN_DIR + '/' + name);

// pend: a blank run follows content on this line (emit one space before the
// next non-blank byte). text: the current line already holds a non-blank byte.
// A run at line start is skipped (text = 0); a run before LF or EOF is dropped.
function squeeze(b: Buffer, n: number): number {
  let r = 0;
  let w = 0;
  let pend = 0;
  let text = 0;
  while (r < n) {
    const c = b[r++];
    if (c === 32 || c === 9) {
      pend = text;
    } else if (c === 10) {
      b[w++] = 10;
      pend = 0;
      text = 0;
    } else {
      if (pend !== 0) {
        b[w++] = 32;
        pend = 0;
      }
      b[w++] = c;
      text = 1;
    }
  }
  return w;
}

const len = squeeze(buf, buf.length);
const id = name.endsWith('.in') ? name.slice(0, -3) : name;
fs.writeFileSync(OUT_DIR + '/' + id + '.out', buf.subarray(0, len));
