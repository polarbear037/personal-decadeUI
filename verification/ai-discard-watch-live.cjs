const fs = require('node:fs'), path = require('node:path');
const { chromium } = require(path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async () => {
 const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
 try {
  const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().endsWith('/app.html'));
  if (process.argv.includes('--collect')) {
   const data = await page.evaluate(() => { const w=window.__aiDiscardWatch; if(!w)return null; w.stop(); const result={rows:w.rows,layouts:w.layouts}; delete window.__aiDiscardWatch; return result; });
   if (!data) { console.log('AI_DISCARD_WATCH_NOT_PRESENT: document reloaded or sampler already collected'); return; }
   fs.writeFileSync(path.join(__dirname,'ai-discard-live-before.json'), JSON.stringify(data,null,2));
   console.log(JSON.stringify({animations:data?.rows.length,layouts:data?.layouts.length})); return;
  }
  await page.evaluate(async () => {
   const {ui, _status} = await import('/noname.js');
   window.__aiDiscardWatch?.stop();
   const animate = Element.prototype.animate, update = decadeUI.layout.updateDiscard;
   const ids = new WeakMap(); let sequence = 0;
   const id = card => { if (!ids.has(card)) ids.set(card, ++sequence); return ids.get(card); };
   const data = window.__aiDiscardWatch = { rows: [], layouts: [] };
   function wrappedAnimate(frames, options) {
    if (this.classList.contains('thrown') && Array.isArray(frames) && frames.length === 61 && data.rows.length < 400) {
     data.rows.push({ at: performance.now(), id: id(this), name: this.name, inline: this.style.transform,
      duration: options.duration, from: frames[0].transform, to: frames.at(-1).transform,
      previous: this.getAnimations().map(a => ({id:a.id,time:a.currentTime,start:a.startTime,duration:a.effect.getTiming().duration})),
      event: _status.event?.name, stack: new Error().stack });
    }
    return animate.apply(this, arguments);
   }
   function wrappedUpdate() {
    if (ui.thrown.length && data.layouts.length < 300) data.layouts.push({at:performance.now(),event:_status.event?.name,
     actor:_status.event?.player?.name,
     cards:ui.thrown.map(card => ({id:id(card),name:card.name,inline:card.style.transform,classes:card.className,
      animations:card.getAnimations().map(a=>({id:a.id,time:a.currentTime,start:a.startTime,state:a.playState,duration:a.effect.getTiming().duration,frames:a.effect.getKeyframes().filter((_,i,a)=>i===0||i===a.length-1)}))})),stack:new Error().stack});
    return update.apply(this, arguments);
   }
   Element.prototype.animate = wrappedAnimate; decadeUI.layout.updateDiscard = wrappedUpdate;
   data.stop = () => { if (Element.prototype.animate === wrappedAnimate) Element.prototype.animate = animate;
    if (decadeUI.layout.updateDiscard === wrappedUpdate) decadeUI.layout.updateDiscard = update; clearTimeout(data.timer); };
   data.timer = setTimeout(data.stop, 300000);
  });
  console.log('AI_DISCARD_WATCH_READY');
  if (process.argv.includes('--start')) return;
  await new Promise(resolve => setTimeout(resolve, 45000));
  const data = await page.evaluate(() => { const w=window.__aiDiscardWatch; w.stop(); const result={rows:w.rows,layouts:w.layouts}; delete window.__aiDiscardWatch; return result; });
  fs.writeFileSync(path.join(__dirname,'ai-discard-live-before.json'), JSON.stringify(data,null,2));
  console.log(JSON.stringify({animations:data.rows.length,layouts:data.layouts.length,repeated:data.rows.filter((r,i,a)=>a.findIndex(x=>x.id===r.id)!==i).map(r=>({id:r.id,at:r.at,from:r.from,to:r.to,duration:r.duration}))}));
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
