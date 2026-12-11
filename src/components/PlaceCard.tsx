import { Bookmark, CheckCircle2, Clock, Compass, MapPin } from 'lucide-react';
import { CATEGORY_LABELS, VERIFICATION_LABELS } from '../data/places';
import { useAppState } from '../context/AppStateContext';
import { buildPlaceKey } from '../services/db';
import { placeToTarget } from '../services/shareService';
import type { Place } from '../types/place';

interface PlaceCardProps {
  place: Place;
  onEnterStreetView: (place: Place) => void;
}

export function PlaceCard({ place, onEnterStreetView }: PlaceCardProps) {
  const { favorites, saveFavorite, removeFavorite, showToast } = useAppState();
  const target = placeToTarget(place);
  const key = buildPlaceKey(target);
  const isFav = favorites.some((f) => f.id === key);

  const toggleFavorite = async () => {
    if (isFav) {
      await removeFavorite(key);
      showToast(`已取消收藏「${place.name}」`);
    } else {
      await saveFavorite(target);
      showToast(`已收藏「${place.name}」`);
    }
  };

  return (
    <article className="place-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
            <span className="badge badge-accent">{place.country} · {place.city}</span>
            <span className="badge badge-neutral">{CATEGORY_LABELS[place.category]}</span>
          </div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.35 }}>
            {place.name}
          </h3>
          {place.localName && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              当地名称：{place.localName}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label={isFav ? `取消收藏 ${place.name}` : `收藏 ${place.name}`}
          onClick={toggleFavorite}
          style={{
            minWidth: 38,
            padding: '0 8px',
            color: isFav ? '#38bdf8' : 'var(--text-secondary)',
            borderColor: isFav ? 'rgba(56, 189, 248, 0.4)' : 'var(--border-subtle)',
          }}
        >
          <Bookmark size={16} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
        {place.summary}
      </p>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} className="tabular-nums">
          <MapPin size={13} />
          {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Clock size={13} />
          {place.captureDate ? `拍摄：${place.captureDate}` : '拍摄时间暂无法确认'}
        </span>
        <span
          className={`badge ${
            place.verificationStatus === 'verified' ? 'badge-success' : 'badge-warning'
          }`}
          style={{ padding: '1px 7px', fontSize: 11 }}
        >
          <CheckCircle2 size={11} />
          {VERIFICATION_LABELS[place.verificationStatus]}
        </span>
      </div>

      <div style={{ marginTop: 'auto', paddingTop: 4 }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          onClick={() => onEnterStreetView(place)}
        >
          <Compass size={16} />
          <span>进入真实街景</span>
        </button>
      </div>
    </article>
  );
}
