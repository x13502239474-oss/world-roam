import {
  ArrowRight,
  Clock3,
  Compass,
  ExternalLink,
  Globe,
  KeyRound,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlaceCard } from '../components/PlaceCard';
import { useAppState } from '../context/AppStateContext';
import { DATASET_META } from '../data/places';
import { getDailyRecommendations, getLocalDateKey } from '../services/dailyRecommendations';
import { pickRandomPlace } from '../services/randomExplore';
import { searchCuratedPlaces, searchNominatimGlobal } from '../services/searchService';
import { buildStreetViewRouteUrl, placeToTarget } from '../services/shareService';
import { buildExternalSearchUrls } from '../services/streetViewUrl';
import type { OnlineGeoResult, Place } from '../types/place';

const QUICK_SEARCH_EXAMPLES = [
  '日本',
  '东京',
  '东京涩谷',
  '美国纽约',
  '法国巴黎',
  '新加坡滨海湾',
  '瑞士劳特布龙嫩',
];

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

export function HomePage() {
  const navigate = useNavigate();
  const {
    apiKey,
    settings,
    setSettingsOpen,
    homeSearchQuery,
    setHomeSearchQuery,
    homeOnlineResults,
    setHomeOnlineResults,
    history,
    failedPlaceIds,
    showToast,
  } = useAppState();

  const [debouncedQuery, setDebouncedQuery] = useState(homeSearchQuery);
  const [onlineSearching, setOnlineSearching] = useState(false);
  const [onlineNotice, setOnlineNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(homeSearchQuery);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [homeSearchQuery]);

  const localResults = useMemo(
    () => searchCuratedPlaces(debouncedQuery),
    [debouncedQuery]
  );

  const dailyPlaces = useMemo(
    () => getDailyRecommendations(getLocalDateKey(), 6),
    []
  );

  const enterCuratedPlace = (place: Place) => {
    const target = placeToTarget(place, {
      fov: settings.defaultFov,
    });
    navigate(buildStreetViewRouteUrl(target), {
      state: { from: '/', target },
    });
  };

  const enterOnlineResult = (item: OnlineGeoResult) => {
    const target = {
      placeId: null,
      name: item.name,
      country: item.country,
      countryCode: item.countryCode,
      city: item.city,
      lat: item.lat,
      lng: item.lng,
      heading: 0,
      pitch: settings.defaultPitch,
      fov: settings.defaultFov,
      panoId: null,
      verificationStatus: 'pending' as const,
      lastVerifiedAt: null,
      coordVerifiedAt: null,
      captureDate: null,
      captureDateSource: null,
      source: 'OpenStreetMap Nominatim',
    };
    navigate(buildStreetViewRouteUrl(target), {
      state: { from: '/', target },
    });
  };

  const handleGlobalRandom = () => {
    const picked = pickRandomPlace(
      { mode: 'global' },
      {
        recentPlaceIds: history.slice(0, 12).map((h) => h.placeId || ''),
        failedPlaceIds,
      }
    );
    if (!picked.place) {
      showToast(picked.reason || '暂无可随机探索的地点');
      return;
    }
    const target = placeToTarget(picked.place, { fov: settings.defaultFov });
    navigate(buildStreetViewRouteUrl(target, { randomMode: 'global' }), {
      state: { from: '/', target },
    });
  };

  const handleExplicitOnlineSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? homeSearchQuery).trim();
    if (!q) {
      showToast('请先输入国家、城市或街道名称');
      return;
    }
    if (!settings.enableOnlineGeocoding) {
      setOnlineNotice('您已在设置中关闭在线地理编码，当前仅搜索本地精选库。');
      return;
    }
    setOnlineSearching(true);
    setOnlineNotice(null);
    const resp = await searchNominatimGlobal(q);
    setOnlineSearching(false);
    setHomeOnlineResults(resp.results);
    if (resp.status !== 'ok') {
      setOnlineNotice(resp.message || '未能在线定位该地点。');
    } else if (resp.fromCache) {
      setOnlineNotice('已命中本机缓存的公开地理坐标（数据来源：© OpenStreetMap）。');
    } else {
      setOnlineNotice('已通过 OpenStreetMap 公开地理编码定位（请留意：部分偏远街巷可能尚无 Google 街景覆盖）。');
    }
  };

  const trimmedQuery = homeSearchQuery.trim();
  const extSearchUrls = buildExternalSearchUrls(trimmedQuery || '全球街景');

  return (
    <div className="page-container">
      {/* 顶部区域 */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="./favicon.svg"
            alt="世界漫游"
            width={40}
            height={40}
            style={{ borderRadius: 10 }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '0.02em' }}>
                世界漫游
              </h1>
              <span className="badge badge-accent tabular-nums">
                {DATASET_META.totalCount} 精选地点
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              足不出户，探索真实世界。
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSettingsOpen(true)}
          aria-label="打开设置"
        >
          <Settings size={16} />
          <span>设置</span>
        </button>
      </header>

      {/* 未配置密钥时的友好提示条（不阻断使用） */}
      {!apiKey && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            marginBottom: 16,
            background: 'rgba(56, 189, 248, 0.08)',
            borderColor: 'rgba(56, 189, 248, 0.28)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#bae6fd' }}>
            <KeyRound size={17} style={{ flexShrink: 0 }} />
            <span>
              当前以<strong>免密钥演示模式</strong>运行：可自由搜索、浏览世界地图及直达官方 360° 街景；配置免费 Google Maps Embed API Key 后可直接在页内嵌入全景视窗。
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            去配置密钥
          </button>
        </div>
      )}

      {/* 全球搜索 + 随机探索主面板 */}
      <section className="hero-panel" aria-label="全球搜索与快速探索">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleExplicitOnlineSearch();
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="search"
              className="input-field"
              value={homeSearchQuery}
              onChange={(e) => {
                setHomeSearchQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setHomeOnlineResults([]);
                  setOnlineNotice(null);
                }
              }}
              placeholder="搜索国家、城市、街道或地标（如：东京涩谷、瑞士劳特布龙嫩）"
              aria-label="搜索全球真实街景地点"
              style={{ paddingLeft: 42, paddingRight: homeSearchQuery ? 40 : 14 }}
            />
            {homeSearchQuery && (
              <button
                type="button"
                aria-label="清空搜索词"
                onClick={() => {
                  setHomeSearchQuery('');
                  setHomeOnlineResults([]);
                  setOnlineNotice(null);
                }}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 28,
                  height: 28,
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--text-muted)',
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-secondary"
            disabled={onlineSearching}
          >
            <Globe size={16} />
            <span>{onlineSearching ? '定位中...' : '全网定位搜索'}</span>
          </button>
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {QUICK_SEARCH_EXAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              className={`chip ${homeSearchQuery === sample ? 'active' : ''}`}
              onClick={() => {
                setHomeSearchQuery(sample);
                setDebouncedQuery(sample);
              }}
            >
              {sample}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: '1 1 220px', minHeight: 48, fontSize: 15 }}
            onClick={handleGlobalRandom}
          >
            <Compass size={18} />
            <span>带我去世界某处</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/random')}
          >
            按大洲 / 国家 / 类型随机
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/map')}
          >
            打开世界地图
          </button>
        </div>
      </section>

      {/* 搜索结果区 */}
      {trimmedQuery && (
        <section style={{ marginBottom: 28 }} aria-label="搜索结果">
          <div className="section-header">
            <div>
              <h2 className="section-title">
                <Search size={18} color="#38bdf8" />
                <span>搜索结果：「{trimmedQuery}」</span>
              </h2>
              <p className="section-sub">
                本地精选库匹配 {localResults.length} 处
                {homeOnlineResults.length > 0 ? ` · 全网地理编码匹配 ${homeOnlineResults.length} 处` : ''}
              </p>
            </div>
            {localResults.length === 0 && !onlineSearching && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleExplicitOnlineSearch()}
              >
                用全网地理编码查找
              </button>
            )}
          </div>

          {onlineNotice && (
            <div
              className="card"
              style={{
                padding: '10px 14px',
                marginBottom: 12,
                fontSize: 13,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span>{onlineNotice}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                地理编码数据：© OpenStreetMap contributors
              </span>
            </div>
          )}

          {localResults.length > 0 && (
            <div className="cards-grid" style={{ marginBottom: 16 }}>
              {localResults.slice(0, 12).map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  onEnterStreetView={enterCuratedPlace}
                />
              ))}
            </div>
          )}

          {homeOnlineResults.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <h3 style={{ fontSize: 15, margin: '0 0 10px', color: '#7dd3fc' }}>
                全网地理坐标定位结果（来自 OpenStreetMap Nominatim）
              </h3>
              <div className="cards-grid">
                {homeOnlineResults.map((item) => (
                  <article key={item.id} className="place-card">
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge badge-accent">{item.country} · {item.city}</span>
                      <span className="badge badge-warning">待街景实时验证</span>
                    </div>
                    <h4 style={{ margin: 0, fontSize: 15.5 }}>{item.name}</h4>
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {item.displayName}
                    </p>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }} className="tabular-nums">
                      坐标：{item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ marginTop: 'auto' }}
                      onClick={() => enterOnlineResult(item)}
                    >
                      <Compass size={16} />
                      <span>定位并进入街景</span>
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}

          {localResults.length === 0 && homeOnlineResults.length === 0 && !onlineSearching && (
            <div className="card" style={{ padding: 20 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>
                本地精选库暂未收录「{trimmedQuery}」
              </div>
              <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                为遵守 OpenStreetMap 公共服务限流政策，我们不会在您打字时自动刷请求。您可以点击下方「全网地理定位」发起真实坐标查询，或直接前往外部地图搜索。
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleExplicitOnlineSearch()}
                >
                  发起全网地理定位
                </button>
                <a
                  href={extSearchUrls.googleMaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLink size={14} />
                  <span>在 Google 地图中搜索</span>
                </a>
                <a
                  href={extSearchUrls.openStreetMap}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  <ExternalLink size={14} />
                  <span>在 OpenStreetMap 中搜索</span>
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 最近探索 */}
      {history.length > 0 && (
        <section style={{ marginBottom: 28 }} aria-label="最近探索">
          <div className="section-header">
            <div>
              <h2 className="section-title">
                <Clock3 size={18} color="#38bdf8" />
                <span>最近探索</span>
              </h2>
              <p className="section-sub">继续刚才的街景脚步，保留本机记录</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/history')}
            >
              <span>全部记录</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 6 }}>
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                className="card"
                onClick={() =>
                  navigate(
                    buildStreetViewRouteUrl({
                      placeId: item.placeId,
                      name: item.name,
                      localName: item.localName,
                      country: item.country,
                      countryCode: item.countryCode,
                      city: item.city,
                      category: item.category,
                      summary: item.summary,
                      lat: item.lat,
                      lng: item.lng,
                      heading: item.heading,
                      pitch: item.pitch,
                      fov: item.fov,
                      panoId: item.panoId,
                      verificationStatus: item.verificationStatus,
                      lastVerifiedAt: item.lastVerifiedAt,
                      coordVerifiedAt: item.coordVerifiedAt,
                      captureDate: item.captureDate,
                      captureDateSource: item.captureDateSource,
                      source: item.source,
                    }),
                    { state: { from: '/' } }
                  )
                }
                style={{
                  minWidth: 220,
                  maxWidth: 250,
                  padding: 14,
                  textAlign: 'left',
                  flexShrink: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className="badge badge-accent">{item.country} · {item.city}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }} className="tabular-nums">
                    {formatShortTime(item.visitedAt)}
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.35 }}>{item.name}</div>
                <div style={{ fontSize: 12, color: '#7dd3fc', marginTop: 'auto' }}>
                  重新进入街景 →
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 每日世界推荐 */}
      <section aria-label="每日世界推荐">
        <div className="section-header">
          <div>
            <h2 className="section-title">
              <Sparkles size={18} color="#38bdf8" />
              <span>每日世界推荐</span>
            </h2>
            <p className="section-sub">
              {getLocalDateKey()} 精选轮换 · 涵盖繁华商业街、古镇、海岸与自然地标
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/map')}
          >
            <span>地图全览</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="cards-grid">
          {dailyPlaces.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              onEnterStreetView={enterCuratedPlace}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
