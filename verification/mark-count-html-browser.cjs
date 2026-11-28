const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root = path.resolve(__dirname, '..');
const appRoot = path.resolve(root, '../..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const file = path.resolve(appRoot, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(appRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const source = fs.readFileSync(path.join(root, 'src/overrides/player/marks.js'), 'utf8');
const updateMark = source.slice(source.indexOf('function d(t, e) {'), source.indexOf('function k(t, e, n, a) {'));

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(origin + '/extension/雷的手杀/verification/minigames.html');
    await page.waitForFunction(() => window.ready);
    await page.addStyleTag({ url: origin + '/extension/十周年UI/src/styles/player4.css' });
    await page.addStyleTag({ url: origin + '/extension/标记补充/mark.css' });
    await page.addScriptTag({ content: `window.updateMarkUnderTest = (() => {
      const syncOnlineMarkPresentation = () => 'status';
      ${updateMark}
      return d;
    })();` });
    const report = await page.evaluate(async origin => {
      window.decadeUI.element = { create(className, parent) { const node = document.createElement('div'); node.className = className; node.delete = () => node.remove(); parent.append(node); return node; } };
      const player = document.createElement('div'); player.className = 'player';
      player.style.cssText = 'position:absolute;left:450px;top:240px;width:150px;height:200px';
      player.innerHTML = '<div class="dui-marks"><div class="card mark own-skill"><div class="mark-text">锦囊</div></div></div>';
      document.body.append(player);
      player.storage = {}; player.marks = { mbshiju_record: player.querySelector('.mark') };
      player.unmarkSkill = () => {};
      const info = lib.skill.mbshiju.subSkill.record;
      lib.skill.mbshiju_record = info;
      let suit = 'heart';
      game.getAllGlobalHistory = () => [{ card: { suit } }];
      for (const name of ['heart', 'diamond', 'spade', 'club']) lib.translate[name] = `<img src="${origin}/extension/标记补充/images/suits/${name}.png" class="mark-suit">`;
      const translate = get.translation;
      get.translation = name => lib.translate[name] || translate(name);
      const checks = [];
      for (const style of ['onlineUI', 'othersOff', 'on']) {
        lib.config.extension_十周年UI_newDecadeStyle = style;
        for (suit of ['heart', 'diamond', 'spade', 'club']) {
          updateMarkUnderTest.call(player, 'mbshiju_record');
          const count = player.marks.mbshiju_record.markcount;
          const image = count.querySelector('img');
          if (image) await image.decode();
          checks.push({ style, suit, images: count.querySelectorAll('img').length, text: count.textContent, decoded: !!image?.naturalWidth });
        }
      }
      lib.skill.mark_number_test = { intro: { markcount: () => 3 } };
      player.marks.mark_number_test = document.createElement('div');
      updateMarkUnderTest.call(player, 'mark_number_test');
      const number = player.marks.mark_number_test.markcount.textContent;
      lib.skill.mark_number_test.intro.markcount = () => 0;
      updateMarkUnderTest.call(player, 'mark_number_test');
      return { checks, number, cleared: !player.marks.mark_number_test.markcount };
    }, origin);
    assert(report.checks.every(item => item.images === 1 && item.text === '' && item.decoded), JSON.stringify(report));
    assert.equal(report.number, '3'); assert.equal(report.cleared, true);
    assert.deepEqual(errors, []);
    console.log('MARK_COUNT_HTML_BROWSER_OK', JSON.stringify(report));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
