# GitHub Pages 部署与移动端安装指南

本项目已针对 **GitHub Pages**（包括 `https://<用户名>.github.io/<仓库名>/` 子路径部署）完成全面适配：
- `vite.config.ts` 已设置 `base: './'`，所有构建脚本、CSS、SVG 与 PWA 图标均使用相对路径。
- `public/.nojekyll` 已就绪，防止 Jekyll 忽略静态资源。
- `.github/workflows/deploy.yml` 已配置完整的自动校验、单元测试、构建与发布流程。

---

## 一、GitHub Pages 自动部署步骤

1. 在 GitHub 创建一个新仓库（例如 `world-roam`），并将本地代码推送到 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "feat: 初始化世界漫游全球真实街景探索 PWA"
   git branch -M main
   git remote add origin https://github.com/<您的用户名>/<仓库名>.git
   git push -u origin main
   ```
2. 进入 GitHub 仓库页面 -> **Settings -> Pages**：
   - 在 **Build and deployment -> Source** 中选择 **GitHub Actions**。
3. （可选但推荐）进入 **Settings -> Secrets and variables -> Actions**：
   - 新建 Repository secret：`VITE_GOOGLE_MAPS_EMBED_API_KEY`，填入受 HTTP 来源限制的 Maps Embed API Key。
   - 若暂不配置，线上版本将自动以「免密钥演示模式」正常运行，不会白屏或报错。
4. 推送 `main` 分支或进入 **Actions** 手动触发工作流 `部署世界漫游到 GitHub Pages`，等待约 1–2 分钟即可通过以下地址访问：
   ```
   https://<您的用户名>.github.io/<仓库名>/
   ```
5. 部署完成后，请确认 Google Cloud Console 的 HTTP 引荐来源限制中已包含您的 `https://<您的用户名>.github.io/*` 域名。

---

## 二、iPhone / Android 添加到主屏幕（PWA 验收）

- **iPhone Safari**：
  1. 用 Safari 打开您的 GitHub Pages 网址。
  2. 点击底部正中「分享」按钮 -> 选择「添加到主屏幕」-> 点击「添加」。
  3. 从桌面图标启动，检查刘海屏/灵动岛顶部留白与底部 Home Indicator 安全区是否完美避让。
- **Android Chrome / Edge**：
  1. 打开网址后点击浏览器提示的「安装应用」或在设置弹窗点击「立即安装桌面/主屏幕应用」。
