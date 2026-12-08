const fs = require('node:fs');
const path = require('node:path');
const { installNativeHarness, server, chromium, assert } = require('./optimized-prompt-browser.cjs');

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await installNativeHarness(page, `http://127.0.0.1:${server.address().port}`, false);
    // 使用本体真实的来源技能和技能名翻译函数。
    const nativeGet = fs.readFileSync(path.resolve(__dirname, '../../../noname/get/index.js'), 'utf8');
    const methods = [nativeGet.slice(nativeGet.indexOf('  sourceSkillFor(skill, text) {'), nativeGet.indexOf('  sourceSkillFor(skill, text) {') + nativeGet.slice(nativeGet.indexOf('  sourceSkillFor(skill, text) {')).indexOf('\n  /**')),
      nativeGet.slice(nativeGet.indexOf('  skillTranslation(str, player, prefix = false) {'), nativeGet.indexOf('  skillInfoTranslation(name, player, noHTML = true) {'))];
    const results = await page.evaluate(methods => {
      get.sourceSkillFor = new Function('return ({' + methods[0] + '}).sourceSkillFor')();
      get.skillTranslation = new Function('return ({' + methods[1] + '}).skillTranslation')();
      Object.assign(lib.skill, {
        oltongxin: {}, probe: {}, probe_child: { sourceSkill: 'probe' },
        probe_child_cost: { sourceSkill: 'probe_child' }, unresolved_probe: {},
      });
      Object.assign(lib.translate, { oltongxin: '恫心', probe: '测试技能' });
      const cases = [
        ['oltongxin_cost', '是否发动【oltongxin_cost】弃置鲁肃2张牌', '是否发动【恫心】弃置鲁肃2张牌'],
        ['oltongxin_backup', '是否发动【oltongxin_backup】？', '是否发动【恫心】？'],
        ['probe_child_cost', '是否发动【probe_child_cost】弃置2张牌', '是否发动【测试技能】弃置2张牌'],
        ['probe', '是否发动【测试技能】弃置2张牌', '是否发动【测试技能】弃置2张牌'],
        ['unresolved_probe', '是否发动【unresolved_probe】？', '是否发动【unresolved_probe】？'],
        ['probe', '保留【other_unknown_id】与oltongxin_cost字面说明', '保留【other_unknown_id】与oltongxin_cost字面说明'],
      ];
      const results = [];
      for (const tableStyle of ['onlineUI', 'othersOff']) {
        lib.config.extension_十周年UI_newDecadeStyle = tableStyle;
        lib.config.extension_十周年UI_optimizePrompt = 'online';
        for (const [skill, raw, expected] of cases) {
          clearOptimizedPrompts();
          const event = { name: 'chooseBool', skill, player: game.me, isMine: () => true, prompt: raw, getParent: () => ({}) };
          _status.event = event;
          lib.hooks.checkBegin.handlers.forEach(handler => handler(event));
          lib.hooks.checkEnd.handlers.forEach(handler => handler(event));
          const tip = document.querySelector('.decade-optimized-hand-tip:not(.hidden)');
          results.push({ tableStyle, raw, expected, main: tip?.querySelector('.decade-official-main')?.textContent, original: event.prompt });
        }
      }
      const rich = '<font color="#81e05f">是否发动【oltongxin_cost】</font>弃置鲁肃2张牌';
      const event = { name: 'chooseBool', player: game.me };
      const prompt = buildOfficialPrompt(event, rich, 'oltongxin_cost');
      const tip = document.createElement('div');
      renderOfficialPrompt(tip, prompt, event, rich);
      const color = tip.querySelector('[data-color="#81e05f"]')?.textContent;
      return { results, rich: tip.textContent, color };
    }, methods);
    for (const row of results.results) {
      assert.equal(row.main, row.expected, JSON.stringify(row));
      assert.equal(row.original, row.raw, '不得修改原事件的提示');
    }
    assert.equal(results.rich, '是否发动【恫心】弃置鲁肃2张牌');
    assert.equal(results.color, '是否发动【');
    assert.deepEqual(errors, []);
    console.log('ONLINE_SUBSKILL_PROMPT_OK', JSON.stringify({ cases: results.results.length, richColorPreserved: true, errors }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
