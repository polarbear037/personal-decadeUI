const fs = require('node:fs'), path = require('node:path');
const { bootstrap, server, chromium, assert } = require('../../雷的ol/verification/card-beautify-browser.cjs');
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const rows = [], errors = [];
  try {
    for (const touch of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: touch });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await bootstrap(page, `http://127.0.0.1:${server.address().port}`, true);
      if (process.argv.includes('--baseline')) await page.route(url => decodeURI(url.pathname).endsWith('/extension/十周年UI/src/ui/handCardRuler-online.js'), route => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'card-flight-handCardRuler.before.js'), 'utf8') }));
      rows.push(await page.evaluate(async touch => {
        lib.hooks = { checkEnd: [], uncheckEnd: [] };
        lib.arenaReady ||= [];
        ui.selected = { cards: [], targets: [], buttons: [] };
        ui.updatehl = () => {};
        ui.arena.innerHTML = '<div class="hand-cards" style="position:absolute;width:900px;height:180px"><div class="handcards" style="position:relative;width:900px;height:180px"></div></div>';
        ui.handcards1 = ui.arena.querySelector('.handcards');
        ui.handcards1Container = ui.handcards1.parentNode;
        const cards = [0, 1, 2].map(i => {
          const card = document.createElement('div'); card.className = 'card'; card.name = 'sha';
          card.style.cssText = `position:absolute;left:${i * 130}px;width:108px;height:150px;`;
          ui.handcards1.appendChild(card); return card;
        });
        game.me = { node: { handcards1: ui.handcards1 }, getCards: () => cards };
        _status.auto = _status.over = _status.video = false;
        _status.event = { name: 'chooseToUse', player: game.me, filterCard: () => true, isMine: () => true };
        lib.config.touchscreen = touch;
        let reads = 0;
        lib.__leiOlSblucunVfxViewportMetrics = () => { reads++; return { rectScale: 1 }; };
        const { installHandCardRuler } = await import('/extension/十周年UI/src/ui/handCardRuler-online.js');
        const controller = installHandCardRuler({ lib, game, ui, get, _status, document });
        const frame = () => new Promise(requestAnimationFrame);
        await frame(); await frame(); reads = 0;
        const event = _status.event, selected = ui.selected.cards;
        const started = performance.now();
        for (let i = 0; i < 12; i++) for (const hook of lib.hooks.checkEnd) hook(event, {});
        const synchronousReads = reads, callTime = performance.now() - started;
        await frame(); await frame();
        const frameReads = reads;
        controller.dispose(); reads = 0;
        controller.refresh(); await frame();
        return { touch, synchronousReads, frameReads, callTime, readsAfterDispose: reads,
          eventUnchanged: event === _status.event, selectionUnchanged: selected === ui.selected.cards };
      }, touch));
      await context.close();
    }
    for (const row of rows) {
      if (process.argv.includes('--baseline')) assert.ok(row.synchronousReads >= 12);
      else { assert.equal(row.synchronousReads, 0); assert.equal(row.frameReads, 1); }
      assert.equal(row.readsAfterDispose, 0);
      assert.equal(row.eventUnchanged, true); assert.equal(row.selectionUnchanged, true);
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(__dirname, `card-flight-ruler-${process.argv.includes('--baseline') ? 'before' : 'after'}.json`), JSON.stringify({ rows, errors }, null, 2));
    console.log(JSON.stringify({ rows, errors }));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
