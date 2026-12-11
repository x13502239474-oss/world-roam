import { PLACE_BY_ID } from '../data/places';
import type { ActiveStreetViewTarget, Place } from '../types/place';

export function placeToTarget(
  place: Place,
  overridePov?: Partial<Pick<ActiveStreetViewTarget, 'heading' | 'pitch' | 'fov'>>
): ActiveStreetViewTarget {
  return {
    placeId: place.id,
    name: place.name,
    localName: place.localName,
    country: place.country,
    countryCode: place.countryCode,
    city: place.city,
    continent: place.continent,
    category: place.category,
    summary: place.summary,
    lat: place.lat,
    lng: place.lng,
    heading: overridePov?.heading ?? place.heading,
    pitch: overridePov?.pitch ?? place.pitch,
    fov: overridePov?.fov ?? place.fov,
    panoId: place.panoId ?? null,
    verificationStatus: place.verificationStatus,
    lastVerifiedAt: place.lastVerifiedAt,
    coordVerifiedAt: place.coordVerifiedAt,
    captureDate: place.captureDate,
    captureDateSource: place.captureDateSource,
    source: place.source,
  };
}

export function buildStreetViewRouteUrl(
  target: ActiveStreetViewTarget,
  extra?: { randomMode?: string; continent?: string; country?: string; category?: string }
): string {
  const params = new URLSearchParams();
  if (target.placeId) params.set('place', target.placeId);
  params.set('lat', target.lat.toFixed(6));
  params.set('lng', target.lng.toFixed(6));
  params.set('heading', String(Math.round(target.heading)));
  params.set('pitch', String(Math.round(target.pitch)));
  params.set('fov', String(Math.round(target.fov)));
  if (!target.placeId) {
    params.set('name', target.name);
    params.set('country', target.country);
    params.set('city', target.city);
  }
  if (extra?.randomMode) params.set('rmode', extra.randomMode);
  if (extra?.continent) params.set('rcont', extra.continent);
  if (extra?.country) params.set('rcountry', extra.country);
  if (extra?.category) params.set('rcat', extra.category);

  return `/streetview?${params.toString()}`;
}

export function buildAbsoluteShareUrl(target: ActiveStreetViewTarget): string {
  const route = buildStreetViewRouteUrl(target);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#${route}`;
}

export function parseStreetViewQuery(search: string): ActiveStreetViewTarget | null {
  const params = new URLSearchParams(search);
  const placeId = params.get('place');
  const rawLat = params.get('lat');
  const rawLng = params.get('lng');
  const rawHeading = params.get('heading');
  const rawPitch = params.get('pitch');
  const rawFov = params.get('fov');

  const heading = rawHeading !== null && Number.isFinite(Number(rawHeading)) ? Number(rawHeading) : undefined;
  const pitch = rawPitch !== null && Number.isFinite(Number(rawPitch)) ? Number(rawPitch) : undefined;
  const fov = rawFov !== null && Number.isFinite(Number(rawFov)) ? Number(rawFov) : undefined;

  if (placeId) {
    const matched = PLACE_BY_ID.get(placeId);
    if (matched) {
      return placeToTarget(matched, { heading, pitch, fov });
    }
  }

  if (rawLat !== null && rawLng !== null) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180) {
      return {
        placeId: placeId || null,
        name: params.get('name') || '自定义探索坐标',
        country: params.get('country') || '未知国家/地区',
        city: params.get('city') || '坐标定位点',
        lat,
        lng,
        heading: heading ?? 0,
        pitch: pitch ?? 0,
        fov: fov ?? 90,
        panoId: null,
        verificationStatus: 'pending',
        lastVerifiedAt: null,
        coordVerifiedAt: null,
        captureDate: null,
        captureDateSource: null,
        source: '分享链接坐标 / OpenStreetMap',
      };
    }
  }

  return null;
}

export async function shareStreetViewTarget(
  target: ActiveStreetViewTarget
): Promise<{ ok: boolean; method: 'native' | 'clipboard' | 'fallback'; url: string; message: string }> {
  const url = buildAbsoluteShareUrl(target);
  const title = `世界漫游 — ${target.name}`;
  const text = `来「世界漫游」看看 ${target.country} · ${target.city} 的真实街景：${target.name}`;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      if (typeof navigator.share === 'function' && /Mobile|iPhone|Android/i.test(navigator.userAgent)) {
        try {
          await navigator.share({ title, text, url });
          return { ok: true, method: 'native', url, message: '已调用系统分享并复制链接。' };
        } catch {
          return { ok: true, method: 'clipboard', url, message: '分享链接已复制到剪贴板！' };
        }
      }
      return { ok: true, method: 'clipboard', url, message: '分享链接已复制到剪贴板！' };
    } catch {
      // 回退到原生分享或弹窗提示
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { ok: true, method: 'native', url, message: '已打开系统分享面板。' };
    } catch {
      return { ok: false, method: 'fallback', url, message: '已取消分享，可手动复制地址栏链接。' };
    }
  }

  return { ok: false, method: 'fallback', url, message: '当前环境不支持自动剪贴板，请复制地址栏链接。' };
}
