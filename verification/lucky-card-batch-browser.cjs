const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { server, chromium, seed } = require('./online-player-tips-browser.cjs');
const { dependencies } = require('./xinsha-prompt-engine.cjs');
const baseline = process.argv.includes('--baseline');
(async () => {
    Object.assign(seed, { mode: 'identity', characters: ['standard'], cards: ['standard', 'extra'], extension_十周年UI_newDecadeStyle: 'othersOff',
        extension_十周年UI_cardGhostEffect: false, extension_十周年UI_cardMovementDiagnostics: false, hp_style: 'round' });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ channel: 'msedge', headless: true }), report = { cases: [], errors: [] };
    try {
        const page = await browser.newPage({ viewport: { width: 1638, height: 919 } });
        page.on('pageerror', error => report.errors.push(error.message)); page.on('dialog', dialog => dialog.accept());
        await dependencies(page);
        for (const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js', 'stackframe@1.3.4/node_modules/stackframe/stackframe.js', 'error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js', 'stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']) {
            if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, '../../../node_modules/.pnpm', file), 'utf8'))) await page.unroute('**/node_modules/.pnpm/' + file);
        }
        await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
        await page.locator('#arena>.player').nth(1).waitFor({ state: 'attached', timeout: 45000 });
        report.cases = await page.evaluate(async () => {
            const { game, ui, lib, _status } = await import('/noname.js');
            game.pause(); game.resume = () => {}; game.me = game.players[0]; game.me.init('liubei');
            ui.arena.classList.remove('choose-character'); for (const dialog of [...ui.dialogs]) dialog.close();
            const phase = new lib.element.GameEvent('gameDraw', false); phase.player = game.me;
            _status.eventManager.setStatusEvent(phase, true);
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
            const results = [];
            for (const beautify of [false, true]) {
                if (beautify) { const { installCardBeautify } = await import('/extension/雷的一将/utils/cardBeautify.js'); await installCardBeautify(); }
                for (const reused of [1, 2, 4]) for (const ongoing of [false, true]) {
                    for (const card of [...game.me.node.handcards1.children]) card.remove();
                    const old = Array.from({ length: reused }, () => game.createCard('sha', 'spade', 7));
                    game.me.directgain(old, false); decadeUI.layoutHand(); await wait(450);
                    // 经历真实手牌重排后再离手，复现旧WeakMap记录留在原卡牌对象上。
                    for (const card of old) card.updateTransform(true, 0, card._transform);
                    if (!ongoing) await wait(350);
                    for (const card of old) card.remove();
                    const cards = old.concat(Array.from({ length: 4 - reused }, () => game.createCard('shan', 'heart', 8)));
                    const row = { beautify, reused, ongoing, frames: [], motions: [] };
                    // 使用手气卡实际共用的发牌入口，不另造测试动画。
                    const started = performance.now();
                    const draw = lib._luckyCard.playDrawAnimation(game.me, cards);
                    await new Promise(resolve => {
                        const sample = () => {
                            const time = performance.now() - started;
                            const frame = cards.map(card => {
                                const m = new DOMMatrix(getComputedStyle(card).transform);
                                return { y: m.f, effects: card.getAnimations().filter(animation => animation.effect.getKeyframes().some(frame => frame.transform)).map(animation => ({ id: animation.id, type: animation.constructor.name,
                                    duration: animation.effect.getTiming().duration, start: animation.startTime, time: animation.currentTime })) };
                            });
                            row.frames.push({ time, cards: frame });
                            if (time < 650) requestAnimationFrame(sample); else resolve();
                        }; requestAnimationFrame(sample);
                    });
                    await draw;
                    row.motions = cards.map((card, index) => {
                        const effect = row.frames.map(frame => frame.cards[index].effects[0]).find(Boolean);
                        const values = row.frames.map(frame => frame.cards[index].y);
                        return { duration: effect?.duration, type: effect?.type, from: values[0], to: values.at(-1) };
                    });
                    row.maxProgressSpread = Math.max(...row.frames.map(frame => {
                        const progress = frame.cards.map((card, index) => {
                            const { from, to } = row.motions[index]; return (card.y - from) / (to - from);
                        }); return Math.max(...progress) - Math.min(...progress);
                    }));
                    results.push(row);
                }
            }
            return results;
        });
        assert.deepEqual(report.errors, []);
        console.log(JSON.stringify(report.cases.map(({ frames, ...row }) => row)));
        if (baseline) assert.ok(report.cases.some(row => row.maxProgressSpread > .15), 'mixed first-entry and stale reflow must reproduce desync');
        else for (const row of report.cases) {
            assert.ok(row.motions.every(motion => motion.duration === 400 && motion.type === 'CSSTransition'), 'all four cards use the same fresh draw path');
            assert.ok(row.maxProgressSpread < .025, 'same-batch draw progress stays aligned');
        }
        console.log(baseline ? 'LUCKY_CARD_DESYNC_REPRODUCED' : 'LUCKY_CARD_BATCH_OK: 12 repeated-card and unfinished-motion cases');
    } finally {
        fs.writeFileSync(path.join(__dirname, baseline ? 'lucky-card-batch-before.json' : 'lucky-card-batch-results.json'), JSON.stringify(report, null, 2));
        await browser.close(); server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
