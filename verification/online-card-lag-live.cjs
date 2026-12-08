// 只观察当前牌局；--apply 仅重新载入已获授权修改的两份CSS，不提交出牌。
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/app.html'));
    const apply = process.argv.includes('--apply');
    const reloaded = await page.evaluate(async apply => {
      const { lib, game, ui, _status } = await import('/noname.js');
      if (lib.config.extension_十周年UI_newDecadeStyle !== 'onlineUI') throw new Error('Current page is not Online style');
      const before = { event: _status.event, selected: ui.selected.cards.slice(), hands: game.players.map(p => p.countCards('h')) };
      const loaded = [];
      if (apply) for (const sheet of [...document.styleSheets]) {
        const href = sheet.href && decodeURI(sheet.href);
        if (!href || !['/extension/雷的ol/css/ol/skillBeautify.css', '/extension/雷的ol/css/ol/quanyu.css'].some(file => href.includes(file))) continue;
        const link = sheet.ownerNode;
        if (link.tagName !== 'LINK') throw new Error('Unexpected stylesheet owner');
        await new Promise((resolve, reject) => {
          const finish = error => { clearTimeout(timer); link.removeEventListener('load', onload); link.removeEventListener('error', onerror); error ? reject(error) : resolve(); };
          const onload = () => finish();
          const onerror = () => finish(new Error('Stylesheet reload failed: ' + href));
          const timer = setTimeout(() => finish(link.sheet && link.sheet !== sheet ? null : new Error('Stylesheet reload timed out: ' + href)), 4000);
          link.addEventListener('load', onload, { once: true });
          link.addEventListener('error', onerror, { once: true });
          const url = new URL(link.href); url.searchParams.set('card-lag-fix', String(Date.now())); link.href = url.href;
        });
        loaded.push(href);
      }
      return { loaded, eventUnchanged: before.event === _status.event,
        selectionUnchanged: ui.selected.cards.length === before.selected.length && ui.selected.cards.every((c, i) => c === before.selected[i]),
        handsUnchanged: game.players.every((p, i) => p.countCards('h') === before.hands[i]) };
    }, apply);
    const cdp = await page.context().newCDPSession(page), events = [];
    cdp.on('Tracing.dataCollected', e => events.push(...e.value));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
    const sample = await page.evaluate(async () => {
      const { game, _status } = await import('/noname.js');
      const gaps = [], tasks = []; let previous = 0, frame, observer, stopped = false;
      let flights = 0; const cards = new WeakSet();
      const tick = time => {
        if (stopped) return;
        if (previous) gaps.push(time - previous); previous = time;
        for (const card of document.querySelectorAll('#arena > .thrown')) if (!cards.has(card)) { cards.add(card); flights++; }
        frame = requestAnimationFrame(tick);
      };
      try {
        observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(e => e.duration)));
        observer.observe({ type: 'longtask', buffered: false });
        frame = requestAnimationFrame(tick);
        await new Promise(r => setTimeout(r, 8000));
        return { frames: gaps.length, meanGap: gaps.reduce((a, b) => a + b, 0) / gaps.length,
          over33ms: gaps.filter(g => g > 33.5).length, maxGap: Math.max(...gaps), tasks, flights,
          event: _status.event?.name, over: _status.over, players: game.players.length, visibility: document.visibilityState };
      } finally { stopped = true; cancelAnimationFrame(frame); observer?.disconnect(); }
    });
    const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end'); await done;
    const recalc = events.filter(e => e.name === 'UpdateLayoutTree' && e.ph === 'X').map(e => ({ ms: e.dur / 1000, nodes: e.args.elementCount }));
    const report = { apply, reloaded, sample, recalc, errors };
    fs.writeFileSync(path.join(__dirname, `online-card-lag-live-${apply ? 'after' : 'before'}.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
