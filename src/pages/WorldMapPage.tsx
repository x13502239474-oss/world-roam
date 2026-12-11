import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Compass, ExternalLink, Layers, MapPin, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import { useAppState } from '../context/AppStateContext';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_BY_ISO_NUMERIC, normalizeIsoNumeric } from '../data/countries';
import { CATEGORY_LABELS, CURATED_PLACES } from '../data/places';
import { buildStreetViewRouteUrl, placeToTarget } from '../services/shareService';
import { buildExternalSearchUrls } from '../services/streetViewUrl';
import type { Place, PlaceCategory } from '../types/place';

const COUNTRIES_GEO = feature(
  worldAtlas as unknown as Parameters<typeof feature>[0],
  (worldAtlas as unknown as { objects: { countries: Parameters<typeof feature>[1] } }).objects.countries
) as unknown as FeatureCollection<Geometry, { name?: string }>;

function createPinIcon(isSelected: boolean): L.DivIcon {
  const fill = isSelected ? '#f59e0b' : '#38bdf8';
  const stroke = isSelected ? '#fef3c7' : '#e0f2fe';
  return L.divIcon({
    className: 'wr-custom-pin',
    html: `<svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="6" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/></svg>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export function WorldMapPage() {
  const navigate = useNavigate();
  const { mapViewState, setMapViewState, settings, updateSettings } = useAppState();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const selectedCodeRef = useRef<string | null>(mapViewState.selectedCountryCode);

  selectedCodeRef.current = mapViewState.selectedCountryCode;

  const placesByCountry = useMemo(() => {
    const map = new Map<string, Place[]>();
    for (const p of CURATED_PLACES) {
      const list = map.get(p.countryCode) || [];
      list.push(p);
      map.set(p.countryCode, list);
    }
    return map;
  }, []);

  const filteredPlaces = useMemo(() => {
    if (mapViewState.categoryFilter === 'all') return CURATED_PLACES;
    return CURATED_PLACES.filter((p) => p.category === mapViewState.categoryFilter);
  }, [mapViewState.categoryFilter]);

  const selectedCountryMeta = useMemo(() => {
    if (!mapViewState.selectedCountryCode) return null;
    return COUNTRY_BY_CODE.get(mapViewState.selectedCountryCode) || null;
  }, [mapViewState.selectedCountryCode]);

  const selectedCountryPlaces = useMemo(() => {
    if (!mapViewState.selectedCountryCode) return [];
    return filteredPlaces.filter((p) => p.countryCode === mapViewState.selectedCountryCode);
  }, [filteredPlaces, mapViewState.selectedCountryCode]);

  const groupedByCity = useMemo(() => {
    const groups = new Map<string, Place[]>();
    for (const p of selectedCountryPlaces) {
      const list = groups.get(p.city) || [];
      list.push(p);
      groups.set(p.city, list);
    }
    return Array.from(groups.entries());
  }, [selectedCountryPlaces]);

  const enterStreetView = (place: Place) => {
    const target = placeToTarget(place, { fov: settings.defaultFov });
    navigate(buildStreetViewRouteUrl(target), {
      state: { from: '/map', target },
    });
  };

  // 初始化 Leaflet 地图（仅挂载一次，卸载时记住 center/zoom）
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: mapViewState.center,
      zoom: mapViewState.zoom,
      minZoom: 2,
      maxZoom: 18,
      worldCopyJump: true,
      zoomAnimation: false,
      fadeAnimation: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map);

    const geoLayer = L.geoJSON(COUNTRIES_GEO, {
      style: (feat) => {
        const iso = normalizeIsoNumeric(feat?.id);
        const meta = COUNTRY_BY_ISO_NUMERIC.get(iso);
        const hasPlaces = meta ? (placesByCountry.get(meta.code)?.length || 0) > 0 : false;
        const isSelected = Boolean(meta && meta.code === selectedCodeRef.current);
        if (isSelected) {
          return {
            color: '#38bdf8',
            weight: 2,
            fillColor: '#0284c7',
            fillOpacity: 0.38,
          };
        }
        return {
          color: hasPlaces ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.25)',
          weight: hasPlaces ? 1.2 : 0.7,
          fillColor: hasPlaces ? '#0ea5e9' : '#334155',
          fillOpacity: hasPlaces ? 0.16 : 0.08,
        };
      },
      onEachFeature: (feat, layer) => {
        const iso = normalizeIsoNumeric(feat.id);
        const meta = COUNTRY_BY_ISO_NUMERIC.get(iso);
        const label = meta
          ? `${meta.nameZh}（已收录 ${placesByCountry.get(meta.code)?.length || 0} 处）`
          : `${feat.properties?.name || '该地区'}（暂未收录精选地点）`;
        layer.bindTooltip(label, { sticky: true });

        layer.on('click', () => {
          if (meta) {
            setMapViewState((prev) => ({
              ...prev,
              selectedCountryCode: meta.code,
            }));
            if (typeof (layer as L.Polygon).getBounds === 'function') {
              map.fitBounds((layer as L.Polygon).getBounds(), { padding: [24, 24], maxZoom: 6 });
            }
          } else {
            const unknownCode = `UNMAPPED:${feat.properties?.name || iso || '未知地区'}`;
            setMapViewState((prev) => ({
              ...prev,
              selectedCountryCode: unknownCode,
            }));
          }
        });
      },
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);

    map.on('moveend', () => {
      const c = map.getCenter();
      setMapViewState((prev) => ({
        ...prev,
        center: [Number(c.lat.toFixed(4)), Number(c.lng.toFixed(4))],
        zoom: map.getZoom(),
      }));
    });

    mapRef.current = map;
    geoLayerRef.current = geoLayer;
    markersLayerRef.current = markersGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 更新高亮国家轮廓样式
  useEffect(() => {
    if (!geoLayerRef.current) return;
    geoLayerRef.current.setStyle((feat) => {
      const iso = normalizeIsoNumeric(feat?.id);
      const meta = COUNTRY_BY_ISO_NUMERIC.get(iso);
      const hasPlaces = meta ? (placesByCountry.get(meta.code)?.length || 0) > 0 : false;
      const isSelected = Boolean(meta && meta.code === mapViewState.selectedCountryCode);
      if (isSelected) {
        return {
          color: '#38bdf8',
          weight: 2.2,
          fillColor: '#0284c7',
          fillOpacity: 0.4,
        };
      }
      return {
        color: hasPlaces ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.25)',
        weight: hasPlaces ? 1.2 : 0.7,
        fillColor: hasPlaces ? '#0ea5e9' : '#334155',
        fillOpacity: hasPlaces ? 0.16 : 0.08,
      };
    });
  }, [mapViewState.selectedCountryCode, placesByCountry]);

  // 渲染精选地点点位标记
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const place of filteredPlaces) {
      const marker = L.marker([place.lat, place.lng], {
        icon: createPinIcon(place.countryCode === mapViewState.selectedCountryCode),
        title: `${place.country} · ${place.name}`,
      });
      marker.bindPopup(
        `<div style="min-width:180px">
          <div style="font-size:12px;color:#7dd3fc;margin-bottom:2px">${place.country} · ${place.city}</div>
          <div style="font-weight:700;font-size:14px;margin-bottom:6px">${place.name}</div>
          <button type="button" data-enter-place="${place.id}" style="width:100%;padding:6px 10px;border:0;border-radius:6px;background:#0284c7;color:#fff;font-weight:600;cursor:pointer">进入真实街景</button>
        </div>`
      );
      marker.on('popupopen', () => {
        const btn = document.querySelector(`[data-enter-place="${place.id}"]`);
        if (btn) {
          btn.addEventListener('click', () => enterStreetView(place));
        }
      });
      marker.addTo(group);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredPlaces, mapViewState.selectedCountryCode]);

  const handleSelectCountryShortcut = (code: string) => {
    const meta = COUNTRY_BY_CODE.get(code);
    if (!meta) return;
    setMapViewState((prev) => ({
      ...prev,
      selectedCountryCode: code,
      center: meta.center,
      zoom: meta.zoom,
    }));
    if (mapRef.current) {
      mapRef.current.setView(meta.center, meta.zoom, { animate: false });
    }
  };

  const unmappedLabel =
    mapViewState.selectedCountryCode?.startsWith('UNMAPPED:')
      ? mapViewState.selectedCountryCode.replace('UNMAPPED:', '')
      : null;

  return (
    <div className="map-page-wrap">
      {/* 顶部工具栏 */}
      <div className="map-toolbar">
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>世界街景地图</h1>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            点击地图国家或圆点查看收录城市与街景入口（支持缩放、拖动与返回保持视角）
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              updateSettings({
                ...settings,
                mapTheme: settings.mapTheme === 'slate' ? 'standard' : 'slate',
              })
            }
          >
            <Layers size={14} />
            <span>{settings.mapTheme === 'slate' ? '切换标准地图配色' : '切换深蓝护眼配色'}</span>
          </button>
        </div>
      </div>

      {/* 国家/地区与分类快捷筛选条 */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '8px 16px',
          overflowX: 'auto',
          background: '#0d1526',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          className={`chip ${mapViewState.categoryFilter === 'all' ? 'active' : ''}`}
          onClick={() => setMapViewState((prev) => ({ ...prev, categoryFilter: 'all' }))}
        >
          全部类型 ({CURATED_PLACES.length})
        </button>
        {(Object.keys(CATEGORY_LABELS) as PlaceCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            className={`chip ${mapViewState.categoryFilter === cat ? 'active' : ''}`}
            onClick={() => setMapViewState((prev) => ({ ...prev, categoryFilter: cat }))}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* 重点国家/地区快捷按钮（方便小面积城市国家如新加坡/香港一键点击） */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '7px 16px',
          overflowX: 'auto',
          background: 'var(--bg-canvas)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        {COUNTRIES.filter((c) => (placesByCountry.get(c.code)?.length || 0) > 0 || c.code === 'CN').map((c) => (
          <button
            key={c.code}
            type="button"
            className={`chip ${mapViewState.selectedCountryCode === c.code ? 'active' : ''}`}
            style={{ minHeight: 30, fontSize: 12, padding: '0 10px' }}
            onClick={() => handleSelectCountryShortcut(c.code)}
          >
            <span>{c.nameZh}</span>
            <span style={{ opacity: 0.7 }} className="tabular-nums">
              {placesByCountry.get(c.code)?.length || 0}
            </span>
          </button>
        ))}
      </div>

      <div className="map-body">
        <div
          className={`map-canvas-wrap ${settings.mapTheme === 'slate' ? 'wr-map-slate' : ''}`}
        >
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
        </div>

        {(selectedCountryMeta || unmappedLabel) && (
          <aside className="map-drawer" aria-label="国家街景收录详情">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>
                  {selectedCountryMeta ? selectedCountryMeta.nameZh : unmappedLabel}
                </h2>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {selectedCountryMeta
                    ? `当前筛选共 ${selectedCountryPlaces.length} 个精选街景地点`
                    : '暂未收录精选地点'}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="关闭国家抽屉"
                onClick={() =>
                  setMapViewState((prev) => ({ ...prev, selectedCountryCode: null }))
                }
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 14, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {selectedCountryMeta && (
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <strong style={{ color: selectedCountryMeta.hasPublicStreetView ? '#7dd3fc' : '#fcd34d' }}>
                    街景覆盖情况说明：
                  </strong>
                  {selectedCountryMeta.coverageNote}
                </div>
              )}

              {unmappedLabel && (
                <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                  <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)' }}>
                    「{unmappedLabel}」尚未收录在精选地点库中（部分国家或地区街景覆盖有限，或暂未完成坐标核验）。您可前往首页使用全网地理定位搜索具体城市，或打开外部地图查看覆盖情况。
                  </p>
                  <a
                    href={buildExternalSearchUrls(unmappedLabel).googleMaps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>在 Google 地图查看该地区</span>
                  </a>
                </div>
              )}

              {groupedByCity.map(([city, places]) => (
                <div key={city}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#7dd3fc',
                      marginBottom: 8,
                    }}
                  >
                    <MapPin size={14} />
                    <span>{city}（{places.length}）</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {places.map((place) => (
                      <div
                        key={place.id}
                        className="card"
                        style={{
                          padding: 12,
                          background: 'var(--bg-canvas)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{place.name}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {place.summary}
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => enterStreetView(place)}
                        >
                          <Compass size={14} />
                          <span>进入街景</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
