const { bootstrap, server, chromium, assert, script, read } = require('../../雷的ol/verification/card-beautify-browser.cjs');

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const settings of [{ zoom: 1, dpr: 1 }, { zoom: 1.3, dpr: 1 }, { zoom: .65, dpr: 3, touch: true }, { zoom: 1, dpr: 2, transform: .8 }, { zoom: 1.3, dpr: 3, touch: true, legacy: true }]) {
            const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: settings.dpr, hasTouch: !!settings.touch });
            const page = await context.newPage(), errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
            page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
            await bootstrap(page, origin, true);
            await page.evaluate(settings => {
                document.body.style.zoom = settings.zoom;
                const nativeRect = Element.prototype.getBoundingClientRect;
                window.rulerActualRect = node => { const r = nativeRect.call(node); return { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, left: r.left }; };
                if (settings.legacy) Element.prototype.getBoundingClientRect = function() {
                    const r = nativeRect.call(this), z = settings.zoom;
                    return { x: r.x / z, y: r.y / z, left: r.left / z, right: r.right / z, top: r.top / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z };
                };
                document.head.insertAdjacentHTML('beforeend', '<style>#arena{width:1000px;height:620px;background:#a6926d}#ruler-scene{position:absolute;left:40px;bottom:80px;width:920px;height:180px}.hand-cards{position:relative;height:180px;width:920px}.handcards{position:relative;height:180px}.handcards>.card{position:absolute;left:0;top:0;width:108px;height:150px;margin:0;transition:none!important}.handcards:not(:first-child){display:none}</style>');
                if (settings.transform) { ui.arena.style.transform = `scale(${settings.transform})`; ui.arena.style.transformOrigin = '0 0'; }
                window.LAYOUT = { CARD_SELECT_OFFSET_DESKTOP: 20, CARD_SELECT_OFFSET_MOBILE: 20 };
                ui.me = ui.create.div('#ruler-scene', ui.arena);
                ui.me.id = 'ruler-scene';
                Array.prototype.remove = function(value) { const index = this.indexOf(value); if (index >= 0) this.splice(index, 1); return this; };
                ui.handcards1Container = ui.create.div('.hand-cards', ui.me);
                ui.handcards1 = ui.create.div('.handcards', ui.handcards1Container);
                const second = ui.create.div('.handcards', ui.handcards1Container);
                game.me = { node: { handcards1: ui.handcards1, handcards2: second }, isOut: () => false,
                    getCards(position = 'h') { return [...this.node.handcards1.children, ...this.node.handcards2.children].filter(node => node.classList.contains('card') && (position.includes('s') || !node.classList.contains('glows'))); } };
                game.players = [game.me];
                lib.config.spread_card = true; lib.config.touchscreen = !!settings.touch;
                lib.config.auto_confirm = false;
                lib.hooks = { checkEnd: [], uncheckEnd: [], checkCard: [] };
                lib.filter = { cardAiIncluded: () => true, cardRespondable: () => true };
                ui.selected = { cards: [], targets: [], buttons: [] };
                get.select = select => { const result = typeof select === 'function' ? select() : select; return Array.isArray(result) ? result : [result ?? 1, result ?? 1]; };
                get.info = value => typeof value === 'string' ? lib.skill[value] : lib.card[value?.name] || {};
                get.nature = card => card.nature || '';
                lib.translate.fire = '火';
                game.callHook = (name, args) => { for (const hook of lib.hooks[name] || []) hook(...args); };
                window.decadeUI = { boundsCaches: { hand: { width: 920, cardWidth: 108, cardHeight: 150, cardScale: 1, x: 40, check() {} } }, config: { newDecadeStyle: 'onlineUI' },
                    isMobile: () => !!settings.touch, queueNextFrameTick: (fn, scope) => queueMicrotask(() => fn.call(scope)) };
                window.chooseCards = (max = 1) => {
                    ui.selected.cards.length = ui.selected.targets.length = 0;
                    for (const card of game.me.getCards()) card.classList.remove('selected');
                    _status.clicked = false; _status.auto = false; _status.video = false;
                    _status.event = { name: 'chooseToUse', player: game.me, position: 'h', selectCard: [1, max], isMine: () => true,
                        filterCard: card => card.dataset.banned !== 'true', custom: { replace: {}, add: {} } };
                    game.check();
                };
                window.createCards = count => {
                    ui.handcards1.replaceChildren();
                    ui.selected.cards.length = 0;
                    const names = ['sha','shan','tao','wuzhong','guohe'];
                    for (let i = 0; i < count; i++) {
                        const card = ui.create.card().init([i % 2 ? 'heart' : 'spade', i % 13 + 1, names[i % names.length]]);
                        card.cardid = 'ruler-' + i; ui.handcards1.append(card);
                    }
                    ui.updatehl(); game.check();
                };
                game.uncheck = (...args) => {
                    for (const card of game.me.getCards()) card.classList.remove('selected', 'selectable');
                    ui.selected.cards.length = ui.selected.targets.length = 0;
                    game.callHook('uncheckEnd', [_status.event, args]);
                };
                game.check = () => { if (!_status.event?.player) return; window.checkCount = (window.checkCount || 0) + 1; game.Check?.card(_status.event, false); game.callHook('checkEnd', [_status.event, {}]); };
            }, settings);
            await page.addScriptTag({ content: script('extension/十周年UI/src/overrides/card/overrides.js', 'lib.element.card.updateTransform=p;') });
            await page.addScriptTag({ content: script('extension/十周年UI/src/core/layout.js', 'decadeUI.layout=e();decadeUI.layoutHand=()=>decadeUI.layout.updateHand();') });
            await page.addScriptTag({ content: script('extension/十周年UI/src/overrides/ui/update.js', 'ui.updatehl=i;') });
            const uiSource = read('noname/ui/index.js');
            await page.addScriptTag({ content: 'ui.getSpreadOffset=({' + uiSource.slice(uiSource.indexOf('  getSpreadOffset(cards, options = {}) {'), uiSource.indexOf('  refresh(node) {')) + '}).getSpreadOffset;' });
            await page.addScriptTag({ content: script('noname/game/check.js', 'game.Check=new Check();') });
            await page.addScriptTag({ content: script('extension/十周年UI/src/ui/handcard-selection.js', 'window.isHandCardAvailable=isHandCardAvailable;') });
            await page.addScriptTag({ content: script('extension/十周年UI/src/overrides/ui/click.js', 'ui.click.card=t;') });
            await page.addScriptTag({ content: script('extension/雷的ol/utils/cardBeautify.js', 'window.cardController=installCardBeautify({cardBeautify:"cardBack_5"});') });
            for (const file of ['card-online','online-hand-cards']) await page.addStyleTag({url:origin+'/extension/十周年UI/src/styles/'+file+'.css'});
            for (const [file, fn] of [['handCardRuler-online','installHandCardRuler'], ['cardAlternateName-online','updateOnlineCardNames'], ['cardAlternateName','initCardAlternateNameVisible']]) {
                await page.addScriptTag({content:script('extension/十周年UI/src/ui/'+file+'.js','window.'+fn+'='+fn+';')});
            }
            await page.evaluate(async () => {
                document.body.dataset.style='onlineUI';
    get.nature=value=>Array.isArray(value)?value.join('|'):value.nature;
                lib.config.extension_十周年UI_cardAlternateName=true;
                initCardAlternateNameVisible();
                window.controller={refresh:decadeUI.cardAlternateName.updateVisibility,setEnabled(value){lib.config.extension_十周年UI_cardAlternateName=value;this.refresh();},dispose(){this.setEnabled(false);}};
                createCards(30); chooseCards();
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            });
            const entry = await page.evaluate(async()=>{
                const bounds=decadeUI.boundsCaches.hand;
                bounds.cardWidth=100; bounds.width=421;
                createCards(9);
                // 飞行起点全部重合，落位步进 40.125，仍大于牌宽的 40%。
                for (const card of ui.handcards1.children) card.style.transform='translateX(0)';
                const samples=[];
                for(let frame=0;frame<8;frame++){
                    await new Promise(requestAnimationFrame);
                    samples.push(ui.handcards1.querySelectorAll('.dui-online-card-name').length);
                }
                bounds.width=420;controller.refresh();
                const boundary=ui.handcards1.querySelectorAll('.dui-online-card-name').length;
                const last=!!ui.handcards1.lastChild.querySelector('.dui-online-card-name');
                const oldHooks=lib.hooks.checkEnd.length;
                controller.setEnabled(false);const offHooks=lib.hooks.checkEnd.length;
                controller.setEnabled(true);
                const restored=lib.hooks.checkEnd.length;
                bounds.width=920;bounds.cardWidth=108;createCards(30);chooseCards();
                return {samples,boundary,last,oldHooks,offHooks,restored};
            });
            assert.deepEqual(entry.samples,Array(8).fill(0));
            assert.equal(entry.boundary,8);assert.equal(entry.last,false);
            assert.equal(entry.oldHooks,entry.offHooks+1);assert.equal(entry.restored,entry.oldHooks);
            const idle = await page.evaluate(() => ({ names: document.querySelectorAll('.dui-online-card-name').length, ruler: document.querySelector('.dui-online-hand-ruler:not([hidden])') !== null }));
            assert.ok(idle.names >= 25, 'crowded names without selecting'); assert.equal(idle.ruler, false);
            const select = index => page.evaluate(index => { const card = game.me.getCards()[index]; _status.clicked = false; ui.click.card.call(card); _status.clicked = false; }, index);
            const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await select(24);
            await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            await settle();
            // 山河图clearArena移除标尺后仍保留模块；连续换场选牌须重新挂回当前arena。
            await page.evaluate(() => { window.originalRuler=document.querySelector('.dui-online-hand-ruler'); });
            for(let battle=0;battle<4;battle++){
                await page.evaluate(() => {
                    document.querySelector('.dui-online-hand-ruler').remove();
                    createCards(30);chooseCards();
                });
                await select(24);await settle();
                const recovered=await page.evaluate(() => {
                    const panel=document.querySelector('.dui-online-hand-ruler');
                    return {visible:!!panel&&!panel.hidden&&panel.getClientRects().length>0,reused:panel===originalRuler,
                        count:document.querySelectorAll('.dui-online-hand-ruler').length,hooks:lib.hooks.checkEnd.length};
                });
                assert.deepEqual(recovered,{visible:true,reused:true,count:1,hooks:1},`battle ${battle+2}: ruler must return after arena cleanup`);
            }
            const dimensions = await page.evaluate(() => {
                const card = game.me.getCards()[0], label = card.querySelector('.dui-online-card-name'), thumb = document.querySelector('.dui-online-hand-ruler-thumb');
                const cr = rulerActualRect(card), lr = rulerActualRect(label), tr = rulerActualRect(thumb);
                return { unit: cr.height / 174, thumbWidth: tr.width, thumbHeight: tr.height, labelTop: lr.top - cr.top, fontSize: getComputedStyle(label).fontSize, cardHeight: card.offsetHeight, cardZoom: getComputedStyle(card).zoom,
                    text: label.textContent, black: getComputedStyle(label).color, selectedLabel: !!ui.selected.cards[0].querySelector('.dui-online-card-name') };
            });
            assert.ok(Math.abs(dimensions.thumbWidth - 70 * dimensions.unit) < 1);
            assert.ok(Math.abs(dimensions.thumbHeight - 36 * dimensions.unit) < 1);
            assert.ok(Math.abs(dimensions.labelTop - 52.5 * dimensions.unit) < 1);
            assert.equal(dimensions.black, 'rgb(0, 0, 0)'); assert.equal(dimensions.selectedLabel, false);
            assert.ok(Math.abs(parseFloat(dimensions.fontSize) - 24 * 108 / 126) < .02, 'official crowded font size');
            const bounds = selector => page.$eval(selector, node => rulerActualRect(node));
            const center = rect => rect.x + rect.width / 2;
            const assertCentered = async (cardIndex, message) => {
                const offset = await page.evaluate(index => {
                    const card = rulerActualRect(game.me.getCards()[index]);
                    const thumb = rulerActualRect(document.querySelector('.dui-online-hand-ruler-thumb'));
                    return thumb.x + thumb.width / 2 - (card.x + card.width / 2);
                }, cardIndex);
                assert.ok(Math.abs(offset) < 1, `${message}: offset ${offset} CSS px`);
            };
            await assertCentered(24, 'clicking a middle card centers the thumb');
            const thumb = await bounds('.dui-online-hand-ruler-thumb');
            const track = await bounds('.dui-online-hand-ruler-track');
            const previous = await page.evaluate(() => ({ selected: ui.selected.cards.map(card => card.cardid), checks: checkCount }));
            const cdp = settings.touch ? await context.newCDPSession(page) : null;
            if (cdp) {
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: thumb.x + thumb.width / 2, y: thumb.y + thumb.height / 2 }] });
                for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: center(thumb) + (track.x + track.width + 10 * dimensions.unit - center(thumb)) * i / 6, y: thumb.y + thumb.height / 2 }] });
            } else {
                await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2); await page.mouse.down();
                await page.mouse.move(track.x + track.width + 10 * dimensions.unit, thumb.y + thumb.height / 2, { steps: 6 });
            }
            const preview = await page.evaluate(() => ({ selected: ui.selected.cards.map(card => card.cardid), checks: checkCount, dragging: !!document.querySelector('.dui-online-ruler-dragging') }));
            assert.deepEqual(preview.selected, previous.selected, 'drag must not change selection'); assert.equal(preview.checks, previous.checks); assert.ok(preview.dragging);
            await settle();
            await assertCentered(29, 'previewing the last card centers the thumb before release');
            if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
            const released = await page.evaluate(() => ({ selected: ui.selected.cards.map(card => card.cardid), clicked: _status.clicked, hover: ui._handcardHover?.cardid, dragging: !!document.querySelector('.dui-online-ruler-dragging') }));
            assert.equal(released.selected.length, 1); assert.notDeepEqual(released.selected, previous.selected, 'release selects destination'); assert.equal(released.clicked, false); assert.equal(released.dragging, false);
            assert.deepEqual(released.selected, ['ruler-29'], 'right endpoint must select the last card');
            await settle();
            const atRight = await bounds('.dui-online-hand-ruler-thumb');
            await assertCentered(29, 'release on the last card centers the thumb');
            const rightRail = await bounds('.dui-online-hand-ruler-track');
            assert.ok(Math.abs(center(atRight) - (rightRail.x + rightRail.width)) < 1, 'last card meets the right endpoint');
            if (cdp) {
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: atRight.x + atRight.width / 2, y: atRight.y + atRight.height / 2 }] });
                for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: center(atRight) + (rightRail.x - 10 * dimensions.unit - center(atRight)) * i / 6, y: atRight.y + atRight.height / 2 }] });
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            } else {
                await page.mouse.move(atRight.x + atRight.width / 2, atRight.y + atRight.height / 2); await page.mouse.down();
                await page.mouse.move(rightRail.x - 10 * dimensions.unit, atRight.y + atRight.height / 2, { steps: 6 }); await page.mouse.up();
            }
            assert.deepEqual(await page.evaluate(() => ui.selected.cards.map(card => card.cardid)), ['ruler-0'], 'left endpoint must select the first card');
            await settle();
            const atLeft = await bounds('.dui-online-hand-ruler-thumb');
            await assertCentered(0, 'release on the first card centers the thumb');
            const leftRail = await bounds('.dui-online-hand-ruler-track');
            assert.ok(Math.abs(center(atLeft) - leftRail.x) < 1, 'first card meets the left endpoint');
            await page.evaluate(() => {
                window.rulerVisited = new Set(ui.selected.cards.map(card => card.cardid));
                window.rulerMeasured = new Set();
                window.rulerMaxOffset = 0;
                window.recordRulerVisit = () => {
                    const card = ui._handcardHover;
                    if (!card?.cardid) return;
                    rulerVisited.add(card.cardid);
                    requestAnimationFrame(() => {
                        if (!document.querySelector('.dui-online-ruler-dragging') || ui._handcardHover !== card) return;
                        const cardRect = rulerActualRect(card);
                        const thumbRect = rulerActualRect(document.querySelector('.dui-online-hand-ruler-thumb'));
                        rulerMeasured.add(card.cardid);
                        rulerMaxOffset = Math.max(rulerMaxOffset, Math.abs(thumbRect.x + thumbRect.width / 2 - (cardRect.x + cardRect.width / 2)));
                    });
                };
                document.addEventListener('pointermove', recordRulerVisit, true);
            });
            await page.mouse.move(atLeft.x + atLeft.width / 2, atLeft.y + atLeft.height / 2); await page.mouse.down();
            await page.mouse.move(leftRail.x + leftRail.width + 10 * dimensions.unit, atLeft.y + atLeft.height / 2, { steps: 160 });
            await page.mouse.up();
            const visited = await page.evaluate(() => { document.removeEventListener('pointermove', recordRulerVisit, true); return [...rulerVisited].sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1])); });
            assert.deepEqual(visited, Array.from({ length: 30 }, (_, index) => `ruler-${index}`), 'continuous drag must reach every card, including the penultimate and last');
            const alignment = await page.evaluate(() => ({ count: rulerMeasured.size, maxOffset: rulerMaxOffset }));
            assert.equal(alignment.count, 29, 'measure every new preview during the sweep');
            assert.ok(alignment.maxOffset < 1, `drag preview must stay centered: max offset ${alignment.maxOffset} CSS px`);
            await page.waitForTimeout(2600);
            assert.equal(await page.locator('.dui-online-hand-ruler:not([hidden])').count(), 0, '2500ms fade');
            await page.evaluate(() => { controller.setEnabled(false); });
            assert.equal(await page.locator('.dui-online-card-name,.dui-online-hand-ruler').count(), 0);
            await page.evaluate(() => { controller.setEnabled(true); });
            await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            await page.evaluate(() => { _status.event = { name: 'phase' }; });
            await page.waitForTimeout(60);
            assert.equal(await page.locator('.dui-online-hand-ruler:not([hidden])').count(), 0, 'event change cleanup');
            await page.evaluate(() => { createCards(3); chooseCards(); controller.refresh(); });
            await settle();
            assert.equal(await page.locator('.dui-online-card-name,.dui-online-hand-ruler:not([hidden])').count(), 0, 'sparse hand cleanup');
            async function startMousePreview() {
                await settle();
                const button = await bounds('.dui-online-hand-ruler-thumb');
                const rail = await bounds('.dui-online-hand-ruler-track');
                await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2); await page.mouse.down();
                await page.mouse.move(rail.x + rail.width, button.y + button.height / 2, { steps: 5 });
            }
            await page.evaluate(() => { createCards(30); chooseCards(); });
            await select(8); await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            await page.evaluate(() => { for (const card of game.me.getCards().slice(15)) card.dataset.banned = 'true'; game.check(); });
            await startMousePreview(); await page.mouse.up();
            assert.deepEqual(await page.evaluate(() => ui.selected.cards.map(card => card.cardid)), ['ruler-8'], 'illegal destination must not change selection');
            await page.evaluate(() => { for (const card of game.me.getCards()) delete card.dataset.banned; chooseCards(2); });
            await select(8); await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            await startMousePreview(); await page.mouse.up();
            assert.equal(await page.evaluate(() => ui.selected.cards.length), 2, 'multi-select release adds one card');
            assert.equal(await page.evaluate(() => ui.selected.cards[0].cardid), 'ruler-8', 'multi-select preserves original card');
            await startMousePreview(); await page.mouse.up();
            assert.equal(await page.evaluate(() => ui.selected.cards.length), 2, 'multi-select limit preserved');
            await page.evaluate(() => { chooseCards(); }); await select(8);
            await startMousePreview();
            await page.dispatchEvent('.dui-online-hand-ruler-thumb', 'pointercancel', { pointerId: 1, pointerType: 'mouse' });
            await page.mouse.up();
            assert.deepEqual(await page.evaluate(() => ui.selected.cards.map(card => card.cardid)), ['ruler-8'], 'pointercancel must not select preview');
            assert.equal(await page.locator('.dui-online-ruler-dragging').count(), 0, 'pointercancel restores hand');
            await startMousePreview();
            await page.evaluate(() => { _status.auto = true; });
            await page.waitForTimeout(60); await page.mouse.up();
            assert.equal(await page.locator('.dui-online-hand-ruler:not([hidden])').count(), 0, 'auto during drag cleanup');
            assert.deepEqual(await page.evaluate(() => ui.selected.cards.map(card => card.cardid)), ['ruler-8'], 'auto during drag does not select');
            await page.evaluate(() => { _status.auto = false; chooseCards(); }); await select(8);
            await page.evaluate(() => { _status.video = true; controller.refresh(); }); await page.waitForTimeout(60);
            assert.equal(await page.locator('.dui-online-card-name,.dui-online-hand-ruler:not([hidden])').count(), 0, 'replay isolation');
            await page.evaluate(() => { createCards(30); chooseCards(); });
            await select(12); await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            await page.evaluate(() => document.fonts.ready);
            // 和实际木牛 UI 布局共同安装；木牛原卡仍直属手牌，标尺只覆盖普通手牌。
            await page.addScriptTag({ content: script('card/extra.js', 'Object.assign(lib.card,extra.card);Object.assign(lib.skill,extra.skill);') });
            await page.addScriptTag({ content: script('extension/雷的ol/utils/muniuBeautify.js', 'window.installMuniuForRuler=installMuniuBeautify;') });
            await page.evaluate(() => {
                const stored = ui.create.card().init(['heart', 1, 'sha']); stored.classList.add('glows'); stored.hasGaintag = () => true;
                ui.handcards1.prepend(stored); window.rulerStored = stored;
                game.me.getVCards = () => [{ name: 'muniu', storages: [stored] }];
                window.muniuController = installMuniuForRuler(); ui.updatehl();
            });
            await page.waitForTimeout(100);
            await page.evaluate(() => { chooseCards(); }); await select(10);
            await page.waitForSelector('.dui-online-hand-ruler:not([hidden])');
            const wood = await page.evaluate(() => {
                const hand = ui.handcards1, area = rulerActualRect(ui.handcards1Container), panel = rulerActualRect(document.querySelector('.dui-online-hand-ruler'));
                const handZoom = rulerActualRect(hand).width / hand.offsetWidth;
                const unit = rulerActualRect(game.me.getCards()[0]).height / 174;
                return { actual: panel.left - area.left, expected: parseFloat(hand.style.getPropertyValue('--lei-ol-muniu-width')) * handZoom + 15 * unit,
                    hasLabel: !!rulerStored.querySelector('.dui-online-card-name'), parentPreserved: rulerStored.parentNode === hand };
            });
            assert.ok(Math.abs(wood.actual - wood.expected) < 1, 'ruler reserves wood storage area');
            assert.equal(wood.hasLabel, false); assert.ok(wood.parentPreserved);
            await startMousePreview(); await page.mouse.up();
            assert.deepEqual(await page.evaluate(() => ui.selected.cards.map(card => card.cardid)), ['ruler-29'], 'wood area must not prevent reaching the last ordinary card');
            await page.evaluate(() => { muniuController.dispose(); });
            await page.evaluate(() => { controller.dispose(); });
            assert.equal(await page.locator('.dui-online-card-name,.dui-online-hand-ruler').count(), 0, 'dispose cleanup');
            assert.deepEqual(errors, []);
            console.log(JSON.stringify({ status: 'HAND_CARD_RULER_OK', settings, dimensions, alignment, released, errors }));
            await context.close();
        }
    } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
