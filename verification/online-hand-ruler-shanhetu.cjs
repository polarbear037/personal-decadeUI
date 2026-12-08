// 真实山河图连续三场：clearArena后复用同一标尺，选牌不重复安装钩子。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const origin=process.env.SHANHETU_TEST_ORIGIN||'http://127.0.0.1:8213';
const output=path.resolve(__dirname,'hand-card-ruler-shanhetu-results.json');
(async()=>{
    const browser=await chromium.launch({channel:'msedge',headless:true});
    const page=await browser.newPage({viewport:{width:1915,height:871}});
    const report={battles:[],errors:[],extensionFailures:[],hostFailures:[]};
    page.on('pageerror',error=>report.errors.push(error.stack||error.message));
    page.on('dialog',dialog=>{console.log('DIALOG',dialog.message().slice(0,300));return dialog.dismiss();});
    page.on('console',msg=>{if(msg.type()==='error')console.log('ENGINE',msg.text().slice(0,240));});
    page.on('response',response=>{
        if(response.status()<400)return;
        const row={status:response.status(),url:decodeURI(response.url())};
        (row.url.includes('/extension/十周年UI/')||row.url.includes('/extension/山河图/')?report.extensionFailures:report.hostFailures).push(row);
    });
    try{
        await page.addInitScript(()=>{
            sessionStorage.setItem('thunderLobby','true');sessionStorage.setItem('isJITReloaded','true');sessionStorage.setItem('canUseTs','true');
            localStorage.setItem('gplv3_noname_alerted','true');
        });
        await page.goto(origin+'/extension/山河图/preview.html');
        await page.evaluate(async()=>{
            const {createOfficialRun}=await import('./core.js');
            const run=createOfficialRun('caocao',0,20261111);run.startingAlliesVersion=1;run.allies=[];
            run.mapGuideSeen=run.shopGuideSeen=true;
            const {version}=await fetch('../十周年UI/info.json').then(response=>response.json());
            const config={mode:'shanhetu',extensions:['十周年UI','皮肤切换','山河图'],
                extension_十周年UI_enable:true,extension_十周年UI_welcomeVersion:version,
                extension_十周年UI_newDecadeStyle:'onlineUI',extension_十周年UI_dynamicSkin:false,
                extension_十周年UI_cardPrompt:false,extension_皮肤切换_enable:true,extension_山河图_enable:true,
                extension_十周年UI_cardAlternateName:true,extension_auto_import:false,show_splash:'off',
                characters:['standard'],cards:['standard','extra'],plays:[],background_music:'music_off',
                confirm_exit:false,compatible:false,debug:true,auto_confirm:false,
                extension_山河图_run:run,extension_山河图_theme_ui:{version:1,introSeen:{5:true},tutorialDone:true},
                mode_config:{global:{change_card:'disabled'},identity:{change_card:'disabled'}}};
            await new Promise((resolve,reject)=>{
                const request=indexedDB.open('noname_0.9_data',4);
                request.onupgradeneeded=()=>{for(const name of ['video','image','audio','config','data'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);};
                request.onerror=()=>reject(request.error);
                request.onsuccess=()=>{const db=request.result,tx=db.transaction('config','readwrite');
                    for(const [key,value]of Object.entries(config))tx.objectStore('config').put(value,key);
                    tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};
            });
            localStorage.setItem('noname_directstart','true');localStorage.setItem('noname_0.9_directstart','true');
        });
        // 本机 index 的 browser-deps 未落盘，验证页直接解析同版本的本体依赖。
        await page.route('**/index.html',async route=>{
            const response=await route.fetch();
            const body=(await response.text()).replace(/<script type="importmap">([\s\S]*?)<\/script>/,(_,json)=>{
                const {imports}=JSON.parse(json);
                const entries=Object.entries(imports), resolved={};
                for(const [key,value] of entries.filter(([key])=>!key.startsWith('/'))) resolved[key]=entries.find(([source,target])=>source.startsWith('/')&&target===value)?.[0]||value;
                return '<script type="importmap">'+JSON.stringify({imports:resolved})+'</script>';
            });
            await route.fulfill({response,body});
        });
        await require('./xinsha-prompt-engine.cjs').dependencies(page);
        for(const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js','stackframe@1.3.4/node_modules/stackframe/stackframe.js','error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js','stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']){
            if(/as __require/.test(fs.readFileSync(path.resolve(__dirname,'../../../node_modules/.pnpm',file),'utf8')))await page.unroute('**/node_modules/.pnpm/'+file);
        }
        await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
        await page.getByRole('button',{name:'继续征程',exact:true}).waitFor({timeout:45000});
        await page.evaluate(async()=>{
            window.rulerHost=await import('./noname.js');
            document.querySelector('.decade-welcome-overlay')?.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        });
        await page.getByRole('button',{name:'继续征程',exact:true}).click();
        await page.waitForFunction(()=>game.shanhetuApp?.resolver&&document.querySelector('[data-screen="smallmap"]'));
        for(let battle=0;battle<3;battle++){
            await page.evaluate(async battle=>{
                const {createOfficialBattle}=await import('./extension/山河图/official-combat.js');
                const app=game.shanhetuApp,run=app.state;
                run.position=battle;run.status='battle';run.pending=createOfficialBattle(run,run.nodes[battle],22473);
                run.nodes[battle].encounter=run.pending;await app.save();app.choose('hand-ruler-test');
            },battle);
            await page.waitForFunction(()=>game.shanhetuBattle&&!game.shanhetuBattle.resolved&&rulerHost._status.event?.name==='chooseToUse'&&rulerHost._status.event.player===game.me&&rulerHost._status.paused,null,{timeout:45000});
            const detached=await page.evaluate(()=>window.originalRuler?!originalRuler.isConnected:null);
            if(battle)assert.equal(detached,true,'新战斗前clearArena已移除旧标尺');
            await page.evaluate(()=>{
                game.me.directgain(Array.from({length:30},()=>game.createCard('sha','spade',7)));
                rulerHost.ui.updatehl();game.check();
            });
            await page.waitForFunction(()=>document.querySelectorAll('.dui-online-card-name').length>20);
            await page.evaluate(()=>{
                const card=game.me.getCards('h').find(card=>card.name==='sha'&&card.classList.contains('selectable'));
                rulerHost._status.clicked=false;rulerHost.ui.click.card.call(card);rulerHost._status.clicked=false;
            });
            await page.locator('.dui-online-hand-ruler:not([hidden])').waitFor({timeout:5000});
            const row=await page.evaluate(()=>{
                const panel=document.querySelector('.dui-online-hand-ruler');
                window.originalRuler||=panel;
                return {samePanel:panel===originalRuler,count:document.querySelectorAll('.dui-online-hand-ruler').length,
                    parent:panel.parentNode===rulerHost.ui.arena,hooks:rulerHost.lib.hooks.checkEnd.length,
                    selected:rulerHost.ui.selected.cards.length,cards:game.me.countCards('h')};
            });
            assert.equal(row.samePanel,true);assert.equal(row.count,1);assert.equal(row.parent,true);
            assert.equal(row.hooks,report.battles[0]?.hooks??row.hooks,'后续战斗不重复安装检查钩子');assert.equal(row.selected,1);
            report.battles.push(row);
            await page.evaluate(()=>{for(const enemy of game.shanhetuBattle.enemies)enemy.die();game.resume();});
            await page.locator('.sht-game-result[data-result="win"]').waitFor({timeout:30000});
            await page.evaluate(()=>{const app=game.shanhetuApp;app.state.status='map';app.state.pending=null;app.official.result.close();});
            await page.waitForFunction(()=>game.shanhetuApp?.resolver&&document.querySelector('[data-screen="smallmap"]'));
        }
        assert.deepEqual(report.errors,[]);
        const unrelatedAssets=/\/(?:effect_baguazhen\.(?:skel|atlas)|effect_baiyinshizi\.(?:skel|atlas)|border_campOL1\.png)$/;
        assert.deepEqual(report.extensionFailures.filter(row=>!unrelatedAssets.test(row.url)),[]);report.passed=true;
        console.log('HAND_RULER_SHANHETU_OK',JSON.stringify({battles:report.battles,errors:report.errors,hostFailures:report.hostFailures.length,extensionFailures:report.extensionFailures}));
    }catch(error){report.error=error.stack;report.live=await page.evaluate(()=>({event:window.rulerHost?._status.event?.name,paused:window.rulerHost?._status.paused,text:document.body.innerText.slice(-500)})).catch(()=>null);throw error;}
    finally{fs.writeFileSync(output,JSON.stringify(report,null,2),'utf8');await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
