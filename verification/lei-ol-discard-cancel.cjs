const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const installed = process.argv.includes('--installed');
const source = fs.readFileSync(path.join(root, 'extension/雷的ol/extension.js'), 'utf8');
const patch = fs.readFileSync(path.join(__dirname, 'lei-ol-discard-cancel.patch'), 'utf8').replace(/\r\n/g, '\n');
function applyPatch(source, reverse = false) {
  const lines = source.split(/\r?\n/), output = [];
  let offset = 0;
  for (const hunk of patch.split(/^@@ /m).slice(1)) {
    const [header, ...changes] = hunk.split('\n');
    const position = /^-(\d+)(?:,\d+)? \+(\d+)/.exec(header);
    const start = Number(position[reverse ? 2 : 1]) - 1;
    output.push(...lines.slice(offset, start));
    offset = start;
    for (const line of changes) {
      if (!line || !' +-'.includes(line[0])) continue;
      const added = reverse ? '-' : '+', removed = reverse ? '+' : '-';
      if (line[0] !== added) assert.equal(lines[offset++], line.slice(1), '补丁与现有代码不匹配');
      if (line[0] !== removed) output.push(line.slice(1));
    }
  }
  return output.concat(lines.slice(offset)).join('\n');
}
const original = installed ? applyPatch(source, true) : source;
const candidate = installed ? source : applyPatch(source);
const sp = fs.readFileSync(path.join(root, 'character/sp.js'), 'utf8');
const skillStart = sp.indexOf('  oltongxin: {');
const costStart = sp.indexOf('    async cost(', skillStart);
const costSource = sp.slice(costStart, sp.indexOf('    async content(', costStart));
const get = { prompt2: () => '是否发动【oltongxin_cost】？' };
const cost = new Function('get', 'return ({' + costSource + '}).cost')(get);

function step(source, number) {
  const start = source.indexOf('"step ' + number + '"');
  const next = source.indexOf('"step ' + (number + 1) + '"', start);
  assert(start >= 0 && next > start);
  return source.slice(start + ('"step ' + number + '"').length, next);
}

async function check(source, mode) {
  const effects = { closed: 0, removed: 0, discarded: 0, logged: 0, rewritten: 0 };
  const choice = {
    result: undefined,
    dialog: { close() { effects.closed++; } },
    finish() { this.finished = true; },
    set(key, value) { this[key] = value; return this; },
    async forResult() {
      // StepCompiler 的 result 是子 chooseBool 的 _result，不会自动赋给 event.result。
      const result = mode === 'cancel' ? { bool: false, confirm: 'cancel' } : { bool: true };
      const document = { querySelector: () => ({ remove() { effects.removed++; } }) };
      const game = { check() {}, pause() {} };
      const ui = { click: {} };
      this.dialog.open = () => {};
      this.dialog.leiOlFitShunchai = () => {};
      new Function('event', 'result', 'document', 'game', 'ui', 'ai', 'forced', step(source, 1))(this, result, document, game, ui, {}, false);
      return this.result;
    },
  };
  const target = { getDamagedHp: () => 1 };
  const player = { discardPlayerCard: () => choice };
  const event = { skill: 'oltongxin_cost' };
  // 接受询问后仍停在选牌阶段，不在这里伪造已经提交的选牌结果。
  if (mode === 'accept') {
    await choice.forResult();
    return { opened: choice.forced, finished: !!choice.finished, effects };
  }
  let error;
  try { await cost(event, { player: target, source: {} }, player); }
  catch (caught) { error = caught.message; }
  return { result: choice.result, costResult: event.result, finished: choice.finished, effects, error };
}

(async () => {
  const originalDiscard = original.slice(original.indexOf('                    lib.element.content.discardPlayerCard = function () {'));
  const before = await check(originalDiscard, 'cancel');
  assert.equal(before.error, "Cannot read properties of undefined (reading 'bool')");
  const candidateDiscard = candidate.slice(candidate.indexOf('                    lib.element.content.discardPlayerCard = function () {'));
  const after = await check(candidateDiscard, 'cancel');
  assert.equal(after.error, undefined);
  assert.equal(after.result.bool, false);
  assert.equal(after.finished, true);
  assert.equal(after.costResult, undefined, '取消不得提交技能代价');
  assert.deepEqual(after.effects, { closed: 1, removed: 1, discarded: 0, logged: 0, rewritten: 0 });
  const accepted = await check(candidateDiscard, 'accept');
  assert.equal(accepted.opened, true);
  assert.equal(accepted.finished, false);
  const event = { result: { bool: false }, resume() {}, finish() { this.finished = true; } };
  new Function('event', 'game', 'player', step(candidateDiscard, 3))(event, { online: false }, {});
  assert.equal(event.finished, true, '选牌阶段取消必须跳过实际弃牌');
  console.log(installed ? 'LEI_OL_DISCARD_CANCEL_INSTALLED_OK' : 'LEI_OL_DISCARD_CANCEL_CANDIDATE_OK', JSON.stringify({ before: before.error, after, accepted, selectionCancelStops: true }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
