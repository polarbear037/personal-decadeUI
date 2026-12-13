const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");
const root = path.resolve(__dirname, "..");
const results = [];
const near = (actual, expected, label) => assert(Math.abs(actual - expected) < .5, `${label}: ${actual} vs ${expected}`);

(async () => {
	const source = JSON.parse(fs.readFileSync(path.join(__dirname, "baby-player-tips-source.json"), "utf8"));
	for (const asset of source.assets) assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(root, asset.path))).digest("hex"), asset.sha256);
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		for (const style of process.argv.includes("--baby-only") ? ["babysha"] : ["babysha", "onlineUI", "othersOff", "on", "off", "codename"]) {
			console.log("PLAYER_TIPS_START", style);
			Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], mode_config: { identity: { player_number: "4" } },
				extension_十周年UI_newDecadeStyle: style, extension_十周年UI_rightLayout: "on", extension_十周年UI_jindutiaoYangshi: "0", touchscreen: false });
			const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
			const errors = [], badAssets = [], consoleErrors = [];
			page.on("pageerror", error => errors.push(error.message));
			page.on("dialog", dialog => { errors.push(dialog.message()); return dialog.accept(); });
			page.on("console", msg => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
			page.on("response", res => { if (res.status() >= 400 && /\/progress\/baby\/|baby-player-tips|FZZhunYuan/.test(decodeURIComponent(res.url()))) badAssets.push(`${res.status()} ${res.url()}`); });
			await dependencies(page);
			for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
				if (/as __require/.test(fs.readFileSync(path.resolve(root, "../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
			}
			await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
			await page.locator("#arena > .player").nth(3).waitFor({ state: "attached", timeout: 45000 });
			await page.waitForFunction(() => !document.querySelector("#loading-screen"));
			await page.evaluate(async () => {
				const { game, ui, lib, get, _status } = await import("/noname.js");
				const tips = await import("/extension/十周年UI/src/ui/baby-player-tips.js");
				const { Content } = await import("/noname/library/element/content.js");
				Object.assign(window, { game, ui, lib, get, _status, tips, Content });
				game.pause(); game.pause2(); game.resume = () => {};
				for (const d of [...ui.dialogs]) d.close();
				for (const c of [...ui.controls]) c.close();
				ui.arena.classList.remove("choose-character");
				game.me = game.players[0]; game.me.init("liubei");
				window.actor = game.players[1]; actor.init("guanyu"); game.players[2].init("caocao"); game.players[3].init("sunquan");
				game.players.forEach((p, i) => { if (!p.playerid) p.playerid = "baby-tip-seat-" + i; });
				_status.currentPhase = actor; _status.gameStarted = true; _status.over = false;
				window.phase = game.createEvent("phaseUse", false); phase.player = actor;
				window.activate = event => { _status.eventManager.setStatusEvent(event, true); return event; };
				window.choose = props => {
					const event = actor[props.name](); Object.assign(event, props); event.parent = props.parent || phase;
					activate(event); return event;
				};
				window.read = (p = actor) => {
					const tip = p.querySelector(":scope > .decade-baby-player-tip"), bar = p.querySelector(":scope > .timeai, :scope > .timePhase"), fill = bar?.firstElementChild;
					const t = tip && getComputedStyle(tip), b = bar && getComputedStyle(bar), f = fill && getComputedStyle(fill);
					return { text: tip?.textContent || "", tip: !!tip, bar: !!bar, count: p.querySelectorAll(":scope > .tipshow").length, color: t?.color, strokeColor: t?.webkitTextStrokeColor, stroke: t?.webkitTextStrokeWidth,
						font: t?.fontFamily, fontSize: t?.fontSize, background: t?.backgroundImage, rect: tip?.getBoundingClientRect().toJSON(), seat: p.getBoundingClientRect().toJSON(),
						barRect: bar?.getBoundingClientRect().toJSON(), barClass: bar?.className, fillRect: fill?.getBoundingClientRect().toJSON(), bgImage: b?.borderImageSource, bgSlice: b?.borderImageSlice,
						fillImage: f?.borderImageSource, fillSlice: f?.borderImageSlice, step: fill?.data, legacyImage: bar?.querySelector("img")?.src };
				};
			});
			assert.equal(await page.locator("body").getAttribute("data-style"), style);
			const result = { style, errors, badAssets, consoleErrors, scenes: {} };
			result.native = await page.evaluate(async () => {
				const event = choose({ name: "chooseToUse", type: "phase" });
				await Content.chooseToUse[0](event, null, actor);
				return { result: event.result };
			});
			assert.equal(result.native.result, "ai");
			await page.waitForFunction(() => actor.querySelector(":scope > .timeai, :scope > .timePhase"));
			await page.waitForTimeout(180);
			result.native.seat = await page.evaluate(() => read());
			if (style !== "babysha") {
				assert(!result.native.seat.tip); assert(!result.native.seat.barClass.includes("decade-baby"));
				assert.match(result.native.seat.legacyImage, style === "on" || style === "othersOff" ? /timeX\.png$/ : /time\.png$/);
			} else {
				assert.equal(result.native.seat.text, "出牌思考中...");
				const cases = [
					["wuxie", { name: "chooseToUse", type: "wuxie" }, "无懈可击思考中..."],
					["shan", { name: "chooseToRespond", filterCard: { name: "shan" } }, "闪思考中..."],
					["sha", { name: "chooseToRespond", filterCard: { name: "sha" } }, "杀思考中..."],
					["dying", { name: "chooseToUse", type: "dying" }, "桃思考中..."],
					["skill", { name: "chooseToUse", skill: "wusheng" }, "武圣思考中..."],
					["cancelSkill", { name: "chooseToUse", type: "phase" }, "出牌思考中..."],
				];
				for (const [name, props, expected] of cases) {
					await page.evaluate(props => { choose(props); }, props); await page.waitForTimeout(180);
					const row = await page.evaluate(() => read()); result.scenes[name] = row;
					assert.equal(row.text, expected); assert.equal(row.count, 1); assert.equal(row.color, "rgb(255, 255, 255)");
					assert.equal(row.strokeColor, "rgb(106, 70, 35)"); assert.equal(row.background, "none");
					assert.match(row.bgImage, /seatui_countdown_bg_png\.png/); assert.match(row.fillImage, /seatui_countdown_bar_png\.png/);
					assert.equal(row.bgSlice, "2 5 fill"); assert.equal(row.fillSlice, "1 10 fill");
					if (name === "wuxie") {
						const all = await page.evaluate(() => game.players.map(p => read(p)));
						assert(!all[0].tip); assert(all.slice(1).every(s => s.tip && s.text === expected)); result.wuxieSeats = all;
					}
				}
				result.actions = await page.evaluate(() => {
					const rows = {};
					for (const [name, props, expected] of [
						["useCard", { card: { name: "wuzhong" } }, "无中生有思考中..."],
						["respond", { card: { name: "shan" } }, "闪思考中..."],
						["useSkill", { skill: "zhiheng" }, "制衡思考中..."],
						["wusheng_cost", {}, "武圣思考中..."],
					]) {
						const e = game.createEvent(name, false); e.player = actor; e.parent = phase; Object.assign(e, props); activate(e);
						rows[name] = { expected, actual: read().text };
					}
					const source = game.createEvent("wusheng", false); source.player = game.me; source.parent = phase;
					choose({ name: "chooseToRespond", filterCard: { name: "shan" }, parent: source }); rows.otherSkill = { expected: "闪思考中...", actual: read().text };
					for (const [name, expected] of [["phaseZhunbei", "开始阶段"], ["phaseJudge", "判定阶段"], ["phaseDraw", "摸牌阶段"], ["phaseUse", "出牌思考中..."], ["phaseDiscard", "弃牌思考中..."]]) {
						const e = game.createEvent(name, false); e.player = actor; activate(e); rows[name] = { expected, actual: read().text };
					}
					choose({ name: "chooseToUse", type: "phase" });
					return rows;
				});
				for (const row of Object.values(result.actions)) assert.equal(row.actual, row.expected);
				result.geometry = [];
				for (const height of [180, 240]) for (const zoom of [1, 1.25]) {
					await page.evaluate(([h, z]) => { document.body.style.setProperty("--baby-seat-height", h + "px"); document.body.style.zoom = String(z); }, [height, zoom]);
					// 原生.player保留尺寸过渡；量取达到设置尺寸后的最终坐标。
					await page.waitForFunction(([h, z]) => Math.abs(actor.getBoundingClientRect().height - h * z) < .1, [height, zoom]);
					await page.evaluate(() => document.fonts.ready);
					const row = await page.evaluate(() => read()); result.geometry.push({ height, zoom, ...row });
					const unit = row.seat.height / 343;
					near(row.barRect.left - row.seat.left, 15 * unit, "bar left"); near(row.barRect.top - row.seat.top, 350 * unit, "bar top");
					near(row.barRect.width, 255 * unit, "bar width"); near(row.barRect.height, 10 * unit / .67, "bar height");
					near(row.rect.left - row.seat.left, 15 * unit, "tip left"); near(row.rect.top - row.seat.top, 245 * unit / .67, "tip top");
					near(row.rect.width, row.barRect.width, "shared width"); assert(row.rect.top >= row.barRect.bottom - 1);
					assert(!row.legacyImage); assert.match(row.font, /FZZhunYuan-M02S/);
				}
				await page.evaluate(() => { document.body.style.zoom = ""; document.body.style.removeProperty("--baby-seat-height"); });
				result.resizeFrames = await page.evaluate(async () => {
					const rows = [];
					for (let frame = 0; frame < 40; frame++) {
						await new Promise(resolve => requestAnimationFrame(resolve));
						const row = read(); rows.push({ tipTop: row.rect.top, barBottom: row.barRect.bottom });
					}
					return rows;
				});
				for (const row of result.resizeFrames) assert(row.tipTop >= row.barBottom - .1, "座位尺寸过渡期间提示不能压住计时条");
				await page.waitForFunction(() => Math.abs(actor.getBoundingClientRect().height - 180) < .1);
				result.stable = await page.evaluate(() => {
					const n = actor.querySelector(".decade-baby-player-tip"), child = n.firstChild, observer = new MutationObserver(() => {});
					observer.observe(n, { subtree: true, childList: true, characterData: true, attributes: true });
					for (let i = 0; i < 60; i++) tips.refreshBabyPlayerTips();
					const value = { sameText: child === n.firstChild, mutations: observer.takeRecords().length }; observer.disconnect(); return value;
				});
				assert.deepEqual(result.stable, { sameText: true, mutations: 0 });
				await page.screenshot({ path: path.join(__dirname, "baby-player-tips-browser.png") });
				result.lifecycle = await page.evaluate(async () => {
					const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), samples = [];
					let running = true;
					const state = () => game.players.map(p => ({ bar: !!p.querySelector(":scope > .timeai, :scope > .timePhase"), tip: !!p.querySelector(":scope > .decade-baby-player-tip") }));
					const sample = () => { samples.push(state()); if (running) requestAnimationFrame(sample); }; sample();
					_status.paused = false; _status.imchoosing = false; await wait(240); const exit = state();
					const native = window.setInterval, callbacks = [];
					window.setInterval = (fn, ms, ...args) => { if (ms === 150) callbacks.push(fn); return native(fn, ms, ...args); };
					choose({ name: "chooseToUse", type: "wuxie" }); _status.paused = true; _status.imchoosing = true;
					await wait(240); window.setInterval = native; const enter = state();
					const widths = [];
					for (let tick = 0; tick < 125; tick++) {
						for (const callback of callbacks) callback();
						if ([0, 60, 120].includes(tick)) widths.push(read());
					}
					const timeout = state(); await wait(220); const later = state(); running = false;
					return { samples, exit, enter, widths, timeout, later, callbackCount: callbacks.length };
				});
				assert.equal(result.lifecycle.callbackCount, 3);
				for (const sample of result.lifecycle.samples) for (const row of sample.slice(1)) assert.equal(row.bar, row.tip);
				assert(result.lifecycle.enter.slice(1).every(row => row.bar && row.tip));
				for (const name of ["exit", "timeout", "later"]) assert(result.lifecycle[name].every(row => !row.bar && !row.tip), name);
				for (const row of result.lifecycle.widths) near(row.fillRect.width / row.barRect.width, row.step / 125, "remaining ratio");
				result.cleanup = await page.evaluate(() => {
					const bar = document.createElement("div"); bar.className = "timeai"; actor.append(bar); tips.refreshBabyPlayerTips();
					const out = {};
					const e = game.createEvent("chooseCharacter", false); e.player = actor; activate(e); out.character = read().tip;
					choose({ name: "chooseToUse", type: "phase" }); lib.config.extension_十周年UI_newDecadeStyle = "onlineUI"; tips.refreshBabyPlayerTips(); out.switched = read().tip;
					lib.config.extension_十周年UI_newDecadeStyle = "babysha"; _status.over = true; tips.refreshBabyPlayerTips(); out.over = read().tip;
					bar.remove(); return out;
				});
				assert.deepEqual(result.cleanup, { character: false, switched: false, over: false });
			}
			assert.deepEqual(errors, []); assert.deepEqual(badAssets, []);
			assert.deepEqual(consoleErrors.filter(msg => /ReferenceError|TypeError|SyntaxError/.test(msg)), []);
			results.push(result); await page.close(); console.log("PLAYER_TIPS_STYLE_OK", style);
		}
		fs.writeFileSync(path.join(__dirname, "baby-player-tips-results.json"), JSON.stringify(results, null, 2) + "\n");
		console.log("BABY_PLAYER_TIPS_OK: native choice, responses, executing actions, 5 phases, 4 layouts, countdown ratios and synchronous lifecycle; styles=" + results.map(r => r.style).join(","));
	} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
