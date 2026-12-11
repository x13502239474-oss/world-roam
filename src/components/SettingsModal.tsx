import { AlertTriangle, CheckCircle2, Database, Download, KeyRound, ShieldCheck, Smartphone, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DATASET_META } from '../data/places';
import { useAppState } from '../context/AppStateContext';
import { clearGeoCache, clearPlaceHealth } from '../services/db';

type SettingsTab = 'key' | 'pwa' | 'data' | 'compliance';

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    apiKey,
    apiKeySource,
    showToast,
    installPromptEvent,
    triggerInstallPrompt,
    refreshLocalData,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<SettingsTab>('key');
  const [draftKey, setDraftKey] = useState(settings.runtimeApiKey);
  const [draftFov, setDraftFov] = useState(settings.defaultFov);
  const [draftPitch, setDraftPitch] = useState(settings.defaultPitch);
  const [draftOnlineGeo, setDraftOnlineGeo] = useState(settings.enableOnlineGeocoding);

  useEffect(() => {
    if (settingsOpen) {
      setDraftKey(settings.runtimeApiKey);
      setDraftFov(settings.defaultFov);
      setDraftPitch(settings.defaultPitch);
      setDraftOnlineGeo(settings.enableOnlineGeocoding);
    }
  }, [settingsOpen, settings]);

  if (!settingsOpen) return null;

  const handleSave = () => {
    updateSettings({
      ...settings,
      runtimeApiKey: draftKey.trim(),
      defaultFov: draftFov,
      defaultPitch: draftPitch,
      enableOnlineGeocoding: draftOnlineGeo,
    });
    showToast('设置已保存到本机浏览器');
    setSettingsOpen(false);
  };

  const handleClearRuntimeKey = () => {
    setDraftKey('');
    updateSettings({ ...settings, runtimeApiKey: '' });
    showToast('已清除本机保存的 API Key');
  };

  const handleClearCaches = async () => {
    await Promise.all([clearGeoCache(), clearPlaceHealth()]);
    await refreshLocalData();
    showToast('已清理地理搜索缓存与地点健康状态记录');
  };

  const handleInstallPwa = async () => {
    const res = await triggerInstallPrompt();
    if (res === 'accepted') {
      showToast('已添加到主屏幕！');
    } else if (res === 'unavailable') {
      showToast('当前浏览器未触发自动安装，请参考下方手动安装指引');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="设置与配置中心"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
    >
      <div className="modal-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>系统设置与数据中心</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
              所有设置仅保存在当前设备本地存储中，不上传任何服务器
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="关闭设置窗口"
            onClick={() => setSettingsOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '10px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            overflowX: 'auto',
          }}
        >
          {[
            { id: 'key' as const, label: '街景密钥', icon: KeyRound },
            { id: 'pwa' as const, label: '应用安装', icon: Smartphone },
            { id: 'data' as const, label: '数据与质量', icon: Database },
            { id: 'compliance' as const, label: '免费与隐私', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`chip ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {activeTab === 'key' && (
            <>
              <div
                className="card"
                style={{
                  padding: 14,
                  background: apiKey ? 'rgba(34, 197, 94, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                  borderColor: apiKey ? 'rgba(34, 197, 94, 0.25)' : 'rgba(245, 158, 11, 0.28)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                  {apiKey ? <CheckCircle2 size={16} color="#4ade80" /> : <AlertTriangle size={16} color="#fbbf24" />}
                  <span>
                    {apiKeySource === 'env'
                      ? '当前状态：已通过构建环境变量配置 Google Maps Embed API Key'
                      : apiKeySource === 'local'
                      ? '当前状态：已使用您本机配置的 Google Maps Embed API Key'
                      : '当前状态：尚未配置 API Key（正在使用免密钥演示模式）'}
                  </span>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                  未配置密钥时，您依然可以使用搜索、世界地图、收藏与历史记录，并在街景页通过「Google 官方免密钥直达链接」打开真实 360° 街景；配置后可直接在页内嵌入交互式 360° 街景窗口。
                </p>
              </div>

              <div>
                <label htmlFor="runtime-api-key" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  本机 Google Maps Embed API Key（可选，仅保存在当前浏览器）
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="runtime-api-key"
                    type="password"
                    className="input-field"
                    value={draftKey}
                    onChange={(e) => setDraftKey(e.target.value)}
                    placeholder="粘贴受 HTTP 来源限制的 AIza... 密钥"
                    autoComplete="off"
                  />
                  {draftKey && (
                    <button type="button" className="btn btn-danger" onClick={handleClearRuntimeKey}>
                      清除
                    </button>
                  )}
                </div>
              </div>

              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: '#7dd3fc' }}>
                  API 密钥安全与免费合规须知（必读）
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <li><strong>浏览器端 Key 不是秘密</strong>：任何前端网页中的密钥都会在请求 iframe 时随网址发送，绝不能依赖环境变量掩盖安全风险。</li>
                  <li><strong>必须设置 HTTP 引荐来源限制</strong>：请在 Google Cloud Console 仅允许 <code>http://localhost:*</code> 与您的 GitHub Pages 域名调用。</li>
                  <li><strong>必须限制 API 范围</strong>：仅勾选免费的 <code>Maps Embed API</code>（官方当前政策为 100% 免费且无调用上限），切勿给该 Key 开通收费地图接口。</li>
                  <li><strong>关于结算账户</strong>：Google Cloud 启用 Maps 平台时通常要求绑定结算账户用于身份验证；请务必开启月度预算告警并锁定仅允许 Maps Embed API，避免产生意外账单。</li>
                </ul>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="default-fov" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    默认视野范围 FOV ({draftFov}°)
                  </label>
                  <input
                    id="default-fov"
                    type="range"
                    min={30}
                    max={100}
                    value={draftFov}
                    onChange={(e) => setDraftFov(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label htmlFor="default-pitch" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    默认俯仰角 ({draftPitch}°)
                  </label>
                  <input
                    id="default-pitch"
                    type="range"
                    min={-25}
                    max={30}
                    value={draftPitch}
                    onChange={(e) => setDraftPitch(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'pwa' && (
            <>
              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>安装「世界漫游」到设备桌面</div>
                <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  安装后可全屏独立窗口启动，离线时依然能查阅已收藏地点、视角与浏览记录。
                </p>
                {installPromptEvent ? (
                  <button type="button" className="btn btn-primary" onClick={handleInstallPwa}>
                    <Download size={16} />
                    <span>立即安装桌面/主屏幕应用</span>
                  </button>
                ) : (
                  <span className="badge badge-neutral">请按下方系统对应步骤手动添加到主屏幕</span>
                )}
              </div>

              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>iPhone Safari 安装步骤</div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <li>使用 iPhone <strong>Safari 浏览器</strong>打开本站。</li>
                  <li>点击底部工具栏正中的<strong>「分享」图标</strong>（带向上箭头的方框）。</li>
                  <li>向下滑动菜单，选择<strong>「添加到主屏幕」</strong>并点击右上角<strong>「添加」</strong>。</li>
                  <li>从主屏幕图标启动即可享受无地址栏全屏体验，全面适配刘海屏与灵动岛。</li>
                </ol>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draftOnlineGeo}
                  onChange={(e) => setDraftOnlineGeo(e.target.checked)}
                />
                <span>允许在本地库未命中时按回车主动查询 OpenStreetMap Nominatim 公开地理编码</span>
              </label>
            </>
          )}

          {activeTab === 'data' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>精选库版本 / 坐标更新</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }} className="tabular-nums">
                    v{DATASET_META.version} · {DATASET_META.updatedAt}
                  </div>
                </div>
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>收录真实地点 / 覆盖国家</div>
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }} className="tabular-nums">
                    {DATASET_META.totalCount} 处 · {DATASET_META.countriesCount} 国
                  </div>
                </div>
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>街景接口核验状态</div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }} className="tabular-nums">
                    已核验 {DATASET_META.verifiedCount} / 待核验 {DATASET_META.pendingCount}
                  </div>
                </div>
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>可靠拍摄时间记录</div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }} className="tabular-nums">
                    {DATASET_META.knownCaptureDateCount} 处（其余诚实标示暂无法确认）
                  </div>
                </div>
              </div>

              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)', fontSize: 13, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>数据真实性与更新说明：</strong>
                第一版为纯前端静态架构，不设后台抓取服务，绝不虚构自动更新或猜测拍摄年份。开发维护者可在具备合法密钥时运行仓库内置的 <code>npm run verify:places</code>，调用免费无限的 Google Street View Metadata 接口批量写入真实街景状态与拍摄年月。
              </div>

              <button type="button" className="btn btn-secondary" onClick={handleClearCaches}>
                <Trash2 size={15} />
                <span>清除地理查询缓存与异常地点标记</span>
              </button>
            </>
          )}

          {activeTab === 'compliance' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13, color: 'var(--text-secondary)' }}>
              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>1. 完全免费合规的接口清单</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <li><strong>Google Maps Embed API（streetview 模式）</strong>：官方确认免费且无限量调用，用于页内嵌入交互式 360° 街景。</li>
                  <li><strong>Google Maps URLs API（map_action=pano）</strong>：无需 API Key，100% 免费，用于演示模式直达官方真实街景。</li>
                  <li><strong>OpenStreetMap 瓦片 &amp; Nominatim</strong>：用于世界地图与显式回车地理搜索；遵循每秒 ≤1 次节流与本地缓存，禁止输入联想与批量预抓取。</li>
                  <li><strong>本地存储（IndexedDB + LocalStorage）</strong>：收藏、历史、设置全留本机，零后端成本、零注册。</li>
                </ul>
              </div>
              <div className="card" style={{ padding: 14, background: 'var(--bg-canvas)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>2. 禁止行为与版权声明</strong>
                <p style={{ margin: '6px 0 0' }}>
                  本应用严格遵守 Google Maps Platform 与 OpenStreetMap 服务条款：不下载、不离线缓存、不二次抓取任何 Google 街景全景图；绝不使用 AI 生图或静态照冒充真实 360° 街景。
                </p>
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            padding: '14px 20px',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <button type="button" className="btn btn-ghost" onClick={() => setSettingsOpen(false)}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave}>
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
