import { Clock3, Compass, Eye, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { buildStreetViewRouteUrl } from '../services/shareService';
import type { HistoryRecord } from '../types/place';

function formatVisitTime(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function HistoryPage() {
  const navigate = useNavigate();
  const { history, deleteHistoryItem, clearHistory, showToast } = useAppState();
  const [confirmClear, setConfirmClear] = useState(false);

  const reopenHistoryItem = (item: HistoryRecord) => {
    const target = {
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
    };
    navigate(buildStreetViewRouteUrl(target), {
      state: { from: '/history', target },
    });
  };

  return (
    <div className="page-container">
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>浏览记录</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            自动保存最近 100 条探索足迹，15 分钟内重复进入同地点自动合并
          </p>
        </div>

        {history.length > 0 && (
          <div style={{ display: 'flex', gap: 8 }}>
            {!confirmClear ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={14} />
                <span>清空全部历史</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    await clearHistory();
                    setConfirmClear(false);
                    showToast('已清空全部浏览记录');
                  }}
                >
                  确认清空
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmClear(false)}
                >
                  取消
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {history.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <Clock3 size={32} color="#64748b" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>暂无浏览记录</div>
          <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            每次打开街景地点时会自动记录您的浏览时间与视角，刷新或重启浏览器均会保留。
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/random')}>
            开始随机漫游
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {history.map((item) => (
            <article
              key={item.id}
              className="card"
              style={{
                padding: 14,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <span className="badge badge-accent">{item.country} · {item.city}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }} className="tabular-nums">
                    {formatVisitTime(item.visitedAt)}
                  </span>
                  {item.visitCount > 1 && (
                    <span className="badge badge-neutral tabular-nums">已访问 {item.visitCount} 次</span>
                  )}
                </div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{item.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, display: 'inline-flex', alignItems: 'center', gap: 5 }} className="tabular-nums">
                  <Eye size={12} />
                  <span>视角：方向 {item.heading}° · 俯仰 {item.pitch}° · 视野 {item.fov}°</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => reopenHistoryItem(item)}
                >
                  <Compass size={14} />
                  <span>再次进入</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={`删除历史 ${item.name}`}
                  onClick={async () => {
                    await deleteHistoryItem(item.id);
                    showToast(`已删除「${item.name}」的记录`);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
