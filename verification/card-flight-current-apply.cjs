// 当前空处理区接入本次源码；不调用出牌/确认，不写配置，不刷新或推进牌局。
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/app.html'));
    const result = await page.evaluate(async () => {
      const { lib, game, ui, get, _status } = await import('/noname.js');
      if (lib.config.extension_十周年UI_newDecadeStyle !== 'onlineUI') throw new Error('Expected onlineUI');
      const stamp = '?card-flight-fix=20261129';
      const [oldRuler, newRuler, oldUpdate, newUpdate, handTip, cards, spine] = await Promise.all([
        import('/extension/雷的ol/utils/handCardRuler.js'), import('/extension/雷的ol/utils/handCardRuler.js' + stamp),
        import('/extension/十周年UI/src/overrides/ui/update.js'), import('/extension/十周年UI/src/overrides/ui/update.js' + stamp),
        import('/extension/十周年UI/src/ui/handtip.js' + stamp), import('/extension/十周年UI/src/ui/card-utils.js' + stamp),
        import('/extension/十周年UI/src/animation/CardSpinePlayer.js' + stamp),
      ]);
      if (ui.updatec === newUpdate.uiUpdatec) return { applied: false, reason: 'This document already has the fix' };
      if (ui.thrown.length || document.querySelector('#arena>.drawingcard,#arena>.gainingcard')) return { applied: false, reason: 'Presentation cards still active' };
      const before = { event: _status.event, selected: ui.selected.cards.slice(), hands: game.players.map(p => p.countCards('h')), hooks: lib.hooks.checkEnd.length };
      const oldController = oldRuler.installHandCardRuler({ lib, game, ui, get, _status, document });
      // 老模块 dispose 仍读取已被本体删除的 arenaReady，临时提供清理容器，不注册游戏事件。
      const hadArenaReady = Object.hasOwn(lib, 'arenaReady'), arenaReady = lib.arenaReady;
      if (!lib.arenaReady) lib.arenaReady = [];
      try { oldController.dispose(); } finally { if (hadArenaReady) lib.arenaReady = arenaReady; else delete lib.arenaReady; }
      const controller = newRuler.installHandCardRuler({ lib, game, ui, get, _status, document });
      // 扩展设置闭包仍持有旧 controller，保留该对象的开关入口。
      Object.assign(oldController, controller);
      const updateControls = ui.updatec === oldUpdate.uiUpdatec;
      if (updateControls) ui.updatec = newUpdate.uiUpdatec;
      const tips = decadeUI.statics?.handTips || [];
      const sample = handTip.showHandTip('', { statics: { handTips: [] }, element: { create(cls) { const node = document.createElement('div'); node.className = cls; return node; } } });
      for (const tip of tips) tip.strokeText = sample.strokeText;
      sample.remove();
      decadeUI.playTrickJudgeResult = (card, success) => cards.playTrickJudgeResult(card, success, decadeUI);
      decadeUI.tryAddPlayerCardUseTag = (card, player, event) => cards.tryAddPlayerCardUseTag(card, player, event, decadeUI);
      const cap = decadeUI.animation.cap, original = cap.playSpineTo;
      cap.playSpineTo = function (card, sprite, position) {
        return sprite?.version === '4.0' ? spine.playCardSpineTo(this, card, sprite, position) : original.apply(this, arguments);
      };
      // 已安装旧全局 handler 的牌局保留其事件身份，仅补上新目标的展示交接。
      const skill = lib.skill._leiOlTrickJudgeBegin, content = skill?.content;
      if (content) skill.content = async function (event, trigger, player) {
        const target = trigger;
        if (event.triggername === 'useCardToBefore') {
          const seen = new Set();
          for (let use = target?.parent; use && !seen.has(use); use = use.parent) {
            seen.add(use);
            if (use.name !== 'useCard') continue;
            const effect = use._leiOlTrickJudgeTracker?.node?._cardSpineEffect;
            if (effect?.sprite?.name === 'panding') effect.cancel();
            break;
          }
        }
        return content.call(this, event, trigger, player);
      };
      return { applied: true, updateControls, cachedTips: tips.length,
        hookCountUnchanged: before.hooks === lib.hooks.checkEnd.length,
        eventUnchanged: before.event === _status.event,
        selectionUnchanged: ui.selected.cards.length === before.selected.length && ui.selected.cards.every((card, i) => card === before.selected[i]),
        handsUnchanged: game.players.every((p, i) => p.countCards('h') === before.hands[i]) };
    });
    fs.writeFileSync(path.join(__dirname, 'card-flight-current-apply-results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
