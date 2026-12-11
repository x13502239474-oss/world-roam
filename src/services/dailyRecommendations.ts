import { CURATED_PLACES } from '../data/places';
import type { ContinentId, Place, PlaceCategory } from '../types/place';

function hashDateString(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i += 1) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 基于本地日期确定性选出每日推荐地点（默认 6 个）
 * - 优先选择已验证可用地点；不足时优雅使用待核验地点，严格排除暂不可用地点
 * - 尽量覆盖不同大洲与不同地点分类，避免单调重复
 */
export function getDailyRecommendations(dateKey = getLocalDateKey(), count = 6): Place[] {
  const verifiedPool = CURATED_PLACES.filter((p) => p.verificationStatus === 'verified');
  const usablePool =
    verifiedPool.length >= count
      ? verifiedPool
      : CURATED_PLACES.filter((p) => p.verificationStatus !== 'unavailable');

  if (usablePool.length <= count) return [...usablePool];

  const seed = hashDateString(dateKey);
  const scored = usablePool
    .map((place) => ({
      place,
      rank: hashDateString(`${dateKey}:${place.id}`) ^ seed,
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.place);

  const selected: Place[] = [];
  const usedIds = new Set<string>();
  const usedContinents = new Set<ContinentId>();
  const usedCategories = new Set<PlaceCategory>();
  const usedCountries = new Set<string>();

  // 第一轮：优先挑出兼顾大洲、分类、国家多样性的地点
  for (const candidate of scored) {
    if (selected.length >= count) break;
    if (
      !usedContinents.has(candidate.continent) &&
      !usedCategories.has(candidate.category) &&
      !usedCountries.has(candidate.countryCode)
    ) {
      selected.push(candidate);
      usedIds.add(candidate.id);
      usedContinents.add(candidate.continent);
      usedCategories.add(candidate.category);
      usedCountries.add(candidate.countryCode);
    }
  }

  // 第二轮：放宽大洲/分类限制但仍避免国家重复
  for (const candidate of scored) {
    if (selected.length >= count) break;
    if (!usedIds.has(candidate.id) && !usedCountries.has(candidate.countryCode)) {
      selected.push(candidate);
      usedIds.add(candidate.id);
      usedCountries.add(candidate.countryCode);
    }
  }

  // 第三轮：补齐剩余名额
  for (const candidate of scored) {
    if (selected.length >= count) break;
    if (!usedIds.has(candidate.id)) {
      selected.push(candidate);
      usedIds.add(candidate.id);
    }
  }

  return selected;
}
