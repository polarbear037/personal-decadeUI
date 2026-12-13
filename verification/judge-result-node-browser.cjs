const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");
const baseline = process.argv.includes("--baseline");
const beforeBlob = "8f36124b8ef2c1f7d2ed29102867143d1819ab92";

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	const report = { baseline, cases: [], errors: [], dialogs: [], failedResponses: [] };
	try {
		Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"],
			extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_loadingStyle: "off", hp_style: "round", game_speed: "vfast" });
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
		page.on("pageerror", error => report.errors.push(error.message));
		page.on("dialog", dialog => { report.dialogs.push(dialog.message()); return dialog.accept(); });
		page.on("response", response => {
			if (response.status() >= 400) report.failedResponses.push({ status: response.status(), path: decodeURIComponent(new URL(response.url()).pathname) });
		});
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		if (baseline) {
			const source = execFileSync("git", ["show", beforeBlob], { cwd: path.resolve(__dirname, ".."), encoding: "utf8" });
			await page.route("**/src/ui/card-utils.js", route => route.fulfill({ contentType: "text/javascript", body: source }));
			report.beforeBlob = beforeBlob;
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 });
		report.cases = await page.evaluate(async baseline => {
			const { game, lib, ui } = await import("/noname.js");
			const { tryAddPlayerCardUseTag } = await import("/extension/十周年UI/src/ui/card-utils.js");
			game.pause();
			const rows = [], player = game.players[0];
			for (const style of baseline ? ["babysha"] : ["babysha", "onlineUI", "othersOff", "on", "off", "codename"]) {
				lib.config.extension_十周年UI_newDecadeStyle = style;
				for (const scenario of baseline ? ["missing-clone"] : ["normal", "missing-clone", "captured-node", "rejudge", "rejudge-missing-clone", "removed", "removed-clone"]) {
					for (const success of [true, false]) {
						const source = game.createCard("sha", "spade", 9);
						const original = source.copy("thrown", false);
						ui.arena.append(original);
						const event = new lib.element.GameEvent("judge", false);
						Object.assign(event, { player, judgestr: "八卦阵", node: original, judge2: () => success });
						let stopped = 0;
						const effects = [];
						original._ap = { stopSpineAll() { stopped++; } };
						const runtime = { element: decadeUI.element, animation: { cap: {
							playSpineTo(node, effect) { effects.push({ target: node === original ? "original" : "replacement", action: effect.action }); return true; },
						} } };
						player.judging.unshift(source);
						tryAddPlayerCardUseTag(original, player, event, runtime);
						player.judging.shift();
						effects.length = 0;
						let finalSource = source, finalNode = original;
						if (scenario.startsWith("rejudge")) {
							finalSource = game.createCard("shan", "heart", 2);
							finalNode = finalSource.copy("thrown", false); ui.arena.append(finalNode);
						}
						if (["normal", "rejudge", "removed-clone"].includes(scenario)) finalSource.clone = finalNode;
						if (scenario.startsWith("removed")) original.remove();
						event.result = { card: finalSource, node: original, suit: finalSource.suit, number: finalSource.number, judge: success ? 1 : -1 };
						if (scenario === "captured-node") { delete event.node; delete event.result.node; }
						let error = null;
						try { event.triggerMessage("judgeresult"); } catch (caught) { error = { name: caught.name, message: caught.message }; }
						rows.push({ style, scenario, success, error, effects, stopped, apcardCleared: event.apcard === undefined,
							text: finalNode.querySelector(".used-info")?.textContent || "", oldText: original.querySelector(".used-info")?.textContent || "",
							physicalUnchanged: !finalSource.querySelector(".used-info"), resultUnchanged: event.result.card === finalSource });
						original.remove(); if (finalNode !== original) finalNode.remove(); source.remove(); finalSource.remove();
					}
				}
			}
			return rows;
		}, baseline);
		if (baseline) {
			for (const row of report.cases) { assert.equal(row.error?.name, "TypeError"); assert.match(row.error.message, /querySelector/); }
			console.log("JUDGE_RESULT_BASELINE_REPRODUCED", report.cases[0].error.message);
		} else {
			for (const row of report.cases) {
				assert.equal(row.error, null, JSON.stringify(row));
				assert.ok(row.stopped >= 1, "Old judge loop must stop before result handoff");
				assert.equal(row.apcardCleared, true); assert.equal(row.resultUnchanged, true); assert.equal(row.physicalUnchanged, true);
				const hidden = row.scenario.startsWith("removed") || row.scenario === "rejudge-missing-clone";
				assert.equal(row.effects.length, hidden ? 0 : 1, JSON.stringify(row));
				if (!hidden) {
					assert.equal(row.effects[0].target, row.scenario === "rejudge" ? "replacement" : "original");
					assert.equal(row.effects[0].action, row.style === "onlineUI" ? row.success ? "play" : "play2" : row.success ? "play4" : "play5");
				}
				if (row.scenario === "rejudge-missing-clone") assert.doesNotMatch(row.oldText, /判定[生失]效/);
			}
			// 在真实游戏事件循环中使用公开 copy(false)，确认缺少 clone 仍完成 judge 及其 callback。
			await page.evaluate(async () => {
				const { game, lib, ui, _status } = await import("/noname.js");
				lib.config.extension_十周年UI_newDecadeStyle = "babysha";
				window.judgeNodeProbe = { cases: [], done: false };
				lib.skill._judge_result_node_probe = { trigger: { global: "phaseUseBegin" }, forced: true, silent: true, charlotte: true,
					filter: () => !judgeNodeProbe.started,
					async content() {
						judgeNodeProbe.started = true;
						const actor = game.me;
						for (const player of game.players) { player.init("caocao"); player.removeSkills(player.getSkills()); }
						const cap = decadeUI.animation.cap, play = cap.playSpineTo, delay = game.delay;
						cap.playSpineTo = () => false; game.delay = async () => {};
						try {
							for (const missingClone of [false, true]) for (const success of [true, false]) {
								const source = game.createCard("sha", "spade", 9);
								if (missingClone) { const copy = source.copy; source.copy = function (...args) { return copy.call(this, ...args, false); }; }
								const row = { missingClone, success, callback: false }; judgeNodeProbe.cases.push(row);
								const event = actor.judge({ directresult: source, noJudgeTrigger: true, judge: () => success ? 1 : -1,
									callback() { judgeNodeProbe.cases.at(-1).callback = true; } });
								await event;
								Object.assign(row, { hasClone: !!source.clone, result: event.result.bool, resultCardUnchanged: event.result.card === source,
									text: event.result.node.querySelector(".used-info")?.textContent, apcardCleared: event.apcard === undefined });
							}
						} finally { cap.playSpineTo = play; game.delay = delay; }
						judgeNodeProbe.done = true; game.pause();
					} };
				game.addGlobalSkill("_judge_result_node_probe");
				if (!_status.auto) ui.click.auto("forced"); game.resume2(); game.resume();
			});
			await page.waitForFunction(() => judgeNodeProbe.done, null, { timeout: 45000 });
			report.native = await page.evaluate(() => judgeNodeProbe.cases);
			for (const row of report.native) {
				assert.equal(row.hasClone, !row.missingClone); assert.equal(row.result, row.success);
				assert.equal(row.callback, true); assert.equal(row.resultCardUnchanged, true); assert.equal(row.apcardCleared, true);
				assert.match(row.text, row.success ? /判定生效/ : /判定失效/);
			}
			assert.deepEqual(report.errors, []);
			assert.deepEqual(report.dialogs.filter(message => /(?:TypeError|ReferenceError|SyntaxError)/.test(message)), []);
			console.log("JUDGE_RESULT_NODE_OK", report.cases.length, "node/style cases;", report.native.length, "native judge/callback cases");
		}
	} finally {
		fs.writeFileSync(path.join(__dirname, baseline ? "judge-result-node-before.json" : "judge-result-node-results.json"), JSON.stringify(report, null, 2) + "\n");
		await browser.close(); server.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
