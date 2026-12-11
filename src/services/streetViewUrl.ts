import type { ActiveStreetViewTarget } from '../types/place';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeHeading(heading: number): number {
  const mod = heading % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Google Maps Embed API — streetview 模式
 * 官方文档确认：Maps Embed API 目前 100% 免费、无调用上限（需配置受限制的 Google API Key）。
 */
export function buildEmbedStreetViewUrl(
  target: Pick<ActiveStreetViewTarget, 'lat' | 'lng' | 'heading' | 'pitch' | 'fov' | 'panoId'>,
  apiKey: string
): string {
  const params = new URLSearchParams({
    key: apiKey.trim(),
    heading: String(Math.round(normalizeHeading(target.heading))),
    pitch: String(Math.round(clamp(target.pitch, -90, 90))),
    fov: String(Math.round(clamp(target.fov, 10, 100))),
    language: 'zh-CN',
  });
  if (target.panoId) {
    params.set('pano', target.panoId);
  } else {
    params.set('location', `${target.lat.toFixed(6)},${target.lng.toFixed(6)}`);
  }
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}

/**
 * Google Maps URLs API — 免密钥直达真实 360° 街景
 * 官方文档确认：map_action=pano 为通用跨平台链接格式，无需 API Key，100% 免费。
 */
export function buildExternalStreetViewUrl(
  target: Pick<ActiveStreetViewTarget, 'lat' | 'lng' | 'heading' | 'pitch' | 'fov' | 'panoId'>
): string {
  const params = new URLSearchParams({
    api: '1',
    map_action: 'pano',
    viewpoint: `${target.lat.toFixed(6)},${target.lng.toFixed(6)}`,
    heading: String(Math.round(normalizeHeading(target.heading))),
    pitch: String(Math.round(clamp(target.pitch, -90, 90))),
    fov: String(Math.round(clamp(target.fov, 10, 100))),
  });
  if (target.panoId) {
    params.set('pano', target.panoId);
  }
  return `https://www.google.com/maps/@?${params.toString()}`;
}

export function buildExternalSearchUrls(query: string): {
  googleMaps: string;
  openStreetMap: string;
} {
  const q = encodeURIComponent(query.trim());
  return {
    googleMaps: `https://www.google.com/maps/search/?api=1&query=${q}`,
    openStreetMap: `https://www.openstreetmap.org/search?query=${q}`,
  };
}
