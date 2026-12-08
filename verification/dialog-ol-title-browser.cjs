const { assert, bootstrap, chromium, script, server } = require('../../雷的ol/verification/card-beautify-browser.cjs');

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await bootstrap(page, origin, true);
    for (const css of ['layout/default/layout.css', 'extension/十周年UI/src/styles/layout-online.css']) {
      await page.addStyleTag({ url: origin + '/' + css });
    }
    await page.addStyleTag({ content: '.dialog .caption, .dialog .caption > .text { transition: none !important }' });
    await page.addScriptTag({ type: 'importmap', content: JSON.stringify({
      imports: { noname: 'data:text/javascript,export const lib=window.lib,game=window.game,get=window.get' }
    }) });
    await page.addScriptTag({ content: script('noname/library/element/dialog.js', 'window.EngineDialog=Dialog;') });
    await page.evaluate(async origin => {
      const { syncDialogOlControls } = await import(origin + '/extension/十周年UI/src/ui/dialog-ol-controls.js');
      document.body.dataset.style = 'onlineUI';
      ui.window = ui.create.div('', document.body);
      ui.window.id = 'window';
      ui.window.style.cssText = 'position:absolute;inset:0;container-type:size';
      ui.window.append(ui.arena);
      ui.arena.dataset.loadingStyle = 'dialog_ol';
      ui.arena.style.cssText = 'position:absolute;inset:0';
      ui.create.caption = (html, parent) => {
        const caption = ui.create.div('.caption', parent);
        caption.innerHTML = html;
        return caption;
      };
      ui.click.dialogtouchStart = ui.click.touchScroll = ui.click.dragtouchdialog = () => {};
      ui.update = () => {};
      const dialog = new EngineDialog('选择一项', 'hidden');
      dialog.forcebutton = true;
      dialog.add('<div class="popup text">选项一</div>');
      dialog.hide = () => dialog.classList.add('hidden');
      dialog.show = () => dialog.classList.remove('hidden');
      ui.arena.append(dialog);
      dialog.show();
      syncDialogOlControls(dialog, ui.arena, ui.window, () => {});
    }, origin);
    const title = page.locator('.dialog-ol-caption');
    await title.waitFor();
    await title.evaluate(node => {
      const label = document.createElement('div');
      label.className = 'text';
      label.textContent = node.firstChild.textContent;
      node.firstChild.replaceWith(label);
    });
    for (const [height, zoom] of [[750, 1], [600, 1], [750, 1.5]]) {
      await page.setViewportSize({ width: 1650, height });
      await page.evaluate(zoom => { document.body.style.zoom = zoom; }, zoom);
      const sizes = await title.evaluate(node => [node, node.querySelector('.text'), node.nextElementSibling.querySelector('.text')]
        .map(element => parseFloat(getComputedStyle(element).fontSize)));
      assert.ok(Math.abs(sizes[0] * zoom - height * 38 / 750) < 0.1, JSON.stringify({ height, zoom, sizes }));
      assert.equal(sizes[1], sizes[0]);
      assert.equal(sizes[2], 16);
    }
    await page.evaluate(() => { document.body.dataset.style = 'othersOff'; });
    assert.deepEqual(await title.evaluate(node => [node, node.querySelector('.text')].map(element => getComputedStyle(element).fontSize)), ['20px', '16px']);
    assert.deepEqual(errors, []);
    console.log('DIALOG_OL_TITLE_OK');
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
