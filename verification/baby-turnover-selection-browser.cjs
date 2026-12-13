const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	const results = [];
	try {
		for (const style of process.argv.includes("--baby-only") ? ["babysha"] : ["babysha", "onlineUI", "othersOff", "on", "off", "codename"]) {
			Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "2" } }, extension_十周年UI_newDecadeStyle: style });
			const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
			const errors = [], consoleErrors = [], badAssets = [];
			page.on("pageerror", error => errors.push(error.message));
			page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
			page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.accept(); });
			page.on("response", response => { if (response.status() >= 400 && /\/(baby|judge-mark)\//.test(response.url())) badAssets.push(`${response.status()} ${response.url()}`); });
			await dependencies(page);
			// 部分本机依赖已有 ESM __require，避免测试桥接重复导出。
			for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
				if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
			}
			await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
			await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 });
			await page.waitForFunction(() => !document.querySelector("#loading-screen"));
			await page.evaluate(async () => {
				const { game, ui, lib, _status } = await import('/noname.js');
				Object.assign(window, { game, ui, lib, _status });
				game.pause(); game.pause2();
				for (const dialog of [...ui.dialogs]) dialog.close();
				ui.arena.classList.remove('choose-character');
				game.me = game.players[0]; game.me.init('liubei'); game.players[1].init('caocao');
				for (const player of game.players.slice(0,2)) player.classList.add('turnedover');
				const card = game.createCard('sha','spade',7); card.id='selection-probe';
				game.me.node.handcards1.append(card); card.classList.add('selected');
				const dialog=ui.create.dialog('选牌', [game.createCard('shan','heart',2)], 'hidden');
				dialog.open(); dialog.buttons[0].id='dialog-selection-probe'; dialog.buttons[0].classList.add('selected');
				window.testDialog=dialog;
				const equip = game.createCard('bagua','club',2); game.me.$addVirtualEquip(equip,[equip]);
				const actualEquip = game.me.node.equips.lastElementChild; actualEquip.id='equip-selection-probe'; actualEquip.classList.add('selected');
				if(lib.config.extension_十周年UI_newDecadeStyle==='babysha') {
					const wrap=ui.create.div('.equips-wrap',ui.arena), area=ui.create.div('.equips',wrap);
					const slot=game.createCard('zhuge','club',1);area.append(slot);slot.id='slot-selection-probe';slot.classList.add('equip-card-selectable','selected');
				}

			});
			await page.waitForTimeout(800);
			const result = {style, masks:[], animation:[], errors,consoleErrors,badAssets};
			for (const height of style === 'babysha' ? [180,240] : [180]) {
				await page.evaluate(h => document.body.style.setProperty('--baby-seat-height',h+'px'),height);
				await page.waitForTimeout(300);
				const masks = await page.evaluate(() => game.players.slice(0,2).map(p=>{
					const r=p.getBoundingClientRect(),n=p.node.turnedover,m=n.getBoundingClientRect(),c=getComputedStyle(n);
					return {left:(m.left-r.left)/r.width,top:(m.top-r.top)/r.height,width:m.width/r.width,height:m.height/r.height,url:c.backgroundImage,opacity:c.opacity};
				}));
				for(const m of masks) if(style==='babysha') {
					for(const [key,v] of Object.entries({left:32/263,top:9/343,width:230/263,height:330/343})) assert(Math.abs(m[key]-v)<.003,JSON.stringify(m));
					assert.match(m.url,/baby\/TurnOverMask.png/); assert.equal(m.opacity,'1');
				} else assert(!m.url.includes('/baby/TurnOverMask.png'));
				result.masks.push({height,masks});
			}
			for(const id of ['selection-probe','dialog-selection-probe','equip-selection-probe', ...(style==='babysha'?['slot-selection-probe']:[])]) {
				const samples=await page.evaluate(async id=>{
					const el=document.getElementById(id), samples=[];
					for(let i=0;i<12;i++) { const c=getComputedStyle(el,'::before'); samples.push({image:c.backgroundImage,opacity:c.opacity,border:c.borderWidth,animation:c.animationName}); await new Promise(r=>setTimeout(r,60)); }
					return samples;
				},id);
				if(style==='babysha') {
					assert.equal(new Set(samples.map(s=>s.image)).size,3,id+JSON.stringify(samples));assert(samples.every(s=>s.opacity==='1'&&s.border==='0px'&&s.animation==='baby-card-selected'));
				} else assert(samples.every(s=>!s.image.includes('normalcard_selected')));
				result.animation.push({id,samples});
			}
			if(style==='babysha') {
				await page.screenshot({path:path.join(__dirname,'baby-turnover-selection-browser.png')});
				await page.evaluate(()=>{document.getElementById('selection-probe').classList.remove('selected');game.players[1].classList.remove('turnedover');});
				await page.waitForTimeout(300);
				assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('selection-probe'),'::before').opacity),'0');
				assert.equal(await page.evaluate(()=>getComputedStyle(game.players[1].node.turnedover).opacity),'0');
			}

			assert.deepEqual(errors, []); assert.deepEqual(badAssets, []);
			assert.deepEqual(consoleErrors.filter(message => /ReferenceError|TypeError|SyntaxError/.test(message)), []);
			results.push(result);
			console.log("TURNOVER_SELECTION_STYLE_OK", style);
			await page.close();
		}
		fs.writeFileSync(path.join(__dirname, process.argv.includes("--baby-only") ? "baby-turnover-selection-baby-only-results.json" : "baby-turnover-selection-results.json"), JSON.stringify(results, null, 2) + "\n");
		console.log("TURNOVER_SELECTION_OK: both seats, scaled masks, three selection frames, cleanup; styles=" + results.map(result => result.style).join(","));
	} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
