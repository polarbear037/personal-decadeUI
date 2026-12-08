import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const baseline = process.argv.includes('--baseline');
const root = new URL('../', import.meta.url);
const read = path => baseline
    ? execFileSync('git', ['show', `HEAD:${path}`], { cwd: root, encoding: 'utf8' })
    : fs.readFileSync(new URL(path, root), 'utf8');
const source = read('src/overrides/player/animations.js');
const death = source.slice(source.indexOf('function d() {'), source.indexOf('\nfunction r(', source.indexOf('function d() {')));
const assets = read('src/animation/configs/assetList.js');
const results = [];

for (const style of ['onlineUI', 'othersOff', 'on', 'off', 'babysha', 'codename']) {
    for (const existingBadge of [false, true]) {
        const timers = [], plays = [];
        let stopped = 0, created = 0, image;
        const badge = () => ({ classList: new Set(), style: {}, innerHTML: '' });
        const player = { identity: 'fan', node: { gainSkill: { innerHTML: '旧技能' } }, stopDynamic() { stopped++; } };
        if (existingBadge) player.node.dieidentity = badge();
        const context = vm.createContext({
            game: { me: {} }, lib: { assetURL: '' },
            ui: { create: { div() { created++; return badge(); } } },
            window: { decadeUIPath: '/extension/十周年UI/', decadeUI: {
                config: { newDecadeStyle: style }, getPlayerIdentity: () => 'fan',
                animation: { playSpine(...args) { plays.push(args); } },
            } },
            Image: class { constructor() { image = this; } },
            setTimeout(callback, delay) { timers.push({ callback, delay }); },
        });
        vm.runInContext(`${death}; this.run = d;`, context);
        context.run.call(player);
        assert.equal(timers.length, 0, `${style}: 阵亡入口不得安排动画补播`);
        assert.equal(plays.length, 0, `${style}: 不再播放十周年UI阵亡光效`);
        assert.equal(stopped, 1, `${style}: 保留动态皮肤清理`);
        assert.equal(player.node.gainSkill.innerHTML, null);
        assert.equal(created, existingBadge ? 0 : 1, `${style}: 复用已有阵亡标识`);
        assert.ok(player.node.dieidentity.classList.has('died-identity'));
        assert.ok(player.node.dieidentity.style.backgroundImage.includes('dead'));
        image.onerror();
        assert.equal(player.node.dieidentity.innerHTML, 'fan<br>阵亡', `${style}: 保留缺图文字回退`);
        results.push({ style, existingBadge });
    }
}
assert.doesNotMatch(assets, /name:\s*["']effect_zhenwang["']/, '不再预加载已移除的阵亡光效');
assert.doesNotMatch(source, /effect_zhenwang/, '角色动画模块不得再引用阵亡光效');
console.log(`DEATH_EFFECT_REMOVED_OK ${results.length} cases`);
