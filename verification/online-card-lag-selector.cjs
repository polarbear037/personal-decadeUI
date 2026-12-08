const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const live = await chromium.connectOverCDP('http://127.0.0.1:9222');
  let browser;
  try {
    const source = live.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/app.html'));
    const snapshot = await source.evaluate(() => ({
      base: location.href,
      html: document.documentElement.outerHTML.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ''),
      sheets: [...document.styleSheets].map(sheet => {
        try { return { href: sheet.href || location.href, rules: [...sheet.cssRules].map(r => r.cssText) }; }
        catch { return null; }
      }).filter(Boolean),
    }));
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const results = [];
    for (const variant of ['before', 'localized-variables']) {
      const page = await browser.newPage({ viewport: source.viewportSize() || { width: 1500, height: 900 } });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setContent(snapshot.html.replace(/<link\b[^>]*>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ''));
      await page.evaluate(({ snapshot, variant }) => {
        for (const sheet of snapshot.sheets) {
          const style = document.createElement('style');
          style.textContent = sheet.rules.map(rule => {
            if (variant !== 'before' && decodeURI(sheet.href).includes('/雷的ol/')) {
              rule = rule.replaceAll('> div:is(.primary, .primary2)', '> :is(.primary, .primary2)')
                .replaceAll('> div.primary2', '> .primary2').replaceAll('> div.primary.disabled', '> .primary.disabled');
              rule = rule.replace(/#arena:has\(>\s*\.dialog\[data-lei-ol-move-frame\]\)\s*\{[^{}]*\}/g,
                '#arena > .dialog[data-lei-ol-move-frame], #arena > #dui-controls { --lei-ol-move-unit: calc(100cqh / 750); }');
              rule = rule.replace(/#arena:has\(>\s*\.lei-ol-quanyu-dialog\)\s*\{[^{}]*\}/g,
                '#arena:has(> .lei-ol-quanyu-dialog) { container-type: size; } #arena > .lei-ol-quanyu-dialog, #arena > #dui-controls { --lei-quanyu-unit: min(100cqh / 750, 100cqw / 944); }');
            }
            return rule.replace(/url\(([^)]+)\)/g, (all, value) => {
              value = value.trim().replace(/^["']|["']$/g, '');
              return value.startsWith('#') || value.startsWith('data:') ? all : `url("${new URL(value, sheet.href).href}")`;
            });
          }).join('\n');
          document.head.appendChild(style);
        }
      }, { snapshot, variant });
      await page.waitForTimeout(2200);
      const geometry = await page.evaluate(() => Object.fromEntries(['#arena', '.lei-ol-quanyu-dialog', '#dui-controls', '.lbtn-confirm', '.lei-ol-quanyu-options'].map(selector => {
        const node = document.querySelector(selector), rect = node?.getBoundingClientRect();
        return [selector, rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null];
      })));
      const cdp = await page.context().newCDPSession(page);
      const events = [];
      cdp.on('Tracing.dataCollected', e => events.push(...e.value));
      await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
      const samples = await page.evaluate(async () => {
        const parent = document.querySelector('.skill-control .combined');
        const result = [];
        for (let i = 0; i < 8; i++) {
          await new Promise(requestAnimationFrame);
          const start = performance.now();
          parent.appendChild(parent.firstChild);
          parent.getBoundingClientRect();
          result.push(performance.now() - start);
        }
        return result;
      });
      const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
      await cdp.send('Tracing.end'); await done;
      const recalc = events.filter(e => e.name === 'UpdateLayoutTree' && e.ph === 'X');
      results.push({ variant, geometry, samples, recalc: recalc.map(e => ({ ms: e.dur / 1000, nodes: e.args.elementCount })), errors });
      await page.close();
    }
    fs.writeFileSync(path.join(__dirname, 'online-card-lag-selector-results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    results.forEach(r => assert.deepEqual(r.errors, []));
    assert.deepEqual(results[0].geometry, results[1].geometry);
    assert.ok(Math.max(...results[1].recalc.map(r => r.nodes)) < 500);
  } finally { await browser?.close(); await live.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
