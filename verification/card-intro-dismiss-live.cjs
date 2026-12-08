const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'http://localhost:8089/app.html');
    if (!page) throw new Error('Current noname page not found');
    const result = await page.evaluate(async () => {
      const { game, ui, lib, _status } = await import('/noname.js');
      const { positionOfficialTooltip, bindOfficialCardIntroDismiss } = await import('/extension/十周年UI/src/ui/officialTooltip.js?card-intro-dismiss=2');
      if (document.body.dataset.style !== 'onlineUI' || _status.paused2 || document.querySelector('#window > .poplayer')) throw new Error('Expected Online without an active intro/menu pause');
      if (ui.click.intro._cardIntroDismissApplied !== 2) {
        const originalPlace = lib.placePoppedDialog, originalIntro = ui.click.intro;
        lib.placePoppedDialog = function (host, event) {
          if (!positionOfficialTooltip(host, event)) return originalPlace.apply(this, arguments);
        };
        ui.click.intro = function () {
          const host = originalIntro.apply(this, arguments);
          host?._decadeCardIntroCleanup?.();
          bindOfficialCardIntroDismiss(host, this);
          return host;
        };
        ui.click.intro._cardIntroDismissApplied = 2;
      }
      // 整段同步检查，不操作鼠标、不加入窗口队列、不让出到规则结算。
      const event = _status.event, dialog = ui.dialog, text = dialog?.innerText;
      const hand = game.me.getCards('h'), selected = [...ui.selected.buttons], cards = [...ui.selected.cards];
      const clicked = _status.clicked, menupaused = ui.arena.classList.contains('menupaused');
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;left:-10000px;top:-10000px;width:500px;height:170px;display:flex';
      ui.window.append(holder);
      const rows = [];
      try {
        for (const name of ['zhuangshu_basic', 'zhuangshu_trick', 'zhuangshu_equip']) {
          const source = ui.create.button(['equip', '', name], 'vcard', holder);
          const host = ui.click.intro.call(source, new MouseEvent('contextmenu', { clientX: 900, clientY: 350, button: 2 }));
          const rect = host.getClientRects()[0], point = host._decadeTooltipPoint;
          const layer = host.nextElementSibling;
          const bound = !!host._decadeCardIntroCleanup;
          const previous = host._onclose;
          let closeCount = 0;
          host._onclose = function () { closeCount++; return previous?.apply(this, arguments); };
          document.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: -20000, bubbles: true }));
          const nativePaused2 = _status.paused2;
          rows.push({ name, bound, closed: !layer.isConnected, cleaned: !host._decadeCardIntroCleanup,
            paused2: _status.paused2, nativePaused2, closeCount, point: [point.clientX, point.clientY],
            popup: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } });
          host.remove(); source.remove();
        }
      } finally { holder.remove(); _status.clicked = clicked; }
      const same = (a, b) => a.length === b.length && a.every((item, index) => item === b[index]);
      return { controlled: true, menupaused, rows, unchanged: {
        event: _status.event === event, dialog: ui.dialog === dialog, text: dialog?.innerText === text,
        hand: same(hand, game.me.getCards('h')), selected: same(selected, ui.selected.buttons), cards: same(cards, ui.selected.cards),
      }, listenerEvidence: 'ev_56c105fcb7c233b336c111b876b92c448e8a0df897f585dc40d438ae81880c9b' };
    });
    result.pausedAfterTask = await page.evaluate(async () => (await import('/noname.js'))._status.paused2);
    fs.writeFileSync(path.join(__dirname, 'card-intro-dismiss-live-results.json'), JSON.stringify(result, null, 2) + '\n');
    assert(result.rows.every(row => row.bound && row.closed && row.cleaned && row.closeCount === 1));
    assert.equal(result.pausedAfterTask, false, 'native pause released after the synchronous diagnostic task');
    assert(Object.values(result.unchanged).every(Boolean));
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
