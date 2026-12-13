// Draws app/assets/images/notification-icon.png: the robot's head as a white shape on a clear
// background, which is all Android's status bar shows. Run: node scripts/make-notification-icon.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 96;
const SAMPLES = 4; // per pixel, each way

// Shapes on Android's 24 x 24 icon grid.
const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;
function box(x, y, left, top, right, bottom, r) {
  const dx = Math.max(left + r - x, 0, x - (right - r));
  const dy = Math.max(top + r - y, 0, y - (bottom - r));
  return x >= left && x <= right && y >= top && y <= bottom && Math.hypot(dx, dy) <= r;
}
const eye = (x, y, cx) => {
  const d = Math.hypot(x - cx, y - 14);
  return y <= 14 && d >= 0.9 && d <= 2.2;
};

function white(x, y) {
  const antenna = circle(x, y, 12, 3, 2) || box(x, y, 11.2, 4, 12.8, 7, 0);
  const ears = box(x, y, 1, 11, 3, 17, 1) || box(x, y, 21, 11, 23, 17, 1);
  const head = box(x, y, 4, 6.5, 20, 22, 6);
  const visor = box(x, y, 6, 9.5, 18, 19, 3.5);
  const eyes = eye(x, y, 9.2) || eye(x, y, 14.8);
  const mouth = y >= 15.5 && circle(x, y, 12, 15.5, 1.8);
  return antenna || ears || (head && !visor) || eyes || mouth;
}

const rows = [];
for (let py = 0; py < SIZE; py++) {
  const row = Buffer.alloc(1 + SIZE * 4, 255);
  row[0] = 0; // PNG filter: none
  for (let px = 0; px < SIZE; px++) {
    let hits = 0;
    for (let sy = 0; sy < SAMPLES; sy++) {
      for (let sx = 0; sx < SAMPLES; sx++) {
        const x = ((px + (sx + 0.5) / SAMPLES) * 24) / SIZE;
        const y = ((py + (sy + 0.5) / SAMPLES) * 24) / SIZE;
        if (white(x, y)) hits++;
      }
    }
    row[1 + px * 4 + 3] = Math.round((hits * 255) / SAMPLES ** 2);
  }
  rows.push(row);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA

writeFileSync(
  new URL('../app/assets/images/notification-icon.png', import.meta.url),
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);
