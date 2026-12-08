// 只把本次横向锚点修正接入当前缓存页面；不重载、不推进事件、不重启计时器。
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
  const browser=await chromium.connectOverCDP('http://127.0.0.1:9222');
  try{
    const page=browser.contexts().flatMap(context=>context.pages()).find(page=>page.url()==='http://localhost:8089/app.html');
    assert.ok(page,'Expected current noname page');
    const result=await page.evaluate(async apply=>{
      const {lib,game,ui,_status}=await import('/noname.js');
      const style=lib.config.extension_十周年UI_newDecadeStyle;
      if(style!=='onlineUI')return {skipped:true,style};
      const event=_status.event,timer=window.timer,selected=ui.selected.cards.slice(),hands=game.players.map(player=>player.countCards('h'));
      const nodes=[];
      function align(bar){
        if(!bar?.dataset.onlineProgress)return;
        const intro=bar.querySelector('img[src*="yuguangbaohe_play.png"]');
        if(!intro)return;
        const before=intro.style.left;
        if(apply)intro.style.left='calc(50% - 400 * var(--online-progress-unit))';
        return {id:bar.id,state:bar.dataset.onlineProgress,before,after:intro.style.left};
      }
      for(const bar of document.querySelectorAll('[data-online-progress]')){const state=align(bar);if(state)nodes.push(state);}
      let wrapped=false;
      if(apply&&typeof game.Jindutiaoplayer==='function'&&!game.Jindutiaoplayer._onlineEntryAlignmentFixed){
        const original=game.Jindutiaoplayer;
        game.Jindutiaoplayer=function(options){
          const result=original.apply(this,arguments);
          if(lib.config.extension_十周年UI_newDecadeStyle==='onlineUI'&&String(lib.config.extension_十周年UI_jindutiaoYangshi)==='5')align(result?.bar||document.getElementById(options?.id||'jindutiaopl'));
          return result;
        };
        game.Jindutiaoplayer._onlineEntryAlignmentFixed=true;wrapped=true;
      }
      return {applied:apply,style,nodes,wrapped,eventUnchanged:event===_status.event,timerUnchanged:timer===window.timer,selectionUnchanged:selected.length===ui.selected.cards.length&&selected.every((card,i)=>card===ui.selected.cards[i]),handsUnchanged:game.players.every((player,i)=>player.countCards('h')===hands[i])};
    },process.argv.includes('--apply'));
    if(!result.skipped)for(const key of ['eventUnchanged','timerUnchanged','selectionUnchanged','handsUnchanged'])assert.equal(result[key],true,key);
    fs.writeFileSync(path.join(__dirname,'online-progress-entry-current-results.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
