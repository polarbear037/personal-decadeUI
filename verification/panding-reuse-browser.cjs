const fs = require('node:fs'), path = require('node:path');
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [], rows = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/__card_verification__');
    await page.evaluate(origin => {
      window.lib = { assetURL: origin + '/' };
      document.body.innerHTML = '<div id="card" style="position:absolute;left:100px;top:100px;width:108px;height:150px"></div>';
      window.card = document.querySelector('#card');
      window.pool = { capacity: 1, pathPrefix: origin + '/extension/十周年UI/assets/animation/' };
    }, origin);
    await page.addScriptTag({ content: script(process.argv.includes('--baseline') ? 'extension/十周年UI/verification/panding-reuse-player.before.js' : 'extension/十周年UI/src/animation/CardSpinePlayer.js', 'window.playCardSpineTo=playCardSpineTo;') });
    for (const action of ['play', 'play2', 'play', 'play2']) {
      const row = await page.evaluate(async action => {
        const handle = playCardSpineTo(pool, card, { name: 'panding', action, version: '4.0', loop: false, scale: 108 / 126 });
        if (!await handle.started) throw new Error('Spine did not start');
        const node = handle.node, skeleton = node.skeleton;
        skeleton.state.getCurrent(0).trackTime = .2;
        skeleton.state.apply(skeleton);
        skeleton.state.timeScale = 0;
        const renderer = pool.cardSpinePlayers[0].manager.animations['4.0'];
        cancelAnimationFrame(renderer.requestId);
        renderer.render(performance.now());
        cancelAnimationFrame(renderer.requestId);
        const gl = renderer.gl, pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let greenPixels = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 40 && pixels[i + 1] > pixels[i] * 1.2 && pixels[i + 1] > pixels[i + 2] * 1.2) greenPixels++;
        const attachments = skeleton.slots.map(slot => ({ slot: slot.data.name, attachment: slot.getAttachment()?.name, alpha: slot.color.a, scale: slot.bone.worldScaleX })).filter(slot => slot.attachment && slot.alpha > 0);
        const animations = skeleton.data.animations.map(animation => ({ name: animation.name, duration: animation.duration }));
        const result = { action, canvases: card.querySelectorAll('canvas').length, attachments, animations, greenPixels };
        window.__reuseHandle = handle;
        return result;
      }, action);
      if (rows.length === 1) await page.screenshot({ path: path.join(__dirname, `panding-reuse-${process.argv.includes('--baseline') ? 'before' : 'after'}.png`), clip: { x: 60, y: 60, width: 200, height: 240 } });
      await page.evaluate(() => { __reuseHandle.node.skeleton.state.timeScale = 1; __reuseHandle.cancel(); });
      rows.push(row);
    }
    for (const row of rows) {
      assert.equal(row.canvases, 1);
      const hasOpposite = row.attachments.some(slot => row.action === 'play' ? /^shi\d/.test(slot.slot) : /^shengxiao/.test(slot.slot));
      if (process.argv.includes('--baseline')) {
        if (rows.indexOf(row) > 0) assert.equal(hasOpposite, true);
      } else {
        assert.equal(hasOpposite, false, `Previous result attachments survived ${row.action}`);
        if (row.action === 'play2') assert.equal(row.greenPixels, 0, 'Green success pixels survived failed result');
      }
    }
    fs.writeFileSync(path.join(__dirname, `panding-reuse-${process.argv.includes('--baseline') ? 'before' : 'after'}.json`), JSON.stringify({ rows, errors }, null, 2));
    console.log(JSON.stringify({ rows, errors }, null, 2));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
