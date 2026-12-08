const fs = require('node:fs');
const path = require('node:path');
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const result = { cases: [], errors: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    await page.goto(origin + '/__card_verification__');
    await page.evaluate(() => {
      window.lib = { config: {} }; window.ui = {}; window._status = {};
      window.get = { suit: card => card.suit, number: card => card.number, translation: value => value };
      window.makeJudge = (style, success, replaced) => {
        lib.config.extension_十周年UI_newDecadeStyle = style;
        document.body.innerHTML = '<div id="arena"></div>';
        const arena = document.getElementById('arena');
        const makeCard = () => { const node = document.createElement('div'); node.className = 'card thrown'; node.style.cssText = 'position:absolute;left:480px;top:240px;width:108px;height:150px'; node.suit = 'spade'; node.number = 9; arena.append(node); return node; };
        const card = makeCard(), finalCard = replaced ? makeCard() : card;
        const effects = []; let hook;
        const runtime = { element: { create(cls) { const node = document.createElement('div'); node.className = cls; return node; } }, animation: { cap: {
          playSpineTo(target, effect) {
            effects.push({ ...effect, target: target === finalCard ? 'final' : 'original' });
            target._ap = { stopSpineAll() {}, playSpine(next) { effects.push({ ...next, target: target === finalCard ? 'final' : 'original' }); } };
            return {};
          },
        } } };
        const event = { name: 'judge', judgestr: '八卦阵', judge2: () => success, addMessageHook(name, callback) { hook = callback; }, result: { card: { clone: finalCard }, suit: 'spade', number: 9, judge: success ? 1 : -1 } };
        return { card, finalCard, event, runtime, effects, get hook() { return hook; } };
      };
    });
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/card-utils.js', 'Object.assign(window,{applyUseTag:a,playTrickJudgeResult});') });
    for (const style of ['onlineUI', 'othersOff', 'on', 'off']) for (const success of [true, false]) for (const replaced of [false, true]) {
      const row = await page.evaluate(({ style, success, replaced }) => {
        const probe = makeJudge(style, success, replaced);
        if (style === 'onlineUI') for (let i = 0; i < 2; i++) {
          const status = document.createElement('img'); status.className = 'lei-ol-trick-judge-status'; probe.finalCard.appendChild(status);
        }
        applyUseTag(probe.card, { name: 'player' }, probe.event, probe.runtime);
        const initial = probe.effects.slice();
        probe.hook.call(probe.event);
        if (style === 'onlineUI' && probe.finalCard.querySelector('.lei-ol-trick-judge-status')) throw new Error('Stale judge status survived result handoff');
        return { style, success, replaced, initial, effects: probe.effects, text: probe.finalCard.querySelector('.used-info').textContent, apcardCleared: probe.event.apcard === undefined, attached: probe.finalCard.isConnected };
      }, { style, success, replaced });
      if (style === 'onlineUI') {
        assert.deepEqual(row.initial, [], 'OL仍启动重复的通用判定循环');
        assert.equal(row.effects.length, 1); assert.equal(row.effects[0].name, 'panding');
        assert.equal(row.effects[0].action, success ? 'play' : 'play2');
        assert.equal(row.effects[0].version, '4.0'); assert.equal(row.effects[0].loop, false);
      } else {
        assert.equal(row.initial.length, 1); assert.equal(row.initial[0].name, 'effect_panding'); assert.equal(row.initial[0].loop, true);
        assert.equal(row.effects.length, 2); assert.equal(row.effects[1].action, success ? 'play4' : 'play5');
      }
      assert.equal(row.effects.at(-1).target, 'final'); assert.equal(row.apcardCleared, true); assert.equal(row.attached, true);
      result.cases.push(row);
    }

    // 真实Spine 4.0资源与卡牌播放池：每次结果仅有一张画布、一个运行节点。
    await page.addScriptTag({ content: script('extension/十周年UI/src/animation/CardSpinePlayer.js', 'window.playCardSpineTo=playCardSpineTo;') });
    for (const success of [true, false]) {
      await page.evaluate(({ origin, success }) => {
        const probe = makeJudge('onlineUI', success, false);
        lib.assetURL = origin + '/';
        window.pool = { pathPrefix: origin + '/extension/十周年UI/assets/animation/', capacity: 4 };
        probe.runtime.animation.cap.playSpineTo = (target, sprite, position) => playCardSpineTo(pool, target, sprite, position);
        applyUseTag(probe.card, { name: 'player' }, probe.event, probe.runtime);
        const oldCanvas = document.createElement('canvas'); oldCanvas.style.visibility = 'visible'; probe.card.appendChild(oldCanvas);
        let stopped = 0;
        probe.card._ap = { canvas: oldCanvas, stopSpineAll() { stopped++; } };
        probe.hook.call(probe.event);
        if (!stopped || oldCanvas.isConnected || oldCanvas.style.visibility !== 'hidden') throw new Error('Legacy canvas overlaps pending Spine 4 result');
        window.judgeCard = probe.card;
      }, { origin, success });
      await page.waitForFunction(() => judgeCard._cardSpineEffect?.node);
      const actual = await page.evaluate(() => ({
        canvases: judgeCard.querySelectorAll('canvas').length,
        nodes: pool.cardSpinePlayers.flatMap(entry => Object.values(entry.manager.animations).flatMap(renderer => renderer.nodes.filter(node => !node.completed).map(node => ({ name: node.name, action: node.action })))),
      }));
      assert.equal(actual.canvases, 1); assert.deepEqual(actual.nodes, [{ name: 'panding', action: success ? 'play' : 'play2' }]);
      await page.evaluate(() => judgeCard._cardSpineEffect.cancel());
      assert.equal(await page.locator('#arena canvas').count(), 0);
      (result.realSpine ||= []).push({ success, ...actual });
    }
    assert.deepEqual(result.errors, []);
    fs.writeFileSync(path.join(__dirname, 'online-judge-effect-once-results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(`PASS: ${result.cases.length} judge/rejudge/style cases; two real Spine results have one canvas and one active node; no browser errors`);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
