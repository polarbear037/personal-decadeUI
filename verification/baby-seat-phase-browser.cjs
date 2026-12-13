// 复用实际本体和十周年UI，在独立浏览器内验证座位、阶段图交接。
// 官方静态依据见 baby-judge-source.json 和 baby-player-tips-source.json，未执行 Android 客户端。
// hlsgs_310007.apk 2.4.0 (62) 入口 assets/scripts/appAfter.js → app/sgsGame2.sgs。
// APK SHA256 3a5e54b487e3a00113488f1125eb5357f11093a0c08f2e2fd78180130268dc01
// REA APK ev_e66fe7e483c264bbdf5caffa3430d80a257b1bd76d8baa628363707700114cd4
// REA SeatOtherTopContainer / SeatRoundState ev_00fc35a728b73c979eba96185b3a09280af2a11d173eafe7cce760cb0d7f84aa
// 解码脚本 SHA256 07fe67ac93def32151666e5e78838ed93772f4aff3a97b43236474f01b755c77
// TableSeatUI.layoutStateAndJudgeIcons 偏移 11008762，TableSelfSeatUI 同名方法 16368315。
// layoutSeatIndex 使用宽 166、间距 9、状态色 #FFF100。原版按在线状态，本地按阵亡结算映射。
// roundStateChange 偏移 16424184，出牌阶段 DEAL=4，复用 image/ui/baby/SeatRoundState_4.png。
// 65px 动画框和主视角局部偏移 (-12,-13) 是本地适配。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed, root } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "4" } },
		extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_JDTSYangshi: "4", hp_style: "round" });
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.accept(); });
		page.on("console", msg => { if (msg.type() === "error" && /ReferenceError|TypeError|SyntaxError/.test(msg.text())) errors.push(msg.text()); });
		page.on("request", req => { if (/tips\/(ddxy|dfsk)\.jpg/.test(req.url())) errors.push(req.url()); });
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(root, "node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto("http://127.0.0.1:" + server.address().port + "/player-tips-probe");
		await page.locator("#arena>.player").nth(3).waitFor({ state: "attached", timeout: 45000 });
		await page.waitForFunction(() => !document.querySelector("#loading-screen"));
		await page.evaluate(async () => {
			const { game, ui, lib, _status } = await import("/noname.js");
			game.pause(); game.pause2();
			for (const dlg of [...ui.dialogs]) dlg.close();
			ui.arena.classList.remove("choose-character");
			game.me = game.players[0];
			game.players.forEach((player, i) => player.init(["liubei","guanyu","caocao","sunquan"][i]));
			_status.gameStarted = true;
			_status.currentPhase = game.me;
			const remote = game.players[1];
			Object.assign(window, { game, ui, lib, _status, remote });
			remote.node.seat.textContent = "二";
			for (const player of [game.me, remote]) for (const name of ["lebu","bingliang","shandian"]) {
				const card = game.createCard(name, "spade", 6);
				player.$addVirtualJudge(card, [card]);
			}
		});
		await page.waitForTimeout(850);
		const result = await page.evaluate(async () => {
			const self = game.me, j = self.node.judges, r = self.getBoundingClientRect(), view = ui.window.getBoundingClientRect();
			const hand = self.node.handcards1.getBoundingClientRect(), unit = Math.min(view.width/1280,view.height/720);
			const dx = parseFloat(j.style.getPropertyValue("--self-judge-x")) - ((hand.left + 20 * view.width/ui.window.clientWidth + 6*unit - r.left)*self.offsetWidth/r.width - self.clientLeft);
			const dy = parseFloat(j.style.getPropertyValue("--self-judge-bottom")) - ((r.bottom-hand.top+4.81*unit)*self.offsetHeight/r.height - (self.offsetHeight-self.clientHeight-self.clientTop));
			const seat = remote.getBoundingClientRect();
			const marks = [...remote.node.judges.querySelectorAll(".judge-mark>.judge")].map(n => {
				const b = n.getBoundingClientRect();
				return [(b.left+b.width/2-seat.left)*263/seat.width,(b.top+b.height/2-seat.bottom)*343/seat.height];
			});
			const run = async (name, trigger = {}) => {
				const skill = lib.skill["_jdts_"+name];
				if (skill.filter(trigger, self)) await skill.content({},trigger,self);
			};
			await run("phaseUseBefore");
			const img = _status.as_showImage;
			const response = { target: self, player: self };
			await run("ddxy_sha",response); await run("ddxy_respond",response);
			await run("ddxy_wuxie",{ card:{name:"guohe"}, target:remote, player:self, getParent:()=>({}) });
			game.showJDTsImage("dfsk",true);
			const during = img === _status.as_showImage && img?.isConnected && img.querySelector("img")?.src.endsWith("SeatRoundState_4.png");
			await run("ddxy_end",response); await run("shan_used",{card:{name:"shan"}});
			const same = img === _status.as_showImage && img?.isConnected;
			await run("phaseUseAfter"); const cleared = !_status.as_showImage;
			await run("phaseDiscardBefore");
			const next = _status.as_showImage?.querySelector("img")?.src;
			const victim = game.players[2];
			victim.identity = "fan";
			victim.identityShown = true;
			const status = () => getComputedStyle(victim.node.seat,"::after");
			const death = new lib.element.GameEvent("die");
			death.player = victim; death.parent = _status.event;
			_status.eventManager.setStatusEvent(death,true);
			victim.classList.add("dead");
			victim.$dieAfter();
			const pending = status().content;
			death.finish(); _status.eventManager.popStatusEvent();
			await new Promise(resolve => setTimeout(resolve, 1050));
			const badge = victim.node.seat;
			return { dx, dy, marks, during, same, cleared, next, pending, title:status().content, color:status().color, filter:getComputedStyle(badge).filter, overflow:badge.scrollWidth-badge.clientWidth };
		});
		console.log(result, errors);
		if (process.argv.includes("--preview")) await page.screenshot({ path: path.join(__dirname,"baby-seat-phase.png") });
		assert(Math.abs(result.dx+12)<.01 && Math.abs(result.dy+13)<.01);
		assert.equal(result.marks.length,3);
		result.marks.forEach(([x,y],i) => {
			assert(Math.abs(x-(37/.67+20+i*40))<.2 && Math.abs(y-(-16/.67+20))<.2);
		});
		assert(result.during && result.same && result.cleared && result.next.endsWith("SeatRoundState_5.png"));
		assert(!result.pending.includes("离开") && result.title.includes("（离开）"));
		assert.equal(result.color,"rgb(255, 241, 0)"); assert.equal(result.filter,"none");
		assert.equal(result.overflow,0);
		await page.evaluate(() => game.players[2].classList.remove("dead"));
		assert(!await page.evaluate(() => getComputedStyle(game.players[2].node.seat,"::after").content.includes("离开")));
		assert.deepEqual(errors,[]);
		console.log("BABY_SEAT_PHASE_OK");
	} finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
