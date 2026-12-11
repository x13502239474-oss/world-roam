import { Bookmark, Compass, Eye, MapPin, Search, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { buildStreetViewRouteUrl } from '../services/shareService';
import type { FavoriteRecord } from '../types/place';

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function FavoritesPage() {
  const navigate = useNavigate();
  const { favorites, removeFavorite, favoritesFilter, setFavoritesFilter, showToast } = useAppState();

  const countries = useMemo(() => {
    const set = new Set<string>();
    for (const f of favorites) set.add(f.country);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [favorites]);

  const visibleFavorites = useMemo(() => {
    const q = favoritesFilter.query.trim().toLowerCase();
    const list = favorites.filter((item) => {
      if (favoritesFilter.countryCode !== 'all' && item.country !== favoritesFilter.countryCode) {
        return false;
      }
      if (!q) return true;
      return `${item.name} ${item.country} ${item.city}`.toLowerCase().includes(q);
    });

    const sorted = [...list];
    if (favoritesFilter.sortBy === 'oldest') {
      sorted.sort((a, b) => a.savedAt - b.savedAt);
    } else if (favoritesFilter.sortBy === 'country') {
      sorted.sort((a, b) => a.country.localeCompare(b.country, 'zh-CN') || b.savedAt - a.savedAt);
    } else {
      sorted.sort((a, b) => b.savedAt - a.savedAt);
    }
    return sorted;
  }, [favorites, favoritesFilter]);

  const enterSavedFavorite = (fav: FavoriteRecord) => {
    const target = {
      placeId: fav.placeId,
      name: fav.name,
      localName: fav.localName,
      country: fav.country,
      countryCode: fav.countryCode,
      city: fav.city,
      category: fav.category,
      summary: fav.summary,
      lat: fav.lat,
      lng: fav.lng,
      heading: fav.heading,
      pitch: fav.pitch,
      fov: fav.fov,
      panoId: fav.panoId,
      verificationStatus: fav.verificationStatus,
      lastVerifiedAt: fav.lastVerifiedAt,
      coordVerifiedAt: fav.coordVerifiedAt,
      captureDate: fav.captureDate,
      captureDateSource: fav.captureDateSource,
      source: fav.source,
    };
    navigate(buildStreetViewRouteUrl(target), {
      state: { from: '/favorites', target },
    });
  };

  return (
    <div className="page-container">
      <header style={{ marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>我的收藏</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
          所有收藏与视角参数（方向、俯仰角、视野）均持久化保存在本机 IndexedDB 中，离线也可随时查看
        </p>
      </header>

      {favorites.length > 0 && (
        <section className="card" style={{ padding: 14, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                className="input-field"
                value={favoritesFilter.query}
                onChange={(e) =>
                  setFavoritesFilter((prev) => ({ ...prev, query: e.target.value }))
                }
                placeholder="搜索收藏地点、城市或国家"
                aria-label="搜索收藏地点"
                style={{ paddingLeft: 36 }}
              />
            </div>

            <select
              className="input-field"
              style={{ width: 'auto', minWidth: 130 }}
              aria-label="排序方式"
              value={favoritesFilter.sortBy}
              onChange={(e) =>
                setFavoritesFilter((prev) => ({
                  ...prev,
                  sortBy: e.target.value as 'newest' | 'oldest' | 'country',
                }))
              }
            >
              <option value="newest">按收藏时间（最新）</option>
              <option value="oldest">按收藏时间（最早）</option>
              <option value="country">按国家排序</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className={`chip ${favoritesFilter.countryCode === 'all' ? 'active' : ''}`}
              onClick={() =>
                setFavoritesFilter((prev) => ({ ...prev, countryCode: 'all' }))
              }
            >
              全部国家 ({favorites.length})
            </button>
            {countries.map((countryName) => (
              <button
                key={countryName}
                type="button"
                className={`chip ${favoritesFilter.countryCode === countryName ? 'active' : ''}`}
                onClick={() =>
                  setFavoritesFilter((prev) => ({ ...prev, countryCode: countryName }))
                }
              >
                {countryName}
              </button>
            ))}
          </div>
        </section>
      )}

      {favorites.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <Bookmark size={32} color="#64748b" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>还没有收藏任何街景地点</div>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            在任意街景画面或推荐卡片点击「收藏」按钮，系统会自动记住地点坐标与您喜欢的观察方向。
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            去发现全球街景
          </button>
        </div>
      ) : visibleFavorites.length === 0 ? (
        <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
          当前筛选条件下没有匹配的收藏地点。
        </div>
      ) : (
        <div className="cards-grid">
          {visibleFavorites.map((fav) => (
            <article key={fav.id} className="place-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <span className="badge badge-accent">{fav.country} · {fav.city}</span>
                  <h2 style={{ margin: '6px 0 0', fontSize: 16, fontWeight: 700 }}>{fav.name}</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={`取消收藏 ${fav.name}`}
                  onClick={async () => {
                    await removeFavorite(fav.id);
                    showToast(`已取消收藏「${fav.name}」`);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>

              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="tabular-nums">
                  <MapPin size={13} />
                  {fav.lat.toFixed(4)}, {fav.lng.toFixed(4)}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="tabular-nums">
                  <Eye size={13} />
                  保存视角：方向 {fav.heading}° · 俯仰 {fav.pitch}° · 视野 {fav.fov}°
                </span>
                <span style={{ color: 'var(--text-muted)' }} className="tabular-nums">
                  收藏于 {formatDateTime(fav.savedAt)}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: 'auto' }}
                onClick={() => enterSavedFavorite(fav)}
              >
                <Compass size={16} />
                <span>恢复视角进入街景</span>
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
