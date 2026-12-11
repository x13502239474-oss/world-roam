export type ContinentId =
  | 'asia'
  | 'europe'
  | 'north-america'
  | 'south-america'
  | 'oceania'
  | 'africa';

export type PlaceCategory =
  | 'bustling-street'
  | 'historic-district'
  | 'natural-scenery'
  | 'coastal-view'
  | 'city-landmark'
  | 'rural-town';

export type VerificationStatus = 'verified' | 'pending' | 'unavailable';

export type DataConfidence = 'high' | 'medium' | 'low';

export interface Place {
  id: string;
  country: string;
  countryCode: string;
  continent: ContinentId;
  city: string;
  name: string;
  localName?: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  fov: number;
  category: PlaceCategory;
  summary: string;
  tags: string[];
  panoId?: string | null;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  coordVerifiedAt: string;
  captureDate: string | null;
  captureDateSource: string | null;
  source: string;
  confidence: DataConfidence;
}

export interface ActiveStreetViewTarget {
  placeId: string | null;
  name: string;
  localName?: string;
  country: string;
  countryCode?: string;
  city: string;
  continent?: ContinentId;
  category?: PlaceCategory;
  summary?: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  fov: number;
  panoId?: string | null;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  coordVerifiedAt: string | null;
  captureDate: string | null;
  captureDateSource: string | null;
  source: string;
}

export interface FavoriteRecord {
  id: string;
  placeId: string | null;
  name: string;
  localName?: string;
  country: string;
  countryCode?: string;
  city: string;
  category?: PlaceCategory;
  summary?: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  fov: number;
  panoId?: string | null;
  captureDate: string | null;
  captureDateSource: string | null;
  lastVerifiedAt: string | null;
  coordVerifiedAt: string | null;
  verificationStatus: VerificationStatus;
  source: string;
  savedAt: number;
}

export interface HistoryRecord {
  id: string;
  placeId: string | null;
  name: string;
  localName?: string;
  country: string;
  countryCode?: string;
  city: string;
  category?: PlaceCategory;
  summary?: string;
  lat: number;
  lng: number;
  heading: number;
  pitch: number;
  fov: number;
  panoId?: string | null;
  captureDate: string | null;
  captureDateSource: string | null;
  lastVerifiedAt: string | null;
  coordVerifiedAt: string | null;
  verificationStatus: VerificationStatus;
  source: string;
  visitedAt: number;
  visitCount: number;
}

export interface GeoCacheRecord {
  queryKey: string;
  results: OnlineGeoResult[];
  cachedAt: number;
}

export interface PlaceHealthRecord {
  placeId: string;
  status: 'failed' | 'ok';
  updatedAt: number;
  reason?: string;
}

export interface OnlineGeoResult {
  id: string;
  name: string;
  country: string;
  countryCode?: string;
  city: string;
  displayName: string;
  lat: number;
  lng: number;
  typeLabel: string;
  source: 'OpenStreetMap Nominatim';
}

export interface UserSettings {
  runtimeApiKey: string;
  defaultFov: number;
  defaultPitch: number;
  enableOnlineGeocoding: boolean;
  mapTheme: 'standard' | 'slate';
}

export type RandomExploreMode = 'global' | 'continent' | 'country' | 'category';
