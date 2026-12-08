const fs = require('node:fs'), path = require('node:path');
const { bootstrap, server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await bootstrap(page, `http://127.0.0.1:${server.address().port}`, true);
    await page.addScriptTag({ content: script('extension/十周年UI/src/overrides/ui/update.js', 'window.updateControls=e;') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/handtip.js', 'window.showHandTip=t;') });
    const result = await page.evaluate(() => {
      ui.control = document.createElement('div');
      const button = document.createElement('div'); ui.control.appendChild(button);
      let reads = 0;
      Object.defineProperty(button, 'offsetLeft', { get() { reads++; return 0; } });
      const controls = [];
      for (const style of ['onlineUI', 'othersOff', 'on', 'off']) {
        lib.config.extension_十周年UI_newDecadeStyle = style; reads = 0;
        for (let i = 0; i < 12; i++) updateControls();
        controls.push({ style, reads });
      }
      lib.config.extension_十周年UI_newDecadeStyle = 'onlineUI';
      const stayleft = document.createElement('div'); stayleft.stayleft = true;
      Object.defineProperty(stayleft, 'offsetWidth', { value: 100 });
      ui.control.prepend(stayleft); updateControls();
      const runtime = { statics: { handTips: [] }, element: { create(cls, parent) {
        const node = document.createElement('div'); node.className = cls; parent?.appendChild(node); return node;
      } } };
      const tip = showHandTip('', runtime), lines = [];
      for (const style of ['online', 'xinsha', 'off']) {
        tip.innerHTML = '<span>请选择<br>一张杀</span><span>第二行</span>';
        tip.dataset.optimizedPromptStyle = style;
        let innerTextReads = 0;
        Object.defineProperty(tip, 'innerText', { configurable: true, get() { innerTextReads++; return '原生提示'; } });
        for (let i = 0; i < 12; i++) tip.strokeText();
        lines.push({ style, innerTextReads, text: tip.dataset.text });
      }
      tip.remove();
      return { controls, stayleft: stayleft.style.position, lines };
    });
    assert.deepEqual(result.controls.map(row => row.reads), [0, 0, 12, 12]);
    assert.equal(result.stayleft, 'static');
    assert.deepEqual(result.lines.map(row => row.innerTextReads), [0, 0, 12]);
    assert.equal(result.lines[0].text, '请选择\n一张杀\n第二行');
    assert.equal(result.lines[1].text, '请选择一张杀\n第二行');
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(__dirname, 'card-flight-layout-reads-results.json'), JSON.stringify({ result, errors }, null, 2));
    console.log(JSON.stringify({ result, errors }));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
