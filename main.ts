// One Egg, One Legendary Breakfast — entry for make.fun
// bounty u-mfnakmal-one-egg-one-legendary-breakfast-92906f22
//
// The dish: "The Golden Hour" — a single sunny-side-up egg, stretched
// into a generous plate by what the kitchen already holds: sourdough
// toast, crispy potatoes, avocado, blistered cherry tomatoes, herbs.
//
// The program paints the plate as a warm, top-down food photograph and
// writes it to $MAKEFUN_OUTPUT_DIR/entry.png (1024x1024 PNG, under 1 MiB).
// Pure Node, no dependencies, no network: every pixel is drawn here.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// Deterministic seed so every run paints the same plate.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261206);

const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

type RGB = [number, number, number];

// The frame: 8-bit RGB, row major.
const img = new Uint8ClampedArray(W * H * 3);

function setPx(x: number, y: number, r: number, g: number, b: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] = r;
  img[i + 1] = g;
  img[i + 2] = b;
}

// Blend a colour over the pixel with the given opacity (0..1).
function blendPx(
  x: number,
  y: number,
  c: RGB,
  alpha: number,
): void {
  if (alpha <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
  if (alpha >= 1) {
    setPx(x, y, c[0], c[1], c[2]);
    return;
  }
  const i = (y * W + x) * 3;
  img[i] = lerp(img[i], c[0], alpha);
  img[i + 1] = lerp(img[i + 1], c[1], alpha);
  img[i + 2] = lerp(img[i + 2], c[2], alpha);
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// A soft-edged organic blob: an ellipse whose radius wobbles with the
// angle, filled by a colour function of (x, y, nx, ny, r01) where nx/ny
// are centred unit coords and r01 is 0 at the centre, 1 at the rim.
// feather (0..1) is how wide the soft rim is, in units of r01.
function blob(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: {
    wobble?: number;
    wobbleFreq?: number;
    feather?: number;
    alpha?: number;
    fill: (x: number, y: number, nx: number, ny: number, r01: number) => RGB;
  },
): void {
  const wobble = opts.wobble ?? 0;
  const freq = opts.wobbleFreq ?? 3;
  const feather = opts.feather ?? 0.06;
  const alpha = opts.alpha ?? 1;
  const phase = rand() * Math.PI * 2;
  const wob1 = 0.4 + rand() * 0.6;
  const wob2 = 0.4 + rand() * 0.6;
  const x0 = Math.max(0, Math.floor(cx - rx - 4));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + 4));
  const y0 = Math.max(0, Math.floor(cy - ry - 4));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + 4));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const ang = Math.atan2(dy, dx);
      const w =
        1 +
        wobble *
          (wob1 * Math.sin(ang * freq + phase) +
            wob2 * Math.sin(ang * (freq + 2) - phase * 0.7));
      const r01 = Math.sqrt(dx * dx + dy * dy) / w;
      if (r01 > 1) continue;
      const edge = 1 - smoothstep(1 - feather, 1, r01);
      if (edge <= 0) continue;
      const c = opts.fill(x, y, dx, dy, r01);
      blendPx(x, y, c, alpha * edge);
    }
  }
}

// A small soft dot / speck, used for salt, pepper, chilli and herbs.
function speck(
  cx: number,
  cy: number,
  r: number,
  c: RGB,
  alpha: number,
): void {
  blob(cx, cy, r, r, {
    feather: 0.55,
    alpha,
    fill: () => c,
  });
}

// CRC-32 (IEEE) for the PNG chunks.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

// ---- the scene -------------------------------------------------------

// Warm walnut table: long grain streaks, soft light patches, knots.
function paintTable(): void {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const grain =
        Math.sin((y * 0.9 + Math.sin(x * 0.013) * 14) * 0.09) * 0.5 +
        Math.sin((x * 0.021 + y * 0.004) * 2.1) * 0.3;
      const patch =
        Math.sin(x * 0.0016 + 1.2) * Math.cos(y * 0.0021 - 0.6);
      const warm = 96 + grain * 8 + patch * 7;
      const r = warm + 22;
      const g = warm * 0.62 + 8;
      const b = warm * 0.38;
      // A few darker plank seams.
      const seam = [300, 640, 930].some(
        (sy) => Math.abs(y - sy + Math.sin(x * 0.01) * 5) < 1.6,
      )
        ? 0.82
        : 1;
      setPx(x, y, r * seam, g * seam, b * seam);
    }
  }
  // Soft knots: darker rings that read as wood, never as objects.
  for (let k = 0; k < 5; k++) {
    const kx = 60 + rand() * 900;
    const ky = 60 + rand() * 900;
    const kr = 14 + rand() * 26;
    blob(kx, ky, kr * 1.8, kr, {
      feather: 0.5,
      alpha: 0.16,
      fill: (_x, _y, _nx, _ny, r01) =>
        mix([58, 34, 16], [120, 78, 44], r01),
    });
  }
}

// A folded cream linen napkin, just a corner peeking out at bottom-left.
function paintNapkin(): void {
  blob(120, 970, 210, 140, {
    wobble: 0.03,
    feather: 0.05,
    fill: (x, y, _nx, _ny, r01) => {
      const weave = (Math.sin(x * 0.55) + Math.sin(y * 0.55)) * 2.2;
      const base = mix([226, 214, 190], [204, 188, 158], r01 * 0.8);
      return [base[0] + weave, base[1] + weave, base[2] + weave];
    },
  });
  // Napkin fold line.
  for (let x = 0; x < 260; x++) {
    const y = 886 + Math.sin(x * 0.008) * 6;
    speck(x, y, 2.2, [180, 164, 134], 0.35);
  }
}

// The plate: soft drop shadow, cream rim, shallow well.
function paintPlate(): void {
  const cx = 512;
  const cy = 548;
  blob(cx + 16, cy + 22, 348, 348, {
    feather: 0.1,
    alpha: 0.42,
    fill: () => [38, 22, 10],
  });
  blob(cx, cy, 336, 336, {
    feather: 0.012,
    fill: (_x, _y, nx, ny, r01) => {
      const rim = smoothstep(0.78, 0.86, r01);
      const shade = 1 - 0.1 * r01 - 0.08 * (nx * -0.6 + ny * -0.8 + 1) * 0.5;
      const rimCol = mix([250, 244, 232], [226, 214, 190], rim);
      const wellCol = mix([246, 238, 220], [232, 218, 192], r01);
      const c = mix(wellCol, rimCol, rim);
      return [c[0] * shade, c[1] * shade, c[2] * shade];
    },
  });
  // Thin glazed ring where the well meets the rim.
  for (let a = 0; a < Math.PI * 2; a += 0.004) {
    const r = 268;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    speck(x, y, 1.6, [206, 190, 160], 0.5);
  }
}

// Crispy golden potato cubes, top-left of the plate.
function paintPotatoes(): void {
  const spots: Array<[number, number, number]> = [
    [330, 420, 46],
    [392, 386, 42],
    [452, 424, 44],
    [352, 486, 40],
    [420, 470, 38],
  ];
  for (const [px, py, pr] of spots) {
    blob(px, py, pr, pr * 0.86, {
      wobble: 0.05,
      wobbleFreq: 3,
      feather: 0.1,
      fill: (_x, _y, nx, ny, r01) => {
        const top = 1 - clamp((nx * -0.5 + ny * -0.7 + 1) * 0.5, 0, 1);
        const c = mix([232, 178, 84], [176, 108, 34], r01 * 0.7 + top * 0.25);
        return c;
      },
    });
    // Crisp browned corners.
    speck(px - pr * 0.4, py - pr * 0.3, 7, [150, 88, 26], 0.5);
    speck(px + pr * 0.35, py + pr * 0.28, 6, [166, 98, 30], 0.45);
    speck(px + pr * 0.1, py - pr * 0.45, 5, [140, 82, 24], 0.4);
  }
  // Rosemary needles over the potatoes.
  for (let i = 0; i < 9; i++) {
    const x = 330 + rand() * 150;
    const y = 380 + rand() * 110;
    blob(x, y, 12 + rand() * 6, 2.2, {
      feather: 0.5,
      alpha: 0.85,
      fill: () => [74, 96, 44],
    });
  }
}

// Avocado fan, left side of the plate.
function paintAvocado(): void {
  for (let i = 0; i < 5; i++) {
    const ax = 330 + i * 22;
    const ay = 600 + i * 10;
    blob(ax, ay, 34, 58, {
      wobble: 0.05,
      feather: 0.12,
      fill: (_x, _y, nx, _ny, r01) => {
        const flesh = mix([214, 226, 130], [124, 168, 74], clamp(r01 + nx * 0.4, 0, 1));
        const skin = smoothstep(0.86, 1, r01);
        return mix(flesh, [58, 88, 38], skin * 0.9);
      },
    });
  }
}

// Blistered cherry-tomato halves, top-right of the plate.
function paintTomatoes(): void {
  const spots: Array<[number, number]> = [
    [668, 400],
    [712, 452],
  ];
  for (const [tx, ty] of spots) {
    blob(tx, ty, 46, 42, {
      wobble: 0.03,
      feather: 0.08,
      fill: (_x, _y, nx, ny, r01) => {
        const gloss = 1 - clamp((nx * -0.55 + ny * -0.75 + 1) * 0.5, 0, 1);
        const c = mix([206, 62, 38], [146, 28, 18], r01 * 0.6);
        return mix(c, [255, 150, 110], gloss * gloss * 0.35);
      },
    });
    // Cut face: paler flesh and seed pockets.
    blob(tx, ty, 34, 30, {
      wobble: 0.06,
      feather: 0.2,
      alpha: 0.9,
      fill: (_x, _y, _nx, _ny, r01) =>
        mix([238, 120, 88], [214, 84, 52], r01),
    });
    speck(tx - 12, ty - 4, 6, [244, 190, 150], 0.8);
    speck(tx + 12, ty + 6, 6, [244, 190, 150], 0.8);
    speck(tx, ty - 12, 5, [244, 190, 150], 0.7);
  }
}

// A soft-edged triangle, for sourdough toast: crust darkens toward the
// rim, the crumb stays pale gold, butter gloss pools in the middle.
function tri(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): void {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 4));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 4));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy) - 4));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 4));
  const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  const ccx = (ax + bx + cx) / 3;
  const ccy = (ay + by + cy) / 3;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
      const w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
      const w2 = 1 - w0 - w1;
      const edge = Math.min(w0, w1, w2);
      if (edge < 0) continue;
      const a = 1 - smoothstep(0, 0.09, edge);
      const crumb = mix([246, 214, 150], [232, 188, 116], 1 - edge * 2);
      const c = mix(crumb, [164, 96, 34], a * 0.9);
      const gloss = Math.max(0, 1 - Math.hypot((x - ccx) / 55, (y - ccy) / 40));
      blendPx(x, y, mix(c, [255, 236, 170], gloss * gloss * 0.4), 1);
    }
  }
}

// Two sourdough triangles, buttered, bottom-right of the plate.
function paintToast(): void {
  tri(596, 606, 742, 640, 668, 748);
  tri(660, 668, 790, 700, 716, 796);
  speck(660, 660, 5, [120, 66, 20], 0.4);
  speck(716, 730, 5, [120, 66, 20], 0.4);
}

// The hero: one sunny-side-up egg, centre of the plate. The white is
// a wobbly organic pool with lacy, golden-brown crisped edges; the
// yolk is a glossy dome catching the window light.
function paintEgg(): void {
  const cx = 512;
  const cy = 540;
  // Crisped lacy fringe: tiny browned bubbles around the white's rim.
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const wob =
      1 + 0.1 * Math.sin(a * 5 + 1.3) + 0.07 * Math.sin(a * 9 - 0.6);
    const r = 152 * wob;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r * 0.92;
    speck(x, y, 5 + rand() * 7, [196, 128, 52], 0.35 + rand() * 0.3);
  }
  // The white.
  blob(cx, cy, 152, 142, {
    wobble: 0.12,
    wobbleFreq: 4,
    feather: 0.05,
    fill: (_x, _y, nx, ny, r01) => {
      const thin = smoothstep(0.55, 1, r01);
      const sheen = 1 - clamp((nx * -0.4 + ny * -0.6 + 1) * 0.5, 0, 1);
      const base = mix([253, 251, 244], [238, 228, 208], thin * 0.55);
      const edge = mix(base, [214, 168, 96], smoothstep(0.9, 1, r01) * 0.55);
      return mix(edge, [255, 255, 252], sheen * sheen * 0.22);
    },
  });
  // A second, thinner white layer so the pool reads as cooked egg,
  // not a flat disc.
  blob(cx - 18, cy + 12, 108, 96, {
    wobble: 0.1,
    feather: 0.12,
    alpha: 0.55,
    fill: () => [250, 246, 236],
  });
  // The yolk: a dome, deep amber at the base, bright gold on top,
  // with a hard specular kiss from the window.
  blob(cx + 14, cy - 8, 66, 60, {
    wobble: 0.05,
    feather: 0.05,
    fill: (_x, _y, nx, ny, r01) => {
      const dome = 1 - r01;
      const lit = 1 - clamp((nx * -0.55 + ny * -0.7 + 1) * 0.5, 0, 1);
      let c = mix([226, 116, 8], [252, 176, 40], dome * 0.75);
      c = mix(c, [255, 214, 110], lit * lit * 0.5);
      return c;
    },
  });
  blob(cx - 6, cy - 30, 26, 15, {
    feather: 0.4,
    alpha: 0.85,
    fill: () => [255, 238, 180],
  });
  speck(cx - 10, cy - 34, 6, [255, 250, 225], 0.9);
}

// Garnish: chives, chilli flakes, flaky salt, cracked pepper.
function paintGarnish(): void {
  // Chive rings scattered over the potatoes and toast, a few on the egg.
  for (let i = 0; i < 9; i++) {
    const x = 380 + rand() * 260;
    const y = 400 + rand() * 260;
    speck(x, y, 4 + rand() * 2, [52, 110, 44], 0.9);
    speck(x + 3, y + 2, 2, [110, 170, 80], 0.7);
  }
  // Chilli flakes: tiny red-orange shards.
  for (let i = 0; i < 22; i++) {
    const x = 380 + rand() * 300;
    const y = 400 + rand() * 280;
    speck(x, y, 2.5 + rand() * 2.5, [178, 52, 22], 0.85);
  }
  // Flaky salt on the yolk and toast.
  for (let i = 0; i < 18; i++) {
    const x = 460 + rand() * 160;
    const y = 460 + rand() * 160;
    speck(x, y, 2 + rand() * 1.6, [255, 255, 250], 0.9);
  }
  // Cracked black pepper.
  for (let i = 0; i < 26; i++) {
    const x = 360 + rand() * 320;
    const y = 400 + rand() * 300;
    speck(x, y, 1.8 + rand() * 1.4, [40, 30, 22], 0.8);
  }
}

// Steam: three soft rising wisps above the hot egg.
function paintSteam(): void {
  for (let s = 0; s < 3; s++) {
    const bx = 470 + s * 42;
    for (let i = 0; i < 7; i++) {
      const y = 420 - i * 26;
      const x = bx + Math.sin(i * 1.1 + s * 2.0) * 16;
      blob(x, y, 26 - i * 1.5, 34 - i * 2, {
        feather: 0.6,
        alpha: 0.1 - i * 0.008,
        fill: () => [255, 250, 240],
      });
    }
  }
}

// Warm window light from the top-left, vignette, and a whisper of grain.
function paintLight(): void {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const dLight = Math.hypot((x - 300) / 900, (y - 220) / 900);
      const warm = Math.max(0, 1 - dLight) * 0.12;
      const dEdge = Math.hypot((x - 512) / 640, (y - 512) / 640);
      const vig = 1 - smoothstep(0.75, 1.25, dEdge) * 0.22;
      img[i] = clamp(img[i] * vig + warm * 40, 0, 255);
      img[i + 1] = clamp(img[i + 1] * vig + warm * 22, 0, 255);
      img[i + 2] = clamp(img[i + 2] * vig + warm * 6, 0, 255);
    }
  }
  for (let n = 0; n < W * H; n++) {
    const g = (rand() - 0.5) * 2.5;
    const i = n * 3;
    img[i] = clamp(img[i] + g, 0, 255);
    img[i + 1] = clamp(img[i + 1] + g, 0, 255);
    img[i + 2] = clamp(img[i + 2] + g, 0, 255);
  }
}

function encodePng(): Buffer {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    const rowStart = y * (W * 3 + 1);
    if (y === 0) {
      raw[rowStart] = 0; // filter: none
      Buffer.from(img.subarray(0, W * 3)).copy(raw, rowStart + 1);
    } else {
      raw[rowStart] = 2; // filter: up (difference from the row above)
      for (let i = 0; i < W * 3; i++) {
        raw[rowStart + 1 + i] =
          (img[y * W * 3 + i] - img[(y - 1) * W * 3 + i] + 256) & 0xff;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  paintTable();
  paintNapkin();
  paintPlate();
  paintPotatoes();
  paintAvocado();
  paintTomatoes();
  paintToast();
  paintEgg();
  paintGarnish();
  paintSteam();
  paintLight();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.png");
  const png = encodePng();
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
}

main();
