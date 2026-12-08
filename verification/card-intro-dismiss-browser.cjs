const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { server, chromium, seed } = require('./online-player-tips-browser.cjs');
seed.characters = ['standard'];
seed.cards = ['standard'];
seed.mode_config = { identity: { player_number: '2' } };
const baseline = process.argv.includes('--baseline');
const lifecycleOnly = process.argv.includes('--lifecycle');

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const results = [], errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 2052, height: 919 } });
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
    await page.waitForFunction(async () => {
      const { game, ui } = await import('/noname.js');
      return game.players.length > 1 && !!window.decadeUI && !!ui.arena && Array.isArray(ui.dialogs);
    }, null, { timeout: 45000 });
    await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      const { game, ui, lib, _status } = await import('/noname.js');
      Object.assign(window, { game, ui, lib, _status });
      game.pause();
      for (const dialog of [...ui.dialogs]) dialog.close();
      ui.arena.classList.remove('choose-character');
      document.querySelector('.decade-welcome-overlay')?.remove();
      window.nativeRect = HTMLElement.prototype.getBoundingClientRect;
    });
    await page.waitForTimeout(700);
    for (const zoom of lifecycleOnly ? [] : [1, 1.5288461538461537]) {
      for (const wrapped of [false, true]) {
        await page.evaluate(({ zoom, wrapped }) => {
          document.body.style.zoom = zoom;
          window.documentZoom = game.documentZoom = zoom;
          HTMLElement.prototype.getBoundingClientRect = wrapped ? function () {
            const rect = nativeRect.call(this), result = {};
            for (const key of ['x','y','left','right','top','bottom','width','height']) result[key] = rect[key] / zoom;
            return result;
          } : nativeRect;
          window.probeDialog = ui.create.dialog('介绍关闭检查', [[['basic','','sha'], ['basic','','shan'], ['basic','','tao']], 'vcard']);
          probeDialog.open();
          window.savedEvent = _status.event;
          window.savedButtons = [...ui.selected.buttons];
        }, { zoom, wrapped });
        await page.waitForTimeout(700);
        const cards = page.locator('#arena > .dialog .button.card');
        for (let index = 0; index < 3; index++) {
          for (const direction of ['left', 'down', 'right']) {
            await cards.nth(index).click({ button: 'right' });
            await page.waitForTimeout(300);
            const host = page.locator('#window > .decade-official-tooltip-host:not(.removing)');
            assert.equal(await host.count(), 1, 'native right click opens the card intro');
            await page.evaluate(() => { window.lastIntro = document.querySelector('#window > .decade-official-tooltip-host'); });
            const card = await cards.nth(index).boundingBox(), popup = await host.boundingBox();
            const point = direction === 'left' ? [10, 20] : direction === 'right' ? [2040, 20] : [card.x + card.width / 2, 890];
            await page.mouse.move(...point, { steps: 10 });
            await page.waitForTimeout(650);
            const layers = await page.locator('#window > .poplayer').count();
            const cleaned = await page.evaluate(() => !lastIntro._decadeCardIntroCleanup && !_status.paused2);
            results.push({ zoom, wrapped, index, direction, layers, cleaned, card, popup });
            if (!baseline) assert.equal(cleaned, true, 'dismiss removes observers/listeners and releases native pause');
            await page.evaluate(() => document.querySelector('#window > .poplayer')?.click());
            await page.waitForTimeout(550);
          }
        }
        const state = await page.evaluate(() => {
          const unchanged = _status.event === savedEvent && ui.selected.buttons.length === savedButtons.length && savedButtons.every((b, i) => ui.selected.buttons[i] === b);
          probeDialog.close(); return unchanged;
        });
        assert.equal(state, true, 'intro checks preserve the active event and card selection');
        await page.waitForTimeout(550);
      }
    }
    const lifecycle = [];
    if (!baseline) for (const action of ['enter-popup', 'outside-click', 'remove-source', 'remove-popup', 'touchpopping', 'blur']) {
      await page.evaluate(() => {
        window.lifecycleDialog = ui.create.dialog('关闭生命周期', [[['basic','','sha']], 'vcard']);
        lifecycleDialog.open();
      });
      await page.waitForTimeout(600);
      await page.locator('#arena > .dialog .button.card').click({ button: 'right' });
      await page.waitForTimeout(300);
      await page.evaluate(() => { window.lifecycleHost = document.querySelector('#window > .decade-official-tooltip-host'); });
      if (action === 'enter-popup') {
        const popup = await page.locator('#window > .decade-official-tooltip-host').boundingBox();
        await page.mouse.move(popup.x + popup.width / 2, popup.y + popup.height / 2, { steps: 10 });
        assert.equal(await page.locator('#window > .poplayer').count(), 1, 'source to tooltip path stays open');
        await page.mouse.move(10, 20, { steps: 10 });
      } else if (action === 'touchpopping') {
        await page.evaluate(() => { _status.touchpopping = true; });
        await page.mouse.move(10, 20, { steps: 10 });
        assert.equal(await page.evaluate(() => !!lifecycleHost._decadeCardIntroCleanup), true, 'native touch guard retains dismissal listener');
        await page.evaluate(() => { delete _status.touchpopping; });
        await page.mouse.move(12, 22);
      } else await page.evaluate(action => {
        if (action === 'outside-click') lifecycleHost.nextElementSibling.click();
        if (action === 'remove-source') lifecycleDialog.querySelector('.button.card').remove();
        if (action === 'remove-popup') lifecycleHost.remove();
        if (action === 'blur') window.dispatchEvent(new Event('blur'));
      }, action);
      await page.waitForTimeout(600);
      const state = await page.evaluate(() => ({ cleaned: !lifecycleHost._decadeCardIntroCleanup, layers: document.querySelectorAll('#window > .poplayer').length, paused: _status.paused2 }));
      assert.equal(state.cleaned, true, action); assert.equal(state.layers, 0, action); assert.equal(state.paused, false, action);
      lifecycle.push({ action, ...state });
      await page.evaluate(() => lifecycleDialog.close());
      await page.waitForTimeout(550);
    }
    const isolation = await page.evaluate(async () => {
      const { bindOfficialCardIntroDismiss } = await import('/extension/十周年UI/src/ui/officialTooltip.js');
      const result = [];
      for (const style of ['othersOff', 'on']) {
        lib.config.extension_十周年UI_newDecadeStyle = document.body.dataset.style = style;
        const host = document.createElement('div'); host.dataset.decadeTooltip = 'card';
        bindOfficialCardIntroDismiss(host, document.body);
        result.push({ style, untouched: !host._decadeCardIntroCleanup });
      }
      lib.config.extension_十周年UI_newDecadeStyle = document.body.dataset.style = 'onlineUI';
      lib.config.touchscreen = true;
      const host = document.createElement('div'); host.dataset.decadeTooltip = 'card';
      bindOfficialCardIntroDismiss(host, document.body);
      result.push({ style: 'touchscreen', untouched: !host._decadeCardIntroCleanup });
      lib.config.touchscreen = false;
      return result;
    });
    assert(isolation.every(row => row.untouched));
    assert.deepEqual(errors, []);
    const lingering = results.filter(row => row.layers).length;
    fs.writeFileSync(path.join(__dirname, `card-intro-dismiss-${baseline ? 'before' : lifecycleOnly ? 'lifecycle' : 'results'}.json`), JSON.stringify({ results, errors, lingering, isolation, lifecycle }, null, 2) + '\n');
    if (baseline) assert(lingering > 0, 'old lifecycle leaves popups open without entering them');
    else assert.equal(lingering, 0, 'all three card intros close after leaving without an outside click');
    console.log(JSON.stringify({ baseline, cases: results.length, lifecycle: lifecycle.length, lingering, errors }));
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
