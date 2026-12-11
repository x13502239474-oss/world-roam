import { Compass, Filter, Globe2, MapPin, Shuffle } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { CONTINENT_LABELS, COUNTRIES } from '../data/countries';
import { CATEGORY_LABELS, CURATED_PLACES } from '../data/places';
import { getMatchingPlaces, pickRandomPlace } from '../services/randomExplore';
import { buildStreetViewRouteUrl, placeToTarget } from '../services/shareService';
import type { ContinentId, PlaceCategory, RandomExploreMode } from '../types/place';

const MODE_OPTIONS: Array<{ id: RandomExploreMode; label: string; desc: string }> = [
  { id: 'global', label: '全球随机', desc: '从全球已收录真实街景地点随机漫游' },
  { id: 'continent', label: '按大洲随机', desc: '锁定特定大洲进行随机街景探索' },
  { id: 'country', label: '按国家随机', desc: '先选国家，再从该国精选地点抽取' },
  { id: 'category', label: '按类型随机', desc: '只看繁华街道、古镇、海岸或自然风光' },
];

export function RandomExplorePage() {
  const navigate = useNavigate();
  const { randomConfig, setRandomConfig, history, failedPlaceIds, settings, showToast } = useAppState();

  const availableCountries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of CURATED_PLACES) {
      if (p.verificationStatus !== 'unavailable') {
        counts.set(p.countryCode, (counts.get(p.countryCode) || 0) + 1);
      }
    }
    return COUNTRIES.filter((c) => (counts.get(c.code) || 0) > 0).map((c) => ({
      ...c,
      count: counts.get(c.code) || 0,
    }));
  }, []);

  const candidatePool = useMemo(
    () =>
      getMatchingPlaces(
        {
          mode: randomConfig.mode,
          continent: randomConfig.continent,
          countryCode: randomConfig.countryCode,
          category: randomConfig.category,
        },
        failedPlaceIds
      ),
    [randomConfig, failedPlaceIds]
  );

  const recentIds = useMemo(
    () => history.slice(0, 15).map((h) => h.placeId || ''),
    [history]
  );

  const unvisitedCount = useMemo(
    () => candidatePool.filter((p) => !recentIds.includes(p.id)).length,
    [candidatePool, recentIds]
  );

  const handleLaunchRandom = () => {
    const picked = pickRandomPlace(
      {
        mode: randomConfig.mode,
        continent: randomConfig.continent,
        countryCode: randomConfig.countryCode,
        category: randomConfig.category,
      },
      {
        recentPlaceIds: recentIds,
        failedPlaceIds,
      }
    );

    if (!picked.place) {
      showToast(picked.reason || '当前条件下暂无可用地点');
      return;
    }

    if (picked.relaxedHistory) {
      showToast('您近期已逛遍该组精选地点，已自动放宽防重复池继续探索');
    }

    const target = placeToTarget(picked.place, { fov: settings.defaultFov });
    navigate(
      buildStreetViewRouteUrl(target, {
        randomMode: randomConfig.mode,
        continent: randomConfig.continent,
        country: randomConfig.countryCode,
        category: randomConfig.category,
      }),
      { state: { from: '/random', target } }
    );
  };

  return (
    <div className="page-container">
      <header style={{ marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>随机探索</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
          所有随机坐标均来自真实精选地点库，内置近期访问防重复机制，绝不随机生成空白经纬度
        </p>
      </header>

      {/* 模式选择 */}
      <section className="cards-grid" style={{ marginBottom: 20 }}>
        {MODE_OPTIONS.map((opt) => {
          const active = randomConfig.mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className="card"
              onClick={() => setRandomConfig((prev) => ({ ...prev, mode: opt.id }))}
              style={{
                padding: 16,
                textAlign: 'left',
                borderColor: active ? 'rgba(56, 189, 248, 0.6)' : 'var(--border-subtle)',
                background: active ? 'rgba(56, 189, 248, 0.1)' : 'var(--bg-surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontWeight: 700, fontSize: 15.5 }}>{opt.label}</span>
                {active && <span className="badge badge-accent">已选中</span>}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{opt.desc}</div>
            </button>
          );
        })}
      </section>

      {/* 子条件筛选面板 */}
      {randomConfig.mode === 'continent' && (
        <section className="card" style={{ padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Globe2 size={16} color="#38bdf8" />
            <span>选择目标大洲</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(CONTINENT_LABELS) as ContinentId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                className={`chip ${randomConfig.continent === cid ? 'active' : ''}`}
                onClick={() => setRandomConfig((prev) => ({ ...prev, continent: cid }))}
              >
                {CONTINENT_LABELS[cid]}
              </button>
            ))}
          </div>
        </section>
      )}

      {randomConfig.mode === 'country' && (
        <section className="card" style={{ padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={16} color="#38bdf8" />
            <span>选择目标国家 / 地区</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {availableCountries.map((c) => (
              <button
                key={c.code}
                type="button"
                className={`chip ${randomConfig.countryCode === c.code ? 'active' : ''}`}
                onClick={() => setRandomConfig((prev) => ({ ...prev, countryCode: c.code }))}
              >
                <span>{c.nameZh}</span>
                <span style={{ opacity: 0.7 }} className="tabular-nums">({c.count})</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {randomConfig.mode === 'category' && (
        <section className="card" style={{ padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Filter size={16} color="#38bdf8" />
            <span>选择地点类型</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(CATEGORY_LABELS) as PlaceCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${randomConfig.category === cat ? 'active' : ''}`}
                onClick={() => setRandomConfig((prev) => ({ ...prev, category: cat }))}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 汇总与出发按钮 */}
      <section className="hero-panel" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>当前候选地点池</div>
            <div style={{ fontSize: 24, fontWeight: 800, marginTop: 2 }} className="tabular-nums">
              {candidatePool.length} 处真实地点
            </div>
            <div style={{ fontSize: 12.5, color: '#7dd3fc', marginTop: 4 }} className="tabular-nums">
              防重复保护：其中 {unvisitedCount} 处最近尚未探索
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: 52, padding: '0 26px', fontSize: 16 }}
            disabled={candidatePool.length === 0}
            onClick={handleLaunchRandom}
          >
            <Shuffle size={18} />
            <span>带我去世界某处</span>
            <Compass size={18} />
          </button>
        </div>
      </section>
    </div>
  );
}
