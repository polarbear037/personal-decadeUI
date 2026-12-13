const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "3" } },
		extension_十周年UI_newDecadeStyle: "babysha", hp_style: "round", game_speed: "vfast" });
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		const page = await browser.newPage();
		const errors = [];
		page.on("pageerror", error => { errors.push(error.message); console.error(error.stack); });
		page.on("dialog", dialog => { if (dialog.message().includes("错误信息")) console.error(dialog.message()); return dialog.accept(); });
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(2).waitFor({ state: "attached", timeout: 45000 });
		await page.evaluate(async () => {
			const { game, lib, ui, _status } = await import("/noname.js");
			await import("/character/sp2.js");
			const xiaoyan = lib.skill.starxiaoyan || lib.imported.character.sp2.skill.starxiaoyan;
			const { installLineOriginCorrection } = await import("/extension/雷的ol/utils/lineOriginCorrection.js");
			installLineOriginCorrection({ lib, game });
			lib.skill._testLineFallback = {
				trigger: { global: "phaseUseBegin" }, forced: true, silent: true, firstDo: true,
				filter: () => !window.lineTestStarted,
				async content() {
					window.lineTestStarted = true;
					const source = game.me;
					const targets = game.players.filter(player => player !== source);
					for (const player of game.players) {
						player.init("caocao");
						player.removeSkills(player.getSkills());
						for (const card of player.getCards("he")) card.remove();
					}
					lib.config.zhishixian = "TestLine";
					game.linexy = undefined;
					game.zsOriginLineXy = undefined;
					const before = targets.map(player => player.hp);
					const lines = [];
					const observer = new MutationObserver(records => {
						for (const record of records) for (const node of record.addedNodes) {
							if (node.matches?.(".linexy")) lines.push(node);
						}
					});
					observer.observe(ui.arena, { childList: true });
					const skill = game.createEvent("starxiaoyan");
					skill.player = source;
					skill.setContent(xiaoyan.content);
					await skill;
					observer.disconnect();
					const hits = targets.map((player, i) => before[i] - player.hp);
					const calls = [];
					function renderer(name) {
						return function (path, config, animated) {
							calls.push({ name, bound: this === game, valid: path.length === 4 && path.every(Number.isFinite), config, animated });
						};
					}
					game.zsOriginLineXy = renderer("original");
					source.line(targets[0], "fire");
					game.zsTestLineLineXy = renderer("selected");
					source.line(targets[0], "fire");
					game.linexy = renderer("active");
					source.line([source, ...targets], "fire");
					window.lineTest = { hits, lines: lines.length, calls };
					game.pause();
				},
			};
			game.addGlobalSkill("_testLineFallback");
			if (!_status.auto) ui.click.auto("forced");
			game.resume2(); game.resume();
		});
		await page.waitForFunction(() => window.lineTest, null, { timeout: 60000 });
		const { hits, lines, calls } = await page.evaluate(() => lineTest);
		assert(hits.length >= 2 && hits.every(hit => hit === 1));
		assert.equal(lines, hits.length);
		assert.deepEqual(calls.map(call => call.name), ["original", "selected", ...hits.map(() => "active")]);
		assert(calls.every(call => call.valid && call.bound && call.config === "fire" && call.animated));
		assert.deepEqual(errors, []);
		console.log(`STARXIAOYAN_OK: ${lines} lines, ${hits.length} targets damaged, all renderer paths passed`);
	} finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
