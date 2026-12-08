import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const css = await readFile(new URL('ui/styles/skill/online.css', root), 'utf8');
const lei = await readFile(new URL('../雷的ol/extension.js', root), 'utf8');
assert.equal(/skillButtonEffect|loadSkillButtonEffects/.test(lei), false, '雷的ol不得保留技能遮罩播放入口或开关');
await assert.rejects(access(new URL('../雷的ol/utils/skillButtonEffects.js', root)), { code: 'ENOENT' });
for (const [name, width, height] of [['ZhuDong', 178, 95], ['BeiDong_new', 145, 71]]) {
    const file = `fx_UI_AnNIu_${name}_play_dynamic.png`;
    const png = await readFile(new URL('ui/assets/skill/online/' + file, root));
    assert.equal(png.readUInt32BE(16), width); assert.equal(png.readUInt32BE(20), height);
    let frames = 0, loops;
    for (let offset = 8; offset < png.length; offset += 12 + png.readUInt32BE(offset)) {
        if (png.toString('ascii', offset + 4, offset + 8) === 'acTL') { frames = png.readUInt32BE(offset + 8); loops = png.readUInt32BE(offset + 12); }
    }
    assert.ok(frames > 1); assert.equal(loops, 0);
    assert.ok(css.includes(file), file + ' 应由十周年UI样式加载');
    for (const ext of ['skel', 'atlas', 'png']) await assert.rejects(access(new URL(`../雷的ol/animation/skill-button/fx_UI_AnNIu_${name}.${ext}`, root)), { code: 'ENOENT' });
}
console.log('online-skill-apng.mjs: PASS; 十周年UI原APNG、多帧循环及雷的ol零Spine入口/素材');
