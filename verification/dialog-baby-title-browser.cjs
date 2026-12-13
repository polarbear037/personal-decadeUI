const { bootstrap, server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await bootstrap(page, origin, false);
    await page.addStyleTag({ url: `${origin}/extension/十周年UI/src/styles/layout-baby.css` });
    await page.addStyleTag({ url: `${origin}/extension/十周年UI/src/styles/dialog-baby-frame.css` });
    await page.addScriptTag({ type: 'importmap', content: JSON.stringify({ imports: {
      noname: 'data:text/javascript,export const lib=window.lib,get=window.get,ui=window.ui,game=window.game,_status=window._status;'
    } }) });
    await page.addScriptTag({ content: script('noname/library/element/dialog.js', 'window.EngineDialog=Dialog;') });
    await page.evaluate(async origin => {
      Object.assign(window, await import(origin + '/extension/十周年UI/src/ui/dialog-ol-layout.js'));
      Object.assign(window, await import(origin + '/extension/十周年UI/src/ui/dialog-ol-controls.js'));
      const { skillNameForPrompt } = await import(origin + '/extension/十周年UI/src/ui/officialPrompt.js');
      window.skillNameForPrompt = skillNameForPrompt;
      document.body.dataset.style = 'babysha';
      lib.config.extension_十周年UI_newDecadeStyle = 'babysha';
      Object.assign(lib.skill, { miyun: {}, miyun_child: { sourceSkill: 'miyun' }, huashen: {} });
      Object.assign(lib.translate, { miyun: '密运', huashen: '化身' });
      lib.card.wugu = {}; lib.translate.wugu = '五谷丰登';
      get.sourceSkillFor = id => lib.skill[id]?.sourceSkill || id.replace(/_(cost|backup)$/, '');
      document.body.innerHTML = '<div id="window"><div id="arena" class="decadeUI" data-loading-style="dialog_欢杀"></div></div>';
      ui.window = document.querySelector('#window'); ui.window.style.cssText = 'position:absolute;inset:0;container-type:size';
      ui.arena = document.querySelector('#arena'); ui.arena.style.cssText = 'position:absolute;inset:0';
      ui.dialogs = [];
      ui.update = () => {};
      ui.click.dialogtouchStart = ui.click.touchScroll = ui.click.dragtouchdialog = () => {};
      ui.create.caption = (html, parent) => { const node = ui.create.div('.caption', parent); node.innerHTML = html; return node; };
      EngineDialog.prototype.show = function () { this.classList.remove('hidden'); };
      EngineDialog.prototype.hide = function () { this.classList.add('hidden'); };
    }, origin);
    await page.addScriptTag({ content: script('extension/十周年UI/src/overrides/dialog.js', 'window.resolveDialogTitle=getDialogTitle;') });
    const result = await page.evaluate(() => {
      const read = dialog => ({ title: dialog.content.querySelector('.caption').textContent.trim(), footer: dialog.querySelector('.dialog-ol-footer')?.textContent.trim() || '' });
      const make = (text, event = { name: 'chooseButton' }) => {
        const dialog = new EngineDialog(text, 'hidden');
        const area = ui.create.div('.buttons', dialog.content);
        const button = ui.create.div('.button.card', area);
        button.style.cssText = 'position:relative;display:inline-block;width:90px;height:120px';
        button.onclick = () => button.classList.toggle('selected'); dialog.buttons.push(button);
        prepareDialogOlOpen(dialog, ui.arena, resolveDialogTitle, event);
        ui.arena.append(dialog); dialog.show(); updateDialogOlLayout(dialog, ui.arena);
        syncDialogOlControls(dialog, ui.arena, ui.window, () => updateDialogOlLayout(dialog, ui.arena));
        return dialog;
      };
      const cases = [];
      let dialog = make('密运：请选择一张牌'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('曹操发动了【密运】'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('获得张裕一张牌', { name: 'gainPlayerCard', parent: { name: 'miyun_child', parent: { name: 'phaseUse' } } });
      cases.push(read(dialog));
      dialog.hide(); prepareDialogOlOpen(dialog, ui.arena, resolveDialogTitle, { name: 'huashen' });
      cases.push(read(dialog));
      clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('请选择一张牌', { name: 'chooseButton', parent: { name: 'useCard', card: { name: 'guohe' } } });
      cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('五谷丰登：请选择一张牌'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('无中生有'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      dialog = make('请选择一项'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
      for (const [bodyStyle, loadingStyle] of [['onlineUI', 'dialog_ol'], ['othersOff', 'dialog_xinsha'], ['on', 'on']]) {
        document.body.dataset.style = bodyStyle; ui.arena.dataset.loadingStyle = loadingStyle;
        dialog = make('请选择一项'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
        if (loadingStyle !== 'on') {
          dialog = make('密运：请选择一张牌'); cases.push(read(dialog)); clearDialogOlLayout(dialog); dialog.remove();
        }
      }
      document.body.dataset.style = 'babysha'; ui.arena.dataset.loadingStyle = 'dialog_欢杀';
      window.testDialog = make('密运：请选择一张牌');
      return cases;
    });
    assert.deepEqual(result, [
      { title: '密运', footer: '请选择一张牌' }, { title: '密运', footer: '' },
      { title: '密运', footer: '获得张裕一张牌' }, { title: '密运', footer: '获得张裕一张牌' },
      { title: '过河拆桥', footer: '请选择一张牌' },
      { title: '五谷丰登', footer: '请选择一张牌' },
      { title: '无中生有', footer: '' }, { title: '', footer: '请选择一项' },
      { title: '请选择一项', footer: '' }, { title: '密运', footer: '请选择一张牌' },
      { title: '请选择一项', footer: '' }, { title: '密运', footer: '请选择一张牌' },
      { title: '请选择一项', footer: '' }
    ]);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    const geometry = await page.evaluate(() => {
      updateDialogOlLayout(testDialog, ui.arena);
      const card = testDialog.buttons[0].getBoundingClientRect();
      const footer = testDialog.querySelector('.dialog-ol-footer').getBoundingClientRect();
      return { gap: footer.top - card.bottom, inside: footer.bottom <= testDialog.getBoundingClientRect().bottom, height: testDialog.offsetHeight };
    });
    assert.ok(geometry.gap >= 0 && geometry.inside, JSON.stringify(geometry));
    const collapsed = await page.evaluate(() => {
      const caption = testDialog.querySelector('.dialog-ol-caption');
      const bottom = testDialog.getBoundingClientRect().bottom;
      caption.querySelector('button').click();
      const frame = testDialog.getBoundingClientRect(), title = caption.getBoundingClientRect();
      return {
        bodyHidden: !testDialog.buttons[0].getClientRects().length,
        footerHidden: !testDialog.querySelector('.dialog-ol-footer').getClientRects().length,
        fullTitle: title.height === 33 && Math.abs(frame.top - title.top) < 1 && Math.abs(bottom - title.bottom) < 1,
        containerFits: testDialog.contentContainer.getBoundingClientRect().bottom >= title.bottom - 1
      };
    });
    assert.deepEqual(collapsed, { bodyHidden: true, footerHidden: true, fullTitle: true, containerFits: true });
    // 收起期间的布局刷新不能把标题高度记作展开高度。
    const restoredHeight = await page.evaluate(() => {
      updateDialogOlLayout(testDialog, ui.arena);
      testDialog.querySelector('.dialog-ol-collapse').click();
      return testDialog.offsetHeight;
    });
    assert.equal(restoredHeight, geometry.height);
    await page.waitForFunction(() => !testDialog.classList.contains('dialog-baby-collapsed') && getComputedStyle(testDialog.querySelector('.dialog-ol-footer')).visibility === 'visible');
    assert.equal(await page.locator('.dialog-ol-footer').evaluate(node => getComputedStyle(node).visibility), 'visible');
    await page.locator('.buttons>.button').click();
    assert.equal(await page.locator('.buttons>.button.selected').count(), 1);
    await page.evaluate(() => {
      testDialog.setCaption('化身：请选择新的武将');
      syncDialogOlLayoutMarker(testDialog, ui.arena);
      updateDialogOlLayout(testDialog, ui.arena);
    });
    assert.equal(await page.locator('.dialog-ol-caption').innerText(), '化身');
    assert.equal(await page.locator('.dialog-ol-footer').innerText(), '请选择新的武将');
    assert.deepEqual(errors, []);
    console.log('DIALOG_BABY_TITLE_OK: 13 title/source/style cases; footer layout; collapse/restore; selection; caption updates; 0 browser errors');
  } finally { await browser.close(); server.close(); }
}
main().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
