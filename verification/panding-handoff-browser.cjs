const fs = require('node:fs'), path = require('node:path');
const { bootstrap, server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await bootstrap(page, `http://127.0.0.1:${server.address().port}`, true);
    await page.addScriptTag({ content: script(process.argv.includes('--baseline') ? 'extension/十周年UI/verification/panding-trickJudge.before.js' : 'extension/雷的ol/utils/trickJudge.js', 'window.installTrickJudge=installTrickJudge;') });
    const result = await page.evaluate(async () => {
      lib.skill = {}; game.globalEventHandlers = { pushHandler() {} }; game.addGlobalSkill = () => {};
      const node = document.createElement('div'); node.className = 'card'; ui.arena.appendChild(node);
      let cancelled = 0;
      const runtime = { playTrickJudgeResult(card) {
        card._cardSpineEffect = { sprite: { name: 'panding' }, cancel() { cancelled++; delete card._cardSpineEffect; } };
        return true;
      } };
      installTrickJudge({ lib, game, document, get: { type2: () => 'trick' }, decadeUI: runtime });
      const card = { name: 'nanman' }, use = { name: 'useCard', card, cards: [card] };
      lib._leiOlTrickJudgeOnCardThrown(node, use);
      const makeTarget = () => ({ card, parent: use, insertAfter(fn) { this.after = fn; } });
      const first = makeTarget();
      await lib.skill._leiOlTrickJudgeBegin.content({ triggername: 'useCardToBefore' }, first);
      first._neutralized = true; await first.after();
      const firstPlaying = node._cardSpineEffect?.sprite.name;
      const second = makeTarget();
      await lib.skill._leiOlTrickJudgeBegin.content({ triggername: 'useCardToBefore' }, second);
      const overlap = !!node.querySelector('.lei-ol-trick-judge-status') && !!node._cardSpineEffect;
      const other = document.createElement('div'); other.className = 'card'; ui.arena.appendChild(other);
      other._cardSpineEffect = { sprite: { name: 'effect_nanmanruqin' }, cancel() { throw new Error('Unrelated card effect cancelled'); } };
      lib._leiOlTrickJudgeOnCardThrown(other, { name: 'useCard', card: { name: 'guohe' } });
      return { firstPlaying, overlap, cancelled, nextStatus: node.querySelector('.lei-ol-trick-judge-status')?.dataset.status, otherPreserved: !!other._cardSpineEffect };
    });
    assert.equal(result.firstPlaying, 'panding');
    assert.equal(result.overlap, process.argv.includes('--baseline'));
    assert.equal(result.cancelled, process.argv.includes('--baseline') ? 0 : 1);
    assert.equal(result.nextStatus, '1'); assert.equal(result.otherPreserved, true);
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(__dirname, `panding-handoff-${process.argv.includes('--baseline') ? 'before' : 'after'}.json`), JSON.stringify({ result, errors }, null, 2));
    console.log(JSON.stringify({ result, errors }));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
