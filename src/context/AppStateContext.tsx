import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearHistory as dbClearHistory,
  deleteHistoryItem as dbDeleteHistoryItem,
  listFailedPlaceIds,
  listFavorites,
  listHistory,
  markPlaceHealth,
  recordVisit as dbRecordVisit,
  removeFavorite as dbRemoveFavorite,
  saveFavorite as dbSaveFavorite,
} from '../services/db';
import { loadSettings, resolveApiKey, saveSettings } from '../services/settings';
import type {
  ActiveStreetViewTarget,
  ContinentId,
  FavoriteRecord,
  HistoryRecord,
  OnlineGeoResult,
  PlaceCategory,
  RandomExploreMode,
  UserSettings,
} from '../types/place';

export interface MapViewState {
  center: [number, number];
  zoom: number;
  selectedCountryCode: string | null;
  categoryFilter: PlaceCategory | 'all';
}

export interface RandomConfigState {
  mode: RandomExploreMode;
  continent: ContinentId;
  countryCode: string;
  category: PlaceCategory;
}

export interface FavoritesFilterState {
  query: string;
  countryCode: string;
  sortBy: 'newest' | 'oldest' | 'country';
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppStateContextValue {
  isOnline: boolean;
  settings: UserSettings;
  updateSettings: (next: UserSettings) => void;
  apiKey: string;
  apiKeySource: 'env' | 'local' | 'none';
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  favorites: FavoriteRecord[];
  history: HistoryRecord[];
  failedPlaceIds: Set<string>;
  refreshLocalData: () => Promise<void>;
  saveFavorite: (target: ActiveStreetViewTarget) => Promise<FavoriteRecord>;
  removeFavorite: (id: string) => Promise<void>;
  recordVisit: (target: ActiveStreetViewTarget) => Promise<void>;
  deleteHistoryItem: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  reportPlaceFailed: (placeId: string, reason: string) => Promise<void>;
  // 跨页面导航返回时恢复状态的缓存
  homeSearchQuery: string;
  setHomeSearchQuery: (q: string) => void;
  homeOnlineResults: OnlineGeoResult[];
  setHomeOnlineResults: (rows: OnlineGeoResult[]) => void;
  mapViewState: MapViewState;
  setMapViewState: React.Dispatch<React.SetStateAction<MapViewState>>;
  randomConfig: RandomConfigState;
  setRandomConfig: React.Dispatch<React.SetStateAction<RandomConfigState>>;
  favoritesFilter: FavoritesFilterState;
  setFavoritesFilter: React.Dispatch<React.SetStateAction<FavoritesFilterState>>;
  // PWA 安装支持
  installPromptEvent: BeforeInstallPromptEvent | null;
  triggerInstallPrompt: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<FavoriteRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [failedPlaceIds, setFailedPlaceIds] = useState<Set<string>>(new Set());

  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const [homeOnlineResults, setHomeOnlineResults] = useState<OnlineGeoResult[]>([]);
  const [mapViewState, setMapViewState] = useState<MapViewState>({
    center: [24, 15],
    zoom: 2,
    selectedCountryCode: null,
    categoryFilter: 'all',
  });
  const [randomConfig, setRandomConfig] = useState<RandomConfigState>({
    mode: 'global',
    continent: 'asia',
    countryCode: 'JP',
    category: 'bustling-street',
  });
  const [favoritesFilter, setFavoritesFilter] = useState<FavoritesFilterState>({
    query: '',
    countryCode: 'all',
    sortBy: 'newest',
  });
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const refreshLocalData = useCallback(async () => {
    try {
      const [favs, hist, failed] = await Promise.all([
        listFavorites(),
        listHistory(),
        listFailedPlaceIds(),
      ]);
      setFavorites(favs);
      setHistory(hist);
      setFailedPlaceIds(failed);
    } catch {
      // IndexedDB 异常时保持页面可用
    }
  }, []);

  useEffect(() => {
    void refreshLocalData();
  }, [refreshLocalData]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const updateSettings = useCallback((next: UserSettings) => {
    const saved = saveSettings(next);
    setSettings(saved);
  }, []);

  const { key: apiKey, source: apiKeySource } = useMemo(
    () => resolveApiKey(settings),
    [settings]
  );

  const saveFavorite = useCallback(
    async (target: ActiveStreetViewTarget) => {
      const saved = await dbSaveFavorite(target);
      await refreshLocalData();
      return saved;
    },
    [refreshLocalData]
  );

  const removeFavorite = useCallback(
    async (id: string) => {
      await dbRemoveFavorite(id);
      await refreshLocalData();
    },
    [refreshLocalData]
  );

  const recordVisit = useCallback(
    async (target: ActiveStreetViewTarget) => {
      await dbRecordVisit(target);
      await refreshLocalData();
    },
    [refreshLocalData]
  );

  const deleteHistoryItem = useCallback(
    async (id: string) => {
      await dbDeleteHistoryItem(id);
      await refreshLocalData();
    },
    [refreshLocalData]
  );

  const clearHistory = useCallback(async () => {
    await dbClearHistory();
    await refreshLocalData();
  }, [refreshLocalData]);

  const reportPlaceFailed = useCallback(
    async (placeId: string, reason: string) => {
      await markPlaceHealth(placeId, 'failed', reason);
      await refreshLocalData();
    },
    [refreshLocalData]
  );

  const triggerInstallPrompt = useCallback(async () => {
    if (!installPromptEvent) return 'unavailable' as const;
    await installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPromptEvent(null);
    }
    return choice.outcome;
  }, [installPromptEvent]);

  const value: AppStateContextValue = {
    isOnline,
    settings,
    updateSettings,
    apiKey,
    apiKeySource,
    settingsOpen,
    setSettingsOpen,
    toastMessage,
    showToast,
    favorites,
    history,
    failedPlaceIds,
    refreshLocalData,
    saveFavorite,
    removeFavorite,
    recordVisit,
    deleteHistoryItem,
    clearHistory,
    reportPlaceFailed,
    homeSearchQuery,
    setHomeSearchQuery,
    homeOnlineResults,
    setHomeOnlineResults,
    mapViewState,
    setMapViewState,
    randomConfig,
    setRandomConfig,
    favoritesFilter,
    setFavoritesFilter,
    installPromptEvent,
    triggerInstallPrompt,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState 必须在 AppStateProvider 内使用');
  return ctx;
}
