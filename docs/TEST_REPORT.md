# 「世界漫游」测试与验收报告

- **测试日期**：2026-12-11
- **项目目录**：`C:\Users\1\.gemini\antigravity\scratch\world-roam`
- **API Key 环境状态**：未配置 `VITE_GOOGLE_MAPS_EMBED_API_KEY`（测试覆盖完整本地逻辑、演示模式、免密钥直达链接构造、PWA/离线、持久化与全端响应式；页内 Google Maps Embed `<iframe>` 实时实景画面与 Metadata 批量接口核验待用户配置受限密钥后联调）。

---

## 一、精选地点数据库校验 (`npm run validate:places`)

- **实际收录总数**：**202** 处真实地点
- **大洲分布**：
  - 亚洲 (`asia`)：62 处
  - 欧洲 (`europe`)：74 处
  - 北美洲 (`north-america`)：34 处
  - 大洋洲 (`oceania`)：14 处
  - 南美洲 (`south-america`)：10 处
  - 非洲 (`africa`)：8 处
- **覆盖国家/地区**：36 个国家与地区（另收录「中国内地」客观覆盖说明，未编造虚拟道路点）
- **核验结果**：**0 错误**
  - 全部经纬度均通过 `world-atlas/countries-110m.json` 对应国家多边形及城邦边界核查；
  - 任意两处地点间最小距离 ≥ 25 米，无重复点；
  - 全部待核验地点均严格遵守 `captureDate: null`、`lastVerifiedAt: null`，无任何虚构拍摄年份。

---

## 二、核心单元测试 (`npm run test:unit`, Vitest v3.2.7)

- **结果**：**1 个测试文件，7/7 项全部通过**（耗时 408ms）
- **覆盖范围**：
  1. 精选库规模与无虚假拍摄时间契约测试
  2. 本地中文关键词搜索命中测试（`日本`、`东京`、`东京涩谷`、`美国纽约`、`法国巴黎`、`新加坡滨海湾`、`瑞士劳特布龙嫩`）
  3. OpenStreetMap Nominatim 严格 ≥ 1200ms 节流机制测试
  4. 每日世界推荐确定性、隔日轮换及多洲多样性测试
  5. 随机探索 4 种模式（全球/大洲/国家/类型）及防重复池耗尽自动放宽测试
  6. 分享链接参数编码与精确视角恢复（`heading` / `pitch` / `fov`）测试
  7. Google Maps Embed API 与免密钥 Google Maps URLs 链接格式校验

---

## 三、生产构建与路径合规校验 (`npm run build`)

- **TypeScript 严格检查 (`tsc -b`)**：0 错误
- **Vite 生产构建 + PWA 生成 (`vite build`)**：通过，生成 16 个预缓存应用外壳条目（1028.19 KiB），`dist/sw.js` 与 `dist/manifest.webmanifest` 就绪。
- **GitHub Pages 子路径相对路径验证**：
  - `dist/index.html` 中 JS、CSS、SVG、Manifest、RegisterSW 均使用 `./` 相对路径；
  - `dist/manifest.webmanifest` 中 `start_url: "./"`、`scope: "./"`、所有 `icons[].src` 均使用 `./icons/...` 相对路径；
  - 仓库根目录无 `.env` 私密文件泄露。

---

## 四、真实 Chromium 端到端与多设备验收 (`npm run test:e2e`)

在本地 `vite preview` (`http://127.0.0.1:4173/`) 下，使用 Playwright + 本地 Chromium (`1440x900`、`390x844`、`412x915`) 真实执行并通过以下全部检查（无未捕获 JS 异常）：

1. **桌面端首页与每日推荐**：正常渲染且无横向溢出。
2. **全球搜索与进入街景**：依次搜索「东京涩谷」「法国巴黎」「美国纽约」「新加坡滨海湾」与明确街道名称「银座四丁目中央通」均命中并顺利进入街景页；诚实显示「拍摄时间暂无法确认」。
3. **搜索空状态与外部兜底**：搜索不存在地名时展示清晰提示以及 Google 地图 / OpenStreetMap 外部搜索入口。
4. **街景页视角微调、收藏与原路返回**：调整 `heading`、点击收藏后返回首页，原搜索词「东京涩谷」完整保留。
5. **世界地图页**：点击未开放常规道路街景的「中国内地」正确展示覆盖限制说明；点击「日本」展示城市列表并进入街景，返回地图页后仍保留之前选中的国家面板状态。
6. **随机探索**：验证全球/大洲/国家/类型四模式切换，进入街景后点击「再探索一个」切换流畅。
7. **收藏系统**：验证收藏列表展示、恢复保存视角进入、返回收藏页、取消收藏清空状态。
8. **浏览记录系统**：验证 15 分钟内重复进入同地点自动合并记录、单条删除生效、清空全部历史生效。
9. **分享链接恢复**：直接访问 `#/streetview?place=ch-lauterbrunnen-valley&...&heading=123&pitch=9&fov=70`，页面准确恢复「瑞士劳特布龙嫩瀑布山谷村道」与 `123°/9°/70°` 视角。
10. **PWA 与离线验证**：`manifest.webmanifest` 名称为「世界漫游」、图标文件可达、Service Worker 状态为 `activated`；离线状态下应用外壳正常打开、离线提醒横幅显示、本地收藏正常查看、街景区域明确提示需要联网。
11. **浏览器重启持久化验证**：关闭并重新启动同一持久化浏览器上下文后，IndexedDB 中的收藏与历史记录、LocalStorage 中的设置均完整保留。
12. **移动端多尺寸无溢出检查**：iPhone 15 (`390x844`) 与 Android (`412x915`) 在 5 个一级页面及 `/streetview` 沉浸页下均满足 `scrollWidth <= clientWidth`。

---

## 五、未完成 / 待联调项说明

- **页内 Google Maps Embed API 真实 360° 全景画面联调**：因当前环境未提供 `VITE_GOOGLE_MAPS_EMBED_API_KEY`，页内 `<iframe>` 实时交互画面尚未在真密钥下联调；目前以诚实的「免密钥演示模式（真实位置参考地图 + Google 官方免密钥 `map_action=pano` 直达入口）」稳定运行。
- **批量街景可用性与真实拍摄年月核验**：202 处地点当前已完成坐标边界核验（`coordVerifiedAt: 2026-12-11`），街景状态诚实标示为 `pending`（待核验），拍摄时间为 `null`。在具备密钥后，运行 `npm run verify:places` 即可调用免费的 Street View Metadata 接口自动写入真实可用状态与拍摄年月。
