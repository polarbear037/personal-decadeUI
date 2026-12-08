const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { server, chromium, seed } = require('./online-player-tips-browser.cjs');
const { dependencies } = require('./xinsha-prompt-engine.cjs');
const baseline = process.argv.includes('--observe');
(async () => {
    Object.assign(seed, { mode: 'identity', characters: ['standard'], cards: ['standard', 'extra'],
        extension_十周年UI_newDecadeStyle: 'othersOff', extension_十周年UI_cardMovementDiagnostics: false,
        extension_十周年UI_cardGhostEffect: false, game_speed: 'vfast', duration: 300, hp_style: 'round' });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const report = { cases: [], errors: [] };
    try {
        const page = await browser.newPage({ viewport: { width: 1638, height: 919 } });
        page.on('pageerror', error => report.errors.push(error.message));
        page.on('dialog', dialog => dialog.accept());
        await dependencies(page);
        for (const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js', 'stackframe@1.3.4/node_modules/stackframe/stackframe.js', 'error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js', 'stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']) {
            if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, '../../../node_modules/.pnpm', file), 'utf8'))) await page.unroute('**/node_modules/.pnpm/' + file);
        }
        await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
        await page.locator('#arena>.player').nth(1).waitFor({ state: 'attached', timeout: 45000 });
        await page.evaluate(async () => {
            const { game, ui, lib, _status } = await import('/noname.js');
            const probe = window.aiDrawProbe = { cases: [], done: false };
            let active, sequence = 0;
            const ids = new WeakMap(), id = node => { if (!ids.has(node)) ids.set(node, ++sequence); return ids.get(node); };
            const animate = Element.prototype.animate;
            Element.prototype.animate = function (...args) {
                const result = animate.apply(this, args);
                if (active && this.matches('.card.thrown')) {
                    const entry = { id: id(this), createdAt: performance.now() - active.started, duration: args[1]?.duration, from: args[0][0], to: args[0].at(-1), stack: new Error().stack };
                    active.animations.push(entry);
                    result.addEventListener('finish', () => { entry.finishedAt = performance.now() - row.started; });
                    const row = active;
                    if (row.kind === 'draw-series-stall' && !row.stalled) {
                        row.stalled = true;
                        // 模拟实际扩展/技能同步结算占用主线程；阻塞发生在首帧起播前。
                        requestAnimationFrame(() => { const until = performance.now() + 650; while (performance.now() < until) {} });
                    }
                }
                return result;
            };
            const sample = () => {
                if (active) {
                    const time = performance.now() - active.started;
                    const cards = [...ui.arena.querySelectorAll(':scope>.drawingcard,:scope>.gainingcard')];
                    active.frames.push({ time, cards: cards.map(card => {
                        const style = getComputedStyle(card), matrix = new DOMMatrix(style.transform);
                        return { id: id(card), x: matrix.e, y: matrix.f, opacity: style.opacity, fixed: card.fixed,
                            target: card.style.transform, effects: card.getAnimations().map(animation => ({ id: animation.id, time: animation.currentTime, type: animation.constructor.name })) };
                    }) });
                }
                if (!probe.done) requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
            lib.skill._ai_draw_motion_probe = { trigger: { global: 'phaseUseBegin' }, forced: true, silent: true, charlotte: true, firstDo: true, priority: Infinity,
                filter: () => !probe.started, async content() {
                    probe.started = true;
                    for (const player of game.players) { player.init('caocao'); player.removeSkills(player.getSkills()); }
                    const actor = game.players.find(player => player !== game.me);
                    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
                    for (const beautify of [false, true]) {
                        if (beautify) { const { installCardBeautify } = await import('/extension/雷的一将/utils/cardBeautify.js'); await installCardBeautify(); }
                        for (const kind of ['draw', 'draw-crowded', 'draw-series', 'draw-series-stall', 'gain', 'give']) {
                            for (const card of [...ui.thrown]) card.remove(); ui.thrown.length = 0;
                            if (kind.includes('crowded')) { actor.$throw(game.createCard('guohe', 'spade', 5), 0, false); await wait(400); }
                            active = { kind, beautify, started: performance.now(), animations: [], frames: [], draws: [] }; probe.cases.push(active);
                            if (kind.includes('crowded')) setTimeout(() => { for (const card of [...ui.thrown]) card.remove(); decadeUI.layoutDiscard(); }, 100);
                            if (kind.startsWith('draw-series')) {
                                for (let index = 0; index < 3; index++) {
                                    const entry = { start: performance.now() - active.started };
                                    active.draws.push(entry);
                                    await actor.draw(1);
                                    entry.end = performance.now() - active.started;
                                }
                            }
                            else if (kind.startsWith('draw')) await actor.draw(2);
                            else {
                                const cards = [game.createCard('sha', 'spade', 5), game.createCard('shan', 'heart', 7)];
                                if (kind === 'gain') { actor.$throw(cards, 0, false); await wait(100); await actor.gain(cards, 'gain2'); }
                                else { game.me.directgain(cards); await wait(100); await game.me.give(cards, actor); }
                            }
                            await wait(1100); active.elapsed = performance.now() - active.started; active = null;
                        }
                    }
                    probe.done = true; game.pause();
                }
            };
            game.addGlobalSkill('_ai_draw_motion_probe');
            if (!_status.auto) ui.click.auto('forced'); game.resume2(); game.resume();
        });
        await page.waitForFunction(() => aiDrawProbe.done, null, { timeout: 90000 });
        report.cases = await page.evaluate(() => aiDrawProbe.cases);
        report.cleanup = await page.evaluate(async () => {
            const { game, ui, lib, _status } = await import('/noname.js');
            const { queueXinshaCardsToSeat } = await import('/extension/十周年UI/src/ui/card-transfer-motion-xinsha.js');
            const rows = [], actor = game.players.find(player => player !== game.me), style = lib.config.extension_十周年UI_newDecadeStyle;
            const event = _status.event, over = _status.over;
            for (const kind of ['remove-before-frame', 'remove-during', 'style-change', 'cancel-animation', 'game-over', 'hidden']) {
                const card = ui.create.card().init(['spade', 7, 'sha']); card.classList.add('thrown', 'drawingcard'); card.fixed = true;
                decadeUI.layoutDrawCards([card], actor, true); ui.arena.append(card);
                const start = performance.now(), completion = queueXinshaCardsToSeat([card], actor, decadeUI);
                const hidden = Object.getOwnPropertyDescriptor(document, 'hidden');
                try {
                    if (kind === 'remove-before-frame') card.remove();
                    else {
                        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                        if (kind === 'remove-during') card.remove();
                        if (kind === 'style-change') lib.config.extension_十周年UI_newDecadeStyle = 'onlineUI';
                        if (kind === 'cancel-animation') card.getAnimations().find(animation => animation.id === 'xinsha-seat-card-motion').cancel();
                        if (kind === 'game-over') _status.over = true;
                        if (kind === 'hidden') { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); }
                    }
                    let timer;
                    try { await Promise.race([completion, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Flight wait did not release: ' + kind)), 1000); })]); }
                    finally { clearTimeout(timer); }
                    rows.push({ kind, elapsed: performance.now() - start, connected: card.isConnected, sameEvent: event === _status.event });
                } finally {
                    lib.config.extension_十周年UI_newDecadeStyle = style; _status.over = over; card.remove();
                    if (hidden) Object.defineProperty(document, 'hidden', hidden); else delete document.hidden;
                }
            }
            return rows;
        });
        console.log(JSON.stringify(report.cases.filter(row => row.kind.startsWith('draw-series')).map(row => ({ kind: row.kind, beautify: row.beautify, draws: row.draws,
            flights: row.animations.map(animation => ({ created: animation.createdAt, finished: animation.finishedAt })) }))));
        assert.deepEqual(report.errors, []);
        if (!baseline) for (const row of report.cases.filter(row => row.kind.startsWith('draw'))) {
            const counts = new Map(); for (const animation of row.animations) counts.set(animation.id, (counts.get(animation.id) || 0) + 1);
            assert.equal(counts.size, row.kind.startsWith('draw-series') ? 3 : 2, 'one clone per gained card');
            assert.ok([...counts.values()].every(count => count === 1), 'draw clones must have one flight each');
            assert.ok(row.frames.every(frame => frame.cards.every(card => card.effects.filter(effect => effect.id === 'xinsha-discard-motion').length === 0)), 'draw flight must not enter discard layout');
            if (row.kind.startsWith('draw-series')) {
                for (let index = 0; index < 2; index++) assert.ok(row.draws[index + 1].start >= row.animations[index].finishedAt, 'next gain must wait for previous flight, including delayed first paint');
                const maxFlights = Math.max(...row.frames.map(frame => frame.cards.filter(card => card.effects.some(effect => effect.id === 'xinsha-seat-card-motion' && effect.time < 1300 / 3)).length));
                assert.equal(maxFlights, 1, 'sequential skill draws must not overlap flight batches');
            }
        }
        assert.ok(report.cleanup.every(row => !row.connected && row.sameEvent), 'cancellation releases visual clones and preserves game event');
        console.log(`AI_DRAW_MOTION_OK: ${report.cases.length} native draw/gain/give cases; ${report.cleanup.length} cleanup cases; errors=${report.errors.length}`);
    } finally {
        fs.writeFileSync(path.join(__dirname, baseline ? 'ai-draw-motion-before.json' : 'ai-draw-motion-results.json'), JSON.stringify(report, null, 2));
        await browser.close(); server.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
