// 真实本体、扩展 ESM 与 chooseToUse 创建步骤；不代表用户当前 Electron 完整牌局。
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { server, chromium, seed } = require('./online-player-tips-browser.cjs');
const { dependencies } = require('./xinsha-prompt-engine.cjs');
Object.assign(seed,{characters:['standard'],cards:['standard'],mode_config:{identity:{player_number:'2'}},extension_十周年UI_jindutiaoYangshi:'5',extension_十周年UI_jindutiaoST:'1',extension_十周年UI_optimizePrompt:'online',touchscreen:false});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const result={errors:[],assetFailures:[]};
  page.on('pageerror',error=>result.errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400&&response.url().includes('/progress/online/'))result.assetFailures.push(`${response.status()} ${response.url()}`);});
  try{
    await dependencies(page);
    // 本机已提供 ESM 包装的依赖不再套旧 CommonJS 桥。
    for(const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js','stackframe@1.3.4/node_modules/stackframe/stackframe.js','error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js','stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']){
      if(/as __require/.test(fs.readFileSync(path.resolve(__dirname,'../../../node_modules/.pnpm',file),'utf8')))await page.unroute('**/node_modules/.pnpm/'+file);
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
    await page.locator('#arena > .player').nth(1).waitFor({state:'attached',timeout:45000});
    await page.evaluate(async()=>{
      const runtime=await import('/noname.js');Object.assign(window,runtime);
      window.clearedProgressTimers=[];const nativeClear=window.clearInterval;
      window.clearInterval=id=>{clearedProgressTimers.push(id);return nativeClear(id);};
      const {Content}=await import('/noname/library/element/content.js');
      game.pause();game.resume=()=>{};
      for(const dialog of [...ui.dialogs])dialog.close();
      for(const control of [...ui.controls])control.close();
      document.querySelector('.decade-welcome-overlay')?.remove();ui.arena.classList.remove('choose-character');
      game.me=game.players[0];game.me.init('liubei');game.players[1].init('caocao');
      _status.currentPhase=game.me;_status.auto=false;_status.over=false;_status.gameStarted=true;lib.config.auto_confirm=false;lib.config.show_phaseuse_prompt=true;
      // 夹具停在选将之后，先清掉手气卡独立创建的旧条，再观察选择轮询自己的新条。
      document.getElementById('jindutiaopl')?._decadeProgressDispose?.();window.resetProgressBarState?.();
      const phase=game.createEvent('phaseUse',false);phase.player=game.me;phase.setContent(async function(){});
      window.choice=game.me.chooseToUse({type:'phase'});choice.parent=phase;choice._skillChoice=[];
      _status.eventManager.setStatusEvent(choice,true);await Content.chooseToUse[0](choice,null,game.me);game.check();
      _status.paused=true;_status.imchoosing=true;
    });
    await page.waitForFunction(()=>document.getElementById('jindutiaopl')?.dataset.onlineProgress==='normal');
    result.normal=await page.evaluate(()=>{
      const bar=document.getElementById('jindutiaopl'),rect=bar.getBoundingClientRect();
      return {theme:document.body.dataset.style,width:rect.width,height:rect.height,config:lib.config.extension_十周年UI_jindutiaoYangshi,event:_status.event.name};
    });
    assert.equal(result.normal.theme,'onlineUI');assert.equal(result.normal.config,'5');assert.ok(Math.abs(result.normal.width-748*2/3)<.1);
    await page.screenshot({path:path.join(__dirname,'online-progress-engine-normal.png')});
    await page.waitForFunction(()=>document.getElementById('jindutiaopl')?.dataset.onlineProgress==='reserve',null,{timeout:7000});
    result.reserve=await page.evaluate(()=>{
      const bar=document.getElementById('jindutiaopl');
      return {connected:bar.isConnected,remaining:bar.children[3].children[1].data,eventUnchanged:_status.event===choice,resultUnset:!choice.result,flame:bar.querySelector('img[src*="play3"]').style.display};
    });
    assert.equal(result.reserve.connected,true);assert.equal(result.reserve.eventUnchanged,true);assert.equal(result.reserve.resultUnset,true);assert.equal(result.reserve.flame,'');
    await page.screenshot({path:path.join(__dirname,'online-progress-engine-reserve.png')});
    await page.evaluate(()=>{
      window.choiceTimer=window.timer;window.choiceBar=document.getElementById('jindutiaopl');ui.click.cancel();
    });
    await page.waitForTimeout(150);
    result.cancel=await page.evaluate(()=>({result:choice.result?.bool,nextChoice:_status.event!==choice&&_status.imchoosing}));
    assert.equal(result.cancel.result,false);
    await page.evaluate(()=>{_status.over=true;for(const hook of lib.onover)hook();});
    await page.waitForFunction(()=>!choiceBar.isConnected);
    // 完整页面存在 id=timer 的原生时钟；删除全局数字句柄后 window.timer 会回落到这个 DOM。
    result.gameOver=await page.evaluate(()=>({removed:!choiceBar.isConnected,timerCleared:clearedProgressTimers.includes(choiceTimer)&&window.timer!==choiceTimer}));
    assert.deepEqual(result.gameOver,{removed:true,timerCleared:true});
    // 势力窗口走相同创建器的独立句柄；关闭只清理自己的倒计时。
    result.faction=await page.evaluate(async()=>{
      const {applyOnlineFactionDialog}=await import('/extension/十周年UI/src/ui/online-faction-dialog.js');
      _status.over=false;
      const dialog=ui.create.dialog('请选择势力',[[['','','group_wei'],['','','group_shu']],'vcard']);
      applyOnlineFactionDialog(dialog);dialog.open();
      const bar=document.getElementById('online-faction-progress');const state={created:bar?.dataset.onlineProgress==='normal',width:bar?.getBoundingClientRect().width};
      dialog.close();state.removed=!bar?.isConnected;return state;
    });
    assert.equal(result.faction.created,true);assert.equal(result.faction.removed,true);
    assert.deepEqual(result.errors,[]);assert.deepEqual(result.assetFailures,[]);
    fs.writeFileSync(path.join(__dirname,'online-progress-engine-results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
