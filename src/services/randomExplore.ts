import { CURATED_PLACES } from '../data/places';
import type { ContinentId, Place, PlaceCategory, RandomExploreMode } from '../types/place';

export interface RandomExploreCriteria {
  mode: RandomExploreMode;
  continent?: ContinentId;
  countryCode?: string;
  category?: PlaceCategory;
}

export interface RandomExploreResult {
  place: Place | null;
  candidatePoolSize: number;
  relaxedHistory: boolean;
  reason?: string;
}

export function getMatchingPlaces(
  criteria: RandomExploreCriteria,
  failedIds: Set<string> = new Set()
): Place[] {
  let pool = CURATED_PLACES.filter(
    (p) => p.verificationStatus !== 'unavailable' && !failedIds.has(p.id)
  );

  if (criteria.mode === 'continent' && criteria.continent) {
    pool = pool.filter((p) => p.continent === criteria.continent);
  } else if (criteria.mode === 'country' && criteria.countryCode) {
    pool = pool.filter((p) => p.countryCode === criteria.countryCode);
  } else if (criteria.mode === 'category' && criteria.category) {
    pool = pool.filter((p) => p.category === criteria.category);
  }

  // 若已验证地点足够，优先使用 verified 池
  const verifiedOnly = pool.filter((p) => p.verificationStatus === 'verified');
  return verifiedOnly.length > 0 ? verifiedOnly : pool;
}

export function pickRandomPlace(
  criteria: RandomExploreCriteria,
  options: {
    recentPlaceIds?: string[];
    excludePlaceId?: string | null;
    failedPlaceIds?: Set<string>;
    rng?: () => number;
  } = {}
): RandomExploreResult {
  const {
    recentPlaceIds = [],
    excludePlaceId = null,
    failedPlaceIds = new Set(),
    rng = Math.random,
  } = options;

  const basePool = getMatchingPlaces(criteria, failedPlaceIds);
  if (basePool.length === 0) {
    return {
      place: null,
      candidatePoolSize: 0,
      relaxedHistory: false,
      reason: '当前筛选条件下暂无可用地点，请放宽大洲/国家/类型限制后重试。',
    };
  }

  const recentSet = new Set(recentPlaceIds);
  const freshPool = basePool.filter(
    (p) => !recentSet.has(p.id) && p.id !== excludePlaceId
  );

  if (freshPool.length > 0) {
    const idx = Math.floor(rng() * freshPool.length);
    return {
      place: freshPool[idx],
      candidatePoolSize: basePool.length,
      relaxedHistory: false,
    };
  }

  // 防重复放宽：若近期全部地点都已逛过，至少避开当前正在看的地点
  const nonCurrentPool = basePool.filter((p) => p.id !== excludePlaceId);
  const fallbackPool = nonCurrentPool.length > 0 ? nonCurrentPool : basePool;
  const idx = Math.floor(rng() * fallbackPool.length);

  return {
    place: fallbackPool[idx],
    candidatePoolSize: basePool.length,
    relaxedHistory: true,
  };
}
