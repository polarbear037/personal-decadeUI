const fs = require('node:fs');
const path = require('node:path');
const { server, chromium, assert } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const { PNG } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pngjs'));
const baseline = process.argv.includes('--baseline');
const electron = process.argv.includes('--electron');
const output = path.join(__dirname, '../.codex-tmp/dialog-center-seam');
fs.mkdirSync(output,{recursive:true});
function pixel(png, x, y) { return [...png.data.subarray((Math.round(y)*png.width+Math.round(x))*4,(Math.round(y)*png.width+Math.round(x))*4+3)]; }
function spike(png, x, y, horizontal) {
  const before=pixel(png,x-(horizontal?0:3),y-(horizontal?3:0)), after=pixel(png,x+(horizontal?0:3),y+(horizontal?3:0));
  return Math.max(...pixel(png,x,y).map((v,i)=>v-(before[i]+after[i])/2));
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=electron?await chromium.connectOverCDP('http://127.0.0.1:9222'):await chromium.launch({channel:'msedge',headless:true});
  let frameElement;
  const results={baseline,options:[],tooltips:[],errors:[]};
  try {
    for(const deviceScaleFactor of electron?[1]:[1,2]) {
      let page;
      if(electron){const live=browser.contexts()[0].pages().find(p=>p.url().includes('/app.html'));await live.evaluate(()=>{const f=document.createElement('iframe');f.id='codex-dialog-seam-probe';f.style.cssText='position:fixed;left:0;top:0;width:1440px;height:900px;border:0;z-index:2147483647;zoom:1;';document.documentElement.append(f);});frameElement=live.locator('#codex-dialog-seam-probe');page=await(await frameElement.elementHandle()).contentFrame();}
      else {page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor});
      page.on('pageerror',e=>results.errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')results.errors.push(m.text());});}
      const screenshot=()=> (electron?frameElement:page).screenshot();
      await page.goto(origin+'/__card_verification__');
      await page.setContent('<body data-style="onlineUI"><div id="window"><div class="lei-ol-option-layer"><section class="lei-ol-option-panel"></section></div></div></body>');
      for(const css of ['layout/default/layout.css','extension/雷的ol/css/ol/optionListBeautify.css','extension/十周年UI/src/styles/dialog-online.css','extension/十周年UI/src/styles/online-tooltip.css'])await page.addStyleTag({url:origin+'/'+css});
      await page.addStyleTag({content:'html,body{margin:0;width:100%;height:100%;background:#b5a27b}#window{position:absolute;inset:0;width:100%;height:100%}.lei-ol-option-panel{top:20px;bottom:auto}*,*::before,*::after{transition:none!important}'});
      if(baseline)await page.addStyleTag({content:`body[data-style="onlineUI"] #window>.lei-ol-option-layer>.lei-ol-option-panel::before{left:auto;right:50%;width:873px;background-image:url("${origin}/extension/雷的ol/image/ol/option-list/skill2025_bg_big.png")}body[data-style="onlineUI"] #window>.lei-ol-option-layer>.lei-ol-option-panel::after{content:''}body[data-style="onlineUI"] .decade-official-tooltip[style*="--scale9-background"]::before{background:none}body[data-style="onlineUI"] .decade-official-card-tooltip[style*="--scale9-background"]::before{border:28px solid transparent;border-image:url("${origin}/extension/十周年UI/image/ui/tooltip/tool_tips_bg.png") 28 fill stretch}body[data-style="onlineUI"] .decade-official-skill-tooltip[style*="--scale9-background"]::before{border:29px solid transparent;border-image:url("${origin}/extension/十周年UI/image/ui/tooltip/tip_bg.png") 29 29 29 31 fill stretch}`});
      await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('link')].map(l=>l.sheet?null:new Promise(r=>l.onload=r)));const img=new Image();img.src=getComputedStyle(document.querySelector('section'),'::before').backgroundImage.slice(5,-2);await img.decode();});
      for(const zoom of [1,1.25,1.5288461538461537])for(const scale of [.8,1.1]) {
        await page.evaluate(({zoom,scale})=>{document.body.style.zoom=zoom;document.querySelector('section').style.setProperty('--lei-choice-scale',scale);},{zoom,scale});
        const center=await page.locator('section').evaluate(e=>{const r=e.getBoundingClientRect();return (r.left+r.width/2)*devicePixelRatio;});
        const bytes=await screenshot(), png=PNG.sync.read(bytes);let maxSpike=0;
        for(let y=200*deviceScaleFactor;y<400*deviceScaleFactor;y++)for(let x=Math.floor(center)-1;x<=Math.ceil(center)+1;x++)maxSpike=Math.max(maxSpike,spike(png,x,y,false));
        results.options.push({deviceScaleFactor,zoom,scale,maxSpike});
        if(deviceScaleFactor===1&&zoom===1.5288461538461537&&scale===.8)fs.writeFileSync(path.join(output,`options-${baseline?'before':'after'}.png`),bytes);
      }
      await page.evaluate(()=>{document.querySelector('.lei-ol-option-layer').remove();document.body.style.zoom='1';window.lib={config:{extension_十周年UI_newDecadeStyle:'onlineUI'}};window.ui={window:document.querySelector('#window')};});
      await page.addScriptTag({type:'importmap',content:JSON.stringify({imports:{noname:'data:text/javascript,export const lib=window.lib,ui=window.ui;'}})});
      await page.evaluate(async origin=>{window.tips=await import(origin+'/extension/十周年UI/src/ui/officialTooltip.js');},origin);
      for(const kind of ['skill','card'])for(const zoom of [1,1.25,1.5288461538461537]) {
        const geometry=await page.evaluate(async({kind,zoom})=>{
          document.body.style.zoom=zoom;ui.window.replaceChildren();const host=document.createElement('div');host.className='decade-official-tooltip-host';host.style.cssText='position:absolute;left:30.333px;top:30.333px;';host.dataset.decadeTooltip=kind;ui.window.append(host);
          const panel=tips.createOfficialTooltip(kind,kind==='skill'?'辨琴':'杀','出牌阶段限一次，你可令所有有手牌的角色同时展示一张手牌，然后你弃置其中以点亮乐谱的牌。获得其余其他角色展示的牌。');host.append(panel);
          await document.fonts.ready;tips.layoutOfficialTooltip(host);await panel._decadeBackgroundReady;
          panel.querySelectorAll(':scope>*').forEach(e=>e.style.visibility='hidden');
          const r=panel.getBoundingClientRect(),s=r.width/panel.offsetWidth;
          return {x:r.x*devicePixelRatio,y:r.y*devicePixelRatio,width:r.width*devicePixelRatio,height:r.height*devicePixelRatio,inset:(kind==='skill'?29:28)*s*devicePixelRatio,ready:!!panel.style.getPropertyValue('--scale9-background')};
        },{kind,zoom});
        const bytes=await screenshot(),png=PNG.sync.read(bytes);let maxSpike=0;
        // 检查四条切片交界的平坦内部，避开素材本身的角饰与描边。
        for(const y of [geometry.y+geometry.inset,geometry.y+geometry.height-geometry.inset])for(let yy=Math.floor(y)-1;yy<=Math.ceil(y)+1;yy++)for(let x=Math.ceil(geometry.x+geometry.width*.3);x<geometry.x+geometry.width*.7;x++)maxSpike=Math.max(maxSpike,spike(png,x,yy,true));
        for(const x of [geometry.x+geometry.inset,geometry.x+geometry.width-geometry.inset])for(let xx=Math.floor(x)-1;xx<=Math.ceil(x)+1;xx++)for(let y=Math.ceil(geometry.y+geometry.height*.35);y<geometry.y+geometry.height*.65;y++)maxSpike=Math.max(maxSpike,spike(png,xx,y,false));
        results.tooltips.push({kind,zoom,deviceScaleFactor,maxSpike,ready:geometry.ready});
        if(deviceScaleFactor===1&&zoom===1.5288461538461537)fs.writeFileSync(path.join(output,`${kind}-${baseline?'before':'after'}.png`),bytes);
      }
      await page.evaluate(()=>document.body.dataset.style='othersOff');
      const isolation=await page.evaluate(()=>getComputedStyle(document.querySelector('.decade-official-tooltip'),'::before').backgroundImage);
      assert.equal(isolation,'none','Online合成样式不应用于一将');
      if(electron){await frameElement.evaluate(e=>e.remove());frameElement=null;}else await page.close();
    }
    fs.writeFileSync(path.join(output,`results-${electron?'electron-':''}${baseline?'before':'after'}.json`),JSON.stringify(results,null,2));
    console.log(JSON.stringify(results));assert.deepEqual(results.errors,[]);
    if(baseline)assert(results.options.some(r=>r.maxSpike>10),'旧版须复现选项底图中央亮缝');
    else {assert(results.options.every(r=>r.maxSpike<=3),'选项底图中央不能有亮缝');assert(results.tooltips.every(r=>r.ready&&r.maxSpike<=3),'浮窗九宫格边界不能有亮缝');}
  }finally{if(frameElement)await frameElement.evaluate(e=>e.remove());await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
