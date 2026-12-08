const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs'));
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const evidence = require('./moon-progress-relative-source.json');
const dpr = Number(process.argv.find(arg => arg.startsWith('--dpr='))?.slice(6)) || 1;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .12, `${message}: ${actual} != ${expected}`);

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const result = { dpr, geometry: [], seams: [], errors: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor:dpr });
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    await page.goto(origin + '/__card_verification__');
    await page.addStyleTag({ url: origin + '/layout/default/layout.css' });
    await page.evaluate(origin => {
      document.body.style.cssText = 'margin:0;background:#18364c;width:100%;height:100%';
      document.body.innerHTML = '<div id="window" style="position:absolute;inset:0"><div id="arena" class="decadeUI" style="position:absolute;inset:0"></div></div>';
      window.lib = { assetURL: origin + '/', config: {}, onover: [] }; window.game = {}; window._status = {}; window.get = {};
      window.ui = { window: document.getElementById('window'), arena: document.getElementById('arena') };
      window.timers = new Map(); window.timerSequence = 0;
      window.activeGeometryObservers = new Set(); const NativeResizeObserver=window.ResizeObserver;
      window.ResizeObserver = class extends NativeResizeObserver {
        constructor(callback) { super(callback);activeGeometryObservers.add(this); }
        disconnect() { activeGeometryObservers.delete(this);super.disconnect(); }
      };
      window.setInterval = callback => { const id = ++timerSequence; timers.set(id, callback); return id; }; window.clearInterval = id => timers.delete(id);
      window.settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.box = node => { const r = node.getBoundingClientRect(); return { left:r.left, top:r.top, width:r.width, height:r.height, bottom:r.bottom }; };
      window.setupBar = scene => {
        window.probe?.dispose();
        document.body.style.zoom = scene.zoom;
        document.body.dataset.style = scene.style;
        document.documentElement.style.setProperty('--dui-progress-width', scene.width + 'px');
        document.body.style.setProperty('--yjcm-unit', '1px');
        document.body.style.setProperty('--yjcm-progress-height', scene.height);
        document.body.style.setProperty('--yjcm-progress-factor-x', scene.factor);
        Object.assign(lib.config, { extension_十周年UI_newDecadeStyle:scene.style, extension_十周年UI_jindutiaoYangshi:scene.style==='onlineUI'?'5':'4', extension_十周年UI_jindutiaoSet:scene.bottom, extension_十周年UI_jindutiaoST:'200' });
        window.probe = game.Jindutiaoplayer({id:'relative-probe',parent:ui.window}); window.bar = probe.bar;
        bar.style.left = scene.left; bar.style.height = scene.height + 'px';
        if(scene.style==='othersOff')bar.style.setProperty('--dui-normal-progress-height',scene.height+'px');
      };
      window.reserveParts = () => bar.dataset.onlineProgress ? { fill:bar.children[3].children[1], bg:bar.children[3].children[0] } : { fill:bar.firstElementChild, bg:[...bar.children].find(node=>node.tagName==='IMG') };
    }, origin);
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/progress-bar-online.js', 'window.createOnlineProgress=createOnlineProgress;') });
    await page.addScriptTag({ content: script('extension/十周年UI/src/ui/progress-bar.js', 'm();') });
    for (const style of ['othersOff', 'onlineUI']) for (const width of [360, 600, 913.5]) for (const height of [8, 17, 24.5]) {
      const index = result.geometry.length;
      const scene = { style, width, height, zoom:[1,1.25,1.5][index%3], bottom:index%2?'18.5':'31', left:index%2?'43%':'50%', factor:index%2?1.25:1 };
      await page.evaluate(scene => setupBar(scene), scene);
      await page.evaluate(() => settle());
      const normal = await page.evaluate(() => box(bar));
      await page.evaluate(() => {const tick=timers.get(probe.timer);for(let i=0;i<(bar.dataset.onlineProgress?568:449);i++)tick();});
      if (style === 'onlineUI') {
        await page.waitForFunction(() => bar.querySelector('img[src*="yuguangbaohe_play.png"]').style.display !== 'none');
        const origin = await page.evaluate(() => box(bar.querySelector('img[src*="yuguangbaohe_play.png"]')));
        near(origin.left + origin.width * 400 / 799, normal.left + normal.width / 2, 'OL入场横向原点');
        near(origin.top + origin.height * 59 / 114, normal.top + normal.height * 9 / 15, 'OL入场纵向原点');
        await page.waitForFunction(() => bar.dataset.onlineProgress === 'reserve');
      }
      await page.evaluate(() => settle());
      const moon = await page.evaluate(() => { const {fill,bg}=reserveParts();return {anchor:box(bar),fill:box(fill),bg:box(bg)}; });
      for (const key of Object.keys(normal)) near(moon.anchor[key], normal[key], '普通条基准不随阶段改变 ' + key);
      if (style === 'othersOff') {
        const relation = evidence.xinsha.relation;
        near(moon.fill.width, normal.width * relation.moon[0] / relation.normal[0] / scene.factor, '一将月光宽度');
        near(moon.fill.height, normal.height * relation.moon[1] / relation.normal[1], '一将月光高度');
        near(moon.fill.left + moon.fill.width/2, normal.left+normal.width/2, '一将居中'); near(moon.fill.bottom,normal.bottom,'一将共用底部锚点');
        near(moon.bg.width,moon.fill.width*522/520,'一将底图宽度'); near(moon.bg.height,moon.fill.height*28/26,'一将底图高度');
        near(moon.bg.top,moon.fill.top-normal.height/17,'一将底图上缘');
      } else {
        const relation = evidence.online.relation;
        near(moon.fill.width,normal.width*relation.moon_fill[2]/relation.normal[0],'OL月光填充宽度');
        near(moon.fill.height,normal.height*relation.moon_fill[3]/relation.normal[1],'OL月光填充高度');
        near(moon.fill.left,normal.left+normal.width*42/748,'OL左留边'); near(moon.fill.top,normal.top,'OL填充顶边');
        near(moon.bg.top,normal.top-normal.height*6/15,'OL背景上移'); near(moon.bg.height,normal.height*28/15,'OL背景高度');
        assert.equal(await page.evaluate(()=>bar.children[3].querySelectorAll('canvas').length),2);
      }
      // 月光阶段继续调整普通条宽高/位置，布局必须从新基准派生，倒计时不能重置。
      const changed = await page.evaluate(async () => {
        const {fill}=reserveParts();const data=fill.data,timer=probe.timer;
        document.documentElement.style.setProperty('--dui-progress-width','750.5px');bar.style.height='20.5px';bar.style.bottom='22.5%';
        if(!bar.dataset.onlineProgress)bar.style.setProperty('--dui-normal-progress-height','20.5px');
        await settle();return {anchor:box(bar),fill:box(fill),dataUnchanged:fill.data===data,timerUnchanged:probe.timer===timer};
      });
      assert.equal(changed.dataUnchanged,true);assert.equal(changed.timerUnchanged,true);
      near(changed.fill.height,changed.anchor.height*(style==='othersOff'?26/17:11/15),'调整后的高度');
      near(changed.fill.width,changed.anchor.width*(style==='othersOff'?520/501/scene.factor:691/748),'调整后的宽度');
      await page.evaluate(()=>{const tick=timers.get(probe.timer);for(let i=0;i<3000;i++)tick();});
      assert.equal(await page.evaluate(()=>probe.timer===null),true);
      assert.equal(await page.evaluate(()=>bar.isConnected),true);
      result.geometry.push({scene,normal,moon,changed});
    }

    // 直接检查2D合成图的切片边界：与中心原像素相同颜色的连接像素不得透出底色。
    for (const width of [360.5,600,913.5]) for (const zoom of [1,1.25,1.5]) {
      await page.evaluate(scene=>setupBar(scene),{style:'onlineUI',width,height:15,zoom,bottom:'40',left:'50%',factor:1});
      await page.evaluate(()=>{const tick=timers.get(probe.timer);for(let i=0;i<568;i++)tick();});
      await page.waitForFunction(()=>bar.dataset.onlineProgress==='reserve');
      const sample = await page.evaluate(async () => {
        await settle();const {fill,bg}=reserveParts();bg.style.visibility='hidden';bar.querySelector('img[src*="play3"]').style.visibility='hidden';
        const canvas=fill.querySelector('canvas'),ctx=canvas.getContext('2d');
        const row=Math.floor(canvas.height/2),pixels=ctx.getImageData(0,row,canvas.width,1).data;
        const edge=Math.round(11*parseFloat(getComputedStyle(bar).width)/748);
        const alpha=[...Array(Math.max(1,canvas.width-edge*2)).keys()].map(i=>pixels[(i+edge)*4+3]);
        return {box:box(fill),canvas:[canvas.width,canvas.height],minAlpha:Math.min(...alpha),maxAlpha:Math.max(...alpha),border:getComputedStyle(fill).borderImageSource};
      });
      assert.equal(sample.border,'none');assert.equal(sample.minAlpha,sample.maxAlpha,'填充中段包含切片透明缝');
      const png=PNG.sync.read(await page.screenshot({scale:'css',path:width===600&&zoom===1.25?path.join(__dirname,`moon-progress-seam-after${dpr===1?'':'-dpr'+dpr}.png`):undefined}));
      const y=Math.floor(sample.box.top+sample.box.height/2);
      const center=Math.floor(sample.box.left+sample.box.width/2);
      const color=Array.from(png.data.slice((y*png.width+center)*4,(y*png.width+center)*4+3));
      for(const boundary of [sample.box.left+11*width/748*zoom,sample.box.left+sample.box.width-11*width/748*zoom]) {
        const x=Math.round(boundary);for(let dx=-1;dx<=1;dx++) {
          const pixel=Array.from(png.data.slice((y*png.width+x+dx)*4,(y*png.width+x+dx)*4+3));
          assert.ok(pixel.every((value,i)=>Math.abs(value-color[i])<12),`屏幕切片边界出现接缝: ${pixel}/${color}`);
        }
      }
      await page.evaluate(() => {
        const {fill}=reserveParts(); fill.querySelector('canvas').style.visibility='hidden';
        const cap='calc(11 * var(--online-progress-x))';
        Object.assign(fill.style,{borderStyle:'solid',borderColor:'transparent',borderWidth:`0 ${cap}`,borderImageSource:`url("${lib.assetURL}extension/十周年UI/image/ui/progress/online/self_old_excountdown_bar.png")`,borderImageSlice:'0 11 fill',borderImageWidth:`0 ${cap}`});
      });
      const old=PNG.sync.read(await page.screenshot({scale:'css',path:width===600&&zoom===1.25?path.join(__dirname,`moon-progress-seam-before${dpr===1?'':'-dpr'+dpr}.png`):undefined}));
      let oldBoundaryError=0,newBoundaryError=0;
      for(const boundary of [sample.box.left+11*width/748*zoom,sample.box.left+sample.box.width-11*width/748*zoom])for(let dx=-1;dx<=1;dx++) {
        const x=Math.round(boundary)+dx;
        for(let c=0;c<3;c++) { oldBoundaryError+=Math.abs(old.data[(y*old.width+x)*4+c]-color[c]);newBoundaryError+=Math.abs(png.data[(y*png.width+x)*4+c]-color[c]); }
      }
      result.seams.push({width,zoom,...sample,oldBoundaryError,newBoundaryError});
    }
    await page.evaluate(()=>probe.dispose());
    assert.equal(await page.evaluate(()=>timers.size),0);
    assert.equal(await page.evaluate(()=>activeGeometryObservers.size),0);
    assert.deepEqual(result.errors,[]);
    fs.writeFileSync(path.join(__dirname,`moon-progress-relative${dpr===1?'':'-dpr'+dpr}-results.json`),JSON.stringify(result,null,2)+'\n');
    console.log(`PASS: ${result.geometry.length} official-relative layouts, ${result.seams.length} seam pixel checks, live settings, 5% stop and cleanup`);
  } finally { await browser.close();server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
