import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const SRC_PATH = resolve('public/icons/locxy-logo.png');
const OUT_PATH = resolve('public/icons/locxy-pwa-512.png');

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) throw new Error('Interlaced PNGs are not supported');
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || ![2, 3, 6].includes(colorType)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType})`);
  }

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const rowBytes = width * bpp;
  const raw = inflateSync(Buffer.concat(idatChunks));
  const rgba = new Uint8Array(width * height * 4);

  let prev = new Uint8Array(rowBytes);
  let pos = 0;

  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const recon = new Uint8Array(rowBytes);

    for (let x = 0; x < rowBytes; x++) {
      const a = x >= bpp ? recon[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      const val = raw[pos++];

      if (filter === 0) recon[x] = val;
      else if (filter === 1) recon[x] = (val + a) & 0xff;
      else if (filter === 2) recon[x] = (val + b) & 0xff;
      else if (filter === 3) recon[x] = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon[x] = (val + paethPredictor(a, b, c)) & 0xff;
      else throw new Error(`Unknown PNG filter: ${filter}`);
    }

    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      if (colorType === 6) {
        rgba[dst] = recon[x * 4];
        rgba[dst + 1] = recon[x * 4 + 1];
        rgba[dst + 2] = recon[x * 4 + 2];
        rgba[dst + 3] = recon[x * 4 + 3];
      } else if (colorType === 2) {
        rgba[dst] = recon[x * 3];
        rgba[dst + 1] = recon[x * 3 + 1];
        rgba[dst + 2] = recon[x * 3 + 2];
        rgba[dst + 3] = 255;
      } else {
        const idx = recon[x];
        rgba[dst] = palette[idx * 3];
        rgba[dst + 1] = palette[idx * 3 + 1];
        rgba[dst + 2] = palette[idx * 3 + 2];
        rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }

    prev = recon;
  }

  return { width, height, rgba };
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 0 + 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function sdRoundedBox(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.hypot(outX, outY) + Math.min(Math.max(qx, qy), 0) - r;
}

function sampleBilinear(src, u, v) {
  const fx = Math.max(0, Math.min(src.width - 1, u * (src.width - 1)));
  const fy = Math.max(0, Math.min(src.height - 1, v * (src.height - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(src.width - 1, x0 + 1);
  const y1 = Math.min(src.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const i00 = (y0 * src.width + x0) * 4;
  const i10 = (y0 * src.width + x1) * 4;
  const i01 = (y1 * src.width + x0) * 4;
  const i11 = (y1 * src.width + x1) * 4;

  const out = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const top = src.rgba[i00 + c] * (1 - tx) + src.rgba[i10 + c] * tx;
    const bot = src.rgba[i01 + c] * (1 - tx) + src.rgba[i11 + c] * tx;
    out[c] = top * (1 - ty) + bot * ty;
  }
  return out;
}

function generateStyledPwaIcon() {
  mkdirSync(dirname(OUT_PATH), { recursive: true });

  let src;
  try {
    src = decodePng(readFileSync(SRC_PATH));
  } catch (err) {
    console.warn('[Locxy] Falling back to raw logo copy:', err.message);
    copyFileSync(SRC_PATH, OUT_PATH);
    return;
  }

  const SIZE = 512;
  const CENTER = SIZE / 2;
  const HALF_BOX = 148; // 296x296 rounded card centered in 512x512
  const RADIUS = 48;

  const out = new Uint8Array(SIZE * SIZE * 4);

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - CENTER;
      const dy = y + 0.5 - CENTER;
      const dist = sdRoundedBox(dx, dy, HALF_BOX, HALF_BOX, RADIUS);

      // Base dark background (#070a11) + soft iris aura
      const radial = Math.hypot(dx, dy);
      const glow = Math.max(0, 1 - radial / 245);
      const glowAlpha = glow * glow * 0.34;

      let r = 7 * (1 - glowAlpha) + 109 * glowAlpha;
      let g = 10 * (1 - glowAlpha) + 94 * glowAlpha;
      let b = 17 * (1 - glowAlpha) + 252 * glowAlpha;

      // Anti-aliased rounded square logo
      const coverage = Math.max(0, Math.min(1, 0.5 - dist));
      if (coverage > 0) {
        const u = (dx + HALF_BOX) / (HALF_BOX * 2);
        const v = (dy + HALF_BOX) / (HALF_BOX * 2);
        const [sr, sg, sb, sa] = sampleBilinear(src, u, v);
        const alpha = coverage * (sa / 255);
        r = r * (1 - alpha) + sr * alpha;
        g = g * (1 - alpha) + sg * alpha;
        b = b * (1 - alpha) + sb * alpha;
      }

      // Subtle luminous iris border ring (#ab9bff at 45% opacity)
      const borderBand = Math.max(0, 1 - Math.abs(dist) / 1.5);
      if (borderBand > 0) {
        const ba = borderBand * 0.45;
        r = r * (1 - ba) + 171 * ba;
        g = g * (1 - ba) + 155 * ba;
        b = b * (1 - ba) + 255 * ba;
      }

      const idx = (y * SIZE + x) * 4;
      out[idx] = Math.round(r);
      out[idx + 1] = Math.round(g);
      out[idx + 2] = Math.round(b);
      out[idx + 3] = 255;
    }
  }

  writeFileSync(OUT_PATH, encodePng(SIZE, SIZE, out));
  console.log('[Locxy] Generated rounded glowing PWA icon:', OUT_PATH);
}

generateStyledPwaIcon();