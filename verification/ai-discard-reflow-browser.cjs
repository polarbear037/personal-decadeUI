const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {server,chromium,seed}=require('./online-player-tips-browser.cjs');
const {dependencies}=require('./xinsha-prompt-engine.cjs');
const baseline=process.argv.includes('--baseline');
(async()=>{
 Object.assign(seed,{mode:'identity',characters:['standard'],cards:['standard','extra'],extension_十周年UI_newDecadeStyle:'othersOff',game_speed:'vfast'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'msedge',headless:true});const report={cases:[],errors:[]};
 try{
  const page=await browser.newPage({viewport:{width:1638,height:919}});
  page.on('pageerror',e=>report.errors.push(e.stack));page.on('dialog',d=>d.accept());
  await dependencies(page);
  if(baseline){const source=require('node:child_process').execFileSync('git',['show','87644c334f52ea2318df6e04ec3f20b5ef29da04'],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});await page.route('**/discard-motion-xinsha.js',r=>r.fulfill({contentType:'text/javascript',body:source}))}
  for(const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js','stackframe@1.3.4/node_modules/stackframe/stackframe.js','error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js','stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']){
   if(/as __require/.test(fs.readFileSync(path.resolve(__dirname,'../../../node_modules/.pnpm',file),'utf8')))await page.unroute('**/node_modules/.pnpm/'+file);
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
  await page.locator('#arena>.player').nth(1).waitFor({state:'attached',timeout:45000});
  await page.evaluate(async()=>{
   const{game,ui,lib,_status}=await import('/noname.js');
   const m=await import('/extension/十周年UI/src/ui/discard-motion-xinsha.js');
   const probe=window.aiDiscardProbe={cases:[],done:false};let active,seq=0;const ids=new WeakMap();
   const id=c=>{if(!ids.has(c))ids.set(c,++seq);return ids.get(c)};
   const animate=Element.prototype.animate;
   Element.prototype.animate=function(frames,options){
    const a=animate.apply(this,arguments);
    if(active&&this.classList.contains('thrown')&&frames.length===61){
     const row={id:id(this),at:performance.now()-active.start,duration:options.duration,from:frames[0].transform,to:frames.at(-1).transform};
     active.animations.push(row);a.addEventListener('cancel',()=>{row.cancelled=true;row.cancelledBeforeFinish=!row.finished});a.addEventListener('finish',()=>row.finished=true);
    }
    return a;
   };
   const update=decadeUI.layout.updateDiscard;
   decadeUI.layout.updateDiscard=function(){
    if(active)active.layouts.push({at:performance.now()-active.start,cards:ui.thrown.map(c=>({id:id(c),target:c.style.transform,classes:c.className})),stack:new Error().stack});
    return update.apply(this,arguments);
   };
   lib.skill._ai_discard_probe={trigger:{global:'phaseUseBegin'},forced:true,silent:true,charlotte:true,firstDo:true,priority:Infinity,filter:()=>!probe.started,
    async content(){
     probe.started=true;for(const player of game.players){player.init('caocao');player.removeSkills(player.getSkills())}
     const actor=game.players.find(p=>p!==game.me),wait=ms=>new Promise(r=>setTimeout(r,ms));
     for(const beautify of [false,true]){
      if(beautify){const{installCardBeautify}=await import('/extension/雷的一将/utils/cardBeautify.js');await installCardBeautify()}
      for(const kind of ['batch5','batch20','old-removes','second-batch']){
       for(const card of [...ui.thrown]){m.finishXinshaDiscardMotion(card,false);card.remove()}ui.thrown.length=0;
       if(kind==='old-removes'){actor.$throw(game.createCard('guohe','heart',7),0,false);await wait(400)}
       const old=[...ui.thrown],cards=Array.from({length:kind==='batch20'?20:5},(_,i)=>game.createCard('sha','spade',i%13+1));
       actor.directgain(cards);await wait(80);
       active={kind,beautify,start:performance.now(),animations:[],layouts:[]};probe.cases.push(active);
       if(kind==='old-removes')setTimeout(()=>{for(const c of old)c.remove();decadeUI.layoutDiscard()},100);
       await actor.discard(cards);
       if(kind==='second-batch'){const next=[game.createCard('shan','heart',3)];actor.directgain(next);await actor.discard(next)}
       await wait(650);active=null;
      }
     }
     probe.done=true;game.pause();
    }};
   game.addGlobalSkill('_ai_discard_probe');if(!_status.auto)ui.click.auto('forced');game.resume2();game.resume();
  });
  await page.waitForFunction(()=>aiDiscardProbe.done,null,{timeout:90000});
  report.cases=await page.evaluate(()=>aiDiscardProbe.cases);
  console.log(JSON.stringify(report.cases.map(r=>({kind:r.kind,beautify:r.beautify,layouts:r.layouts.length,animations:r.animations.length,restarted:r.animations.filter((x,i,a)=>x.duration>0&&a.findIndex(y=>y.id===x.id)!==i).length})),null,2));
  assert.deepEqual(report.errors,[]);
  if(baseline){assert.ok(report.cases.filter(r=>r.kind==='old-removes').every(r=>r.animations.length>=11));console.log('AI_DISCARD_RESTART_REPRODUCED');return}
  for(const row of report.cases){
   const moving=row.animations.filter(a=>a.duration>0);
   assert.equal(new Set(moving.map(a=>a.id)).size,moving.length,row.kind+': 每张牌飞行只创建一次动画，途中重排复用');
   assert.ok(row.animations.every(a=>!a.cancelledBeforeFinish),row.kind+': 不在途中取消重播');
  }
  console.log('AI_DISCARD_REFLOW_OK: 8 native discard cases, beautify on/off, batch 5/20, old cleanup and next batch; no restarted flight');
 }finally{fs.writeFileSync(path.join(__dirname,`ai-discard-reflow-${baseline?'before':'results'}.json`),JSON.stringify(report,null,2));await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
