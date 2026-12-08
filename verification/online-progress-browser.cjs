const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { PNG } = require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs'));
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const baseline = process.argv.includes('--baseline');
const provenance=require('./online-progress-source.json');
for(const file of [...provenance.frames,...provenance.clips])assert.equal(createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,'..',file.file))).digest('hex'),file.sha256,file.file);
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const result = { baseline, errors: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) result.errors.push(`${response.status()} ${response.url()}`); });
    await page.goto(`http://127.0.0.1:${server.address().port}/__card_verification__`);
    await page.addStyleTag({ url: `http://127.0.0.1:${server.address().port}/layout/default/layout.css` });
    await page.evaluate(origin => {
      document.body.dataset.style = 'onlineUI'; document.body.style.cssText = 'margin:0;background:#33291f';
      document.body.innerHTML = '<div id="window" style="position:absolute;inset:0"><div id="arena" style="position:absolute;inset:0"></div></div>';
      window.lib = { assetURL: origin+'/', config: { extension_十周年UI_newDecadeStyle:'onlineUI', extension_十周年UI_jindutiaoYangshi:'5', extension_十周年UI_jindutiaoST:'10', extension_十周年UI_jindutiaoSet:'27.5' }, onover:[] };
      window.game = {}; window._status = {}; window.get = {}; window.ui = { window:document.getElementById('window'), arena:document.getElementById('arena') };
      const nativeInterval = window.setInterval;
      window.fakeTimers=true;
      window.setInterval = (callback, delay) => { if(!fakeTimers)return nativeInterval(callback,delay);callbacks.push(callback);return nativeInterval(() => {},2147483647); };
      window.makeProbe = (isolated = true) => {
        window.probe?.dispose(); document.getElementById('jindutiaopl')?._decadeProgressDispose?.();
        window.callbacks = [];window.fakeTimers=true;
        window.probe = game.Jindutiaoplayer(isolated ? {id:'online-probe',parent:ui.window}:undefined);
        window.bar = isolated ? probe.bar : document.getElementById('jindutiaopl');
      };
    }, `http://127.0.0.1:${server.address().port}`);
    if (!baseline) await page.addScriptTag({ content: script('extension/十周年UI/src/ui/progress-bar-online.js','window.createOnlineProgress=createOnlineProgress;') });
    const old = baseline ? execFileSync('git',['show','HEAD:src/ui/progress-bar.js'],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'}).replace(/^import .*;\r?\n/gm,'').replace(/^export .*;\r?$/gm,'')+'\nm();' : script('extension/十周年UI/src/ui/progress-bar.js','m();');
    await page.addScriptTag({ content: old });
    await page.evaluate(() => makeProbe());
    result.normal = await page.evaluate(async () => {
      await Promise.all([...bar.querySelectorAll('img')].map(img => img.decode()));
      const fill = bar.querySelector('div'), img = fill?.querySelector('img');
      return { width:bar.getBoundingClientRect().width,height:bar.getBoundingClientRect().height,src:img?.src,canvas:document.querySelectorAll('canvas').length };
    });
    if (baseline) {
      assert.equal(result.normal.width,568);
      result.exhausted = await page.evaluate(() => { for(let i=0;i<568;i++)callbacks[0]();return {removed:!bar.isConnected,moon:bar.dataset.yjcmMoonProgress==='true'}; });
      assert.deepEqual(result.exhausted,{removed:true,moon:false});
    } else {
      assert.ok(Math.abs(result.normal.width-748*2/3)<.02); assert.ok(Math.abs(result.normal.height-20*2/3)<.02);
      assert.match(result.normal.src,/sliderBar_bar_newgame.png$/); assert.equal(result.normal.canvas,0);
      result.crop = await page.evaluate(() => { for(let i=0;i<284;i++)callbacks[0]();const fill=bar.children[1],image=fill.querySelector('img');return {width:fill.getBoundingClientRect().width,image:image.getBoundingClientRect().width,headLeft:parseFloat(getComputedStyle(bar.children[2]).left)}; });
      assert.ok(Math.abs(result.crop.image-result.crop.width*2)<.02); assert.ok(Math.abs(result.crop.headLeft-(1+373+5-67)*2/3)<.02);
      await page.screenshot({ path:path.join(__dirname,'online-progress-normal.png') });
      await page.evaluate(() => { for(let i=0;i<284;i++)callbacks[0](); });
      await page.waitForFunction(() => bar.dataset.onlineProgress==='entry' && bar.querySelector('img[src*="yuguangbaohe_play.png"]').style.display!=='none');
      const entryAt = Date.now();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => bar.dataset.onlineProgress),'entry');
      await page.screenshot({ path:path.join(__dirname,'online-progress-entry.png') });
      await page.waitForFunction(() => bar.dataset.onlineProgress==='reserve');
      result.entryDuration = Date.now()-entryAt; assert.ok(result.entryDuration>=450);
      result.reserve = await page.evaluate(() => { callbacks[1]();const host=bar.children[3],fill=host.children[1],flame=host.children[3];return {remaining:fill.data,width:fill.getBoundingClientRect().width,flame:parseFloat(getComputedStyle(flame).left),image:flame.src}; });
      assert.ok(Math.abs(result.reserve.remaining-(1-1/2840))<1e-9);
      assert.ok(Math.abs(result.reserve.flame-(42+691*result.reserve.remaining-19)*2/3)<.02);
      assert.match(result.reserve.image,/yuguangbaohe_play3.png$/);
      await page.screenshot({ path:path.join(__dirname,'online-progress-reserve.png') });
      // 截取真实 APNG 的两个时刻，确认循环特效发生变化。
      const frames=[]; for(let i=0;i<2;i++){ frames.push(await page.locator('#online-probe').screenshot()); await page.waitForTimeout(180); }
      assert.notDeepEqual(frames[0],frames[1]);
      result.stop = await page.evaluate(() => { for(let i=0;i<2800;i++)callbacks[1]();return {state:bar.dataset.onlineProgress,remaining:bar.children[3].children[1].data,timer:probe.timer}; });
      assert.deepEqual(result.stop,{state:'stopped',remaining:.05,timer:null});
      await page.evaluate(()=>bar.remove());
      await page.waitForFunction(()=>!bar._decadeProgressDispose);
      result.stoppedRemoval=true;
      await page.evaluate(()=>makeProbe());
      await page.evaluate(() => { document.body.dataset.style='othersOff';lib.config.extension_十周年UI_newDecadeStyle='othersOff'; });
      await page.waitForFunction(() => !bar.isConnected);
      result.styleCleanup=true;
      // 一将及其他风格仍走原版共用入口。
      result.isolation=[];
      for(const style of ['othersOff','on','onlineUI']) {
        const state=await page.evaluate(style=>{lib.config.extension_十周年UI_newDecadeStyle=style;lib.config.extension_十周年UI_jindutiaoYangshi=style==='onlineUI'?'4':'5';makeProbe();const result={style,online:!!bar.dataset.onlineProgress,moon:!!bar.querySelector('img[src*="newTimeBar"]')};probe.dispose();return result;},style);
        assert.equal(state.online,false);result.isolation.push(state);
      }
      await page.evaluate(() => {lib.config.extension_十周年UI_newDecadeStyle='onlineUI';lib.config.extension_十周年UI_jindutiaoYangshi='5';makeProbe();for(let i=0;i<568;i++)callbacks[0]();probe.dispose();});
      await page.waitForTimeout(650);
      assert.equal(await page.evaluate(() => document.querySelectorAll('[data-online-progress]').length),0);
      result.entryCancellation=true;
      result.repeatedEntry=[];
      for(let repeat=0;repeat<2;repeat++){
        await page.evaluate(()=>{makeProbe();for(let i=0;i<568;i++)callbacks[0]();});
        await page.waitForFunction(()=>bar.querySelector('img[src*="yuguangbaohe_play.png"]').style.display!=='none');
        await page.waitForTimeout(200);
        const pixels=PNG.sync.read(await page.screenshot());let bright=0;
        for(let i=0;i<pixels.data.length;i+=4)if(pixels.data[i]>220&&pixels.data[i+1]>220&&pixels.data[i+2]>180)bright++;
        assert.ok(bright>100,'重复进入仍重播白色入场，而非停在缓存末帧');result.repeatedEntry.push(bright);
        await page.evaluate(()=>probe.dispose());
      }
      // 真实计时器：普通耗尽→演出→储备开始→取消，不能仅手动调回调。
      await page.evaluate(() => {window.fakeTimers=false;lib.config.extension_十周年UI_jindutiaoST='1';window.real=game.Jindutiaoplayer({id:'real-progress',parent:ui.window});});
      await page.waitForFunction(() => real.bar.dataset.onlineProgress==='reserve',null,{timeout:6500});
      const before = await page.evaluate(() => real.bar.children[3].children[1].data);
      await page.waitForTimeout(80);
      assert.ok(await page.evaluate(before => real.bar.children[3].children[1].data<before,before));
      await page.evaluate(() => real.bar.remove());
      await page.waitForFunction(() => real.timer===null);
      result.realTimer=true;
      await page.evaluate(() => {makeProbe(false);for(const fn of lib.onover)fn();});
      assert.equal(await page.evaluate(() => !bar.isConnected&&!window.timer),true);
      result.gameOver=true;
    }
    assert.deepEqual(result.errors,[]);
    fs.writeFileSync(path.join(__dirname,`online-progress-${baseline?'before':'results'}.json`),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
