// 真实Online状态函数、CSS与原APNG；事件输入为夹具，不替代完整牌局。
const { server, chromium, assert } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const fs = require('node:fs'), path = require('node:path');
const { PNG } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs'));
const source = fs.readFileSync(path.join(__dirname, '../ui/skill/skins/online.js'), 'utf8');
const stateFunctions = source.slice(source.indexOf('let skillUsabilityContainer;'), source.indexOf('function ensureSkillLabelContent('));
function changed(a, b) {
    a = PNG.sync.read(a); b = PNG.sync.read(b);
    let count = 0;
    for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2].some(c => Math.abs(a.data[i + c] - b.data[i + c]) > 12)) count++;
    return count;
}
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const results = [];
    try {
        for (const environment of [
            { name: 'desktop', width: 1100, height: 760, dpr: 1, zoom: 1, scale: 1 },
            { name: 'zoom', width: 1100, height: 760, dpr: 1, zoom: 1.3, scale: 1 },
            { name: 'mobile', width: 844, height: 390, dpr: 3, zoom: 0.65, scale: 1 },
            { name: 'transform', width: 1100, height: 760, dpr: 1, zoom: 1, scale: 0.8 },
        ]) {
            const page = await browser.newPage({ viewport: { width: environment.width, height: environment.height }, deviceScaleFactor: environment.dpr });
            const errors = [], resources = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('response', response => { resources.push(response.url()); if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
            await page.goto(origin + '/__card_verification__');
            await page.addStyleTag({ url: origin + '/extension/十周年UI/ui/styles/skill/online.css' });
            await page.evaluate(environment => {
                document.head.insertAdjacentHTML('beforeend', '<style>html,body{margin:0;width:100%;height:100%;background:#302b25}#arena{width:100%;height:100%;position:relative}.skill-control{left:180px!important;top:100px!important;bottom:auto!important;position:absolute}#active,#passive{position:relative;display:flex;align-items:center;justify-content:center;float:none}#active{width:146px!important;height:64px!important}#passive{width:130px!important;height:56px!important}.combined{overflow:visible!important;gap:20px}</style>');
                document.body.dataset.style = 'onlineUI';
                document.body.innerHTML = '<div id="arena" data-right-layout="off"><div class="skill-control"><div class="combined"><div id="active" data-id="activeSkill" class="skillitem enable-skill"><span class="skill-label-content">主动技能</span></div><div id="passive" data-id="passiveSkill" class="skillitem trigger-skill"><span class="skill-label-content">被动技能</span></div></div></div></div>';
                document.body.style.zoom = environment.zoom;
                document.body.style.transform = `scale(${environment.scale})`;
                document.body.style.transformOrigin = '0 0';
                window.lib = { config: { extension_十周年UI_newDecadeStyle: 'onlineUI' }, skill: { activeSkill: { enable: 'phaseUse' }, passiveSkill: {} } };
                window.game = { me: {} }; window.get = { sourceSkillFor: id => id, info: id => lib.skill[id] };
                window._status = { event: {}, imchoosing: true };
                window.activeButton = document.querySelector('#active'); window.passiveButton = document.querySelector('#passive');
                window.skillControl = document.querySelector('.combined');
            }, environment);
            await page.addScriptTag({ content: stateFunctions + '\nwindow.syncSkillEffects=()=>updateSkillUsabilityEffects(skillControl);' });
            await page.evaluate(() => { syncSkillEffects(); });
            const baseline = await page.screenshot({ scale: 'css' });
            await page.evaluate(() => {
                activeButton.classList.add('usable');
                _status.event = { name: 'passiveSkill', player: game.me };
                syncSkillEffects();
            });
            await page.waitForFunction(() => getComputedStyle(activeButton, '::before').backgroundImage.includes('ZhuDong') && getComputedStyle(passiveButton, '::before').backgroundImage.includes('BeiDong'));
            await page.waitForTimeout(1950); // 原主动1.0秒、被动1.7秒，至少观察一个完整周期。
            const geometry = await page.evaluate(() => [activeButton, passiveButton].map(button => {
                const style = getComputedStyle(button, '::before');
                return { type: button.dataset.skillButtonEffect, width: parseFloat(style.width) / button.clientWidth, height: parseFloat(style.height) / button.clientHeight, pointerEvents: style.pointerEvents, image: style.backgroundImage, z: style.zIndex, labelZ: getComputedStyle(button.querySelector('.skill-label-content')).zIndex };
            }));
            for (const item of geometry) {
                const active = item.type === 'active';
                assert.ok(Math.abs(item.width - (active ? 178 / 146 : 145 / 130)) < 0.003, JSON.stringify(item));
                assert.ok(Math.abs(item.height - (active ? 95 / 64 : 71 / 56)) < 0.003, JSON.stringify(item));
                assert.equal(item.pointerEvents, 'none'); assert.ok(Number(item.labelZ) > Number(item.z));
            }
            const firstFrame = await page.screenshot({ scale: 'css' });
            await page.waitForTimeout(280);
            const secondFrame = await page.screenshot({ scale: 'css', path: path.join(__dirname, 'online-skill-apng-' + environment.name + '.png') });
            const motion = changed(firstFrame, secondFrame);
            assert.ok(motion > 10, 'APNG必须产生真实动画帧');
            const visible = changed(baseline, secondFrame); assert.ok(visible > 100);
            await page.evaluate(() => { for (let i = 0; i < 5; i++) syncSkillEffects(); });
            assert.equal(await page.locator('img,canvas,[data-skill-button-spine]').count(), 0, '重复检查不追加播放器或节点');
            await page.evaluate(() => { activeButton.classList.remove('usable'); _status.event = {}; syncSkillEffects(); });
            assert.equal(await page.evaluate(() => [activeButton, passiveButton].every(button => getComputedStyle(button, '::before').backgroundImage === 'none')), true, '取消立即清除');
            assert.ok(changed(baseline, await page.screenshot({ scale: 'css' })) < 5);
            await page.evaluate(() => { activeButton.classList.add('usable'); _status.event = { name: 'passiveSkill', player: game.me }; syncSkillEffects(); _status.over = true; syncSkillEffects(); });
            assert.equal(await page.locator('.has-skill-usability-fx').count(), 0, '结束清除');
            await page.evaluate(() => { _status.over = false; lib.config.extension_十周年UI_newDecadeStyle = 'othersOff'; document.body.dataset.style = 'othersOff'; syncSkillEffects(); });
            assert.equal(await page.evaluate(() => [activeButton, passiveButton].every(button => getComputedStyle(button, '::before').backgroundImage === 'none')), true, '一将成名不接入OL遮罩');
            assert.equal(resources.some(url => /\.skel|\.atlas|皮肤切换/.test(decodeURIComponent(url))), false, '不请求Spine或皮肤切换');
            assert.deepEqual(errors, []);
            results.push({ environment, geometry, visible, motion, errors });
            console.log(`${environment.name}: PASS; APNG visible=${visible}, motion=${motion}, lifecycle and style isolation`);
            await page.close();
        }
        fs.writeFileSync(path.join(__dirname, 'online-skill-apng-results.json'), JSON.stringify({ scope: '真实Online按钮状态函数、CSS、原APNG；事件为夹具输入；不代表完整Electron牌局或手机实机', results }, null, 2) + '\n');
    } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
