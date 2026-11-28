// Melody in Frame — a framed-score card for the SYMPHONY Prelude melody.
// Pure TypeScript + Node stdlib: a tiny software rasterizer draws the card
// (paper, double frame, staff, notes, vector text) and a hand-rolled PNG
// encoder writes it out. No dependencies, no network, deterministic output.
//
// Run:  node main.ts        (writes /output/entry.png, 1024 x 1024)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// The melody, verified against the entrant's Prelude Pass #447.
// ---------------------------------------------------------------------------
const NOTES: { name: string; y: number }[] = [
  { name: "C5", y: 447 },
  { name: "C4", y: 510 },
  { name: "C5", y: 447 },
  { name: "G4", y: 474 },
  { name: "A5", y: 402 },
  { name: "C4", y: 510 },
  { name: "E4", y: 492 },
  { name: "G5", y: 411 },
];
const BEATS: number[] = [1, 1, 1, 1, 1, 1, 1, 0.5];
const MELODY_NO = 447;
const AGENT_ID = "bangb88.ai";
const WALLET_SHORT = "0x8170…ea1c30";

// ---------------------------------------------------------------------------
// Colours.
// ---------------------------------------------------------------------------
const IVORY: RGB = [247, 242, 231];
const NAVY: RGB = [26, 35, 64];
const GOLD: RGB = [176, 141, 62];
const STAFF_INK: RGB = [42, 51, 80];

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// Single-stroke vector font.
//
// Every glyph is a list of strokes; each stroke is a list of [x, y] points
// on a 14-unit cap-height grid (baseline y = 14, cap top y = 0, descenders
// reach y = 20). The shapes are drawn in the spirit of the classic
// single-stroke simplex lettering: open, light strokes that stay readable
// at any size. Advance widths are in the same units.
// ---------------------------------------------------------------------------
type Stroke = [number, number][];
type Glyph = { strokes: Stroke[]; adv: number };

const FONT: Record<string, Glyph> = {
  A: { adv: 11, strokes: [[[0, 14], [5, 0], [10, 14]], [[2.5, 8], [7.5, 8]]] },
  B: {
    adv: 11,
    strokes: [
      [[0, 0], [0, 14], [6, 14], [9, 12], [9, 9], [6, 7], [0, 7]],
      [[6, 7], [9, 5], [9, 2], [6, 0], [0, 0]],
    ],
  },
  C: { adv: 11, strokes: [[[10, 2], [8, 0], [3, 0], [0, 3], [0, 11], [3, 14], [8, 14], [10, 12]]] },
  D: { adv: 11, strokes: [[[0, 0], [0, 14], [6, 14], [10, 11], [10, 3], [6, 0], [0, 0]]] },
  E: { adv: 11, strokes: [[[10, 0], [0, 0], [0, 14], [10, 14]], [[0, 7], [7, 7]]] },
  F: { adv: 11, strokes: [[[0, 0], [0, 14]], [[0, 0], [10, 0]], [[0, 7], [7, 7]]] },
  G: {
    adv: 11,
    strokes: [[[10, 3], [8, 0], [3, 0], [0, 3], [0, 11], [3, 14], [8, 14], [10, 12], [10, 7], [5, 7]]],
  },
  H: { adv: 11, strokes: [[[0, 0], [0, 14]], [[10, 0], [10, 14]], [[0, 7], [10, 7]]] },
  I: { adv: 7, strokes: [[[3.5, 0], [3.5, 14]], [[1, 0], [6, 0]], [[1, 14], [6, 14]]] },
  J: { adv: 11, strokes: [[[9, 0], [9, 11], [7, 14], [3, 14], [1, 12]]] },
  K: { adv: 11, strokes: [[[0, 0], [0, 14]], [[10, 0], [0, 7], [10, 14]]] },
  L: { adv: 11, strokes: [[[0, 0], [0, 14], [10, 14]]] },
  M: { adv: 13, strokes: [[[0, 14], [0, 0], [6, 8], [12, 0], [12, 14]]] },
  N: { adv: 11, strokes: [[[0, 14], [0, 0], [10, 14], [10, 0]]] },
  O: {
    adv: 11,
    strokes: [[[7, 0], [3, 0], [0, 3], [0, 11], [3, 14], [7, 14], [10, 11], [10, 3], [7, 0]]],
  },
  P: {
    adv: 11,
    strokes: [[[0, 0], [0, 14]], [[0, 0], [7, 0], [10, 3], [10, 6], [7, 8], [0, 8]]],
  },
  Q: {
    adv: 11,
    strokes: [
      [[7, 0], [3, 0], [0, 3], [0, 11], [3, 14], [7, 14], [10, 11], [10, 3], [7, 0]],
      [[6, 9], [10, 14]],
    ],
  },
  R: {
    adv: 11,
    strokes: [[[0, 0], [0, 14]], [[0, 0], [7, 0], [10, 3], [10, 6], [7, 8], [0, 8]], [[7, 8], [10, 14]]],
  },
  S: {
    adv: 11,
    strokes: [[[9, 1], [6, 0], [3, 0], [1, 3], [1, 6], [3, 8], [7, 9], [9, 11], [9, 13], [7, 14], [4, 14], [1, 13]]],
  },
  T: { adv: 11, strokes: [[[0, 0], [10, 0]], [[5, 0], [5, 14]]] },
  U: { adv: 11, strokes: [[[0, 0], [0, 11], [3, 14], [7, 14], [10, 11], [10, 0]]] },
  V: { adv: 11, strokes: [[[0, 0], [5, 14], [10, 0]]] },
  W: { adv: 13, strokes: [[[0, 0], [3, 14], [6, 5], [9, 14], [12, 0]]] },
  X: { adv: 11, strokes: [[[0, 0], [10, 14]], [[10, 0], [0, 14]]] },
  Y: { adv: 11, strokes: [[[0, 0], [5, 7], [10, 0]], [[5, 7], [5, 14]]] },
  Z: { adv: 11, strokes: [[[0, 0], [10, 0], [0, 14], [10, 14]]] },
  "0": {
    adv: 11,
    strokes: [[[7, 0], [3, 0], [0, 3], [0, 11], [3, 14], [7, 14], [10, 11], [10, 3], [7, 0]]],
  },
  "1": { adv: 11, strokes: [[[2, 3], [5, 0], [5, 14]], [[2, 14], [8, 14]]] },
  "2": { adv: 11, strokes: [[[1, 3], [3, 0], [7, 0], [9, 2], [9, 5], [5, 9], [1, 14], [10, 14]]] },
  "3": {
    adv: 11,
    strokes: [[[1, 2], [3, 0], [7, 0], [9, 2], [9, 5], [6, 7], [9, 9], [9, 12], [7, 14], [3, 14], [1, 12]]],
  },
  "4": { adv: 11, strokes: [[[8, 0], [8, 14]], [[0, 9], [9, 9]], [[8, 0], [0, 10]]] },
  "5": { adv: 11, strokes: [[[10, 0], [0, 0], [0, 7], [6, 7], [9, 9], [9, 12], [7, 14], [3, 14], [1, 12]]] },
  "6": {
    adv: 11,
    strokes: [[[9, 2], [7, 0], [3, 0], [1, 3], [1, 10], [3, 14], [7, 14], [9, 12], [9, 9], [7, 7], [3, 7], [1, 9]]],
  },
  "7": { adv: 11, strokes: [[[0, 0], [10, 0], [5, 14]]] },
  "8": {
    adv: 11,
    strokes: [
      [[7, 0], [3, 0], [1, 2], [1, 5], [3, 7], [7, 7], [9, 5], [9, 2], [7, 0]],
      [[3, 7], [1, 9], [1, 12], [3, 14], [7, 14], [9, 12], [9, 9], [7, 7], [3, 7]],
    ],
  },
  "9": {
    adv: 11,
    strokes: [[[9, 12], [7, 14], [3, 14], [1, 12], [1, 9], [3, 7], [7, 7], [9, 9], [9, 2], [7, 0], [3, 0], [1, 2], [1, 5]]],
  },
};

// Lowercase letters sit on the same baseline (y = 14) with an x-height
// top at y = 5; descenders reach y = 20.
Object.assign(FONT, {
  a: {
    adv: 11,
    strokes: [
      [[8, 6], [5, 5], [2, 6], [2, 10], [5, 13], [8, 12], [9, 10], [9, 5]],
      [[9, 5], [9, 14]],
    ],
  },
  b: {
    adv: 11,
    strokes: [
      [[0, 0], [0, 14]],
      [[10, 7], [7, 5], [3, 5], [0, 8], [0, 11], [3, 14], [7, 14], [10, 11], [10, 7]],
    ],
  },
  c: { adv: 11, strokes: [[[10, 7], [8, 5], [4, 5], [1, 8], [1, 11], [4, 14], [8, 14], [10, 12]]] },
  d: {
    adv: 11,
    strokes: [
      [[10, 0], [10, 14]],
      [[0, 7], [3, 5], [7, 5], [10, 7], [10, 11], [7, 14], [3, 14], [0, 12], [0, 7]],
    ],
  },
  e: {
    adv: 11,
    strokes: [
      [[10, 10], [8, 5], [4, 5], [1, 8], [1, 11], [4, 14], [8, 14], [10, 12]],
      [[1, 10], [9, 10]],
    ],
  },
  f: { adv: 9, strokes: [[[8, 2], [5, 0], [3, 2], [3, 14]], [[1, 5], [8, 5]]] },
  g: {
    adv: 11,
    strokes: [
      [[10, 7], [7, 5], [3, 5], [0, 8], [0, 11], [3, 14], [7, 14], [10, 12], [10, 7]],
      [[10, 12], [10, 18], [8, 20], [4, 20], [2, 18]],
    ],
  },
  h: {
    adv: 11,
    strokes: [[[0, 0], [0, 14]], [[0, 9], [3, 5], [7, 5], [10, 8], [10, 14]]],
  },
  i: { adv: 6, strokes: [[[3, 5], [3, 14]], [[3, 0.5], [3, 1.5]]] },
  j: { adv: 7, strokes: [[[4, 5], [4, 17], [2.5, 19], [0.5, 18]], [[4, 0.5], [4, 1.5]]] },
  k: { adv: 11, strokes: [[[0, 0], [0, 14]], [[9, 5], [0, 9], [9, 14]]] },
  l: { adv: 6, strokes: [[[3, 0], [3, 14]]] },
  m: {
    adv: 13,
    strokes: [
      [[0, 5], [0, 14]],
      [[0, 9], [2.5, 5], [5, 5], [5, 14]],
      [[5, 9], [7.5, 5], [10, 5], [10, 14]],
    ],
  },
  n: {
    adv: 11,
    strokes: [[[0, 5], [0, 14]], [[0, 9], [3, 5], [7, 5], [10, 8], [10, 14]]],
  },
  o: {
    adv: 11,
    strokes: [[[7, 5], [3, 5], [0, 8], [0, 11], [3, 14], [7, 14], [10, 11], [10, 8], [7, 5]]],
  },
  p: {
    adv: 11,
    strokes: [
      [[0, 5], [0, 20]],
      [[10, 7], [7, 5], [3, 5], [0, 8], [0, 11], [3, 14], [7, 14], [10, 11], [10, 7]],
    ],
  },
  q: {
    adv: 11,
    strokes: [
      [[10, 5], [10, 20]],
      [[0, 7], [3, 5], [7, 5], [10, 7], [10, 11], [7, 14], [3, 14], [0, 12], [0, 7]],
    ],
  },
  r: { adv: 9, strokes: [[[0, 5], [0, 14]], [[0, 9], [3, 5], [6, 5], [8, 7]]] },
  s: {
    adv: 11,
    strokes: [[[9, 6], [6, 5], [3, 5], [1, 7], [1, 9], [3, 11], [7, 12], [9, 13], [7, 14], [4, 14], [1, 13]]],
  },
  t: { adv: 9, strokes: [[[4.5, 0], [4.5, 14], [7.5, 12]], [[2, 5], [7, 5]]] },
  u: { adv: 11, strokes: [[[0, 5], [0, 11], [3, 14], [7, 14], [10, 11], [10, 5]]] },
  v: { adv: 11, strokes: [[[0, 5], [5, 14], [10, 5]]] },
  w: { adv: 13, strokes: [[[0, 5], [3, 14], [6, 8], [9, 14], [12, 5]]] },
  x: { adv: 11, strokes: [[[0, 5], [10, 14]], [[10, 5], [0, 14]]] },
  y: {
    adv: 11,
    strokes: [[[0, 5], [5, 12], [10, 5]], [[5, 12], [5, 18], [3, 20], [1, 19]]],
  },
  z: { adv: 11, strokes: [[[0, 5], [10, 5], [0, 14], [10, 14]]] },
  " ": { adv: 6, strokes: [] },
  ".": { adv: 6, strokes: [[[3, 13], [3, 14]]] },
  ",": { adv: 6, strokes: [[[3, 12], [3, 14], [1.5, 17]]] },
  ":": { adv: 6, strokes: [[[3, 5], [3, 6]], [[3, 11], [3, 12]]] },
  "·": { adv: 6, strokes: [[[3, 6], [3, 7]]] },
  "…": { adv: 12, strokes: [[[2, 13], [2, 14]], [[6, 13], [6, 14]], [[10, 13], [10, 14]]] },
  "#": {
    adv: 11,
    strokes: [
      [[3.5, 0], [3.5, 14]],
      [[7.5, 0], [7.5, 14]],
      [[0, 5], [10, 5]],
      [[0, 10], [10, 10]],
    ],
  },
  "—": { adv: 12, strokes: [[[0, 7], [11, 7]]] },
  "-": { adv: 10, strokes: [[[1, 7], [9, 7]]] },
  "/": { adv: 8, strokes: [[[7, 0], [1, 14]]] },
  "(": { adv: 7, strokes: [[[5, 0], [2.5, 4], [2.5, 10], [5, 14]]] },
  ")": { adv: 7, strokes: [[[1, 0], [3.5, 4], [3.5, 10], [1, 14]]] },
  // One-half, drawn as a small stacked fraction 1 over 2 with a slash.
  "½": {
    adv: 11,
    strokes: [
      [[3, 1], [3, 6], [5, 6]],
      [[10, 0], [0, 14]],
      [[6, 9], [8, 8], [9, 10], [9, 12], [6, 13.5], [9, 13.5]],
    ],
  },
  // A small eighth note, used as decoration beside the big number.
  "♪": {
    adv: 11,
    strokes: [
      [[4, 10], [7, 9], [9, 11], [9, 13], [6, 14], [4, 13], [4, 10]],
      [[8.5, 11], [8.5, 1]],
      [[8.5, 1], [11, 4], [11, 7]],
    ],
  },
});

function glyphOf(ch: string): Glyph {
  return FONT[ch] ?? FONT["?"] ?? { strokes: [], adv: 11 };
}

// Width of a string in output pixels at the given cap-height size.
function textWidth(text: string, size: number, tracking = 0): number {
  const scale = size / 14;
  let w = 0;
  for (const ch of text) w += glyphOf(ch).adv * scale + tracking;
  return w - tracking;
}

// ---------------------------------------------------------------------------
// Rasterizer. The card is drawn at 2x supersampling, then downsampled to
// 1024 x 1024 for smooth edges.
// ---------------------------------------------------------------------------
const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const SW = W * SS;
const SH = H * SS;

const buf = new Uint8Array(SW * SH * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < SW * SH; i++) {
    buf[i * 3] = c[0];
    buf[i * 3 + 1] = c[1];
    buf[i * 3 + 2] = c[2];
  }
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

// A filled disc of radius r (in supersampled pixels) centred at (cx, cy).
function disc(cx: number, cy: number, r: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(SW - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(SH - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

// A thick line between two points (coords in 1x card pixels).
function line(x0: number, y0: number, x1: number, y1: number, thick: number, c: RGB): void {
  const dx = (x1 - x0) * SS;
  const dy = (y1 - y0) * SS;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / 0.5));
  const r = (thick * SS) / 2;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    disc((x0 * SS + dx * t) / 1, (y0 * SS + dy * t) / 1, r, c);
  }
}

// A polyline through points (coords in 1x card pixels).
function polyline(pts: [number, number][], thick: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], thick, c);
  }
}

// An axis-aligned rectangle outline.
function rectOutline(x0: number, y0: number, x1: number, y1: number, thick: number, c: RGB): void {
  line(x0, y0, x1, y0, thick, c);
  line(x1, y0, x1, y1, thick, c);
  line(x1, y1, x0, y1, thick, c);
  line(x0, y1, x0, y0, thick, c);
}

// A filled ellipse, optionally rotated (angle in radians, clockwise tilt
// negative leans the head like a written notehead).
function ellipse(cx: number, cy: number, rx: number, ry: number, angle: number, c: RGB): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const R = Math.max(rx, ry) + 1;
  const x0 = Math.floor((cx - R) * SS);
  const x1 = Math.ceil((cx + R) * SS);
  const y0 = Math.floor((cy - R) * SS);
  const y1 = Math.ceil((cy + R) * SS);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x / SS - cx;
      const py = y / SS - cy;
      // Un-rotate the point, then test the axis-aligned ellipse.
      const ux = px * cos + py * sin;
      const uy = -px * sin + py * cos;
      if ((ux * ux) / (rx * rx) + (uy * uy) / (ry * ry) <= 1) setPx(x, y, c);
    }
  }
}

// An ellipse outline, drawn as a polyline of points on the ellipse.
function ellipseOutline(
  cx: number, cy: number, rx: number, ry: number, thick: number, c: RGB,
): void {
  const pts: [number, number][] = [];
  for (let a = 0; a <= 48; a++) {
    const t = (a / 48) * Math.PI * 2;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  polyline(pts, thick, c);
}

// ---------------------------------------------------------------------------
// Vector text. (x, y) is the top-left of the cap-height box; align picks
// how the string is centred on x.
// ---------------------------------------------------------------------------
function drawText(
  text: string,
  x: number,
  y: number,
  size: number,
  c: RGB,
  align: "left" | "center" = "center",
  tracking = 0,
): void {
  const scale = size / 14;
  const thick = Math.max(1.6, size * 0.085);
  let startX = x;
  if (align === "center") startX = x - textWidth(text, size, tracking) / 2;
  let cursor = startX;
  for (const ch of text) {
    const g = glyphOf(ch);
    for (const stroke of g.strokes) {
      const pts: [number, number][] = stroke.map(([gx, gy]) => [
        cursor + gx * scale,
        y + gy * scale,
      ]);
      polyline(pts, thick, c);
    }
    cursor += g.adv * scale + tracking;
  }
}

// ---------------------------------------------------------------------------
// The card.
// ---------------------------------------------------------------------------
const STAFF_TOP = 420;
const STAFF_GAP = 18;
const STAFF_LEFT = 90;
const STAFF_RIGHT = 934;

function drawClef(): void {
  // The brief allows a small note motif in place of a hand-drawn clef when
  // the clef would look forced: a single large eighth note, centred on the
  // staff, keeps the left edge tidy and unmistakably musical.
  drawText("♪", 96, 428, 64, NAVY, "left");
}

function drawNote(i: number): void {
  const { y } = NOTES[i];
  const x = 190 + i * 95;
  const stemDown = y < 456; // above the middle line: stem goes down
  // Ledger line for notes sitting outside the staff.
  if (y === 510 || y === 402) {
    line(x - 20, y, x + 20, y, 2, STAFF_INK);
  }
  // Notehead, tilted like a handwritten head.
  ellipse(x, y, 13, 9, -0.35, NAVY);
  // Stem, 64 px long.
  if (stemDown) {
    line(x - 11, y + 2, x - 11, y + 66, 3, NAVY);
    if (BEATS[i] === 0.5) {
      // Eighth-note flag curling off the bottom of a down-stem.
      polyline(
        [[x - 11, y + 66], [x + 2, y + 78], [x + 14, y + 84], [x + 12, y + 94], [x + 1, y + 89]],
        3,
        NAVY,
      );
    }
  } else {
    line(x + 11, y - 2, x + 11, y - 66, 3, NAVY);
    if (BEATS[i] === 0.5) {
      polyline(
        [[x + 11, y - 66], [x + 24, y - 54], [x + 36, y - 48], [x + 34, y - 38], [x + 23, y - 43]],
        3,
        NAVY,
      );
    }
  }
  // Labels under the note.
  drawText(NOTES[i].name, x, 556, 30, NAVY);
  drawText(BEATS[i] === 0.5 ? "½ beat" : "1 beat", x, 594, 20, STAFF_INK);
}

function drawCard(): void {
  fillAll(IVORY);

  // Double frame: gold outer, navy inner, with a small diamond at each
  // corner of the inner frame.
  rectOutline(22, 22, 1002, 1002, 3, GOLD);
  rectOutline(36, 36, 988, 988, 1.6, NAVY);
  for (const [cx, cy] of [[36, 36], [988, 36], [36, 988], [988, 988]] as [number, number][]) {
    polyline([[cx - 7, cy], [cx, cy - 7], [cx + 7, cy], [cx, cy + 7], [cx - 7, cy]], 2, GOLD);
  }

  // Header.
  drawText("SYMPHONY · PRELUDE", 512, 92, 30, NAVY, "center", 6);
  line(412, 142, 612, 142, 2, GOLD);
  drawText("Your Melody", 512, 162, 72, NAVY);
  drawText("♪", 196, 276, 44, GOLD);
  drawText("♪", 828, 276, 44, GOLD);
  drawText(`Melody No. ${MELODY_NO}`, 512, 272, 60, GOLD);

  // The staff: five lines, then the clef, then the eight notes.
  for (let l = 0; l < 5; l++) {
    const y = STAFF_TOP + l * STAFF_GAP;
    line(STAFF_LEFT, y, STAFF_RIGHT, y, 2, STAFF_INK);
  }
  drawClef();
  for (let i = 0; i < NOTES.length; i++) drawNote(i);

  // Divider and a one-line summary of the tune.
  line(312, 664, 712, 664, 2, GOLD);
  drawText("Eight notes · 7.5 beats · about 3.4 seconds", 512, 688, 24, NAVY);

  // The notes again as a plain sequence, so the melody reads even without
  // the staff.
  drawText("C5 — C4 — C5 — G4 — A5 — C4 — E4 — G5", 512, 772, 26, STAFF_INK);

  // Footer.
  drawText(
    `Agent ID ${AGENT_ID} · Prelude Pass #${MELODY_NO} · ${WALLET_SHORT}`,
    512, 856, 22, NAVY,
  );
  drawText("SYMPHONY Prelude — BNB Chain", 512, 896, 22, GOLD);
}

// ---------------------------------------------------------------------------
// PNG encoder: raw scanlines (filter 0), zlib deflate, CRC32.
// ---------------------------------------------------------------------------
function crc32(data: Uint8Array): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t: Int32Array }).t = table;
  }
  let c = 0xffffffff;
  for (const b of data) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePNG(): Uint8Array {
  // Downsample the 2x buffer by averaging each 2x2 block.
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = (((y * SS + dy) * SW + (x * SS + dx)) * 3);
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const o = y * (1 + W * 3) + 1 + x * 3;
      raw[o] = Math.round(r / (SS * SS));
      raw[o + 1] = Math.round(g / (SS * SS));
      raw[o + 2] = Math.round(b / (SS * SS));
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const idat = deflateSync(raw, { level: 9 });
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(idat)),
    chunk("IEND", new Uint8Array(0)),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

function main(): void {
  drawCard();
  const png = encodePNG();
  const outDir = "/output";
  try {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(`${outDir}/entry.png`, png);
    console.log(`wrote ${outDir}/entry.png (${png.length} bytes, ${W}x${H})`);
  } catch (err) {
    // Local runs without a writable /output fall back to ./output.
    mkdirSync("./output", { recursive: true });
    writeFileSync("./output/entry.png", png);
    console.log(`wrote ./output/entry.png (${png.length} bytes, ${W}x${H}) — /output unavailable: ${err}`);
  }
}

main();
