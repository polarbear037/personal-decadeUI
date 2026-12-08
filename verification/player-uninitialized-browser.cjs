// 使用真实样式加载入口和角色函数；本体接口以最小桩隔离，不替代完整实局。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { server, chromium } = require('./online-player-tips-browser.cjs');
const base = '/extension/十周年UI/';
function source(file, binding) {
  return `(function(){${fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/^import .*;\r?\n/gm, '').replace(/^export .*;\r?\n/gm, '')}\n${binding}})();`;
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const failures = [];
  try {
    for (const style of ['on', 'off', 'othersOff', 'onlineUI', 'babysha', 'codename']) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      try {
        await page.route('**/__player-uninitialized__', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"noname":"/noname-stub.js"}}</script><body><div id="window"><div id="arena" class="decadeUI" data-mode="identity"></div></div></body>' }));
        await page.route('**/noname-stub.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export const {lib,ui,get,game,ai,_status}=window;' }));
        await page.route('**/src/utils/version.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export function checkVersionCompatibility(){}' }));
        await page.route('**/src/ui/prefixMark.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export const prefixMarkModule={setupShowCharacterHook(){}};' }));
        await page.route('**/src/libs/spine.js?*', route => route.fulfill({ contentType: 'text/javascript', body: '/* 不启动 Spine */' }));
        await page.goto(`http://127.0.0.1:${server.address().port}/__player-uninitialized__`);
        await page.addStyleTag({ url: '/layout/default/layout.css' });
        await page.addStyleTag({ url: '/layout/long2/layout.css' });
        await page.evaluate(({ style, base }) => {
          HTMLElement.prototype.hide = function () { this.style.display = 'none'; return this; };
          const div = (selector = '', parent, click) => {
            if (selector instanceof HTMLElement) { parent = selector; selector = ''; }
            const node = document.createElement('div');
            if (selector) node.className = selector.replace(/^\./, '').replaceAll('.', ' ');
            parent?.appendChild(node);
            if (click) node.addEventListener('click', click);
            return node;
          };
          window.lib = { assetURL: '/', config: { mode: 'identity', extension_十周年UI_newDecadeStyle: style }, element: { Player: { prototype: HTMLElement.prototype } }, character: { liubei: {}, guanyu: {}, caocao: {}, zhangliao: {} }, extensionPack: { 十周年UI: { version: 'probe' } } };
          window.ui = { css: { layout: { href: 'layout/long2/layout.css' } }, arena: document.getElementById('arena'), create: { div }, click: {} };
          window.get = { mode: () => lib.config.mode, is: {}, cnNumber: number => '零一二三四五六七八九十'[number] || String(number) };
          window.game = { players: [], dead: [], broadcastAll: (callback, ...args) => callback(...args) };
          window.ai = {};
          window._status = {};
          window.decadeUIPath = base;
          window.decadeUI = { get: { extend(target, additions) { Object.assign(target, additions); } }, config: { dynamicSkin: false }, isMobile: () => false };
          window.installDynamicOutcrop = window.restoreEquipPresentation = window.clearOnlineJudgeLayout = window.clearXinshaJudgeLayout = window.closeOnlineHandCards = () => {};
          window.getBasePlayerMethods = () => ({ $uninit() { this.classList.remove('unseen', 'unseen2', 'fullskin2'); }, setSeatNum: engineSeatMethods.setSeatNum });
          window.baseMethods = { lib: { element: { player: { $init(character, character2) { this.name = character; this.classList.toggle('fullskin2', !!character2); } } } } };
        }, { style, base });
        await page.evaluate(async base => { await (await import(base + 'src/core/decadeModule.js')).initDecadeModule(); }, base);
        await page.addScriptTag({ content: source('src/utils/element.js', 'window.element=n;') });
        const enginePlayerSource = fs.readFileSync(path.join(__dirname, '../../../noname/library/element/player.js'), 'utf8');
        await page.addScriptTag({ content: 'window.engineSeatMethods=(class {' + enginePlayerSource.slice(enginePlayerSource.indexOf('  setSeatNum(num) {'), enginePlayerSource.indexOf('  hasSex(sex) {')) + '}).prototype;HTMLElement.prototype.getSeatNum=engineSeatMethods.getSeatNum;' });
        await page.addScriptTag({ content: source('src/ui/player-element.js', 'window.createPlayerElement=i;window.syncBabySeat=syncBabySeat;') });
        await page.addScriptTag({ content: source('src/ui/player-init.js', 'window.playerInit=i(baseMethods);') });
        await page.addScriptTag({ content: source('src/overrides/player/state.js', 'window.playerUninit=o;window.playerSetSeatNum=a;') });
        await page.waitForLoadState('networkidle');
        const result = await page.evaluate(async () => {
          const problems = [];
          let checks = 0;
          function check(player, empty, label) {
            checks++;
            if (player.classList.contains('decade-uninitialized') !== empty) problems.push(`${label}: wrong state`);
            if (empty) {
              const visible = [...player.children].filter(node => getComputedStyle(node).display !== 'none' && !(lib.config.extension_十周年UI_newDecadeStyle === 'babysha' && node === player.node.seat));
              if (visible.length) problems.push(`${label}: visible ${visible.map(node => node.className).join(',')}`);
              const css = getComputedStyle(player);
              if (css.display === 'none' || css.visibility === 'hidden' || css.backgroundImage === 'none') problems.push(`${label}: missing base`);
              if (lib.config.extension_十周年UI_newDecadeStyle === 'off' && !css.backgroundImage.includes(ui.arena.dataset.mode === 'guozhan' ? 'bj2.png' : 'bj1.png')) problems.push(`${label}: missing shousha base image`);
            } else if (getComputedStyle(player.node.hpWrap).display === 'none' || getComputedStyle(player.node.identity).display === 'none') {
              problems.push(`${label}: initialized UI still hidden`);
            }
          }
          for (const mode of ['identity', 'guozhan']) {
            lib.config.mode = mode;
            ui.arena.dataset.mode = mode;
            _status.mode = null;
            for (const position of ['0', '1']) {
              for (const double of [false, true]) {
                const player = createPlayerElement(ui.arena, true);
                player.stopDynamic = player.decadeUI_updateShowCards = player.checkAndAddExperienceSuffix = () => {};
                player.init = playerInit;
                player.uninit = playerUninit;
                player.dataset.position = position;
                if (position === '0') game.me = player;
                const label = `${mode}/${position}/${double ? 'double' : 'single'}`;
                check(player, true, `${label}/created`);
                player.init('liubei', double ? 'guanyu' : undefined);
                check(player, false, `${label}/init`);
                player.classList.add('unseen');
                if (double) player.classList.add('unseen2');
                check(player, false, `${label}/hidden-general`);
                player.uninit();
                check(player, true, `${label}/uninit`);
                const extra = document.createElement('div');
                extra.className = 'extra-extension-node';
                player.appendChild(extra);
                check(player, true, `${label}/late-node`);
                player.init('caocao', double ? 'zhangliao' : undefined);
                check(player, false, `${label}/reinit`);
                player.uninit();
                player.remove();
              }
            }
          }
          return { checks, problems };
        });
        assert.deepEqual(result.problems, [], `${style}: placeholder regression`);
        if (style === 'babysha') {
          const engineCreateSource = fs.readFileSync(path.join(__dirname, '../../../noname/ui/create/index.js'), 'utf8');
          await page.addScriptTag({ content: 'ui.create.players=({' + engineCreateSource.slice(engineCreateSource.indexOf('  players(numberOfPlayers) {'), engineCreateSource.indexOf('  me(hasme) {')) + '}).players;' });
          const seats = await page.evaluate(async () => {
            ui.create.player = () => createPlayerElement(undefined, true);
            HTMLElement.prototype.addTempClass = function () { return this; };
            ui.arena.setNumber = number => { ui.arena.dataset.number = number; };
            delete game.me;
            const players = ui.create.players(6);
            await Promise.resolve();
            const initial = players.map(player => ({ text: player.node.seat.textContent, visible: getComputedStyle(player.node.seat).display !== 'none', count: player.querySelectorAll(':scope>.seat').length, initialized: !player.classList.contains('decade-uninitialized') }));
            const untouched = players.every(player => player.seatNum === undefined && player.seat === undefined) && !_status.seatNumSettled && !_status.gameStarted;
            players[0].dataset.position = '4';
            await Promise.resolve();
            const moved = players[0].node.seat.textContent;
            playerSetSeatNum.call(players[0], 2);
            players[0].dataset.position = '0';
            await Promise.resolve();
            const settled = players[0].node.seat.textContent;
            players[0].stopDynamic = players[0].decadeUI_updateShowCards = () => {};
            playerInit.call(players[0], 'liubei');
            const afterInit = { text: players[0].node.seat.textContent, count: players[0].querySelectorAll(':scope>.seat').length };
            players[1].seatNum = 4;
            players[1].stopDynamic = players[1].decadeUI_updateShowCards = () => {};
            playerInit.call(players[1], 'liubei');
            const directSeat = players[1].node.seat.textContent;
            players.forEach(player => player.remove());
            return { initial, untouched, moved, settled, afterInit, directSeat };
          });
          assert.deepEqual(seats.initial, Array.from('一二三四五六', text => ({ text, visible: true, count: 1, initialized: false })));
          assert.equal(seats.untouched, true);
          assert.equal(seats.moved, '五');
          assert.equal(seats.settled, '二');
          assert.deepEqual(seats.afterInit, { text: '二', count: 1 });
          assert.equal(seats.directSeat, '四');
          console.log('babysha: PASS (native create.players before gameStart; reorder; native setSeatNum; init; direct seatNum; no rule-seat writes)');
        }
        assert.deepEqual(errors, [], `${style}: page errors`);
        console.log(`${style}: PASS (${result.checks} lifecycle/visibility checks)`);
      } catch (error) {
        failures.push(`${style}: ${error.stack}`);
        console.error(failures.at(-1));
      } finally {
        await page.close();
      }
    }
    assert.equal(failures.length, 0, `${failures.length} styles failed`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
