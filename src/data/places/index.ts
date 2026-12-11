import type { ContinentId, Place, PlaceCategory, VerificationStatus } from '../../types/place';
import asiaPlaces from './asia.json';
import europePlaces from './europe.json';
import northAmericaPlaces from './northAmerica.json';
import oceaniaPlaces from './oceania.json';
import southAmericaPlaces from './southAmerica.json';
import africaPlaces from './africa.json';

export const CATEGORY_LABELS: Record<PlaceCategory, string> = {
  'bustling-street': '繁华街道',
  'historic-district': '古老街区',
  'natural-scenery': '自然风景',
  'coastal-view': '海滨风光',
  'city-landmark': '城市地标',
  'rural-town': '乡村小镇',
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verified: '已验证可用',
  pending: '待密钥核验',
  unavailable: '暂不可用',
};

export const CURATED_PLACES: Place[] = [
  ...(asiaPlaces as Place[]),
  ...(europePlaces as Place[]),
  ...(northAmericaPlaces as Place[]),
  ...(oceaniaPlaces as Place[]),
  ...(southAmericaPlaces as Place[]),
  ...(africaPlaces as Place[]),
];

export const PLACE_BY_ID = new Map<string, Place>(
  CURATED_PLACES.map((p) => [p.id, p])
);

export const DATASET_META = {
  version: '1.0.0',
  updatedAt: '2026-12-11',
  coordVerifiedAt: '2026-12-11',
  totalCount: CURATED_PLACES.length,
  verifiedCount: CURATED_PLACES.filter((p) => p.verificationStatus === 'verified').length,
  pendingCount: CURATED_PLACES.filter((p) => p.verificationStatus === 'pending').length,
  unavailableCount: CURATED_PLACES.filter((p) => p.verificationStatus === 'unavailable').length,
  knownCaptureDateCount: CURATED_PLACES.filter((p) => Boolean(p.captureDate)).length,
  continentsCount: new Set<ContinentId>(CURATED_PLACES.map((p) => p.continent)).size,
  countriesCount: new Set<string>(CURATED_PLACES.map((p) => p.countryCode)).size,
};
