// 只更新卡牌播放池并用屏幕外的诊断卡检查骨骼，不提交或推进牌局。
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/app.html'));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const result = await page.evaluate(async () => {
      const { game, ui, _status } = await import('/noname.js');
      const { playCardSpineTo } = await import('/extension/十周年UI/src/animation/CardSpinePlayer.js?panding-pose-fix=20261129');
      const before = { event: _status.event, over: _status.over, selected: ui.selected.cards.slice(), hands: game.players.map(p => p.countCards('h')), thrown: ui.thrown.slice() };
      const cap = decadeUI.animation.cap, original = cap.playSpineTo;
      cap.playSpineTo = function (card, sprite, position) {
        return sprite?.version === '4.0' ? playCardSpineTo(this, card, sprite, position) : original.apply(this, arguments);
      };
      const card = document.createElement('div');
      card.className = 'panding-pose-verification';
      card.style.cssText = 'position:absolute;left:-10000px;top:0;width:108px;height:150px;pointer-events:none;';
      ui.arena.appendChild(card);
      const rows = [];
      let handle;
      try {
        for (const action of ['play', 'play2', 'play', 'play2']) {
          handle = cap.playSpineTo(card, { name: 'panding', action, version: '4.0', loop: false, scale: 108 / 126 });
          if (!await handle.started) throw new Error('Current pool did not start');
          const skeleton = handle.node.skeleton;
          skeleton.state.getCurrent(0).trackTime = .2; skeleton.state.apply(skeleton);
          const visibleSlots = skeleton.slots.filter(slot => slot.getAttachment() && slot.color.a > 0).map(slot => slot.data.name);
          const overlap = visibleSlots.some(name => action === 'play' ? /^shi\d/.test(name) : /^shengxiao/.test(name));
          rows.push({ action, visibleSlots, overlap, canvases: card.querySelectorAll('canvas').length });
          handle.cancel(); handle = null;
          if (overlap) throw new Error('Current card pool retained opposite result slots');
        }
      } finally { handle?.cancel(); card.remove(); }
      return { rows, over: _status.over, eventUnchanged: before.event === _status.event, overUnchanged: before.over === _status.over,
        selectionUnchanged: ui.selected.cards.length === before.selected.length && ui.selected.cards.every((card, i) => card === before.selected[i]),
        handsUnchanged: game.players.every((p, i) => p.countCards('h') === before.hands[i]),
        thrownUnchanged: ui.thrown.length === before.thrown.length && ui.thrown.every((card, i) => card === before.thrown[i]) };
    });
    fs.writeFileSync(path.join(__dirname, 'panding-pose-current-results.json'), JSON.stringify({ result, errors }, null, 2));
    console.log(JSON.stringify({ result, errors }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
