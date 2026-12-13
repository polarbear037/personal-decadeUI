const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { server, chromium, seed } = require('./online-player-tips-browser.cjs');
const { dependencies } = require('./xinsha-prompt-engine.cjs');

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const baseline = process.argv.includes('--baseline');
  try {
    Object.assign(seed, { mode:'identity', characters:['standard'], cards:['standard','extra'],
      extension_十周年UI_newDecadeStyle:'babysha', extension_十周年UI_optimizePrompt:'baby' });
    const page = await browser.newPage({viewport:{width:1500,height:850}}), errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('dialog', d=>d.accept());
    await dependencies(page);
    for (const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js','stackframe@1.3.4/node_modules/stackframe/stackframe.js','error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js','stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']) {
      if (/as __require/.test(fs.readFileSync(path.resolve(__dirname,'../../../node_modules/.pnpm',file),'utf8'))) await page.unroute('**/node_modules/.pnpm/'+file);
    }
    if (baseline) {
      const source=cp.execFileSync('git',['show','HEAD:ui/skill/skins/baby.js'],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});
      await page.route('**/ui/skill/skins/baby.js',r=>r.fulfill({contentType:'text/javascript',body:source}));
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
    await page.locator('#arena > .player').nth(1).waitFor({state:'attached',timeout:45000});
    await page.evaluate(async()=>{
      const {game,ui,lib,_status}=await import('/noname.js');
      Object.assign(window,{game,ui,lib,_status});
      game.pause();game.resume=()=>{};
      for(const d of [...ui.dialogs])d.close();
      ui.arena.classList.remove('choose-character');
      game.me=game.players[0];game.me.init('sunquan');
      game.players[1].init('guanyu');
      _status.over=false;
      lib.skill.baby_perf_limited={enable:'phaseUse',limited:true,content(){}};
      lib.translate.baby_perf_limited='测试限定';lib.translate.baby_perf_limited_info='浏览器回归';
      game.me.addSkill('baby_perf_limited');
      ui.updateSkillControl(game.me,true);
    });
    await page.waitForTimeout(1100);
    const cdp=await page.context().newCDPSession(page),events=[];
    cdp.on('Tracing.dataCollected',e=>events.push(...e.value));
    await cdp.send('Tracing.start',{categories:'devtools.timeline',transferMode:'ReportEvents'});
    const stable=await page.evaluate(()=>{
      const host=ui.skillControl.node.combined, before=[...host.children], changes=[];
      const observer=new MutationObserver(records=>changes.push(...records));
      observer.observe(host,{childList:true,subtree:true});
      const start=performance.now();
      for(let i=0;i<40;i++){ui.updateSkillControl(game.me,true);void ui.arena.clientWidth;}
      changes.push(...observer.takeRecords());observer.disconnect();
      return {duration:performance.now()-start,childChanges:changes.length,same:before.every((n,i)=>host.children[i]===n),count:host.children.length};
    });
    const done=new Promise(r=>cdp.once('Tracing.tracingComplete',r));await cdp.send('Tracing.end');await done;
    stable.recalcs=events.filter(e=>e.name==='UpdateLayoutTree').map(e=>e.args.elementCount);
    if(baseline){assert(stable.childChanges>0);assert.equal(stable.same,false);}
    else{assert.equal(stable.childChanges,0);assert.equal(stable.same,true);}
    const behavior=await page.evaluate(async()=>{
      const first=ui.skillControl.querySelector('[data-id="baby_perf_limited"]');
      game.me.awakenedSkills.add('baby_perf_limited');ui.updateSkillControl(game.me,true);
      const limited=ui.skillControl.querySelector('[data-id="baby_perf_limited"]');
      const icon=limited.querySelector('img').getAttribute('src');
      game.me.removeSkill('baby_perf_limited');ui.updateSkillControl(game.me,true);
      const removed=!ui.skillControl.querySelector('[data-id="baby_perf_limited"]');
      const previous=game.me;game.me=game.players[1];ui.updateSkillControl(game.me,true);
      const switched=!!ui.skillControl.querySelector('[data-id="wusheng"]')&&!ui.skillControl.querySelector('[data-id="zhiheng"]');
      game.me=previous;ui.updateSkillControl(game.me,true);
      const hand=ui.handcardNumber, number=hand.node.cardNumber.firstChild;
      hand.updateCardnumber();hand.updateCardnumber();
      const sameCounter=number===hand.node.cardNumber.firstChild;
      const clock=ui.time4.firstChild;
      const clockText=clock.firstChild, clockChanges=[];
      const observer=new MutationObserver(records=>clockChanges.push(...records));observer.observe(clock,{childList:true});
      await new Promise(r=>setTimeout(r,1100));
      clockChanges.push(...observer.takeRecords());observer.disconnect();
      const equipment=game.createCard('qinggang','spade',6);game.me.directequip(equipment);
      const {refreshEquipLayout,restoreEquipPresentation}=await import('/extension/十周年UI/src/ui/equip-layout.js');
      refreshEquipLayout(game.me);
      const equipMarker=equipment.dataset.babyEquip;
      const copy=equipment.copy('thrown'),copyMarker=copy.hasAttribute('data-baby-equip');
      restoreEquipPresentation(equipment);
      return{sameLimited:first===limited,icon,removed,switched,sameCounter,sameClock:clock===ui.time4.firstChild,
        sameClockText:clockText===clock.firstChild,clockChanges:clockChanges.length,equipMarker,copyMarker,restoreMarker:equipment.hasAttribute('data-baby-equip')};
    });
    if(!baseline)assert(behavior.sameLimited);
    assert.match(behavior.icon,/XianDing_Grey/);assert(behavior.removed&&behavior.switched&&behavior.sameCounter&&behavior.sameClock);
    assert(behavior.sameClockText);assert.equal(behavior.clockChanges,0);
    assert.equal(behavior.equipMarker,'1');assert.equal(behavior.copyMarker,false);assert.equal(behavior.restoreMarker,false);
    const layout=await page.evaluate(async()=>{
      const {observeBabyLayoutState}=await import('/extension/十周年UI/src/ui/baby-layout-state.js');
      const stop=observeBabyLayoutState(ui.arena),tick=()=>new Promise(r=>setTimeout(r,0));
      ui.arena.dataset.loadingStyle='dialog_欢杀';ui.arena.setAttribute('data-baby-operation-prompt','');
      const dialog=document.createElement('div');dialog.className='dialog dialog-ol-layout';ui.arena.append(dialog);await tick();
      const frame=ui.arena.hasAttribute('data-baby-frame-open');
      dialog.classList.add('dialog-baby-collapsed');await tick();const collapsed=!ui.arena.hasAttribute('data-baby-frame-open');
      dialog.className='dialog hl-nian-game-dialog';dialog.dataset.nianGame='bottles';await tick();
      const message=document.body.dataset.babySeatMessage;
      const music=document.createElement('div');music.className='dialog sf-hl-music-dialog';
      ui.arena.insertBefore(music,dialog);await tick();const messagePriority=document.body.dataset.babySeatMessage==='music';
      music.remove();await tick();
      const progress=document.createElement('div');progress.id='jindutiaopl';progress.className='decade-baby-progress';document.body.append(progress);await tick();
      const globalProgress=document.body.hasAttribute('data-baby-official-progress');
      const local=document.createElement('div');local.className='hl-nian-window-progress';dialog.append(local);await tick();
      const localProgress=dialog.hasAttribute('data-baby-window-progress');local.remove();await tick();
      const localRemoved=!dialog.hasAttribute('data-baby-window-progress');
      dialog.remove();progress.remove();await tick();
      const cleared=!document.body.hasAttribute('data-baby-seat-message')&&!document.body.hasAttribute('data-baby-progress');
      for(let i=0;i<40;i++){ui.arena.append(dialog);await tick();dialog.remove();await tick();}
      stop();ui.arena.append(dialog);await tick();
      const stopped=!document.body.hasAttribute('data-baby-seat-message');dialog.remove();
      return{frame,collapsed,message,messagePriority,globalProgress,localProgress,localRemoved,cleared,stopped};
    });
    assert.equal(layout.message,'bottles');assert(Object.entries(layout).every(([k,v])=>k==='message'||v===true));
    const result={baseline,stable,behavior,layout,errors};
    fs.writeFileSync(path.join(__dirname,`baby-performance-browser-${baseline?'before':'results'}.json`),JSON.stringify(result,null,2));
    console.log('BABY_PERFORMANCE_OK',JSON.stringify(result));assert.deepEqual(errors,[]);
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
