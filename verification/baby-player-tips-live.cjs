// 独立浏览器中的真实托管回合；不操作用户当前Electron牌局。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "2" } },
		extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_jindutiaoYangshi: "0", touchscreen: false });
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
		const errors = [], badAssets = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.accept(); });
		page.on("response", res => { if (res.status() >= 400 && /\/progress\/baby\/|baby-player-tips/.test(decodeURIComponent(res.url()))) badAssets.push(`${res.status()} ${res.url()}`); });
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 });
		await page.evaluate(async () => {
			const { game, ui, lib, _status } = await import("/noname.js");
			game.pause();
			for (const d of [...ui.dialogs]) d.close();
			lib.config.game_speed = "vfast"; lib.config.duration = 600;
			window.liveTips = { game, ui, lib, _status, samples: [], changes: [] };
			lib.announce.subscribe("gameStart", () => {
				const observer = game.players.find(p => p !== game.zhu);
				if (observer !== game.me) game.swapPlayer(observer);
				game.zhu.init("sunquan"); game.zhu.addSkill("yingzi");
			});
			lib.skill._baby_tip_subjects = {
				trigger: { global: "phaseUseBegin" }, forced: true, silent: true, charlotte: true, firstDo: true, priority: Infinity,
				filter: event => event.player !== game.me && !liveTips.subjectsRun,
				async content(event, trigger) {
					liveTips.subjectsRun = true;
					const actor = trigger.player, material = game.createCard("shan", "heart", 2), card = game.createCard("wuzhong", "heart", 7);
					actor.directgain([material, card]);
					await actor.useSkill("zhiheng", [material], []);
					await actor.useCard(card, actor);
					liveTips.subjectsDone = true;
				},
			};
			game.addGlobalSkill("_baby_tip_subjects");
			const sample = () => {
				const nodes = game.players.filter(p => p !== game.me).map(p => {
					const n = p.querySelector(":scope > .decade-baby-player-tip"), b = p.querySelector(":scope > .timeai, :scope > .timePhase");
					return { text: n?.textContent || "", tip: !!n, bar: !!b, color: n && getComputedStyle(n).color, top: n?.getBoundingClientRect().top, barBottom: b?.getBoundingClientRect().bottom };
				});
				if (liveTips.samples.length < 1200) liveTips.samples.push({ event: _status.event?.name, card: _status.event?.card?.name, skill: _status.event?.skill, nodes });
			};
			liveTips.timer = setInterval(sample, 25);
			lib.announce.subscribe("Noname.Game.Event.Changed", () => { if (liveTips.changes.length < 2000) liveTips.changes.push(_status.event?.name); });
			if (!_status.auto) ui.click.auto("forced");
			game.resume2(); game.resume();
		});
		await page.waitForFunction(() => liveTips.subjectsDone, null, { timeout: 25000 });
		await page.waitForTimeout(800);
		const result = await page.evaluate(() => {
			const { samples, changes, timer, _status } = liveTips; clearInterval(timer);
			return { samples, changes, gameStarted: _status.gameStarted, subjectsDone: liveTips.subjectsDone };
		});
		fs.writeFileSync(path.join(__dirname, "baby-player-tips-live-results.json"), JSON.stringify({ result, errors, badAssets }, null, 2) + "\n");
		assert.deepEqual(errors, []); assert.deepEqual(badAssets, []);
		assert(result.samples.some(s => s.nodes.some(n => n.text === "制衡思考中...")), "真实useSkill中未显示制衡");
		assert(result.samples.some(s => s.nodes.some(n => n.text === "无中生有思考中...")), "真实useCard中未显示无中生有");
		for (const sample of result.samples) for (const n of sample.nodes) {
			assert.equal(n.tip, n.bar, "真实回合中提示与计时条同在同退");
			if (n.tip) { assert.equal(n.color, "rgb(255, 255, 255)"); assert(n.top >= n.barBottom - .1); }
		}
		console.log("BABY_PLAYER_TIPS_LIVE_OK", JSON.stringify({ samples: result.samples.length, texts: [...new Set(result.samples.flatMap(s => s.nodes.map(n => n.text)).filter(Boolean))], errors, badAssets }));
	} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
