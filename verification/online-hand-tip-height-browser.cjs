const fs = require('node:fs');
const path = require('node:path');
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');

// 使用真实风格路由、提示节点、设置回调和启动初始化，核对保存值与实际位置。
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const result = { errors: [], cases: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    await page.goto(`${origin}/__card_verification__`);
    await page.addStyleTag({ url: `${origin}/layout/default/layout.css` });
    await page.addScriptTag({ content: script('extension/十周年UI/ui/constants.js', 'Object.assign(window,{STYLE_TO_SKIN,DEFAULT_SKIN});') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/styles/style-route.js', 'window.getStyleFile=getStyleFile;') });
    await page.evaluate(() => {
      document.body.innerHTML = '<div id="window"><div id="arena" class="decadeUI"></div></div>';
      const style = document.createElement('style');
      style.textContent = 'html,body{margin:0;width:100%;height:100%}#window,#arena{position:absolute;inset:0}';
      document.head.append(style);
      window.ui = { arena: document.getElementById('arena') };
      window.lib = { config: {} };
      window.game = { saveConfig(key, value) { lib.config[key] = value; } };
      window.get = {};
      window.SVG_NS = 'http://www.w3.org/2000/svg';
      window.CLIP_PATHS = [];
      window.decadeUI = {
        statics: { handTips: [] },
        element: { create(cls, parent) { const node = document.createElement('div'); node.className = cls; parent.append(node); return node; } },
        ResizeSensor: class {},
        set: { activeElement() {} },
      };
    });
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/handTip.js', 'window.showHandTip=t;') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/config/handlers/card-handlers.js', 'Object.assign(window,{setHandTipHeight:o,updateHandTipHeight:s});') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/promptStyle.js', 'window.getOptimizedPromptStyle=getOptimizedPromptStyle;') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/config/handlers/ui-size-handlers.js', 'window.initializeUiSizeSettings=initializeUiSizeSettings;') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/core/environment.js', 'window.initializeEnvironment=o;') });

    for (const style of ['onlineUI', 'othersOff', 'on']) {
      await page.evaluate(style => {
        document.body.dataset.style = style;
        lib.config.extension_十周年UI_newDecadeStyle = style;
        document.querySelectorAll('[data-height-case]').forEach(node => node.remove());
      }, style);
      for (const name of ['dialog', 'meihua']) {
        const filename = await page.evaluate(({ name, style }) => getStyleFile(name, style), { name, style });
        const tag = await page.addStyleTag({ url: `${origin}/extension/十周年UI/src/styles/${filename}` });
        await tag.evaluate(node => { node.dataset.heightCase = ''; });
      }
      const fontStyle = await page.addStyleTag({ url: `${origin}/extension/十周年UI/src/styles/skill-prompt.css` });
      await fontStyle.evaluate(node => { node.dataset.heightCase = ''; });
      for (const promptStyle of ['off', 'online', 'xinsha']) {
        for (const lines of [1, 3]) {
          const row = await page.evaluate(({ style, promptStyle, lines }) => {
            for (const tip of decadeUI.statics.handTips) tip.close();
            const tip = showHandTip('', decadeUI);
            tip.classList.toggle('decade-optimized-hand-tip', promptStyle !== 'off');
            tip.dataset.optimizedPromptStyle = promptStyle;
            tip.innerHTML = Array.from({ length: lines }, () => '<span>请选择一张牌</span>').join('');
            const samples = [];
            for (const value of [0, 5, 10, 15, 20, 30, 40, 100]) {
              const input = document.createElement('input'); input.value = value;
              setHandTipHeight.call(input);
              const rect = tip.getBoundingClientRect();
              samples.push({ value, saved: lib.config.extension_十周年UI_handTipHeight, bottom: rect.bottom, cssBottom: parseFloat(getComputedStyle(tip).bottom) });
            }
            return { style, promptStyle, lines, arenaHeight: ui.arena.clientHeight, samples };
          }, { style, promptStyle, lines });
          for (const sample of row.samples) {
            assert.equal(sample.saved, sample.value);
            assert.ok(Math.abs(sample.cssBottom - (sample.value * row.arenaHeight / 100 + 10)) < .1, `${style}/${promptStyle}/${lines}: ${JSON.stringify(sample)}`);
          }
          for (let i = 1; i < row.samples.length; i++) assert.ok(row.samples[i].bottom < row.samples[i - 1].bottom - 1, '高度设置未移动提示');
          result.cases.push(row);
        }
      }
    }

    result.initialization = await page.evaluate(() => {
      const samples = [];
      for (const value of [0, '0', 15, 40, undefined]) {
        lib.config.extension_十周年UI_handTipHeight = value;
        initializeEnvironment(decadeUI);
        samples.push({ value: value ?? null, actual: document.documentElement.style.getPropertyValue('--hand-tip-bottom') });
      }
      return samples;
    });
    for (const sample of result.initialization) assert.equal(sample.actual, `calc(${sample.value ?? 20}% + 10px)`);
    assert.deepEqual(result.errors, []);
    fs.writeFileSync(path.join(__dirname, 'online-hand-tip-height-results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(`PASS: ${result.cases.length} layout cases, ${result.initialization.length} initialization cases; no browser errors`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
