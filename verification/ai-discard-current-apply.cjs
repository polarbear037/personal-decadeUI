const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const{chromium}=require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9222');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().endsWith('/app.html'));
  const report=await page.evaluate(async()=>{
   const{game,ui,lib,_status}=await import('/noname.js');
   window.__aiDiscardWatch?.stop();delete window.__aiDiscardWatch;
   const current=await import('/extension/十周年UI/src/ui/discard-motion-xinsha.js');
   const complete=current.updateXinshaDiscardMotion.toString().includes('if (remaining < 0.001) animation.finish()');
   const result={alreadyCurrent:complete,style:lib.config.extension_十周年UI_newDecadeStyle,active:ui.thrown.some(c=>c.getAnimations().some(a=>a.id==='xinsha-discard-motion'))};
   if(!complete){
    if(result.active||ui.thrown.length)throw new Error('Awaiting empty processing area; active flight is preserved');
    const next=await import('/extension/十周年UI/src/ui/discard-motion-xinsha.js?discard-continuation=20261127');
    const before={event:_status.event,selected:ui.selected.cards.slice(),hands:game.players.map(p=>p.countCards('h'))};
    const source=decadeUI.layout.updateDiscard.toString();
    if(!source.startsWith('updateDiscard('))throw new Error('Unexpected layout wrapper; refused to replace');
    decadeUI.layout.updateDiscard=new Function('ui','game','lib','decadeUI','updateXinshaDiscardMotion','finishXinshaDiscardMotion',`return ({${source}}).updateDiscard`)(ui,game,lib,decadeUI,next.updateXinshaDiscardMotion,next.finishXinshaDiscardMotion);
    Object.defineProperty(decadeUI.layout.updateDiscard,'_xinshaDiscardContinuation',{value:true});
    result.eventUnchanged=_status.event===before.event;
    result.selectionUnchanged=ui.selected.cards.length===before.selected.length&&ui.selected.cards.every((c,i)=>c===before.selected[i]);
    result.handsUnchanged=game.players.every((p,i)=>p.countCards('h')===before.hands[i]);
   }
   result.samplerPresent=!!window.__aiDiscardWatch;return result;
  });
  if(!report.alreadyCurrent){assert.equal(report.eventUnchanged,true);assert.equal(report.selectionUnchanged,true);assert.equal(report.handsUnchanged,true)}
  assert.equal(report.samplerPresent,false);
  fs.writeFileSync(path.join(__dirname,'ai-discard-current-apply-results.json'),JSON.stringify(report,null,2));console.log(report);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
