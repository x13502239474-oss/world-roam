import fs from 'node:fs';
import path from 'node:path';

/**
 * 离线街景元数据核验工具
 * 仅调用 Google Street View Static API Metadata 端点：
 *   https://maps.googleapis.com/maps/api/streetview/metadata
 * 该端点（SKU: Static Street View Metadata / 3168-48A9-5C8C）据 Google 官方文档为 100% 免费、无限量使用，
 * 严禁在此脚本中请求收费的图像端点（/maps/api/streetview）。
 */

const apiKey = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_EMBED_API_KEY || '';
if (!apiKey.trim()) {
  console.log('未检测到环境变量 GOOGLE_MAPS_API_KEY（或 VITE_GOOGLE_MAPS_EMBED_API_KEY）。');
  console.log('请先在 Google Cloud Console 创建启用 Street View Static API 的密钥并执行：');
  console.log('  PowerShell: $env:GOOGLE_MAPS_API_KEY="您的密钥"; npm run verify:places');
  process.exit(0);
}

const placesDir = path.join(process.cwd(), 'src', 'data', 'places');
const files = [
  'asia.json',
  'europe.json',
  'northAmerica.json',
  'oceania.json',
  'southAmerica.json',
  'africa.json',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const today = new Date().toISOString().slice(0, 10);

let totalChecked = 0;
let verifiedCount = 0;
let unavailableCount = 0;
let datedCount = 0;

for (const file of files) {
  const fullPath = path.join(placesDir, file);
  const items = JSON.parse(fs.readFileSync(fullPath, 'utf8'));

  for (const item of items) {
    const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${item.lat},${item.lng}&key=${encodeURIComponent(apiKey.trim())}`;
    try {
      const resp = await fetch(url);
      const data = await resp.json();
      totalChecked += 1;

      if (data.status === 'OK') {
        item.verificationStatus = 'verified';
        item.panoId = data.pano_id || null;
        item.lastVerifiedAt = today;
        item.captureDate = data.date || null;
        item.captureDateSource = data.date ? 'Google Street View Metadata API' : null;
        item.confidence = 'high';
        verifiedCount += 1;
        if (data.date) datedCount += 1;
      } else if (data.status === 'ZERO_RESULTS' || data.status === 'NOT_FOUND') {
        item.verificationStatus = 'unavailable';
        item.lastVerifiedAt = today;
        item.captureDate = null;
        item.captureDateSource = null;
        unavailableCount += 1;
      } else {
        console.warn(`[${item.id}] 接口返回状态: ${data.status} ${data.error_message || ''}`);
      }
    } catch (err) {
      console.warn(`[${item.id}] 请求异常:`, err instanceof Error ? err.message : err);
    }
    await sleep(120);
  }

  fs.writeFileSync(fullPath, `${JSON.stringify(items, null, 2)}\n`, 'utf8');
}

console.log(
  `核验完成：共检查 ${totalChecked} 个地点，街景可用 ${verifiedCount} 个，暂不可用 ${unavailableCount} 个，获知真实拍摄月份 ${datedCount} 个。`
);
