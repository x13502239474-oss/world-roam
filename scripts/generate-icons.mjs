import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const iconsDir = path.join(rootDir, 'public', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

// CRC32 查表用于生成标准 PNG 块
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function blendPixel(buf, idx, r, g, b, a) {
  if (a <= 0) return;
  const alpha = Math.min(1, a);
  const inv = 1 - alpha;
  buf[idx] = clamp(buf[idx] * inv + r * alpha);
  buf[idx + 1] = clamp(buf[idx + 1] * inv + g * alpha);
  buf[idx + 2] = clamp(buf[idx + 2] * inv + b * alpha);
  buf[idx + 3] = 255;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 0.86;
  const radius = (size * scale) / 2;
  const cornerRadius = maskable ? 0 : size * 0.22;

  // 1. 深蓝科技感背景
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const t = (x * 0.35 + y * 0.65) / size;
      let r = 9 + t * 8;
      let g = 16 + t * 14;
      let b = 29 + t * 24;

      // 中心微弱氛围光
      const dCenter = Math.hypot(x - cx, y - cy) / (size * 0.55);
      if (dCenter < 1) {
        const glow = (1 - dCenter) * (1 - dCenter) * 0.32;
        r += 14 * glow;
        g += 110 * glow;
        b += 195 * glow;
      }

      // 圆角裁剪（非 maskable 时输出透明圆角外区域；maskable 全铺底色）
      let alpha = 255;
      if (!maskable && cornerRadius > 0) {
        const qx = Math.abs(x + 0.5 - cx) - (cx - cornerRadius);
        const qy = Math.abs(y + 0.5 - cy) - (cy - cornerRadius);
        const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerRadius;
        if (sdf > 0.75) alpha = 0;
        else if (sdf > -0.75) alpha = clamp((0.75 - sdf) / 1.5 * 255);
      }

      rgba[idx] = clamp(r);
      rgba[idx + 1] = clamp(g);
      rgba[idx + 2] = clamp(b);
      rgba[idx + 3] = alpha;
    }
  }

  // 2. 绘制地球轮廓、经纬线与指南针指针
  const stroke = Math.max(2, size * 0.032);
  const thinStroke = Math.max(1.4, size * 0.018);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      if (rgba[idx + 3] === 0) continue;

      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);

      // 地球内部底色
      if (d < radius * 0.82) {
        blendPixel(rgba, idx, 18, 37, 66, 0.85);
      }

      // 外圈经纬环
      const outerRingDist = Math.abs(d - radius * 0.82);
      if (outerRingDist < stroke * 0.75) {
        const aa = Math.max(0, 1 - outerRingDist / (stroke * 0.75));
        blendPixel(rgba, idx, 56, 189, 248, aa * 0.95);
      }

      // 内部椭圆经线与赤道纬线（仅在地球圆内绘制）
      if (d <= radius * 0.82) {
        // 赤道线
        const eqDist = Math.abs(dy);
        if (eqDist < thinStroke) {
          blendPixel(rgba, idx, 125, 211, 252, (1 - eqDist / thinStroke) * 0.55);
        }
        // 北纬 / 南纬弧近似
        for (const latOffset of [-0.42, 0.42]) {
          const wy = dy - radius * 0.82 * latOffset;
          const halfW = radius * 0.82 * Math.sqrt(Math.max(0, 1 - latOffset * latOffset));
          if (Math.abs(dx) <= halfW && Math.abs(wy) < thinStroke * 0.9) {
            blendPixel(rgba, idx, 125, 211, 252, (1 - Math.abs(wy) / (thinStroke * 0.9)) * 0.4);
          }
        }
        // 中央经线（椭圆）
        const ellip = Math.hypot(dx / 0.46, dy) - radius * 0.82;
        const ellipDist = Math.abs(ellip) * 0.65;
        if (ellipDist < thinStroke) {
          blendPixel(rgba, idx, 125, 211, 252, (1 - ellipDist / thinStroke) * 0.5);
        }
      }

      // 漫游探索指针（右上 36° 方向菱形双翼指南针）
      const angle = -Math.PI / 4;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      const tip = radius * 0.52;
      const side = radius * 0.17;

      // 北翼（亮天蓝/白）
      const inNorth =
        ry <= 0 &&
        ry >= -tip &&
        Math.abs(rx) <= side * (1 + ry / tip);
      if (inNorth) {
        blendPixel(rgba, idx, 248, 250, 252, 0.98);
      }

      // 南翼（深科技蓝）
      const inSouth =
        ry > 0 &&
        ry <= tip &&
        Math.abs(rx) <= side * (1 - ry / tip);
      if (inSouth) {
        blendPixel(rgba, idx, 56, 189, 248, 0.96);
      }

      // 中心圆点
      if (d < radius * 0.09) {
        blendPixel(rgba, idx, 9, 16, 29, 1);
      }
      if (d < radius * 0.05) {
        blendPixel(rgba, idx, 248, 250, 252, 1);
      }

      // 外侧视角扫描弧（左上角科技弧线装饰）
      const deg = Math.atan2(dy, dx);
      if (Math.abs(d - radius * 0.98) < thinStroke * 0.85 && deg > -Math.PI * 0.82 && deg < -Math.PI * 0.18) {
        const arcDist = Math.abs(d - radius * 0.98);
        blendPixel(rgba, idx, 14, 165, 233, (1 - arcDist / (thinStroke * 0.85)) * 0.65);
      }

      // 保持指针边缘清晰
      const edge = distToSegment(rx, ry, 0, -tip, side, 0);
      if (edge < 0.8) {
        blendPixel(rgba, idx, 224, 242, 254, 0.4);
      }
    }
  }

  return encodePng(size, size, rgba);
}

const specs = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon-180.png', size: 180, maskable: true },
];

for (const spec of specs) {
  const outPath = path.join(iconsDir, spec.file);
  fs.writeFileSync(outPath, renderIcon(spec.size, spec.maskable));
  console.log(`Generated ${spec.file} (${spec.size}x${spec.size})`);
}

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09101D"/>
      <stop offset="100%" stop-color="#111C31"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#bg)"/>
  <circle cx="64" cy="64" r="42" fill="#122542" stroke="#38BDF8" stroke-width="4"/>
  <ellipse cx="64" cy="64" rx="20" ry="42" fill="none" stroke="#7DD3FC" stroke-width="2" opacity="0.55"/>
  <line x1="22" y1="64" x2="106" y2="64" stroke="#7DD3FC" stroke-width="2" opacity="0.55"/>
  <g transform="translate(64 64) rotate(45)">
    <polygon points="0,-28 9,0 -9,0" fill="#F8FAFC"/>
    <polygon points="0,28 9,0 -9,0" fill="#38BDF8"/>
    <circle cx="0" cy="0" r="4" fill="#09101D"/>
  </g>
</svg>
`;
fs.writeFileSync(path.join(rootDir, 'public', 'favicon.svg'), faviconSvg, 'utf8');
console.log('Generated public/favicon.svg');
