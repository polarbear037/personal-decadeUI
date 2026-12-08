const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const runtime = path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(path.join(runtime, 'playwright'));
const { PNG } = require(path.join(runtime, 'pngjs'));
const root = path.resolve(__dirname, '..');
const baseline = process.argv.includes('--baseline');
const source = fs.readFileSync(path.join(root, 'src/styles/dialog-online.css'), 'utf8');
const oldClip = `polygon(-2px -2px,
  calc(50% - var(--dialog-ol-title-original-width) / 2) -2px,
  calc(50% - var(--dialog-ol-title-original-width) / 2) var(--dialog-ol-title-height),
  calc(50% + var(--dialog-ol-title-original-width) / 2) var(--dialog-ol-title-height),
  calc(50% + var(--dialog-ol-title-original-width) / 2) -2px,
  calc(100% + 2px) -2px, calc(100% + 2px) calc(100% + 2px), -2px calc(100% + 2px))`;
const selector = '#arena.decadeUI[data-loading-style="dialog_ol"]>.dialog.dialog-ol-layout:not(.dclieqiong):not(.online-faction-dialog):not(.bosscharacter)::before';
function delta(a, b, x, y) {
  const offset = (y * a.width + x) * 4;
  return Math.max(Math.abs(a.data[offset] - b.data[offset]), Math.abs(a.data[offset + 1] - b.data[offset + 1]), Math.abs(a.data[offset + 2] - b.data[offset + 2]));
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const errors = [];
    const results = [];
    for (const deviceScaleFactor of [1, 2]) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor });
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(pathToFileURL(path.join(root, 'extension.js')).href);
      await page.setContent('<body data-style="onlineUI"><div id="arena" class="decadeUI" data-loading-style="dialog_ol"><div class="dialog dialog-ol-layout"></div></div></body>');
      await page.addStyleTag({ url: pathToFileURL(path.join(root, 'src/styles/dialog-online.css')).href });
      await page.addStyleTag({ content: `html,body{margin:0;width:100%;height:100%;background:#b5a27b}
        #arena{position:absolute;inset:0;container-type:size}
        *,*::before,*::after{animation:none!important;transition:none!important}
        ${selector.replace('::before', '.reference::before')}{clip-path:none!important}.reference::after{display:none!important}
        ${selector}{clip-path:${baseline ? oldClip : source.match(/clip-path:\s*(polygon\([\s\S]*?\));/)[1]}!important}
        ${selector.replace('::before', '.legacy::before')}{clip-path:${oldClip}!important}` });
      await page.evaluate(async () => { const image = new Image(); image.src = './image/ui/dialog/dialog_ol.png'; await image.decode(); });
      for (const width of [1280, 1920]) for (const zoom of [1, 1.25, 1.5, 1.65]) for (const height of [60, 160, 300]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(({ width, zoom, height }) => {
        document.body.style.zoom = zoom;
        const dialog = document.querySelector('.dialog');
        // 交界的小数像素相位也影响抗锯齿；只测整数顶边会漏掉旧接缝。
        dialog.style.setProperty('top', (100 + (height === 160 ? 1 / 3 : height === 300 ? 2 / 3 : 0)) + 'px', 'important');
        dialog.style.setProperty('bottom', 'auto', 'important');
        dialog.style.setProperty('height', height + 'px', 'important');
        dialog.style.setProperty('--dialog-ol-width', width / zoom + 'px');
        dialog.style.setProperty('--dialog-ol-center-x', width / zoom / 2 + 'px');
      }, { width, zoom, height });
      const geometry = await page.evaluate(() => {
        const dialog = document.querySelector('.dialog'), rect = dialog.getBoundingClientRect();
        const title = getComputedStyle(dialog, '::after');
        const scale = rect.width / dialog.offsetWidth;
        return { center: rect.left + rect.width / 2, join: rect.top + parseFloat(title.height) * scale, titleWidth: parseFloat(title.width) * scale };
      });
      await page.locator('.dialog').evaluate(node => node.classList.add('reference'));
      const reference = PNG.sync.read(await page.screenshot());
      await page.locator('.dialog').evaluate(node => node.classList.remove('reference'));
      const actualBytes = await page.screenshot(), actual = PNG.sync.read(actualBytes);
      let maxDelta = 0, worst, outsideDelta = 0;
      const ratio = deviceScaleFactor, halfWidth = geometry.titleWidth * .25;
      for (let y = Math.floor((geometry.join - 1) * ratio); y <= Math.ceil((geometry.join + 2) * ratio); y++) {
        for (let x = Math.ceil((geometry.center - halfWidth) * ratio); x <= Math.floor((geometry.center + halfWidth) * ratio); x++) {
          const difference = delta(actual, reference, x, y);
          if (difference > maxDelta) { maxDelta = difference; worst = { x, y }; }
        }
      }
      await page.locator('.dialog').evaluate(node => node.classList.add('legacy'));
      const legacy = PNG.sync.read(await page.screenshot());
      await page.locator('.dialog').evaluate(node => node.classList.remove('legacy'));
      for (let y = 0; y < actual.height; y++) for (let x = 0; x < actual.width; x++) {
        if (Math.abs(x / ratio - geometry.center) <= geometry.titleWidth / 2 + 2 && Math.abs(y / ratio - geometry.join) <= zoom + 2) continue;
        outsideDelta = Math.max(outsideDelta, delta(actual, legacy, x, y));
      }
      if (width === 1920 && zoom === 1.5 && height === 160 && ratio === 1) {
        fs.writeFileSync(path.join(__dirname, `dialog-ol-seam-${baseline ? 'before' : 'after'}.png`), actualBytes);
      }
      results.push({ width, zoom, height, deviceScaleFactor, geometry, maxDelta, outsideDelta, worst });
      }
      // OL 底图规则退出后，修改前后在一将分支必须逐像素一致。
      await page.evaluate(() => { document.body.dataset.style = 'othersOff'; document.querySelector('#arena').dataset.loadingStyle = 'dialog_xinsha'; });
      const isolated = await page.screenshot();
      await page.locator('.dialog').evaluate(node => node.classList.add('legacy'));
      assert.deepEqual(await page.screenshot(), isolated, 'other styles remain unchanged');
      await page.close();
    }
    fs.writeFileSync(path.join(__dirname, `dialog-ol-seam-${baseline ? 'before' : 'results'}.json`), JSON.stringify({ results, errors }, null, 2) + '\n');
    console.log(JSON.stringify({ baseline, cases: results.length, maxJoinDelta: Math.max(...results.map(r => r.maxDelta)), maxOutsideDelta: Math.max(...results.map(r => r.outsideDelta)), failures: results.filter(r => r.maxDelta > 3), errors }));
    assert.deepEqual(errors, []);
    assert.ok(results.every(result => result.outsideDelta <= 1), 'pixels outside the title join changed');
    assert.ok(results.every(result => result.maxDelta <= 3), 'title join differs from the uninterrupted original background');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
