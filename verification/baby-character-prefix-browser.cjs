const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {server,chromium,seed} = require('./online-player-tips-browser.cjs');
const {dependencies} = require('./xinsha-prompt-engine.cjs');

(async()=>{
    Object.assign(seed,{extension_十周年UI_newDecadeStyle:'babysha',mode:'identity',characters:['standard'],cards:['standard'],mode_config:{identity:{player_number:'2'}}});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const browser=await chromium.launch({channel:'msedge',headless:true});
    try {
        const page=await browser.newPage({viewport:{width:1500,height:850}}),errors=[],consoleErrors=[];
        page.on('pageerror',error=>errors.push(error.message));
        page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
        page.on('dialog',dialog=>{errors.push(dialog.message());return dialog.accept();});
        await dependencies(page);
        for(const file of ['core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js','stackframe@1.3.4/node_modules/stackframe/stackframe.js','error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js','stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js']){
            if(/as __require/.test(fs.readFileSync(path.resolve(__dirname,'../../../node_modules/.pnpm',file),'utf8')))await page.unroute('**/node_modules/.pnpm/'+file);
        }
        await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
        await page.locator('#arena>.player').nth(1).waitFor({state:'attached',timeout:45000});
        await page.waitForFunction(()=>!document.querySelector('#loading-screen'));
        const result=await page.evaluate(async()=>{
            const {lib,game,ui,get,_status}=await import('/noname.js');game.pause();game.pause2();
            Object.assign(window,{lib,game,ui,get,_status});
            for(const dialog of [...ui.dialogs])dialog.close();ui.arena.classList.remove('choose-character');
            const makePack=(await import('/extension/活动武将/js/precontent/MiNikill.js')).default;
            // 武将包通常在开局前加载；夹具在已启动且暂停的牌局中读取其真实定义。
            lib.arenaReady??=[];
            const pack=makePack();
            const ids=['Mbaby_daqiao','Mbaby_re_daqiao','Mbaby_shen_daxiaoqiao','Mbabysp_daqiao','Mbaby_star_zhangrang','Mbaby_yue_xiaoqiao','Mmiao_daqiao'];
            for(const id of Object.keys(pack.character)){
                for(const key of [id,id+'_prefix',id+'_ab'])if(pack.translate[key])lib.translate[key]=pack.translate[key];
            }
            const plain=html=>{const node=document.createElement('div');node.innerHTML=html;return node.textContent;};
            const read=id=>plain(get.slimNameHorizontal(id));
            const names=Object.fromEntries(ids.map(id=>[id,{raw:pack.translate[id],prefix:pack.translate[id+'_prefix'],display:read(id)}]));
            const scan=Object.keys(pack.character).filter(id=>pack.translate[id+'_prefix']?.split('|').includes('欢杀')).map(id=>({id,display:read(id)}));
            const sources={};
            for(const source of ['新杀','手杀','OL','TW','欢杀','微信','小程序','新一将']){
                const id='prefix_source_'+source;lib.translate[id]=source+'神关羽';lib.translate[id+'_prefix']=source+'|神';sources[source]=read(id);
            }
            lib.translate.prefix_compound='OL界大乔';lib.translate.prefix_compound_prefix='OL界';
            lib.translate.prefix_ab='欢杀界大乔';lib.translate.prefix_ab_prefix='欢杀|界';lib.translate.prefix_ab_ab='大乔';
            lib.translate.prefix_name='欢欣';
            const edge={compound:read('prefix_compound'),ab:read('prefix_ab'),name:read('prefix_name')};
            const original=JSON.stringify(pack.translate);
            for(const id of ids)lib.character[id]=pack.character[id];
            // 只为受控展示采用本体可用肖像，保留真实角色ID、技能与译名。
            for(const id of ids)lib.character[id].img='image/character/daqiao.jpg';
            Object.assign(lib.skill,pack.skill);
            game.me=game.players[0];game.me.init(ids[0],ids[1]);game.players[1].init(ids[2]);
            const dialog=ui.create.dialog('武将名称',[['Mbaby_daqiao','Mbaby_re_daqiao','Mbaby_shen_daxiaoqiao','Mbabysp_daqiao','Mmiao_daqiao'],'character']);
            window.prefixDialog=dialog;
            const native={main:game.me.node.name.textContent,vice:game.me.node.name2.textContent,other:game.players[1].node.name.textContent,buttons:dialog.buttons.map(button=>button.node.name.textContent)};
            const otherStyles={};
            for(const style of ['onlineUI','othersOff','on','off','codename']){
                lib.config.extension_十周年UI_newDecadeStyle=style;
                otherStyles[style]={normal:read(ids[0]),version:read(ids[1]),direct:plain(get.prefixSpan('欢杀',ids[0]))};
            }
            lib.config.extension_十周年UI_newDecadeStyle='babysha';
            return{names,scan,sources,edge,native,otherStyles,translationsUnchanged:JSON.stringify(pack.translate)===original,direct:plain(get.prefixSpan('欢杀',ids[0]))};
        });
        const expected=['大乔','界大乔','神大乔小乔','SP大乔','星张让','乐小乔','喵大乔'];
        assert.deepEqual(Object.values(result.names).map(row=>row.display),expected);
        assert(result.scan.length>100);assert(result.scan.every(row=>!row.display.includes('欢杀')));
        assert(Object.values(result.sources).every(name=>name==='神关羽'));
        assert.deepEqual(result.edge,{compound:'界大乔',ab:'大乔',name:'欢欣'});
        assert.deepEqual(result.native,{main:'大乔',vice:'界大乔',other:'神大乔小乔',buttons:['大乔','界大乔','神大乔小乔','SP大乔','喵大乔']});
        for(const row of Object.values(result.otherStyles))assert.deepEqual(row,{normal:'欢大乔',version:'欢界大乔',direct:'欢'});
        assert.equal(result.translationsUnchanged,true);assert.equal(result.direct,'');
        assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors.filter(message=>/ReferenceError|TypeError|SyntaxError/.test(message)),[]);
        await page.waitForTimeout(500);await page.screenshot({path:path.join(__dirname,'baby-character-prefix-browser.png')});
        fs.writeFileSync(path.join(__dirname,'baby-character-prefix-results.json'),JSON.stringify({...result,errors,consoleErrors},null,2)+'\n');
        console.log('BABY_CHARACTER_PREFIX_OK',JSON.stringify({scanned:result.scan.length,native:result.native,styles:Object.keys(result.otherStyles)}));
    }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error.stack||error);server.close();process.exitCode=1;});
