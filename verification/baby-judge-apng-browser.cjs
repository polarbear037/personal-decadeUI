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
				const { game, ui, lib, _status } = await import("/noname.js");
				Object.assign(window, { game, ui, lib, _status });
				game.pause(); game.pause2();
				for (const dialog of [...ui.dialogs]) dialog.close();
				ui.arena.classList.remove("choose-character");
				game.me = game.players[0]; game.me.init("liubei"); game.players[1].init("guanyu");
				_status.gameStarted = true;
				if (lib.config.extension_十周年UI_newDecadeStyle === "babysha") ui.window.style.setProperty("background", "#aab4df", "important");
				for (const player of game.players.slice(0, 2)) for (const name of ["lebu", "bingliang", "shandian"]) {
					const card = game.createCard(name, "spade", 6);
					player.$addVirtualJudge(card, [card]);
				}
				window.readMarks = () => game.players.slice(0, 2).flatMap((player, seat) => [...player.node.judges.children].map(card => {
					const node = card.node.judgeMark.node.judge, css = getComputedStyle(node), rect = node.getBoundingClientRect();
					return { seat, name: card.viewAs || card.name, url: css.backgroundImage, width: rect.width, height: rect.height, visible: node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) };
				}));
			});
			await page.waitForFunction(() => readMarks().length === 6 && readMarks().every(mark => /\.png/.test(mark.url)));
			await page.waitForTimeout(700);
			const marks = await page.evaluate(() => readMarks());
			assert.equal(await page.evaluate(() => document.body.dataset.style), style);
			for (const mark of marks) {
				assert(mark.visible && mark.width > 0 && mark.height > 0, JSON.stringify(mark));
				if (style === "babysha") assert.match(mark.url, /\/baby\/h5_paiju_eff_(le|bing|dian)_dynamic\.png/);
				else assert(!mark.url.includes("/baby/"), JSON.stringify(mark));
			}
			const result = { style, marks, errors, consoleErrors, badAssets };
			if (style === "babysha") {
				result.animation = [];
				for (const name of ["lebu", "bingliang", "shandian"]) {
					// 本体卡牌属性以运行时节点为准，给待截图标记分配稳定选择器。
					await page.evaluate(name => { [...game.me.node.judges.children].find(card => card.name === name).node.judgeMark.node.judge.id = "baby-apng-probe"; }, name);
					const hashes = [];
					const started = Date.now();
					for (let sample = 0; sample < 7; sample++) {
						const png = await page.locator("#baby-apng-probe").screenshot();
						hashes.push(crypto.createHash("sha256").update(png).digest("hex"));
						await page.waitForTimeout(360);
					}
					assert(new Set(hashes).size >= 3, `${name}: APNG did not animate`);
					result.animation.push({ name, durationObservedMs: Date.now() - started, distinctScreenshots: new Set(hashes).size });
					await page.evaluate(() => document.getElementById("baby-apng-probe").removeAttribute("id"));
				}
				result.virtual = await page.evaluate(async () => {
					const material = game.createCard("sha", "heart", 9);
					game.me.$addVirtualJudge({ name: "lebu", isCard: false }, [material]);
					await new Promise(resolve => setTimeout(resolve, 250));
					return readMarks().find(mark => mark.seat === 0 && mark.name === "lebu");
				});
				assert.match(result.virtual.url, /h5_paiju_eff_le_dynamic\.png/);
				await page.screenshot({ path: path.join(__dirname, "baby-judge-apng-browser.png") });
			}
			assert.deepEqual(errors, []); assert.deepEqual(badAssets, []);
			assert.deepEqual(consoleErrors.filter(message => /ReferenceError|TypeError|SyntaxError/.test(message)), []);
			results.push(result);
			console.log("JUDGE_STYLE_OK", style);
			await page.close();
		}
		fs.writeFileSync(path.join(__dirname, process.argv.includes("--baby-only") ? "baby-judge-apng-baby-only-results.json" : "baby-judge-apng-results.json"), JSON.stringify(results, null, 2) + "\n");
		console.log("BABY_JUDGE_APNG_OK: native judge entry, both seats, 3 complete animation cycles; styles=" + results.map(result => result.style).join(","));
	} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
