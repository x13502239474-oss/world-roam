import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  KeyRound,
  Map as MapIcon,
  RefreshCw,
  Share2,
  Shuffle,
  Sliders,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { buildPlaceKey } from '../services/db';
import { pickRandomPlace } from '../services/randomExplore';
import {
  buildStreetViewRouteUrl,
  parseStreetViewQuery,
  placeToTarget,
  shareStreetViewTarget,
} from '../services/shareService';
import {
  buildEmbedStreetViewUrl,
  buildExternalStreetViewUrl,
  normalizeHeading,
} from '../services/streetViewUrl';
import type {
  ActiveStreetViewTarget,
  ContinentId,
  PlaceCategory,
  RandomExploreMode,
} from '../types/place';

const MAX_RANDOM_FAIL_RETRIES = 5;

function formatVisitedNow(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function StreetViewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isOnline,
    apiKey,
    favorites,
    history,
    failedPlaceIds,
    saveFavorite,
    removeFavorite,
    recordVisit,
    reportPlaceFailed,
    setSettingsOpen,
    showToast,
  } = useAppState();

  const routeState = (location.state || null) as { from?: string; target?: ActiveStreetViewTarget } | null;
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const parsedTarget = useMemo(() => {
    const fromUrl = parseStreetViewQuery(location.search);
    if (fromUrl) return fromUrl;
    if (routeState?.target) return routeState.target;
    return null;
  }, [location.search, routeState]);

  const randomMode = searchParams.get('rmode') as RandomExploreMode | null;
  const randomContinent = searchParams.get('rcont') as ContinentId | null;
  const randomCountry = searchParams.get('rcountry');
  const randomCategory = searchParams.get('rcat') as PlaceCategory | null;

  const [heading, setHeading] = useState<number>(parsedTarget?.heading ?? 0);
  const [pitch, setPitch] = useState<number>(parsedTarget?.pitch ?? 0);
  const [fov, setFov] = useState<number>(parsedTarget?.fov ?? 90);
  const [infoExpanded, setInfoExpanded] = useState<boolean>(true);
  const [povOpen, setPovOpen] = useState<boolean>(false);
  const [miniMapVisible, setMiniMapVisible] = useState<boolean>(false);
  const [iframeLoadError, setIframeLoadError] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [randomFailStreak, setRandomFailStreak] = useState<number>(0);
  const [visitedAt] = useState<number>(() => Date.now());

  const returnPathRef = useRef<string>(routeState?.from || '/');
  if (routeState?.from) {
    returnPathRef.current = routeState.from;
  }

  // 当切换新地点时同步初始视角并记录历史
  const lastRecordedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!parsedTarget) return;
    setHeading(parsedTarget.heading);
    setPitch(parsedTarget.pitch);
    setFov(parsedTarget.fov);
    setIframeLoadError(false);

    const recordKey = `${parsedTarget.placeId || 'coord'}:${parsedTarget.lat.toFixed(5)},${parsedTarget.lng.toFixed(5)}`;
    if (lastRecordedKeyRef.current !== recordKey) {
      lastRecordedKeyRef.current = recordKey;
      void recordVisit(parsedTarget);
    }
  }, [parsedTarget, recordVisit]);

  const liveTarget = useMemo<ActiveStreetViewTarget | null>(() => {
    if (!parsedTarget) return null;
    return {
      ...parsedTarget,
      heading: normalizeHeading(heading),
      pitch,
      fov,
    };
  }, [parsedTarget, heading, pitch, fov]);

  const placeKey = liveTarget ? buildPlaceKey(liveTarget) : '';
  const isFav = Boolean(placeKey && favorites.some((f) => f.id === placeKey));

  const embedUrl = useMemo(() => {
    if (!liveTarget || !apiKey) return '';
    return `${buildEmbedStreetViewUrl(liveTarget, apiKey)}&_r=${reloadNonce}`;
  }, [liveTarget, apiKey, reloadNonce]);

  const externalPanoUrl = useMemo(() => {
    if (!liveTarget) return '';
    return buildExternalStreetViewUrl(liveTarget);
  }, [liveTarget]);

  // 演示模式或迷你参考地图 Leaflet 容器
  const refMapEl = useRef<HTMLDivElement | null>(null);
  const refMapInstance = useRef<L.Map | null>(null);
  const refMarkerRef = useRef<L.Marker | null>(null);
  const shouldShowReferenceMap = Boolean(
    liveTarget && isOnline && (!apiKey || miniMapVisible)
  );
  const liveLat = liveTarget?.lat ?? null;
  const liveLng = liveTarget?.lng ?? null;

  useEffect(() => {
    if (!shouldShowReferenceMap || liveLat === null || liveLng === null || !refMapEl.current) {
      if (refMapInstance.current) {
        refMapInstance.current.remove();
        refMapInstance.current = null;
        refMarkerRef.current = null;
      }
      return;
    }

    if (!refMapInstance.current) {
      const map = L.map(refMapEl.current, {
        center: [liveLat, liveLng],
        zoom: 16,
        zoomControl: true,
        zoomAnimation: false,
        fadeAnimation: false,
      });

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      }).addTo(map);

      const marker = L.marker([liveLat, liveLng]).addTo(map);
      refMapInstance.current = map;
      refMarkerRef.current = marker;
    } else {
      refMapInstance.current.setView([liveLat, liveLng], refMapInstance.current.getZoom(), {
        animate: false,
      });
      refMarkerRef.current?.setLatLng([liveLat, liveLng]);
    }
  }, [shouldShowReferenceMap, liveLat, liveLng]);

  useEffect(() => {
    if (!refMarkerRef.current) return;
    const coneIcon = L.divIcon({
      className: 'wr-pov-cone',
      html: `<svg width="46" height="46" viewBox="0 0 46 46" style="transform: rotate(${Math.round(heading)}deg); transition: transform 0.2s ease;">
        <path d="M23 23 L10 4 A19 19 0 0 1 36 4 Z" fill="rgba(56,189,248,0.34)" stroke="#38bdf8" stroke-width="1.5"/>
        <circle cx="23" cy="23" r="6" fill="#0284c7" stroke="#f8fafc" stroke-width="2.2"/>
      </svg>`,
      iconSize: [46, 46],
      iconAnchor: [23, 23],
    });
    refMarkerRef.current.setIcon(coneIcon);
  }, [heading, shouldShowReferenceMap, liveLat, liveLng]);

  useEffect(() => {
    return () => {
      if (refMapInstance.current) {
        refMapInstance.current.remove();
        refMapInstance.current = null;
        refMarkerRef.current = null;
      }
    };
  }, []);

  if (!liveTarget) {
    return (
      <div className="sv-page" style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="card" style={{ padding: 24, maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 18 }}>未找到有效街景坐标</h1>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            分享链接参数不完整或坐标超出有效范围。
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            返回首页
          </button>
        </div>
      </div>
    );
  }

  const handleBack = () => {
    navigate(returnPathRef.current);
  };

  const handleToggleFavorite = async () => {
    if (isFav) {
      await removeFavorite(placeKey);
      showToast(`已取消收藏「${liveTarget.name}」`);
    } else {
      await saveFavorite(liveTarget);
      showToast(`已收藏「${liveTarget.name}」，同时保存当前视角`);
    }
  };

  const handleShare = async () => {
    const res = await shareStreetViewTarget(liveTarget);
    showToast(res.message);
  };

  const handleNextRandom = (extraFailedId?: string) => {
    const nextFailed = new Set(failedPlaceIds);
    if (extraFailedId) nextFailed.add(extraFailedId);

    const mode: RandomExploreMode = randomMode || 'global';
    const picked = pickRandomPlace(
      {
        mode,
        continent: randomContinent || undefined,
        countryCode: randomCountry || undefined,
        category: randomCategory || undefined,
      },
      {
        recentPlaceIds: history.slice(0, 12).map((h) => h.placeId || ''),
        excludePlaceId: liveTarget.placeId,
        failedPlaceIds: nextFailed,
      }
    );

    if (!picked.place) {
      showToast(picked.reason || '当前范围暂无更多可选地点');
      return;
    }

    const nextTarget = placeToTarget(picked.place);
    navigate(
      buildStreetViewRouteUrl(nextTarget, {
        randomMode: mode,
        continent: randomContinent || undefined,
        country: randomCountry || undefined,
        category: randomCategory || undefined,
      }),
      {
        replace: true,
        state: { from: returnPathRef.current, target: nextTarget },
      }
    );
  };

  const handleReportStreetViewFailure = async () => {
    setIframeLoadError(true);
    if (liveTarget.placeId) {
      await reportPlaceFailed(liveTarget.placeId, '用户反馈加载失败或无街景覆盖');
    }
    if (randomMode && randomFailStreak < MAX_RANDOM_FAIL_RETRIES) {
      setRandomFailStreak((n) => n + 1);
      showToast('已记录该地点加载异常，正在为您自动切换下一个可用街景...');
      handleNextRandom(liveTarget.placeId || undefined);
    } else {
      showToast('已记录加载异常，请重试或改用外部 Google 街景链接');
    }
  };

  const syncPovToRoute = (nextHeading: number, nextPitch: number, nextFov: number) => {
    const updated: ActiveStreetViewTarget = {
      ...liveTarget,
      heading: nextHeading,
      pitch: nextPitch,
      fov: nextFov,
    };
    navigate(
      buildStreetViewRouteUrl(updated, {
        randomMode: randomMode || undefined,
        continent: randomContinent || undefined,
        country: randomCountry || undefined,
        category: randomCategory || undefined,
      }),
      {
        replace: true,
        state: { from: returnPathRef.current, target: updated },
      }
    );
  };

  return (
    <div className="sv-page">
      {/* 顶部沉浸操作栏 */}
      <header className="sv-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleBack}
            aria-label="返回上一页"
          >
            <ArrowLeft size={16} />
            <span>返回</span>
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {liveTarget.name}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {liveTarget.country} · {liveTarget.city}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {apiKey && (
            <button
              type="button"
              className={`btn btn-sm ${miniMapVisible ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMiniMapVisible((v) => !v)}
              aria-label="切换参考地图"
            >
              <MapIcon size={15} />
              <span className="sv-btn-text">地图</span>
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm ${isFav ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => void handleToggleFavorite()}
            aria-label={isFav ? '取消收藏当前地点' : '收藏当前地点'}
          >
            <Bookmark size={15} fill={isFav ? 'currentColor' : 'none'} />
            <span>{isFav ? '已收藏' : '收藏'}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleShare()}
            aria-label="分享当前街景链接"
          >
            <Share2 size={15} />
            <span>分享</span>
          </button>
        </div>
      </header>

      {/* 中央街景视口 */}
      <main className="sv-viewport">
        {!isOnline ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div className="card" style={{ padding: 24, maxWidth: 460, textAlign: 'center' }}>
              <WifiOff size={36} color="#fbbf24" style={{ marginBottom: 10 }} />
              <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>离线状态无法加载真实街景</h2>
              <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                依据合规与真实性要求，本应用不会离线缓存或伪造街景图像。您仍可在下方查看该地点的真实坐标与本地记录，联网后点击重试即可加载 360° 街景。
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                <RefreshCw size={16} />
                <span>检查网络并重试</span>
              </button>
            </div>
          </div>
        ) : apiKey && !iframeLoadError ? (
          <>
            <iframe
              key={`${embedUrl}`}
              title={`${liveTarget.name} — 真实 360° 街景`}
              src={embedUrl}
              className="sv-iframe"
              allowFullScreen
              loading="eager"
              referrerPolicy="strict-origin-when-cross-origin"
              onError={() => void handleReportStreetViewFailure()}
            />
            {miniMapVisible && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  right: 12,
                  top: 12,
                  width: 240,
                  height: 180,
                  zIndex: 30,
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div ref={refMapEl} style={{ width: '100%', height: '100%' }} />
              </div>
            )}
          </>
        ) : apiKey && iframeLoadError ? (
          <div
            style={{
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div className="card" style={{ padding: 24, maxWidth: 480, textAlign: 'center' }}>
              <AlertTriangle size={34} color="#fbbf24" style={{ marginBottom: 10 }} />
              <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>该位置暂未加载出页内街景</h2>
              <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                可能原因：该坐标周边暂无 Google 街景覆盖、API Key 域名限制不匹配或网络受阻。绝不展示虚假替代画面。
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setIframeLoadError(false);
                    setReloadNonce((n) => n + 1);
                  }}
                >
                  <RefreshCw size={14} />
                  <span>手动重试</span>
                </button>
                <a
                  href={externalPanoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLink size={14} />
                  <span>在 Google 街景打开</span>
                </a>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleNextRandom()}
                >
                  <Shuffle size={14} />
                  <span>换一个地点</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* 免密钥诚实演示模式：左侧/上方真实位置参考地图 + 右侧/下方直达官方 360° 街景与配置入口 */
          <div
            style={{
              height: '100%',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 14,
              padding: 14,
              overflowY: 'auto',
              alignItems: 'stretch',
            }}
          >
            <div
              className="card"
              style={{
                position: 'relative',
                minHeight: 240,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  padding: '8px 12px',
                  background: '#0f172a',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: 12,
                  color: '#94a3b8',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>真实位置参考地图（非 360° 街景）</span>
                <span className="tabular-nums" style={{ color: '#7dd3fc' }}>
                  朝向 {Math.round(heading)}°
                </span>
              </div>
              <div ref={refMapEl} style={{ flex: 1, minHeight: 200 }} />
            </div>

            <div
              className="card"
              style={{
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 12,
              }}
            >
              <div className="badge badge-warning" style={{ alignSelf: 'flex-start' }}>
                当前未配置 Maps Embed API Key · 演示模式
              </div>
              <h2 style={{ margin: 0, fontSize: 19 }}>{liveTarget.name}</h2>
              {liveTarget.summary && (
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  {liveTarget.summary}
                </p>
              )}
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
                为坚持「绝不以静态图片或普通地图冒充街景」，未配置密钥时不嵌入模拟全景。您可以点击下方按钮免费免密钥直达 Google 官方 360° 街景，或在设置中填入受限制的免费 API Key 解锁页内沉浸街景。
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                <a
                  href={externalPanoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                >
                  <Compass size={17} />
                  <span>在 Google 街景中查看 360° 实景（免密钥）</span>
                  <ExternalLink size={15} />
                </a>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSettingsOpen(true)}
                >
                  <KeyRound size={16} />
                  <span>配置免费 Google API Key（页内直接嵌入）</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 底部街景信息栏与视角控制 */}
      <section className="sv-bottom-sheet" aria-label="街景信息与控制栏">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setInfoExpanded((v) => !v)}
            >
              {infoExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
              <span>{infoExpanded ? '收起信息' : '展开街景详情'}</span>
            </button>
            <button
              type="button"
              className={`btn btn-sm ${povOpen ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setPovOpen((v) => !v)}
            >
              <Sliders size={14} />
              <span>视角微调</span>
            </button>
            {apiKey && !iframeLoadError && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void handleReportStreetViewFailure()}
              >
                <AlertTriangle size={14} />
                <span>街景无法显示？</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href={externalPanoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              <ExternalLink size={14} />
              <span>外部街景</span>
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleNextRandom()}
            >
              <Shuffle size={14} />
              <span>再探索一个</span>
            </button>
          </div>
        </div>

        {povOpen && (
          <div
            className="card"
            style={{
              marginTop: 10,
              padding: 12,
              background: 'var(--bg-canvas)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }} className="tabular-nums">
                指南针方向 Heading：{Math.round(heading)}°
              </label>
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(heading)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setHeading(val);
                  syncPovToRoute(val, pitch, fov);
                }}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }} className="tabular-nums">
                俯仰角 Pitch：{pitch}°
              </label>
              <input
                type="range"
                min={-45}
                max={45}
                value={pitch}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setPitch(val);
                  syncPovToRoute(heading, val, fov);
                }}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 4 }} className="tabular-nums">
                视野范围 FOV：{fov}°
              </label>
              <input
                type="range"
                min={20}
                max={100}
                value={fov}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFov(val);
                  syncPovToRoute(heading, pitch, val);
                }}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        )}

        {infoExpanded && (
          <div
            style={{
              marginTop: 10,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '6px 14px',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>地点：</strong>
              {liveTarget.country} · {liveTarget.city} · {liveTarget.name}
              {liveTarget.localName ? `（${liveTarget.localName}）` : ''}
            </div>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>街景来源：</strong>
              {apiKey ? 'Google Maps Embed API (官方街景)' : liveTarget.source}
            </div>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>街景拍摄时间：</strong>
              {liveTarget.captureDate ? (
                <span style={{ color: '#86efac' }}>
                  {liveTarget.captureDate}（来源：{liveTarget.captureDateSource || '官方元数据'}）
                </span>
              ) : (
                <span style={{ color: '#fcd34d' }}>拍摄时间暂无法确认</span>
              )}
            </div>
            <div className="tabular-nums">
              <strong style={{ color: 'var(--text-primary)' }}>系统核验状态：</strong>
              {liveTarget.lastVerifiedAt
                ? `街景可用（核验于 ${liveTarget.lastVerifiedAt}）`
                : liveTarget.coordVerifiedAt
                ? `坐标已核（${liveTarget.coordVerifiedAt}）· 街景待密钥核验`
                : '外部检索坐标 · 待街景核验'}
            </div>
            <div className="tabular-nums">
              <strong style={{ color: 'var(--text-primary)' }}>本次访问时间：</strong>
              {formatVisitedNow(visitedAt)}
            </div>
            <div className="tabular-nums">
              <strong style={{ color: 'var(--text-primary)' }}>坐标与视角：</strong>
              {liveTarget.lat.toFixed(5)}, {liveTarget.lng.toFixed(5)} · {Math.round(heading)}°/{pitch}°/{fov}°
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
