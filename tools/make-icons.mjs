// Génère les icônes PNG (192, 512 et 512 « maskable ») sans dépendance : rendu vectoriel
// simple avec anticrénelage par suréchantillonnage, encodage PNG via node:zlib.
// Usage : node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const GREEN = [31, 111, 67];
const PLATE = [255, 255, 255];
const RIM = [227, 241, 232];
const ORANGE = [242, 153, 74];

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Coordonnées normalisées 0..1. `scale` réduit le motif pour la zone sûre « maskable ».
function colorAt(x, y, { maskable }) {
  const s = maskable ? 0.78 : 1;
  const u = (x - 0.5) / s + 0.5;
  const v = (y - 0.5) / s + 0.5;
  // Fond : carré arrondi (icône normale) ou plein cadre (maskable)
  if (!maskable) {
    const r = 0.2;
    const dx = Math.max(Math.abs(x - 0.5) - (0.5 - r), 0);
    const dy = Math.max(Math.abs(y - 0.5) - (0.5 - r), 0);
    if (dx * dx + dy * dy > r * r) return null;
  }
  const d = Math.hypot(u - 0.5, v - 0.52);
  // Fourchette (gauche) et couteau (droite)
  const inRect = (x0, x1, y0, y1) => u >= x0 && u <= x1 && v >= y0 && v <= y1;
  if (inRect(0.135, 0.165, 0.2, 0.82) || (inRect(0.105, 0.195, 0.2, 0.38) && !inRect(0.125, 0.135, 0.2, 0.33) && !inRect(0.165, 0.175, 0.2, 0.33))) return PLATE;
  if (inRect(0.835, 0.865, 0.2, 0.82) || (u >= 0.835 && u <= 0.895 && v >= 0.2 && v <= 0.5 && (u - 0.835) < (v - 0.2) * 0.4 + 0.03)) return PLATE;
  if (d < 0.30) {
    // Assiette : bord clair, centre blanc, et une pastille orange (le repas)
    if (d < 0.13 && Math.hypot(u - 0.5, v - 0.52) < 0.13) return ORANGE;
    return d > 0.255 ? RIM : PLATE;
  }
  return GREEN;
}

function render(size, opts) {
  const SS = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0; let g = 0; let b = 0; let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const c = colorAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, opts);
          if (!c) continue;
          r += c[0]; g += c[1]; b += c[2]; a += 1;
        }
      }
      const i = (py * size + px) * 4;
      const n = SS * SS;
      buf[i] = a ? Math.round(r / a) : 0;
      buf[i + 1] = a ? Math.round(g / a) : 0;
      buf[i + 2] = a ? Math.round(b / a) : 0;
      buf[i + 3] = Math.round((a / n) * 255);
    }
  }
  return encodePNG(size, buf);
}

const out = new URL('../icons/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('icon-192.png', out), render(192, { maskable: false }));
writeFileSync(new URL('icon-512.png', out), render(512, { maskable: false }));
writeFileSync(new URL('icon-maskable-512.png', out), render(512, { maskable: true }));
console.log('Icônes générées dans icons/');
