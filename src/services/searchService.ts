import { CURATED_PLACES } from '../data/places';
import type { OnlineGeoResult, Place } from '../types/place';
import { getGeoCache, setGeoCache } from './db';

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MIN_REQUEST_INTERVAL_MS = 1200;

let lastNominatimCallAt = 0;

export function resetNominatimRateLimitForTest(): void {
  lastNominatimCallAt = 0;
}

export function canRequestNominatimNow(now = Date.now()): boolean {
  return now - lastNominatimCallAt >= MIN_REQUEST_INTERVAL_MS;
}

export function searchCuratedPlaces(rawQuery: string): Place[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);

  const scored: Array<{ place: Place; score: number }> = [];

  for (const place of CURATED_PLACES) {
    const country = place.country.toLowerCase();
    const city = place.city.toLowerCase();
    const name = place.name.toLowerCase();
    const local = (place.localName || '').toLowerCase();
    const tags = place.tags.join(' ').toLowerCase();
    const combined = `${country}${city}${name} ${country} ${city} ${name} ${local} ${tags} ${place.summary.toLowerCase()}`;

    const allTokensMatch = tokens.every((tok) => combined.includes(tok));
    if (!allTokensMatch) continue;

    let score = 0;
    if (name === q || city === q || country === q) score += 100;
    if (`${country}${city}` === q || `${city}${name}` === q) score += 95;
    if (name.includes(q)) score += 60;
    if (city.includes(q)) score += 45;
    if (country.includes(q)) score += 35;
    if (tags.includes(q)) score += 30;
    if (local.includes(q)) score += 25;
    if (place.verificationStatus === 'verified') score += 8;

    scored.push({ place, score });
  }

  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name, 'zh-CN'));
  return scored.map((entry) => entry.place);
}

export interface OnlineSearchResponse {
  status: 'ok' | 'empty' | 'rate-limited' | 'offline' | 'error';
  results: OnlineGeoResult[];
  fromCache: boolean;
  message?: string;
}

interface NominatimRawItem {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  type?: string;
  address?: {
    country?: string;
    country_code?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
  };
}

/**
 * 在线地理编码（仅由用户主动提交搜索触发，禁止输入联想/autocomplete）
 * 严格遵守 OpenStreetMap Nominatim 使用政策：
 * - 单应用全局节流 >= 1200ms/次（上限 1 req/s）
 * - 本地 IndexedDB 缓存 7 天减少重复请求
 * - 结果明确展示 © OpenStreetMap 署名
 */
export async function searchNominatimGlobal(
  rawQuery: string,
  fetcher: typeof fetch = fetch
): Promise<OnlineSearchResponse> {
  const query = rawQuery.trim();
  if (!query) {
    return { status: 'empty', results: [], fromCache: false, message: '请输入搜索关键词。' };
  }

  const cacheKey = query.toLowerCase();
  try {
    const cached = await getGeoCache(cacheKey);
    if (cached) {
      return {
        status: cached.results.length ? 'ok' : 'empty',
        results: cached.results,
        fromCache: true,
        message: cached.results.length ? undefined : '未找到匹配的公开地理坐标。',
      };
    }
  } catch {
    // 单元测试或无 IndexedDB 环境下安全降级
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      results: [],
      fromCache: false,
      message: '当前处于离线状态，无法发起在线地理编码查询。',
    };
  }

  const now = Date.now();
  if (!canRequestNominatimNow(now)) {
    return {
      status: 'rate-limited',
      results: [],
      fromCache: false,
      message: '遵循 OpenStreetMap 公共服务每秒限流规则，请稍候 1 秒后再试。',
    };
  }

  lastNominatimCallAt = now;

  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      addressdetails: '1',
      'accept-language': 'zh-CN,zh,en',
      limit: '6',
      q: query,
    });
    const resp = await fetcher(`${NOMINATIM_ENDPOINT}?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      return {
        status: 'error',
        results: [],
        fromCache: false,
        message: `在线地理编码服务暂时不可用（HTTP ${resp.status}）。`,
      };
    }
    const items = (await resp.json()) as NominatimRawItem[];
    const mapped: OnlineGeoResult[] = items
      .filter((it) => Number.isFinite(Number(it.lat)) && Number.isFinite(Number(it.lon)))
      .map((it) => {
        const addr = it.address || {};
        const city = addr.city || addr.town || addr.village || addr.state || '未知城市';
        const country = addr.country || '未知国家/地区';
        const shortName = it.name || it.display_name.split(',')[0] || query;
        return {
          id: `osm-${it.place_id}`,
          name: shortName.trim(),
          country,
          countryCode: addr.country_code ? addr.country_code.toUpperCase() : undefined,
          city,
          displayName: it.display_name,
          lat: Number(it.lat),
          lng: Number(it.lon),
          typeLabel: it.type || '地点',
          source: 'OpenStreetMap Nominatim',
        };
      });

    try {
      await setGeoCache({
        queryKey: cacheKey,
        results: mapped,
        cachedAt: Date.now(),
      });
    } catch {
      // 忽略缓存写入异常
    }

    if (mapped.length === 0) {
      return {
        status: 'empty',
        results: [],
        fromCache: false,
        message: '未检索到匹配地点，请尝试更精确的地名或使用下方外部地图入口。',
      };
    }

    return {
      status: 'ok',
      results: mapped,
      fromCache: false,
    };
  } catch {
    return {
      status: 'error',
      results: [],
      fromCache: false,
      message: '请求公开地理编码服务失败，请检查网络连接或使用本地精选库搜索。',
    };
  }
}
