const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"],
			mode_config:{identity:{player_number:"2"}}, touchscreen:false,
			extension_十周年UI_discardScale:process.argv.includes("--small-discard") ? 0.10 : 0.14,
			extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_aloneEquip:process.argv.includes("--alone") });
		const page = await browser.newPage({viewport: {width: 1500, height: 850}});
		const errors = [];
		page.on("pageerror", e => {errors.push(e.message);console.error(e.message);});
		page.on("response", r => { if (r.status() >= 400 && /equip\/baby/.test(decodeURI(r.url()))) errors.push(r.url()); });
		page.on("dialog", d => {console.log(d.message().slice(0,1200));return d.accept();});
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js","stackframe@1.3.4/node_modules/stackframe/stackframe.js","error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js","stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({state:"attached", timeout:45000});
		const withProvider = !process.argv.includes("--native");
		if (process.argv.includes("--screenshot")) {
			await page.exposeFunction("captureFlight", clip => page.screenshot({
				clip, path:path.join(__dirname,"baby-equip-flight.png"),
			}).then(() => true));
		}
		await page.evaluate(async withProvider => {
			const { game, ui, lib, get, _status } = await import("/noname.js");
			if (withProvider) {
				lib.config.extension_十周年UI_cardPrettify = "off";
				const { installCardBeautify } = await import("/extension/雷的欢杀/utils/cardBeautify.js");
				if (!await installCardBeautify()) throw Error("Card skin provider did not load");
			}
			const { installEquipSweepCompatibility } = await import("/extension/十周年UI/src/ui/equip-effects.js");
			const played = [];
			const previousSkinSwitch = window.skinSwitch;
			window.skinSwitch = {chukuangWorkerApi:{playEffect: sprite => played.push(sprite.name)}};
			lib.skill._zhuangbeisaoguang_ = {filter: e => e.allowed};
			installEquipSweepCompatibility();
			const sweep = {name:"../../../标记补充/animation/OL装备/FX_PaiJu_ZhuangBei_saoguang"};
			skinSwitch.chukuangWorkerApi.playEffect(sweep);
			const suppressed = !lib.skill._zhuangbeisaoguang_.filter({allowed:true});
			skinSwitch.chukuangWorkerApi.playEffect({name:"other"});
			lib.config.extension_十周年UI_newDecadeStyle = "onlineUI";
			skinSwitch.chukuangWorkerApi.playEffect(sweep);
			const online = lib.skill._zhuangbeisaoguang_.filter({allowed:true}) && !lib.skill._zhuangbeisaoguang_.filter({allowed:false});
			delete lib.skill._zhuangbeisaoguang_;
			lib.config.extension_十周年UI_newDecadeStyle = "babysha";
			window.skinSwitch = previousSkinSwitch;
			window.probe = {rows:[],played,suppressed,online};
			const { installHuanleEffects } = await import("/extension/标记补充/huanleEffects.js");
			lib.config.extension_标记补充_theme = "huanle";
			lib.config.extension_标记补充_enable = true;
			installHuanleEffects(lib, game, ui, get, _status, {theme:"huanle"});
			const equipEffects = [];
			window.skinSwitch = {chukuangWorkerApi:{playEffect(sprite){equipEffects.push(sprite.name);}}};
			probe.equipEffects = equipEffects;
			lib.config.game_speed = "mid";
			lib.skill._baby_equip_probe = {
				trigger:{global:"phaseUseBegin"}, forced:true,silent:true,charlotte:true,firstDo:true,priority:Infinity,
				filter:()=>!probe.started,
				async content(){
					probe.started = true;
					game.me.init("liubei");
					game.players.find(p => p !== game.me).init("guanyu");
					for (const [actor, name, material] of [[game.me,"zhuahuang"],[game.me,"guanshi"],[game.players.find(p=>p!==game.me),"chitu"],[game.me,"bagua","sha"]]) {
						const card = game.createCard(material || name,name==="zhuahuang"?"heart":"diamond",name==="zhuahuang"?13:5);
						actor.directgain([card]);
						const row = {name, frames:[]};
						probe.rows.push(row);
						const sample = setInterval(()=>{
							const extra = document.querySelector('body > .card[aria-hidden="true"]');
							if (extra && getComputedStyle(extra).visibility === "visible") {
								row.extra = {name:extra.name,art:!!extra.querySelector(".lei-huansha-card-art"),corner:!!extra.querySelector(".suit-num img")};
							}
							const copy = ui.arena.querySelector(".baby-equip-flight");
							const equipped = actor.getCards("e").find(c=>(c.viewAs || c.name)===name);
							const flight = copy?.getAnimations()[0];
							const source = card.clone;
							if (window.captureFlight && name === "guanshi" && flight?.currentTime >= 375 && !row.captured) {
								row.captured = true;
								flight.pause();
								const {x,y,width,height} = copy.getBoundingClientRect();
								window.captureFlight({x:x-12,y:y-12,width:width+24,height:height+24}).finally(() => flight.play());
							}
							if (withProvider && flight?.currentTime > 310 && flight.currentTime < 500 && !row.layers) {
								row.layers = Array.from(copy.querySelectorAll(".lei-huansha-card-face > span"), layer => {
									const style = getComputedStyle(layer);
									const rect = layer.getBoundingClientRect();
									return {image:style.backgroundImage, visible:layer.checkVisibility({visibilityProperty:true,opacityProperty:true}) && rect.width > 0 && rect.height > 0};
								});
							}
							const rect = copy?.getBoundingClientRect();
							const placed = source?.parentNode === ui.arena && ui.thrown.includes(source) && !decadeUI._discardFrameTickPending;
							const matrix = placed && new DOMMatrixReadOnly(getComputedStyle(source).transform);
							const atDiscard = placed && Math.hypot(matrix.e-source.tx, matrix.f-source.ty)<0.5;
							if (atDiscard && row.arrived == null) row.arrived = performance.now();
							if (flight && row.firstFlight == null) row.firstFlight = performance.now();
							row.frames.push({source:source?.parentNode===ui.arena && ui.thrown.includes(source), target:equipped && getComputedStyle(equipped).visibility,
								elapsed:flight?.currentTime, width:rect?.width, height:rect?.height});
							if (flight && !row.timing) {
								row.timing = flight.effect.getTiming();
								row.keys = flight.effect.getKeyframes();
								row.zoom = ui.arena.getBoundingClientRect().width/ui.arena.offsetWidth;
								row.sourceWidth = source.getBoundingClientRect().width;
								const view = ui.window.getBoundingClientRect();
								row.unit = Math.min(view.width/1280, view.height/720);
								row.face = copy.dataset.cardName;
								row.z = [copy, document.querySelector("#dui-controls")].map(node => Number(getComputedStyle(node).zIndex));
								const end = new DOMMatrixReadOnly(row.keys.at(-1).transform);
								const arena = ui.arena.getBoundingClientRect(), slot = equipped.getBoundingClientRect();
								const start = new DOMMatrixReadOnly(row.keys[0].transform), from = source.getBoundingClientRect();
								row.startError = Math.hypot(arena.left + (start.e + (1-start.a)*copy.offsetWidth/2)*row.zoom - from.left,
									arena.top + (start.f + (1-start.d)*copy.offsetHeight/2)*row.zoom - from.top);
								row.endWidth = end.a * copy.offsetWidth * row.zoom;
								row.endError = Math.hypot(arena.left + (end.e + copy.offsetWidth/2)*row.zoom - slot.left-slot.width/2,
									arena.top + (end.f + copy.offsetHeight/2)*row.zoom - slot.top-slot.height/2);
							}
						},15);
						if (material) await actor.useCard({name},[card],actor);
						else await actor.useCard(card,actor);
						const deadline = performance.now() + 3500;
						while (performance.now() < deadline && !(row.timing && row.frames.at(-1)?.target === "visible")) {
							await new Promise(resolve=>setTimeout(resolve,25));
						}
						clearInterval(sample); row.equipped = actor.getVCards("e").some(c=>c.name===name);
					}
					// 独立接入：同一玩家另一张未被十周年UI接管的展示牌仍可走标记补充飞牌。
					const armor = game.me.getCards("e").find(c=>c.name==="bagua");
					const source = armor.copy(false);
					ui.arena.appendChild(source);
					const effects = game._bjbcHuanleEffects;
					effects.rememberEquip(game.me,armor.name,[{clone:source}],[armor.cardid]);
					effects.equipEntry(game.me,armor.name,[armor.cardid]);
					const standalone = document.querySelector('body > .card[aria-hidden="true"]');
					probe.fallback = !!standalone?.getAnimations().length;
					effects.clear(); source.remove(); window.skinSwitch = previousSkinSwitch;
					probe.done=true; game.pause();
				}
			};
			game.addGlobalSkill("_baby_equip_probe");
			if (!_status.auto) ui.click.auto("forced");
			game.resume2(); game.resume();
		}, withProvider);
		await page.waitForFunction(()=>window.probe.done,null,{timeout:40000}).catch(async error=>{
			console.log(await page.evaluate(async()=>{const {_status}=await import("/noname.js");return [probe.started,probe.rows.map(r=>[r.name,r.frames?.length,r.timing]),_status.event?.name,_status.paused,_status.auto];}));throw error;
		});
		const {rows,played,suppressed,online,fallback,equipEffects} = await page.evaluate(()=>probe);
		assert(fallback,"Standalone equip flight missing");
		assert.equal(equipEffects.filter(name=>name.endsWith("/h5_eff_baguazhen")).length,2,"Armor effect missing or duplicated");
		assert(suppressed && online);
		assert.equal(played.length,2); assert.equal(played[0],"other"); assert.match(played[1],/saoguang$/);
		for (const row of rows) {
			assert(!row.extra, row.name+" duplicate body flight "+JSON.stringify(row.extra));
			assert.equal(row.z[0],row.z[1]+1);
			assert(row.equipped); assert(row.timing,JSON.stringify(row.frames.filter((v,i)=>i%20===0)));
			assert.equal(row.face,row.name); assert(row.endError<2,String(row.endError));
			if (withProvider) {
				const art = {zhuahuang:"ZhuaHuangFeiDian",guanshi:"GuanShiFu", chitu:"ChiTu", bagua:"BaGuaZhen"}[row.name];
				assert.deepEqual(row.layers?.filter(layer => layer.visible).map(layer => layer.image.split("/").pop().split('"')[0]),
					["card_bg_0.png", art + "_png.png", ...(row.name==="zhuahuang"?["heart.png","red_K.png"]:["diamond.png","red_5.png"])], row.name + " visible face layers in flight");
			}
			assert.equal(row.timing.easing,"linear"); assert.equal(row.timing.duration,600);
			assert.deepEqual(row.keys.map(k=>k.offset),[0,1/3,1/2,1]);
			const gap = row.firstFlight - row.arrived;
			// AI 沿用本体用牌等待；本方仍在弃牌到位后直接起飞。
			assert(Number.isFinite(gap) && gap >= -65 && (row.name === "chitu" || gap < 65),
				row.name+" discard to flight gap: "+gap+" ms");
			const hold = row.frames.find(f=>f.elapsed>210 && f.elapsed<290 && f.source && f.target==="hidden");
			assert(hold && Math.abs(hold.width-110*1.5*row.unit)<1 && Math.abs(hold.height-155.1*1.5*row.unit)<1,
				JSON.stringify({hold,unit:row.unit,discardWidth:row.sourceWidth}));
			assert(row.startError<2 && Math.abs(row.endWidth-20*row.unit)<1, JSON.stringify(row.keys));
			assert(row.frames.some(f=>f.elapsed>300 && f.target==="hidden" && f.width<70*row.unit));
			assert.equal(row.frames.at(-1).target,"visible");
			console.log("BABY_EQUIP_FLIGHT_OK",row.name,"gap",gap.toFixed(1),"ms, discard",row.sourceWidth.toFixed(1),"hold",hold.width.toFixed(1),hold.height.toFixed(1),"end",row.endWidth.toFixed(1));
		}
		assert.deepEqual(errors,[]);
	} finally {await browser.close(); server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
