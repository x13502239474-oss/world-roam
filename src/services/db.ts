import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActiveStreetViewTarget,
  FavoriteRecord,
  GeoCacheRecord,
  HistoryRecord,
  PlaceHealthRecord,
} from '../types/place';

interface WorldRoamDB extends DBSchema {
  favorites: {
    key: string;
    value: FavoriteRecord;
    indexes: { 'by-savedAt': number; 'by-country': string; 'by-placeId': string };
  };
  history: {
    key: string;
    value: HistoryRecord;
    indexes: { 'by-visitedAt': number; 'by-placeId': string };
  };
  geocache: {
    key: string;
    value: GeoCacheRecord;
  };
  placeHealth: {
    key: string;
    value: PlaceHealthRecord;
  };
}

const DB_NAME = 'world-roam-db';
const DB_VERSION = 1;
const MAX_HISTORY_RECORDS = 100;
const MERGE_VISIT_WINDOW_MS = 15 * 60 * 1000;
const GEOCACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let dbPromise: Promise<IDBPDatabase<WorldRoamDB>> | null = null;

function getDB(): Promise<IDBPDatabase<WorldRoamDB>> {
  if (!dbPromise) {
    dbPromise = openDB<WorldRoamDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('favorites')) {
          const favStore = db.createObjectStore('favorites', { keyPath: 'id' });
          favStore.createIndex('by-savedAt', 'savedAt');
          favStore.createIndex('by-country', 'country');
          favStore.createIndex('by-placeId', 'placeId');
        }
        if (!db.objectStoreNames.contains('history')) {
          const histStore = db.createObjectStore('history', { keyPath: 'id' });
          histStore.createIndex('by-visitedAt', 'visitedAt');
          histStore.createIndex('by-placeId', 'placeId');
        }
        if (!db.objectStoreNames.contains('geocache')) {
          db.createObjectStore('geocache', { keyPath: 'queryKey' });
        }
        if (!db.objectStoreNames.contains('placeHealth')) {
          db.createObjectStore('placeHealth', { keyPath: 'placeId' });
        }
      },
    });
  }
  return dbPromise;
}

export function buildPlaceKey(target: Pick<ActiveStreetViewTarget, 'placeId' | 'lat' | 'lng'>): string {
  if (target.placeId) return target.placeId;
  return `coord:${target.lat.toFixed(4)},${target.lng.toFixed(4)}`;
}

// ---------- 收藏操作 ----------

export async function listFavorites(): Promise<FavoriteRecord[]> {
  const db = await getDB();
  const rows = await db.getAll('favorites');
  return rows.sort((a, b) => b.savedAt - a.savedAt);
}

export async function getFavoriteByTarget(
  target: Pick<ActiveStreetViewTarget, 'placeId' | 'lat' | 'lng'>
): Promise<FavoriteRecord | undefined> {
  const db = await getDB();
  const key = buildPlaceKey(target);
  return db.get('favorites', key);
}

export async function saveFavorite(target: ActiveStreetViewTarget): Promise<FavoriteRecord> {
  const db = await getDB();
  const id = buildPlaceKey(target);
  const record: FavoriteRecord = {
    id,
    placeId: target.placeId,
    name: target.name,
    localName: target.localName,
    country: target.country,
    countryCode: target.countryCode,
    city: target.city,
    category: target.category,
    summary: target.summary,
    lat: target.lat,
    lng: target.lng,
    heading: Math.round(target.heading),
    pitch: Math.round(target.pitch),
    fov: Math.round(target.fov),
    panoId: target.panoId ?? null,
    captureDate: target.captureDate,
    captureDateSource: target.captureDateSource,
    lastVerifiedAt: target.lastVerifiedAt,
    coordVerifiedAt: target.coordVerifiedAt,
    verificationStatus: target.verificationStatus,
    source: target.source,
    savedAt: Date.now(),
  };
  await db.put('favorites', record);
  return record;
}

export async function removeFavorite(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('favorites', id);
}

// ---------- 历史记录操作 ----------

export async function listHistory(): Promise<HistoryRecord[]> {
  const db = await getDB();
  const rows = await db.getAll('history');
  return rows.sort((a, b) => b.visitedAt - a.visitedAt);
}

export async function recordVisit(target: ActiveStreetViewTarget): Promise<HistoryRecord> {
  const db = await getDB();
  const now = Date.now();
  const key = buildPlaceKey(target);
  const existingRows = await listHistory();

  // 短时间内重复进入同一地点时合并更新访问时间与最新视角
  const recentSame = existingRows.find((item) => {
    const itemKey = buildPlaceKey(item);
    return itemKey === key && now - item.visitedAt <= MERGE_VISIT_WINDOW_MS;
  });

  if (recentSame) {
    const updated: HistoryRecord = {
      ...recentSame,
      heading: Math.round(target.heading),
      pitch: Math.round(target.pitch),
      fov: Math.round(target.fov),
      visitedAt: now,
      visitCount: (recentSame.visitCount || 1) + 1,
    };
    await db.put('history', updated);
    return updated;
  }

  const record: HistoryRecord = {
    id: `${key}::${now}`,
    placeId: target.placeId,
    name: target.name,
    localName: target.localName,
    country: target.country,
    countryCode: target.countryCode,
    city: target.city,
    category: target.category,
    summary: target.summary,
    lat: target.lat,
    lng: target.lng,
    heading: Math.round(target.heading),
    pitch: Math.round(target.pitch),
    fov: Math.round(target.fov),
    panoId: target.panoId ?? null,
    captureDate: target.captureDate,
    captureDateSource: target.captureDateSource,
    lastVerifiedAt: target.lastVerifiedAt,
    coordVerifiedAt: target.coordVerifiedAt,
    verificationStatus: target.verificationStatus,
    source: target.source,
    visitedAt: now,
    visitCount: 1,
  };

  await db.put('history', record);

  // 裁剪超过 100 条的旧历史
  const allAfter = await listHistory();
  if (allAfter.length > MAX_HISTORY_RECORDS) {
    const tx = db.transaction('history', 'readwrite');
    for (const stale of allAfter.slice(MAX_HISTORY_RECORDS)) {
      await tx.store.delete(stale.id);
    }
    await tx.done;
  }

  return record;
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('history', id);
}

export async function clearHistory(): Promise<void> {
  const db = await getDB();
  await db.clear('history');
}

// ---------- 在线地理编码缓存 ----------

export async function getGeoCache(queryKey: string): Promise<GeoCacheRecord | null> {
  const db = await getDB();
  const cached = await db.get('geocache', queryKey);
  if (!cached) return null;
  if (Date.now() - cached.cachedAt > GEOCACHE_TTL_MS) {
    await db.delete('geocache', queryKey);
    return null;
  }
  return cached;
}

export async function setGeoCache(record: GeoCacheRecord): Promise<void> {
  const db = await getDB();
  await db.put('geocache', record);
}

export async function clearGeoCache(): Promise<void> {
  const db = await getDB();
  await db.clear('geocache');
}

// ---------- 街景加载健康状态 ----------

export async function listFailedPlaceIds(): Promise<Set<string>> {
  const db = await getDB();
  const all = await db.getAll('placeHealth');
  return new Set(all.filter((r) => r.status === 'failed').map((r) => r.placeId));
}

export async function markPlaceHealth(
  placeId: string,
  status: 'failed' | 'ok',
  reason?: string
): Promise<void> {
  const db = await getDB();
  await db.put('placeHealth', {
    placeId,
    status,
    updatedAt: Date.now(),
    reason,
  });
}

export async function clearPlaceHealth(): Promise<void> {
  const db = await getDB();
  await db.clear('placeHealth');
}
