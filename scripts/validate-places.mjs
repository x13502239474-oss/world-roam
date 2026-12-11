import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const worldAtlas = require('world-atlas/countries-110m.json');

const rootDir = process.cwd();
const placesDir = path.join(rootDir, 'src', 'data', 'places');
const files = [
  'asia.json',
  'europe.json',
  'northAmerica.json',
  'oceania.json',
  'southAmerica.json',
  'africa.json',
];

const VALID_CONTINENTS = new Set([
  'asia',
  'europe',
  'north-america',
  'south-america',
  'oceania',
  'africa',
]);

const VALID_CATEGORIES = new Set([
  'bustling-street',
  'historic-district',
  'natural-scenery',
  'coastal-view',
  'city-landmark',
  'rural-town',
]);

const VALID_STATUSES = new Set(['verified', 'pending', 'unavailable']);

const COUNTRY_CODE_TO_ISO = {
  JP: '392',
  KR: '410',
  SG: '702',
  HK: '344',
  TW: '158',
  TH: '764',
  MY: '458',
  ID: '360',
  FR: '250',
  GB: '826',
  IT: '380',
  CH: '756',
  DE: '276',
  NL: '528',
  ES: '724',
  PT: '620',
  CZ: '203',
  AT: '040',
  GR: '300',
  IS: '352',
  NO: '578',
  US: '840',
  CA: '124',
  MX: '484',
  AU: '036',
  NZ: '554',
  BR: '076',
  AR: '032',
  CL: '152',
  PE: '604',
  CO: '170',
  ZA: '710',
  KE: '404',
  EG: '818',
  TN: '788',
  SN: '686',
};

// 110m 世界地图分辨率较粗，对于海岛/窄长海岸线/城邦采用精准边界或近距线段容差校验
const COUNTRY_BBOX_FALLBACK = {
  SG: { minLat: 1.15, maxLat: 1.48, minLng: 103.6, maxLng: 104.1 },
  HK: { minLat: 22.14, maxLat: 22.57, minLng: 113.82, maxLng: 114.45 },
};

function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointNearFeature(lng, lat, geoFeature, maxDegTolerance = 1.2) {
  const geom = geoFeature.geometry;
  const polygons = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polygons) {
    if (pointInPolygon(lng, lat, poly)) return true;
  }
  for (const poly of polygons) {
    for (const ring of poly) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        if (
          distPointToSeg(
            lng,
            lat,
            ring[i][0],
            ring[i][1],
            ring[i + 1][0],
            ring[i + 1][1]
          ) <= maxDegTolerance
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng, lat, rings) {
  if (!rings.length || !pointInRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

const countriesGeo = feature(worldAtlas, worldAtlas.objects.countries);
const featureByIso = new Map(
  countriesGeo.features.map((f) => [String(f.id ?? '').padStart(3, '0'), f])
);

const allPlaces = [];
const errors = [];
const warnings = [];
const seenIds = new Set();

for (const file of files) {
  const fullPath = path.join(placesDir, file);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  if (!Array.isArray(raw)) {
    errors.push(`${file} 顶层必须是数组`);
    continue;
  }
  for (const place of raw) {
    allPlaces.push({ ...place, _file: file });
  }
}

for (const p of allPlaces) {
  const prefix = `[${p._file} -> ${p.id || 'UNKNOWN'}]`;
  if (!p.id || typeof p.id !== 'string') errors.push(`${prefix} 缺少有效 id`);
  else if (seenIds.has(p.id)) errors.push(`${prefix} 重复 id: ${p.id}`);
  seenIds.add(p.id);

  for (const field of ['country', 'countryCode', 'city', 'name', 'summary', 'source', 'coordVerifiedAt']) {
    if (!p[field] || typeof p[field] !== 'string') {
      errors.push(`${prefix} 缺少必填字符串字段 ${field}`);
    }
  }

  if (!VALID_CONTINENTS.has(p.continent)) errors.push(`${prefix} 非法 continent: ${p.continent}`);
  if (!VALID_CATEGORIES.has(p.category)) errors.push(`${prefix} 非法 category: ${p.category}`);
  if (!VALID_STATUSES.has(p.verificationStatus)) {
    errors.push(`${prefix} 非法 verificationStatus: ${p.verificationStatus}`);
  }

  if (typeof p.lat !== 'number' || p.lat < -85 || p.lat > 85) {
    errors.push(`${prefix} 非法纬度 lat: ${p.lat}`);
  }
  if (typeof p.lng !== 'number' || p.lng < -180 || p.lng > 180) {
    errors.push(`${prefix} 非法经度 lng: ${p.lng}`);
  }
  if (typeof p.heading !== 'number' || p.heading < 0 || p.heading > 360) {
    errors.push(`${prefix} 非法 heading: ${p.heading}`);
  }
  if (typeof p.pitch !== 'number' || p.pitch < -90 || p.pitch > 90) {
    errors.push(`${prefix} 非法 pitch: ${p.pitch}`);
  }
  if (typeof p.fov !== 'number' || p.fov < 10 || p.fov > 100) {
    errors.push(`${prefix} 非法 fov: ${p.fov}`);
  }
  if (!Array.isArray(p.tags) || p.tags.length === 0) {
    errors.push(`${prefix} tags 必须是非空数组`);
  }

  // 防虚假拍摄时间审计：pending 状态下绝不能伪造 captureDate 或 lastVerifiedAt
  if (p.verificationStatus === 'pending') {
    if (p.captureDate !== null) {
      errors.push(`${prefix} 待验证地点禁止填写 captureDate (${p.captureDate})`);
    }
    if (p.lastVerifiedAt !== null) {
      errors.push(`${prefix} 待验证地点禁止填写 lastVerifiedAt (${p.lastVerifiedAt})`);
    }
  }

  // 国家边界核对
  const bbox = COUNTRY_BBOX_FALLBACK[p.countryCode];
  if (bbox) {
    if (p.lat < bbox.minLat || p.lat > bbox.maxLat || p.lng < bbox.minLng || p.lng > bbox.maxLng) {
      errors.push(`${prefix} 坐标 (${p.lat}, ${p.lng}) 超出 ${p.countryCode} 包络边界`);
    }
  } else {
    const iso = COUNTRY_CODE_TO_ISO[p.countryCode];
    const geoFeature = iso ? featureByIso.get(iso) : null;
    if (!geoFeature) {
      warnings.push(`${prefix} 未在 110m 图层找到国家代码 ${p.countryCode} (${iso})`);
    } else if (!pointNearFeature(p.lng, p.lat, geoFeature)) {
      errors.push(`${prefix} 坐标 (${p.lat}, ${p.lng}) 与所属国家 ${p.country} (${p.countryCode}) 严重偏离`);
    }
  }
}

// 检查两两地点是否意外重叠（小于 25 米）
for (let i = 0; i < allPlaces.length; i += 1) {
  for (let j = i + 1; j < allPlaces.length; j += 1) {
    const a = allPlaces[i];
    const b = allPlaces[j];
    const dist = haversineMeters(a.lat, a.lng, b.lat, b.lng);
    if (dist < 25) {
      errors.push(`地点坐标重复过近 (${dist.toFixed(1)}m): ${a.id} 与 ${b.id}`);
    }
  }
}

console.log(`精选地点库总数: ${allPlaces.length}`);
const byContinent = {};
const byCountry = {};
for (const p of allPlaces) {
  byContinent[p.continent] = (byContinent[p.continent] || 0) + 1;
  byCountry[p.country] = (byCountry[p.country] || 0) + 1;
}
console.log('各大洲分布:', byContinent);
console.log('覆盖国家/地区数:', Object.keys(byCountry).length);

if (warnings.length) {
  console.warn(`警告 (${warnings.length}):`);
  for (const w of warnings) console.warn('  -', w);
}

if (errors.length) {
  console.error(`校验失败 (${errors.length} 项错误):`);
  for (const e of errors) console.error('  x', e);
  process.exit(1);
}

console.log('全部地点校验通过：0 错误，坐标边界与拍摄时间合规性核验正常。');
