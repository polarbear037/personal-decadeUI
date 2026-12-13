const fs = require('node:fs');
const path = require('node:path');
const { server, chromium, assert, script, read } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const prefix = 'extension/十周年UI/';
function exported(file) {
  const names = [...read(prefix + file).matchAll(/^export\s*\{([^}]+)\}/gm)].flatMap(match => match[1].split(',').map(value => {
    const [local, name = local] = value.trim().split(/\s+as\s+/); return `${name}:${local}`;
  }));
  return script(prefix + file, `Object.assign(window,{${names.join(',')}});`);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const result = { fonts: [], bars: [], dialogs: [], defaultInputs: [], errors: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    await page.goto(origin + '/__card_verification__');
    await page.addStyleTag({ url: origin + '/layout/default/layout.css' });
    await page.addStyleTag({ url: origin + '/' + prefix + 'src/styles/extension.css' });
    await page.evaluate(origin => {
      document.body.innerHTML = '<div id="window"><div id="arena" class="decadeUI"></div></div>';
      const style = document.createElement('style');
      style.textContent = 'html,body{width:100%;height:100%;margin:0}#window,#arena{position:absolute;inset:0}.decade-config-input{position:relative}';
      document.head.append(style);
      window.ui = { window: document.getElementById('window'), arena: document.getElementById('arena'), create: {} };
      ui.create.div = (cls, parent) => { const node = document.createElement('div'); node.className = (cls || '').replace(/^\./, '').replaceAll('.', ' '); parent?.append(node); return node; };
      window.lib = { config: {}, onover: [], assetURL: origin + '/', extensionMenu: { extension_十周年UI: {} } };
      window.game = { saveConfig(key, value) { lib.config[key] = value; } };
      window.get = {}; window._status = {};
      window.SVG_NS = 'http://www.w3.org/2000/svg'; window.CLIP_PATHS = [];
      window.decadeUI = { statics: { handTips: [] }, element: { create: (cls, parent) => ui.create.div('.' + cls, parent) }, ResizeSensor: class {}, set: { activeElement() {} } };
      window.createCollapseTitle = window.createCollapseEnd = () => ({});
      window.getAllCardSkinPresets = () => [];
      HTMLDivElement.prototype.show = function () { this.classList.remove('hidden'); };
      HTMLDivElement.prototype.hide = function () { this.classList.add('hidden'); };
      window.timerCallbacks = new Map(); window.nextTimer = 0;
      window.realSetInterval = window.setInterval.bind(window);
      window.setInterval = callback => { const id = ++nextTimer; timerCallbacks.set(id, callback); return id; };
      window.clearInterval = id => timerCallbacks.delete(id);
    }, origin);
    for (const [file, expose] of [
      ['ui/constants.js', 'Object.assign(window,{STYLE_TO_SKIN,DEFAULT_SKIN});'],
      ['src/styles/style-route.js', 'window.getStyleFile=getStyleFile;'],
      ['src/ui/promptStyle.js', 'window.getOptimizedPromptStyle=getOptimizedPromptStyle;'],
      ['src/config/handlers/ui-size-handlers.js', 'Object.assign(window,{getUiSizeValue,initializeUiSizeSettings,onHandTipFontSizeBlur,onHandTipFontSizeUpdate,onJindutiaoWidthBlur,onJindutiaoWidthUpdate});'],
      ['src/core/environment.js', 'window.initializeEnvironment=o;'],
      ['src/ui/handTip.js', 'window.showHandTip=t;'],
      ['src/ui/progress-bar-online.js', 'window.createOnlineProgress=createOnlineProgress;'],
      ['src/ui/progress-bar.js', 'm();'],
      ['src/ui/dialog-ol-controls.js', 'Object.assign(window,{syncXinshaPromptLayout,clearXinshaPromptLayout});'],
    ]) await page.addScriptTag({ content: script(prefix + file, expose) });
    for (const file of ['src/config/handlers/card-handlers.js', 'src/config/handlers/component-handlers.js', 'src/config/definitions/card.js', 'src/config/definitions/component.js']) {
      await page.addScriptTag({ content: exported(file) });
    }
    await page.evaluate(() => {
      window.config = { ...cardConfigs, ...componentConfigs };
      window.setSize = (key, value, editable = false) => {
        const input = document.createElement(editable ? 'div' : 'input');
        if (editable) input.textContent = value; else input.value = value;
        config[key].onblur.call(input);
        return lib.config['extension_十周年UI_' + key];
      };
      initializeEnvironment(decadeUI);
    });
    await page.addScriptTag({ content: script(prefix + 'src/config/config-window.js', 'Object.assign(window,{showDecadeConfigWindow:c,hideDecadeConfigWindow:o});') });
    result.menu = await page.evaluate(() => {
      showDecadeConfigWindow();
      const tabs = [...document.querySelectorAll('.decade-config-tab')];
      const check = (tab, first, second) => {
        tabs.find(node => node.textContent === tab).click();
        const rows = [...document.querySelectorAll('.decade-config-item')];
        const index = rows.findIndex(node => node.querySelector('.decade-config-name')?.textContent === first);
        if (index < 0 || rows[index + 1]?.querySelector('.decade-config-name')?.textContent !== second) throw new Error('Incorrect setting order: ' + first);
        return rows[index].querySelector('input');
      };
      const font = check('卡牌相关', '出牌信息字体大小', '出牌信息提示高度');
      font.focus(); font.value = '24'; font.dispatchEvent(new Event('blur'));
      const fontSaved = lib.config.extension_十周年UI_handTipFontSize;
      check('部件管理', '进度条高度', '进度条宽度');
      const rows = [...document.querySelectorAll('.decade-config-item')];
      const width = rows.find(node => node.querySelector('.decade-config-name')?.textContent === '进度条宽度').querySelector('input');
      width.value = '600'; width.dispatchEvent(new Event('blur'));
      const widthSaved = lib.config.extension_十周年UI_jindutiaoWidth;
      hideDecadeConfigWindow(); setSize('handTipFontSize', 0); setSize('jindutiaoWidth', 0);
      return { fontSaved, widthSaved };
    });
    assert.deepEqual(result.menu, { fontSaved: 24, widthSaved: 600 });

    for (const style of ['off', 'on', 'othersOff', 'onlineUI', 'babysha', 'codename']) {
      await page.evaluate(style => { document.body.dataset.style = style; lib.config.extension_十周年UI_newDecadeStyle = style; document.querySelectorAll('[data-size-style]').forEach(node => node.remove()); }, style);
      for (const name of ['dialog', 'meihua']) {
        const filename = await page.evaluate(({ name, style }) => getStyleFile(name, style), { name, style });
        const tag = await page.addStyleTag({ url: `${origin}/${prefix}src/styles/${filename}` });
        await tag.evaluate(node => { node.dataset.sizeStyle = ''; });
      }
      const tag = await page.addStyleTag({ url: `${origin}/${prefix}src/styles/skill-prompt.css` });
      await tag.evaluate(node => { node.dataset.sizeStyle = ''; });
      const defaults = await page.evaluate(style => {
        ui.arena.innerHTML = ''; decadeUI.statics.handTips = [];
        lib.config.extension_十周年UI_handTipFontSize = 0; lib.config.extension_十周年UI_jindutiaoWidth = 0;
        initializeUiSizeSettings(); showDecadeConfigWindow();
        const readInput = (tab, name) => {
          [...document.querySelectorAll('.decade-config-tab')].find(node => node.textContent === tab).click();
          return [...document.querySelectorAll('.decade-config-item')].find(node => node.querySelector('.decade-config-name')?.textContent === name).querySelector('input').value;
        };
        const font = readInput('卡牌相关', '出牌信息字体大小');
        const width = readInput('部件管理', '进度条宽度');
        hideDecadeConfigWindow();
        // 本体get.copy保留属性描述符，赋旧值0后原生输入也必须显示当前值。
        const nativeFont = Object.defineProperties({}, Object.getOwnPropertyDescriptors(config.handTipFontSize)); nativeFont.init = 0;
        const nativeWidth = Object.defineProperties({}, Object.getOwnPropertyDescriptors(config.jindutiaoWidth)); nativeWidth.init = 0;
        return { style, font, width, nativeFont: nativeFont.init, nativeWidth: nativeWidth.init };
      }, style);
      assert.ok(Number(defaults.font) > 0); assert.ok(Number(defaults.width) > 0);
      assert.equal(defaults.nativeFont, defaults.font); assert.equal(defaults.nativeWidth, defaults.width);
      result.defaultInputs.push(defaults);
      for (const prompt of ['off', 'online', 'xinsha']) {
        const rows = await page.evaluate(({ style, prompt }) => {
          ui.arena.innerHTML = ''; decadeUI.statics.handTips = [];
          const tip = showHandTip('请选择一张牌', decadeUI); tip.setInfomation('附加条件');
          tip.classList.toggle('decade-optimized-hand-tip', prompt !== 'off'); tip.dataset.optimizedPromptStyle = prompt;
          tip.appendText('技能', 'skill');
          const read = () => [tip, ...tip.querySelectorAll('span'), tip.$info].map(node => getComputedStyle(node).fontSize);
          setSize('handTipFontSize', 0); const baseline = read(); const samples = [];
          for (const value of [18.5, 24, 32]) { setSize('handTipFontSize', value); samples.push({ value, sizes: read(), height: tip.getBoundingClientRect().height }); }
          setSize('handTipFontSize', 0);
          return { style, prompt, baseline, restored: read(), samples };
        }, { style, prompt });
        for (const sample of rows.samples) for (const actual of sample.sizes) assert.equal(actual, sample.value + 'px', `${style}/${prompt}`);
        assert.deepEqual(rows.restored, rows.baseline);
        result.fonts.push(rows);
      }
      for (const type of ['1', '2', '3', '4', '5']) {
        const row = await page.evaluate(({ style, type }) => {
          Object.assign(lib.config, { extension_十周年UI_jindutiaoYangshi: type, extension_十周年UI_jindutiaoSet: '27.5', extension_十周年UI_jindutiaoST: '200' });
          window.probe?.dispose(); setSize('jindutiaoWidth', 0);
          window.probe = game.Jindutiaoplayer({ id: 'size-progress', parent: ui.window }); window.bar = probe.bar;
          const fill = bar.dataset.onlineProgress ? bar.children[1] : bar.firstElementChild;
          const callback = timerCallbacks.get(probe.timer); callback();
          const settle = () => { getComputedStyle(bar).width; for (const animation of bar.getAnimations({ subtree: true })) animation.finish(); };
          settle();
          const baseline = getComputedStyle(bar).width;
          const initial = { data: fill.data, timer: probe.timer, height: getComputedStyle(bar).height };
          const samples = [];
          for (const value of [360, 720, 540.5]) {
            setSize('jindutiaoWidth', value);
            settle();
            samples.push({ value, width: parseFloat(getComputedStyle(bar).width), fill: parseFloat(getComputedStyle(fill).width), data: fill.data, timer: probe.timer, height: getComputedStyle(bar).height });
          }
          callback(); const afterTick = fill.data;
          setSize('jindutiaoWidth', 0); settle(); const restored = getComputedStyle(bar).width;
          probe.dispose(); return { style, type, initial, baseline, restored, afterTick, samples };
        }, { style, type });
        for (const sample of row.samples) {
          assert.ok(Math.abs(sample.width - sample.value) < .02, JSON.stringify(row));
          assert.equal(sample.height, row.initial.height); assert.equal(sample.data, row.initial.data); assert.equal(sample.timer, row.initial.timer);
        }
        assert.ok(Math.abs(row.samples[1].fill / row.samples[0].fill - 2) < .005, '填充宽度未同步调整');
        assert.equal(row.baseline, row.restored); assert.ok(row.afterTick < row.initial.data);
        result.bars.push(row);
      }
    }

    // 窗口内的提示副本和临时进度条也必须保留用户填入的像素值。
    await page.evaluate(() => {
      document.body.dataset.style = 'othersOff'; lib.config.extension_十周年UI_newDecadeStyle = 'othersOff'; lib.config.extension_十周年UI_jindutiaoYangshi = '4';
      ui.arena.innerHTML = '<div class="dialog" style="position:absolute;left:100px;top:100px;width:900px;height:500px"><div class="content-container"><div class="content"><div class="caption">技能</div></div></div><div class="dialog-ol-footer">请选择一张牌</div></div>';
      const dialog = ui.arena.firstElementChild; dialog._lyjTable = true; dialog.content = dialog.querySelector('.content'); dialog.contentContainer = dialog.querySelector('.content-container');
      window.probe = game.Jindutiaoplayer({ id: 'size-progress', parent: ui.window }); window.bar = probe.bar;
      window.layoutState = { dialog, arena: ui.arena, windowElement: ui.window, collapsed: false };
      syncXinshaPromptLayout(layoutState);
    });
    for (const zoom of [1, 1.5]) {
      const row = await page.evaluate(zoom => {
        document.body.style.zoom = zoom;
        setSize('handTipFontSize', 24); setSize('jindutiaoWidth', 600); syncXinshaPromptLayout(layoutState);
        const overlay = document.querySelector('.dialog-xinsha-prompt-overlay');
        return { zoom, font: getComputedStyle(overlay).fontSize, width: getComputedStyle(bar).width, image: getComputedStyle(bar.querySelector('img')).width };
      }, zoom);
      assert.equal(row.font, '24px'); assert.equal(row.width, '600px'); assert.equal(row.image, '600px'); result.dialogs.push(row);
    }
    result.windowMoon = await page.evaluate(async () => {
      const rect = node => {const r=node.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,bottom:r.bottom,top:r.top};};
      const normal=rect(bar),tip=document.querySelector('.dialog-xinsha-prompt-overlay');
      const tick=timerCallbacks.get(probe.timer);for(let i=0;i<449;i++)tick();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return {normal,anchor:rect(bar),moon:rect(bar.firstElementChild),tip:rect(tip)};
    });
    assert.ok(Math.abs(result.windowMoon.moon.width-result.windowMoon.normal.width*520/560)<.15);
    assert.ok(Math.abs(result.windowMoon.moon.height-result.windowMoon.normal.height*26/17)<.15);
    assert.ok(Math.abs(result.windowMoon.anchor.bottom-result.windowMoon.normal.bottom)<.15);
    assert.ok(Math.abs(result.windowMoon.moon.bottom-result.windowMoon.normal.bottom)<.15);
    assert.ok(result.windowMoon.tip.bottom<result.windowMoon.moon.top,'月光条与提示重叠');
    result.windowMoon.closed = await page.evaluate(() => {
      clearXinshaPromptLayout(layoutState);
      return {height:parseFloat(getComputedStyle(bar.firstElementChild).height),width:parseFloat(getComputedStyle(bar.querySelector('img')).width)};
    });
    assert.ok(Math.abs(result.windowMoon.closed.height-26)<.1);
    assert.ok(Math.abs(result.windowMoon.closed.width-600*520/501)<.1);
    await page.evaluate(() => { clearXinshaPromptLayout(layoutState); layoutState.dialog.remove(); probe.dispose(); document.body.style.zoom = ''; });
    result.reserve = [];
    for (const style of ['othersOff', 'onlineUI']) {
      await page.evaluate(style => {
        lib.config.extension_十周年UI_newDecadeStyle = style; document.body.dataset.style = style;
        lib.config.extension_十周年UI_jindutiaoYangshi = style === 'onlineUI' ? '5' : '4';
        setSize('jindutiaoWidth', 360);
        window.probe = game.Jindutiaoplayer({ id: 'size-progress', parent: ui.window }); window.bar = probe.bar;
        const tick = timerCallbacks.get(probe.timer);
        for (let i = 0; i < (style === 'onlineUI' ? 568 : 449); i++) tick();
      }, style);
      if (style === 'onlineUI') await page.waitForFunction(() => bar.dataset.onlineProgress === 'reserve');
      const row = await page.evaluate(style => {
        const fill = style === 'onlineUI' ? bar.children[3].children[1] : bar.firstElementChild;
        timerCallbacks.get(probe.timer)();
        const samples = [];
        for (const value of [360, 720]) {
          setSize('jindutiaoWidth', value); getComputedStyle(bar).width;
          for (const animation of bar.getAnimations({ subtree: true })) animation.finish();
          samples.push({ value, width: parseFloat(getComputedStyle(bar).width), fill: parseFloat(getComputedStyle(fill).width), data: fill.data, timer: probe.timer });
        }
        probe.dispose(); return { style, samples };
      }, style);
      for (const sample of row.samples) assert.ok(Math.abs(sample.width - sample.value) < .02);
      assert.ok(Math.abs(row.samples[1].fill / row.samples[0].fill - 2) < .005);
      assert.equal(row.samples[0].data, row.samples[1].data); assert.equal(row.samples[0].timer, row.samples[1].timer);
      result.reserve.push(row);
    }
    // 用真实定时器观察刷新，修改宽度不重建倒计时，也不改变条高。
    await page.evaluate(() => {
      document.body.dataset.style = 'onlineUI'; lib.config.extension_十周年UI_newDecadeStyle = 'onlineUI'; lib.config.extension_十周年UI_jindutiaoYangshi = '5';
      setSize('jindutiaoWidth', 360); const fake = window.setInterval; window.setInterval = realSetInterval;
      try { window.probe = game.Jindutiaoplayer({ id: 'live-size-progress', parent: ui.window, durationMs: 1600, disableMoon: true }); }
      finally { window.setInterval = fake; }
      window.bar = probe.bar;
    });
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => ({ data: bar.children[1].data, timer: probe.timer, height: getComputedStyle(bar).height }));
    await page.evaluate(() => setSize('jindutiaoWidth', 600));
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => ({ data: bar.children[1].data, timer: probe.timer, height: getComputedStyle(bar).height, width: getComputedStyle(bar).width }));
    assert.ok(after.data < before.data); assert.equal(after.timer, before.timer); assert.equal(after.height, before.height); assert.equal(after.width, '600px');
    await page.waitForFunction(() => !bar.isConnected);
    result.liveCountdown = { before, after, removed: true };
    result.restart = await page.evaluate(() => {
      setSize('handTipFontSize', '26.5', true); setSize('jindutiaoWidth', '650.5', true);
      document.documentElement.style.removeProperty('--hand-tip-font-size'); document.documentElement.style.removeProperty('--dui-progress-width');
      initializeEnvironment(decadeUI);
      return { font: document.documentElement.style.getPropertyValue('--hand-tip-font-size'), width: document.documentElement.style.getPropertyValue('--dui-progress-width') };
    });
    assert.deepEqual(result.restart, { font: '26.5px', width: '650.5px' });
    assert.deepEqual(result.errors, []);
    fs.writeFileSync(path.join(__dirname, 'ui-size-settings-results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(`PASS: settings UI order/save, ${result.fonts.length} prompt cases, ${result.bars.length} bar cases, ${result.dialogs.length} window/zoom cases, restart persistence; no browser errors`);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
