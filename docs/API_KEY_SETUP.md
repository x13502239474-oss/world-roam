# Google Maps API Key 配置与安全说明

「世界漫游」采用纯前端静态架构。为避免产生意外费用或密钥滥用，请务必按以下步骤配置。

## 一、必须提前了解的计费与安全事实

1. **只使用免费无限接口**：
   - 本项目页内街景使用 **Google Maps Embed API (`streetview` 模式)**。根据 Google Maps Platform 最新官方文档，Maps Embed API 为 **100% 免费且无调用上限**。
   - 离线核验脚本 `npm run verify:places` 仅调用 **Street View Static API 的 `/metadata` 端点**（SKU `3168-48A9-5C8C`），官方文档确认同样 **100% 免费且无调用上限**。
2. **关于 Google Cloud 结算账户**：
   - Google Cloud 启用任何 Maps 平台服务通常要求项目绑定结算账户（信用卡）用于身份校验。**绑定结算账户不代表允许随意调用付费 SKU**。
   - 强烈建议在 Google Cloud 控制台开启**月度预算告警**（例如设置 1 美元提醒），并严格执行下方的 API 限制。
3. **浏览器端 API Key 并非真正的秘密**：
   - 因为页内 `<iframe src="https://www.google.com/maps/embed/v1/streetview?key=...">` 在访客浏览器运行，**任何访客都能在网络面板看到该密钥**。
   - **不能依靠 `.env` 或 GitHub Secrets 隐藏前端 Key**。真正的防护来自在 Google Cloud 控制台中配置**HTTP 引荐来源网址限制**和**API 服务范围限制**。

---

## 二、创建受限 API Key 的标准步骤

1. 登录 [Google Cloud Console](https://console.cloud.google.com/)，创建一个新项目（如 `world-roam-pwa`）。
2. 在 **API 和服务 -> 库** 中仅启用：
   - **Maps Embed API**（用于网页内加载 360° 街景）。
   - *（仅当您需要本地运行 `npm run verify:places` 脚本核验数据库时，可额外为另一个后端/本地专用的 Key 启用 Street View Static API；不要将它开放给前端浏览器 Key！）*
3. 前往 **API 和服务 -> 凭据 -> 创建凭据 -> API 密钥**。
4. 点击编辑该前端密钥，配置两项强制限制：
   - **应用限制**：选择 **网站（HTTP 引荐来源）**，添加允许的域名：
     - `http://localhost:5173/*`
     - `http://localhost:4173/*`
     - `https://<您的GitHub用户名>.github.io/*`
   - **API 限制**：选择 **限制密钥**，仅勾选 **Maps Embed API**。
5. 保存限制（通常需要 1–5 分钟生效）。

---

## 三、在项目中配置密钥的三种方式

1. **本地开发**：复制 `.env.example` 为 `.env.local`，填写：
   ```env
   VITE_GOOGLE_MAPS_EMBED_API_KEY=您的受限密钥
   ```
   （`.env.local` 已加入 `.gitignore`，不会被提交到 Git 仓库。）
2. **网页内临时试用**：打开应用右上角/侧边栏的 **「设置」->「街景密钥」**，将密钥粘贴到本机输入框并保存（仅存储在当前浏览器 LocalStorage）。
3. **GitHub Pages 线上部署**：在 GitHub 仓库的 **Settings -> Secrets and variables -> Actions** 新增 Secret：
   - Name: `VITE_GOOGLE_MAPS_EMBED_API_KEY`
   - Value: 您的受限密钥
