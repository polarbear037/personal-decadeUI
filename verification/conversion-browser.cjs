const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const electron=process.argv.includes('--electron');
	const browser = electron ? await require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))._electron.launch({executablePath:path.resolve(__dirname,'../../../node_modules/electron/dist/electron.exe'),args:[path.resolve(__dirname,'../../雷的欢杀/verification/card-windows-electron.cjs')]}) : await chromium.launch({ channel: "msedge", headless: true });
	const results = [];
	try {
		for (const style of process.argv.includes("--baby-only") ? ["babysha"] : ["babysha", "onlineUI", "othersOff"]) {
			Object.assign(seed, { extensions:["十周年UI","雷的欢杀"], extension_雷的欢杀_enable:true, extension_雷的欢杀_sprite:"off", extension_雷的欢杀_shouqikaBeautify:false, mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "2" } }, extension_十周年UI_newDecadeStyle: style });
			const page = electron ? await browser.firstWindow() : await browser.newPage({ viewport: { width: 1500, height: 850 } });
			const errors = [], consoleErrors = [], badAssets = [];
			page.on("pageerror", error => errors.push(error.message));
			page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
			page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.accept(); });
			page.on("response", response => { if (response.status() >= 400 && /\/(baby|judge-mark|conversion)\//.test(response.url())) badAssets.push(`${response.status()} ${response.url()}`); });
			await dependencies(page);
			// 部分本机依赖已有 ESM __require，避免测试桥接重复导出。
			for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
				if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
			}
			await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
			await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 });
			await page.waitForFunction(() => !document.querySelector("#loading-screen"));
			await page.evaluate(async()=>{
				const {game,ui,lib,_status}=await import('/noname.js');Object.assign(window,{game,ui,lib,_status});game.pause();game.pause2();
				for(const d of [...ui.dialogs])d.close();ui.arena.classList.remove('choose-character');
				game.me=game.players[0];game.me.init('liubei');game.players[1].init('caocao');_status.over=false;
				window.conversions=await import('/extension/雷的欢杀/utils/conversionEffects.js');
				lib.skill.hsSwitchA={zhuanhuanji:true,mark:true,intro:{content:'转换技。阳：摸牌；阴：弃牌。'}};
				lib.skill.hsSwitchB={zhuanhuanji:true,mark:true,intro:{content:'转换技。阳：摸牌；阴：弃牌。'}};
				lib.translate.hsSwitchA='转换甲';lib.translate.hsSwitchB='转换乙';lib.translate.hsSwitchA_bg=lib.translate.hsSwitchB_bg='☯';
				for(const p of game.players.slice(0,2)){
					p.addSkill(['hsSwitchA','hsSwitchB']);ui.updateSkillControl(p,true);
					for(const name of ['lebu','bingliang','shandian']){const c=game.createCard(name,'spade',6);p.$addVirtualJudge(c,[c]);}
				}
				conversions.setConversionEffects(true);conversions.refreshConversionEffects();
			});
			await page.waitForTimeout(700);
			const result={style,errors,consoleErrors,badAssets};
			result.initial=await page.evaluate(()=>game.players.slice(0,2).map(p=>({marks:p.node.xSkillMarks.querySelectorAll('[data-hs-conversion]').length,icons:p.node.xSkillMarks.querySelectorAll('.hs-switch-icon').length,buttons:[...document.querySelectorAll('.combined [data-id="hsSwitchA"] .baby-skill-type-icon')].length})));
			if(style==='babysha'){
				for(const r of result.initial){assert.equal(r.marks,2);assert.equal(r.icons,2);assert.equal(r.buttons,0);}
				const measure=()=>page.evaluate(()=>game.players.slice(0,2).map(p=>{
					const rect=n=>{const r=n.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};};
					return {player:rect(p),marks:[...p.node.xSkillMarks.querySelectorAll('[data-hs-conversion]')].map(rect),judges:[...p.node.judges.children].map(rect),icons:[...p.node.judges.querySelectorAll('.judge-mark>.judge')].map(rect),cardFaces:[...p.node.judges.children].map(card=>({before:getComputedStyle(card,'::before').display,after:getComputedStyle(card,'::after').display,visible:[...card.children].filter(n=>!n.classList.contains('judge-mark')&&n.checkVisibility({visibilityProperty:true,opacityProperty:true})).map(n=>n.className)}))};
				}));
				result.geometry=await measure();
				for(const row of result.geometry){
					for(const card of row.cardFaces){assert.equal(card.before,'none');assert.equal(card.after,'none');assert.deepEqual(card.visible,[]);}
					for(const icon of row.icons){assert(Math.abs(icon.w-row.marks[0].w)<.5);assert(Math.abs(icon.h-row.marks[0].h)<.5);}
					const expectedDelta=row===result.geometry[0]?row.marks[0].h/20:0;
					assert(Math.abs(row.marks[0].y-row.icons[0].y-expectedDelta)<.6,'official icon alignment '+JSON.stringify(row));
					for(const mark of row.marks)for(const judge of row.judges)assert(mark.x>=judge.x+judge.w-.5||mark.x+mark.w<=judge.x+.5||mark.y>=judge.y+judge.h-.5||mark.y+mark.h<=judge.y+.5,'state/judge overlap '+JSON.stringify(row));
				}
				for(const playerIndex of [0,1])for(const expected of ['play1','play2']){
					await page.evaluate(i=>{game.players[i].changeZhuanhuanji('hsSwitchA');},playerIndex);
					const selector=`.player[data-position="${playerIndex}"] .hs-switch-effect`;
					await page.locator(selector).waitFor({timeout:10000});
					assert.equal(await page.locator(selector).getAttribute('data-action'),expected);
					const hashes=await page.locator(selector).evaluate(async c=>{const out=[];for(let i=0;i<5;i++){out.push(c.toDataURL());await new Promise(r=>setTimeout(r,100));}return new Set(out).size;});
					assert(hashes>=3,'Spine canvas must change');
					await page.locator(selector).waitFor({state:'detached'});
				}
				await page.screenshot({path:path.join(__dirname,electron?'conversion-electron.png':'conversion-browser.png')});
				await page.evaluate(()=>{game.me.node.judges.firstElementChild.remove();conversions.refreshConversionEffects();});
				await page.waitForTimeout(200);result.afterJudgeRemoval=await measure();
				assert(result.afterJudgeRemoval[0].marks[0].x<result.geometry[0].marks[0].x);
				await page.evaluate(()=>conversions.setConversionEffects(false));
				assert.equal(await page.locator('[data-hs-conversion], [data-hs-state-layout], .hs-switch-icon, .hs-switch-effect').count(),0);
				await page.evaluate(()=>conversions.setConversionEffects(true));await page.waitForTimeout(200);
				assert.equal(await page.locator('.hs-switch-icon').count(),4);
				await page.evaluate(()=>{game.swapPlayer(game.players.find(p=>p!==game.me));ui.updateSkillControl(game.me,true);conversions.refreshConversionEffects();});
				await page.waitForTimeout(800);
				result.afterSwap=await page.evaluate(()=>({self:game.me.dataset.position,icons:document.querySelectorAll('.hs-switch-icon').length,marks:document.querySelectorAll('.skillMarks .zhuanhuanji').length}));
				assert.deepEqual(result.afterSwap,{self:'0',icons:4,marks:4});
				if(!electron){
					await page.setViewportSize({width:1280,height:720});await page.waitForTimeout(300);
					result.afterResize=await measure();
					const self=await page.evaluate(()=>game.players.indexOf(game.me));
					assert(Math.abs(result.afterResize[self].marks[0].w-40)<.5);
				}
				await page.evaluate(()=>{game.me.removeSkill('hsSwitchB');ui.updateSkillControl(game.me,true);conversions.refreshConversionEffects();});
				await page.waitForTimeout(200);assert.equal(await page.locator('.hs-switch-icon').count(),3);
				await page.evaluate(()=>{lib.config.extension_十周年UI_newDecadeStyle='onlineUI';conversions.refreshConversionEffects();});
				assert.equal(await page.locator('.hs-switch-icon').count(),0);
			}else assert(result.initial.every(r=>r.icons===0&&r.marks===0));

			assert.deepEqual(errors, []); assert.deepEqual(badAssets, []);
			assert.deepEqual(consoleErrors.filter(message => /ReferenceError|TypeError|SyntaxError/.test(message)), []);
			results.push(result);
			console.log("CONVERSION_STYLE_OK", style);
			await page.close();
		}
		fs.writeFileSync(path.join(__dirname, electron ? 'conversion-electron-results.json' : process.argv.includes("--baby-only") ? "conversion-browser-baby-results.json" : "conversion-browser-results.json"), JSON.stringify(results, null, 2) + "\n");
		console.log("CONVERSION_OK: native marks, both transitions, shared judge layout, cleanup; styles=" + results.map(result => result.style).join(","));
	} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
