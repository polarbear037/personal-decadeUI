const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'http://localhost:8089/app.html');
    assert(page, 'Current noname page');
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const result = await page.evaluate(async () => {
      const { game, lib, ui, _status } = await import('/noname.js');
      if (document.body.dataset.style !== 'babysha' || ui.arena.dataset.number !== '8') throw new Error('Expected current babysha eight-player arena');
      const event = _status.event, players = [...game.players], cards = game.me.getCards('h');
      const selected = [...ui.selected.cards], targets = [...ui.selected.targets], buttons = [...ui.selected.buttons];
      const dialogs = [...ui.dialogs], paused = _status.paused, paused2 = _status.paused2;
      const read = () => ({ arenaWidth:parseFloat(getComputedStyle(ui.arena).width), zoom:getComputedStyle(document.body).zoom,
        players:players.map(player => {
          const s = getComputedStyle(player);
          return { seat:player.dataset.position, x:parseFloat(s.left), y:parseFloat(s.top), width:parseFloat(s.width), height:parseFloat(s.height) };
        }) });
      const before = read();
      const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(node => decodeURIComponent(node.href).includes('/src/styles/decadeLayout-baby.css'));
      if (!link) throw new Error('Current baby layout stylesheet link missing');
      const url = new URL(link.href); url.searchParams.set('seat-layout', '1442');
      if (link.href !== url.href) link.href = url.href;
      // CSS @import/load 通知不作为唯一完成条件，下面核对实际计算坐标。
      await new Promise(resolve => setTimeout(resolve, 750));
      for (const player of players) player.checkBoundsCache?.(true);
      const after = read();
      const same = (left, right) => left.length === right.length && left.every((item, i) => item === right[i]);
      return { url:url.href, style:lib.config.extension_十周年UI_newDecadeStyle, before, after, unchanged:{
        event:_status.event === event, players:same(players, game.players), hand:same(cards, game.me.getCards('h')),
        selected:same(selected, ui.selected.cards), targets:same(targets, ui.selected.targets), buttons:same(buttons, ui.selected.buttons),
        dialogs:same(dialogs, ui.dialogs), paused:_status.paused === paused, paused2:_status.paused2 === paused2,
      } };
    });
    result.bounds = [];
    for (let seat = 0; seat < 8; seat++) result.bounds.push({ seat, ...await page.locator(`#arena>.player[data-position="${seat}"]`).boundingBox() });
    await page.screenshot({ path:path.join(__dirname, 'baby-seat-layout-after.png'), timeout:10000 });
    result.errors = errors;
    fs.writeFileSync(path.join(__dirname, 'baby-seat-layout-current-results.json'), JSON.stringify(result, null, 2) + '\n');
    assert(Object.values(result.unchanged).every(Boolean), 'Current game state unchanged');
    assert.deepEqual(errors, []);
    const seat = (state, number) => state.players.find(player => player.seat === String(number));
    const unit = seat(result.after, 7).height / (343 * .67);
    const inset = Math.max(0, (result.after.arenaWidth - 1442 * unit) / 2);
    assert(Math.abs(seat(result.after, 7).x - inset) < .06, 'Left seat uses centered capped scene');
    assert(Math.abs(seat(result.after, 1).x - (result.after.arenaWidth - inset - seat(result.after, 1).width - 5 * unit)) < .06, 'Right seat uses centered capped scene');
    assert.deepEqual(seat(result.after, 0), seat(result.before, 0), 'Self seat unchanged');
    console.log('BABY_SEAT_CURRENT_OK', JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
