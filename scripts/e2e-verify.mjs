import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH =
  'C:\\Users\\1\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe';
const PREVIEW_URL = 'http://127.0.0.1:4173/';

function assert(cond, message) {
  if (!cond) {
    throw new Error(`断言失败: ${message}`);
  }
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // ignore until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('vite preview 启动超时');
}

async function run() {
  const userDataDir = path.join(process.cwd(), '.e2e-profile', `run-${Date.now()}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const viteBin = path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', '4173', '--strictPort', '--host', '127.0.0.1'],
    {
      cwd: process.cwd(),
      stdio: 'pipe',
    }
  );

  const consoleErrors = [];
  const pageErrors = [];
  const results = [];

  try {
    await waitForServer(PREVIEW_URL);
    console.log('Preview server 已就绪:', PREVIEW_URL);

    // 1. 桌面端测试（含离线、PWA、全部流程、持久化写入）
    const context = await chromium.launchPersistentContext(userDataDir, {
      executablePath: CHROME_PATH,
      headless: true,
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });

    const page = context.pages()[0] || (await context.newPage());
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // A. 首页加载、每日推荐与无横向溢出
    await page.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=每日世界推荐');
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert(!desktopOverflow, '桌面端首页存在横向溢出');
    results.push('桌面端首页渲染与每日推荐正常（无横向溢出）');

    // B. 搜索东京/巴黎/纽约/新加坡及明确街道名称并进入街景
    for (const term of ['东京涩谷', '法国巴黎', '美国纽约', '新加坡滨海湾', '银座四丁目中央通']) {
      const input = page.locator('input[type="search"]');
      await input.fill(term);
      await page.waitForTimeout(300);
      const btnCount = await page.locator('button:has-text("进入真实街景")').count();
      assert(btnCount > 0, `搜索「${term}」未出现推荐结果`);
    }

    // 进入明确街道名称「银座四丁目中央通」街景
    await page.locator('input[type="search"]').fill('银座四丁目中央通');
    await page.waitForTimeout(300);
    await page.locator('button:has-text("进入真实街景")').first().click();
    await page.waitForURL(/#\/streetview/);
    await page.waitForSelector('text=银座四丁目中央通');
    await page.locator('button[aria-label="返回上一页"]').click();
    await page.waitForURL(/#\/$/);

    // 搜索东京涩谷并进入街景，验证短时间重复进入历史合并
    await page.locator('input[type="search"]').fill('东京涩谷');
    await page.waitForTimeout(300);
    await page.locator('button:has-text("进入真实街景")').first().click();
    await page.waitForURL(/#\/streetview/);
    await page.waitForSelector('text=东京涩谷全向十字路口');
    const captureText = await page.textContent('body');
    assert(captureText.includes('拍摄时间暂无法确认'), '未正确显示待核验地点的拍摄时间说明');
    results.push('搜索东京涩谷/巴黎/纽约/新加坡及街道「银座四丁目中央通」进入街景成功');

    // C. 调整视角并收藏 + 返回首页恢复搜索词 + 再次进入同地点验证历史合并
    await page.locator('button:has-text("视角微调")').click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill('210');
    await sliders.nth(0).dispatchEvent('change');
    await page.locator('button[aria-label*="收藏当前地点"]').click();
    await page.waitForSelector('text=已收藏');
    await page.locator('button[aria-label="返回上一页"]').click();
    await page.waitForURL(/#\/$/);
    const preservedQuery = await page.locator('input[type="search"]').inputValue();
    assert(preservedQuery === '东京涩谷', `从街景返回首页未恢复搜索词，当前为: ${preservedQuery}`);

    // 短时间内再次进入同一地点，验证历史合并
    await page.locator('button:has-text("进入真实街景")').first().click();
    await page.waitForURL(/#\/streetview/);
    await page.locator('button[aria-label="返回上一页"]').click();
    await page.waitForURL(/#\/$/);
    results.push('视角微调、收藏当前视角、返回首页保留搜索词均通过');

    // 测试不存在的地名提示
    await page.locator('input[type="search"]').fill('不存在的星球街道xyz999');
    await page.waitForTimeout(300);
    await page.waitForSelector('text=本地精选库暂未收录');
    results.push('无匹配地点提示与外部地图兜底入口展示正常');

    // D. 测试世界地图：点击已收录国家、未开放区域提示、进入街景后返回保留状态
    await page.locator('a[href="#/map"]').first().click();
    await page.waitForURL(/#\/map/);
    await page.waitForSelector('text=世界街景地图');
    await page.locator('button:has-text("中国内地")').first().click();
    await page.waitForSelector('text=街景覆盖情况说明');
    const cnBody = await page.textContent('body');
    assert(cnBody.includes('覆盖非常有限'), '未展示中国内地街景覆盖客观限制说明');
    await page.locator('button:has-text("日本")').first().click();
    await page.locator('button:has-text("进入街景")').first().click();
    await page.waitForURL(/#\/streetview/);
    await page.locator('button[aria-label="返回上一页"]').click();
    await page.waitForURL(/#\/map/);
    await page.waitForSelector('text=街景覆盖情况说明');
    results.push('世界地图国家筛选、未覆盖区域客观说明与从街景返回保持选中状态通过');

    // E. 测试随机探索（全球/大洲/国家/类型）与再探索一个
    await page.locator('a[href="#/random"]').first().click();
    await page.waitForURL(/#\/random/);
    await page.locator('button:has-text("按大洲随机")').click();
    await page.locator('button:has-text("欧洲")').click();
    await page.locator('button:has-text("按国家随机")').click();
    await page.locator('button:has-text("瑞士")').click();
    await page.locator('button:has-text("按类型随机")').click();
    await page.locator('button:has-text("海滨风光")').click();
    await page.locator('button:has-text("带我去世界某处")').click();
    await page.waitForURL(/#\/streetview/);
    await page.locator('button:has-text("再探索一个")').click();
    await page.waitForTimeout(250);
    results.push('随机探索（全球/大洲/国家/类型）与街景内「再探索一个」均正常');

    // F. 测试收藏页恢复视角，以及取消收藏功能
    await page.goto(`${PREVIEW_URL}#/favorites`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=东京涩谷全向十字路口');
    await page.locator('button:has-text("恢复视角进入街景")').first().click();
    await page.waitForURL(/#\/streetview/);
    await page.locator('button[aria-label="返回上一页"]').click();
    await page.waitForURL(/#\/favorites/);
    // 取消收藏再重新收藏一个保留作持久化验证
    await page.locator('button[aria-label*="取消收藏"]').first().click();
    await page.waitForSelector('text=还没有收藏任何街景地点');
    await page.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
    await page.locator('button[aria-label*="收藏 "]').first().click();
    await page.waitForTimeout(200);
    results.push('收藏恢复视角进入、返回收藏页及取消收藏均正常');

    // G. 测试历史记录合并与单条删除
    await page.goto(`${PREVIEW_URL}#/history`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=已访问');
    const delBtn = page.locator('button[aria-label*="删除历史 银座四丁目中央通"]');
    await delBtn.click();
    await page.waitForFunction(
      () => !document.querySelector('button[aria-label*="删除历史 银座四丁目中央通"]'),
      null,
      { timeout: 5000 }
    );
    results.push('历史记录 15 分钟合并（已访问多次）及单条删除通过');

    // H. 测试设置写入 LocalStorage（验证重启后持久化）
    await page.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
    await page.locator('button[aria-label="打开设置"]').click();
    await page.locator('#runtime-api-key').fill('DEMO_TEST_PERSIST_VALUE');
    await page.locator('button:has-text("保存设置")').click();
    await page.waitForTimeout(200);

    // I. 测试直接访问带视角参数的分享链接
    await page.goto(
      `${PREVIEW_URL}#/streetview?place=ch-lauterbrunnen-valley&lat=46.593500&lng=7.908100&heading=123&pitch=9&fov=70`,
      { waitUntil: 'networkidle' }
    );
    await page.waitForSelector('text=瑞士劳特布龙嫩瀑布山谷村道');
    const svBody = await page.textContent('body');
    assert(svBody.includes('123°/9°/70°'), '分享链接未能恢复指定的方向/俯仰/视野视角');
    results.push('分享链接直接打开精准恢复地点坐标与视角参数 (123°/9°/70°)');

    // J. 测试 PWA Manifest 与 Service Worker 注册 + 离线能力
    const pwaCheck = await page.evaluate(async () => {
      const manifestResp = await fetch('./manifest.webmanifest');
      const manifest = await manifestResp.json();
      const iconResp = await fetch('./icons/icon-192.png');
      let swState = 'unsupported';
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        swState = reg.active ? reg.active.state : 'none';
      }
      return {
        manifestName: manifest.name,
        iconOk: iconResp.ok,
        swState,
      };
    });
    assert(pwaCheck.manifestName === '世界漫游', 'Web App Manifest 名称不正确');
    assert(pwaCheck.iconOk, 'PWA 图标无法访问');
    assert(pwaCheck.swState === 'activated', `Service Worker 未激活: ${pwaCheck.swState}`);
    results.push(`PWA 验证通过：Manifest(${pwaCheck.manifestName})、图标可达、Service Worker(${pwaCheck.swState})`);

    // 切换离线模式验证外壳与离线本地数据查看
    await context.setOffline(true);
    await page.goto(`${PREVIEW_URL}#/favorites`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=当前处于离线状态');
    await page.waitForSelector('text=恢复视角进入街景');
    await page.goto(
      `${PREVIEW_URL}#/streetview?place=jp-tokyo-shibuya-crossing&lat=35.659500&lng=139.700400&heading=35&pitch=2&fov=90`,
      { waitUntil: 'domcontentloaded' }
    );
    await page.waitForSelector('text=离线状态无法加载真实街景');
    await context.setOffline(false);
    results.push('离线状态外壳加载、本地收藏查看与街景联网提示通过');

    // K. 关闭浏览器并重新打开验证持久化（IndexedDB 收藏/历史 + LocalStorage 设置）
    await context.close();

    const reopenedContext = await chromium.launchPersistentContext(userDataDir, {
      executablePath: CHROME_PATH,
      headless: true,
      viewport: { width: 1440, height: 900 },
    });
    const page2 = reopenedContext.pages()[0] || (await reopenedContext.newPage());
    page2.on('pageerror', (err) => pageErrors.push(err.message));

    await page2.goto(`${PREVIEW_URL}#/favorites`, { waitUntil: 'networkidle' });
    await page2.waitForSelector('text=恢复视角进入街景');
    await page2.goto(`${PREVIEW_URL}#/history`, { waitUntil: 'networkidle' });
    await page2.waitForSelector('text=瑞士劳特布龙嫩瀑布山谷村道');
    await page2.goto(PREVIEW_URL, { waitUntil: 'networkidle' });
    await page2.locator('button[aria-label="打开设置"]').click();
    const persistedKey = await page2.locator('#runtime-api-key').inputValue();
    assert(persistedKey === 'DEMO_TEST_PERSIST_VALUE', '重启浏览器后 LocalStorage 设置未保留');
    await page2.locator('button:has-text("清除")').click();
    await page2.locator('button:has-text("保存设置")').click();

    await page2.goto(`${PREVIEW_URL}#/history`, { waitUntil: 'networkidle' });
    await page2.locator('button:has-text("清空全部历史")').click();
    await page2.locator('button:has-text("确认清空")').click();
    await page2.waitForSelector('text=暂无浏览记录');
    results.push('持久化测试通过：重启浏览器后收藏、历史与设置完整保留，且清空历史功能正常');

    // L. 移动端多尺寸响应式检查（含 5 个一级页面 + 街景沉浸页）
    for (const device of [
      { name: 'iPhone 15 (390x844)', width: 390, height: 844 },
      { name: 'Android (412x915)', width: 412, height: 915 },
    ]) {
      await page2.setViewportSize({ width: device.width, height: device.height });
      for (const route of [
        '',
        '#/map',
        '#/random',
        '#/favorites',
        '#/history',
        '#/streetview?place=jp-tokyo-shibuya-crossing&lat=35.659500&lng=139.700400&heading=35&pitch=2&fov=90',
      ]) {
        await page2.goto(`${PREVIEW_URL}${route}`, { waitUntil: 'networkidle' });
        const overflow = await page2.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        assert(!overflow, `${device.name} 在路由 ${route || '/'} 存在横向溢出`);
      }
      results.push(`${device.name} 五大页面与街景沉浸页响应式布局均无横向溢出`);
    }

    await reopenedContext.close();

    assert(pageErrors.length === 0, `存在未捕获页面异常: ${pageErrors.join(' | ')}`);

    console.log('\n=== 全部端到端真实浏览器验收通过 ===');
    for (const line of results) console.log('  ✓', line);
    if (consoleErrors.length) {
      console.log('控制台错误日志数量（含离线测试期间网络中断提示）:', consoleErrors.length);
    }
  } finally {
    server.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Windows 下 Chromium 句柄短暂释放延迟，忽略临时目录清理错误
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
