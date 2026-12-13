const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(c=>c.pages()).find(p=>/localhost:8089\/app.html/.test(p.url()));
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const result=await page.evaluate(async()=>{
      const {lib,game,ui,get,ai,_status}=await import('/noname.js');
      if(document.body.dataset.style!=='babysha')throw new Error('Expected current babysha arena');
      const {createBabySkillPlugin}=await import('/extension/十周年UI/ui/skill/skins/baby.js?baby-performance=2');
      const {uiUpdatec}=await import('/extension/十周年UI/src/overrides/ui/update.js?baby-performance=1');
      const {uiUpdatec:previousUpdatec}=await import('/extension/十周年UI/src/overrides/ui/update.js');
      const {observeBabyLayoutState}=await import('/extension/十周年UI/src/ui/baby-layout-state.js');
      if(ui.updatec!==previousUpdatec&&ui.updatec!==uiUpdatec)throw new Error('Current updatec is externally wrapped; preserve wrapper');
      const event=_status.event, players=[...game.players], hand=game.me.getCards('h');
      const selected=[...ui.selected.cards],targets=[...ui.selected.targets],dialogs=[...ui.dialogs];
      const paused=_status.paused,paused2=_status.paused2,skillTimer=window.app.pluginsMap.skill.refreshTimer;
      const skill=createBabySkillPlugin(lib,game,ui,get,ai,_status,window.app);
      skill.initCreateMethods();skill.initUpdateMethods();
      if(ui.skillControl)Object.assign(ui.skillControl,skill.controlElement);
      ui.updatec=uiUpdatec;
      observeBabyLayoutState(ui.arena);
      // 当前缓存模块仍持有旧装备函数；在原调用之后只同步新增标记，不再计算布局。
      const mark=player=>{
        for(const card of player.node.equips.children){
          if(card.node?.name2?.dataset.babyEquip){if(card.dataset.babyEquip!=='1')card.dataset.babyEquip='1';}
          else delete card.dataset.babyEquip;
        }
      };
      const prototype=lib.element.Player.prototype;
      if(!prototype.$handleEquipChange._babyPerformanceMarker){
        const original=prototype.$handleEquipChange, previous=new WeakMap();
        const wrapper=function(...args){
          const result=original.apply(this,args);
          if(lib.config.extension_十周年UI_newDecadeStyle==='babysha'){
            for(const card of previous.get(this)||[])if(card.parentElement!==this.node.equips)delete card.dataset.babyEquip;
            mark(this);previous.set(this,Array.from(this.node.equips.children));
          }
          return result;
        };
        for(const key of Reflect.ownKeys(original))if(!['length','name','prototype','arguments','caller'].includes(key))Object.defineProperty(wrapper,key,Object.getOwnPropertyDescriptor(original,key));
        wrapper._babyPerformanceMarker=true;prototype.$handleEquipChange=wrapper;
      }
      for(const player of [...game.players,...game.dead])mark(player);
      const cardPrototype=lib.element.Card.prototype;
      if(!cardPrototype.copy._babyPerformanceMarker){
        const original=cardPrototype.copy;
        const wrapper=function(...args){const result=original.apply(this,args);if(result?.dataset)delete result.dataset.babyEquip;return result;};
        for(const key of Reflect.ownKeys(original))if(!['length','name','prototype','arguments','caller'].includes(key))Object.defineProperty(wrapper,key,Object.getOwnPropertyDescriptor(original,key));
        wrapper._babyPerformanceMarker=true;cardPrototype.copy=wrapper;
      }
      const counter=ui.handcardNumber;
      if(counter&&!counter.updateCardnumber._babyPerformanceCounter){
        const original=counter.updateCardnumber;let last;
        const wrapper=function(...args){
          if(!game.me)return;
          const current=game.me.countCards('h')||0,limit=game.me.getHandcardLimit()||0;
          const signature=`${current}/${limit}`;
          if(last===signature)return;
          const result=original.apply(this,args);last=signature;return result;
        };
        wrapper._babyPerformanceCounter=true;counter.updateCardnumber=wrapper;
      }
      const clock=ui.time4;
      if(clock&&clock._babyPerformanceClock!==2){
        clearInterval(clock.interval);
        const span=clock.firstElementChild||clock.appendChild(document.createElement('span'));
        const text=span.firstChild||span.appendChild(document.createTextNode(''));
        clock.interval=setInterval(()=>{
          const total=Math.round((get.utc()-clock.starttime)/1000),pad=n=>n<10?`0${n}`:String(n);
          const seconds=pad(total%60),minutes=pad(Math.floor(total/60)%60);
          text.data=total>=3600?`${pad(Math.floor(total/3600))}:${minutes}:${seconds}`:`${minutes}:${seconds}`;
        },1000);
        clock._babyPerformanceClock=2;
      }
      // @import 的 baby-official.css 直接替换旧选择器，避免依赖浏览器的导入缓存。
      function visit(sheet){try{for(const rule of sheet.cssRules||[]){if(rule.styleSheet)visit(rule.styleSheet);if(rule.selectorText?.includes('#window:has(> .baby-game-menu-button)'))rule.selectorText=rule.selectorText.replace('#window:has(> .baby-game-menu-button)','#window[data-baby-game-menu]');}}catch{}}
      for(const sheet of document.styleSheets)visit(sheet);
      const same=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
      const unchanged={event:event===_status.event,players:same(players,game.players),hand:same(hand,game.me.getCards('h')),
        selected:same(selected,ui.selected.cards),targets:same(targets,ui.selected.targets),dialogs:same(dialogs,ui.dialogs),
        paused:paused===_status.paused,paused2:paused2===_status.paused2,skillTimer:skillTimer===window.app.pluginsMap.skill.refreshTimer};
      return{unchanged,marked:[...document.querySelectorAll('.equips>.card[data-baby-equip]')].length};
    });
    assert(Object.values(result.unchanged).every(Boolean),'Synchronous game state unchanged');
    result.styles=await page.evaluate(async()=>{
      const links=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(n=>/\/(?:dialog-baby-frame|equip-baby|skill-prompt)\.css(?:\?|$)/.test(n.href));
      await Promise.all(links.map(link=>new Promise((resolve,reject)=>{
        link.addEventListener('load',()=>resolve(),{once:true});link.addEventListener('error',()=>reject(new Error('Stylesheet reload failed')),{once:true});
        const url=new URL(link.href);url.searchParams.set('baby-performance','1');
        if(link.href===url.href)return resolve();
        link.href=url.href;
        // 当前客户端有不回传 link.load 的缓存路径；实际规则在下方单独核验。
        setTimeout(resolve,1500);
      })));
      for(const link of links)if(!link.sheet)throw new Error('Current stylesheet missing');
      return links.map(n=>decodeURI(n.href));
    });
    await page.waitForTimeout(2200);
    result.stable=await page.evaluate(()=>({buttons:window.ui.skillControl.node.combined.children.length,
      signature:!!window.ui.skillControl._babySkillSignature,frame:window.ui.arena.dataset.babyFrameOpen,
      menu:window.ui.window.dataset.babyGameMenu}));
    result.errors=errors;assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(__dirname,'baby-performance-apply-current-results.json'),JSON.stringify(result,null,2));
    console.log('BABY_CURRENT_APPLIED',JSON.stringify(result));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
