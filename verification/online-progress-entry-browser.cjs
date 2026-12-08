// 检查真实绘制亮带中心；旧实现即使定时/状态断言通过，仍会向左偏229设计单位。
const fs = require('node:fs');
const path = require('node:path');
const { server, chromium, assert, script } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const { PNG } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs'));
const baseline = process.argv.includes('--baseline');
const snapshot = path.resolve(__dirname, '../.codex-tmp/online-progress-entry-20261129/progress-bar-online.before.js');
const oldSource = baseline ? fs.readFileSync(snapshot, 'utf8') : null;
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel:'msedge', headless:true });
  const result = { baseline, cases:[], errors:[] };
  try {
    for (const scene of [
      { zoom:1, unit:2/3, height:27.5, parentScale:1 },
      { zoom:1.5, unit:2/3, height:27.5, parentScale:1 },
      { zoom:.8, unit:2/3, height:40, parentScale:1 },
      { zoom:1, unit:1, height:20, parentScale:1 },
      { zoom:1, unit:2/3, height:30, parentScale:.8 },
    ]) {
      const page = await browser.newPage({ viewport:{width:1440,height:900} });
      page.on('pageerror', error => result.errors.push(error.message));
      page.on('response', response => { if(response.status()>=400)result.errors.push(`${response.status()} ${response.url()}`); });
      await page.goto(`http://127.0.0.1:${server.address().port}/__card_verification__`);
      await page.addStyleTag({url:`http://127.0.0.1:${server.address().port}/layout/default/layout.css`});
      await page.evaluate(scene => {
        document.body.dataset.style='onlineUI';document.body.style.cssText=`margin:0;background:#33291f;zoom:${scene.zoom}`;
        document.body.innerHTML=`<div id="host" style="position:absolute;inset:0;transform:scale(${scene.parentScale});transform-origin:center center;"></div>`;
        window.lib={assetURL:location.origin+'/',config:{extension_十周年UI_newDecadeStyle:'onlineUI',extension_十周年UI_jindutiaoYangshi:'5',extension_十周年UI_jindutiaoST:'10',extension_十周年UI_jindutiaoSet:String(scene.height)},onover:[]};
        window._status={};window.callbacks=[];const nativeInterval=window.setInterval;
        window.setInterval=callback=>{callbacks.push(callback);return nativeInterval(()=>{},2147483647);};
      },scene);
      const source=baseline?'(function(){'+oldSource.replace(/^import[^;]*;\s*/gm,'').replace(/^export\s+(?=function)/gm,'')+'\nwindow.createOnlineProgress=createOnlineProgress;})();':script('extension/十周年UI/src/ui/progress-bar-online.js','window.createOnlineProgress=createOnlineProgress;');
      await page.addScriptTag({content:source});
      await page.evaluate(scene=>{
        window.probe=createOnlineProgress({id:'entry-probe',parent:document.getElementById('host')});window.bar=probe.bar;
        bar.style.setProperty('--online-progress-unit',scene.unit+'px');
        for(let i=0;i<568;i++)callbacks[0]();
      },scene);
      await page.waitForFunction(()=>bar.querySelector('img[src*="yuguangbaohe_play.png"]').style.display!=='none');
      await page.waitForTimeout(200);
      const buffer=await page.screenshot();
      const png=PNG.sync.read(buffer);
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,bright=0;
      for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++){
        const i=(y*png.width+x)*4;
        if(png.data[i]>235&&png.data[i+1]>235&&png.data[i+2]>205){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);bright++;}
      }
      assert.ok(bright>100,'屏幕中实际绘制入场白色亮带');
      const geometry=await page.evaluate(()=>{const r=bar.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
      const introLeft=await page.evaluate(()=>bar.querySelector('img[src*="yuguangbaohe_play.png"]').getBoundingClientRect().left);
      const originError=introLeft+400*scene.unit*scene.zoom*scene.parentScale-(geometry.x+geometry.width/2);
      const centerError=(left+right+1)/2-(geometry.x+geometry.width/2);
      const row={...scene,bar:geometry,brightBounds:{left,right,top,bottom},originError,centerError};result.cases.push(row);
      if(scene.zoom===1&&scene.unit===2/3&&scene.parentScale===1)fs.writeFileSync(path.join(__dirname,`online-progress-entry-align-${baseline?'before':'after'}.png`),buffer);
      if(baseline)assert.ok(centerError < -100*scene.zoom*scene.parentScale,'旧条复现明显左偏');
      else {
        assert.ok(Math.abs(originError)<.1,`原骨骼零点须对齐条中心，误差${originError}`);
        // 原图亮带含不对称的左端装饰，不以白色像素外框替代骨骼锚点。
        assert.ok(Math.abs(centerError)<15*scene.unit*scene.zoom*scene.parentScale+1,`可见亮带不再整体左偏，误差${centerError}`);
      }
      await page.waitForFunction(()=>bar.dataset.onlineProgress==='reserve');
      const reserve=await page.evaluate(()=>{const fill=bar.children[3].children[1].getBoundingClientRect();return {left:fill.left,width:fill.width};});
      assert.ok(Math.abs(reserve.left-(geometry.x+42*scene.unit*scene.zoom*scene.parentScale))<1);
      assert.ok(Math.abs(reserve.width-691*scene.unit*scene.zoom*scene.parentScale)<1);
      await page.evaluate(()=>probe.dispose());await page.close();
    }
    assert.deepEqual(result.errors,[]);
    fs.writeFileSync(path.join(__dirname,`online-progress-entry-${baseline?'before':'results'}.json`),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
