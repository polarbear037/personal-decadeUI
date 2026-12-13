const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

async function verifyNianWindow(page, kind, message) {
	const seatBar = kind === "bottles" || kind === "music";
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.evaluate(async kind => {
		const { ui, game, lib } = await import("/noname.js");
		const base = "/extension/三服新武将/character/hl_nian_common/";
		const { createNianDialog } = await import(base + "ui.js");
		const { mountGame } = await import(base + "view.js");
		const { boardFromLevel } = await import(base + "rope.js");
		const { ropeLevels } = await import(base + "data.js");
		lib.config.extension_十周年UI_jindutiaoYangshi = "6";
		lib.config.extension_十周年UI_jindutiaoSet = "26";
		lib.config.extension_十周年UI_jindutiaoST = "1000";
		ui.arena.dataset.loadingStyle = "dialog_欢杀";
		const { config } = await import("/extension/十周年UI/src/config/index.js");
		config.optimizePrompt.onclick("baby");
		const models = await import(base + "models.js");
		const titles = { rope: "理烦", stairs: "登阶", balance: "权衡", formation: "踏阵", bottles: "定乱", music: "溯洄" };
		const { dialog, content } = createNianDialog(ui, titles[kind]);
		let view;
		if (kind === "music") {
			const { createMusicView } = await import(base + "../hl_nian_zhouyu/view.js");
			const { createMusic } = await import(base + "../hl_nian_zhouyu/music.js");
			dialog.classList.add("sf-hl-music-dialog");
			view = await createMusicView(content, createMusic());
			dialog.open();
			view.resize();
		} else {
			const state = {
				rope: () => boardFromLevel(ropeLevels[0]),
				stairs: () => models.createStairs(),
				formation: () => models.createFormation(5, [], () => .7),
				bottles: () => models.createBottles(),
				balance: () => ({ board: [Array(16).fill(0), Array(16).fill(0)], stock: [1, 2, 2, 2, 2, 2, 3] }),
			}[kind]();
			view = mountGame(content, kind, state);
			view.open(game);
		}
		if (kind === "music" || kind === "bottles") game.Jindutiaoplayer();
		window.closeNianTest = () => { view.destroy(); dialog.close(); };
	}, kind);
	const dialog = page.locator(kind === "music" ? ".sf-hl-music-dialog" : `.hl-nian-game-dialog[data-nian-game="${kind}"]`);
	const bar = seatBar ? page.locator("body > #jindutiaopl") : dialog.locator(":scope > .hl-nian-window-progress");
	await bar.waitFor({ state: "visible" });
	await dialog.evaluate(async d => { await Promise.all(d.getAnimations().map(a => a.finished)); });
	const cdp = await page.context().newCDPSession(page);
	async function messageRect() {
		const { documents: [doc], strings } = await cdp.send("DOMSnapshot.captureSnapshot", { computedStyles: [] });
		const matches = doc.layout.text.flatMap((index, i) =>
			strings[index] === message ? [doc.layout.bounds[i]] : []);
		assert.equal(matches.length, 1);
		const [x, y, width] = matches[0];
		return { center: x + width / 2, y };
	}
	const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 2, `${actual} vs ${expected}`);
	const first = await messageRect(), original = await bar.boundingBox();
	near(first.center, original.x + original.width / 2);
	assert.ok(first.y < original.y);
	const prop = seatBar ? "bottom" : "top";
	const position = await bar.evaluate((el, prop) => {
		const prior = el.style[prop];
		el.style.transition = "none";
		el.style[prop] = `calc(${prior} + ${prop === "bottom" ? 44 : -44}px)`;
		return prior;
	}, prop);
	const moved = await messageRect(), next = await bar.boundingBox();
	assert.ok(original.y - next.y > 20);
	near(moved.y - first.y, next.y - original.y);
	await bar.evaluate((el, [key, value]) => { el.style[key] = value; }, [prop, position]);
	await page.setViewportSize({ width: 1100, height: 650 });
	await dialog.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	const resized = await messageRect(), resizedBar = await bar.boundingBox();
	near(resized.center, resizedBar.x + resizedBar.width / 2);
	await bar.evaluate(el => el.remove());
	const expired = await messageRect();
	if (!seatBar) {
		near(expired.y, resized.y);
		near(expired.center, resized.center);
	}
	assert.equal(await dialog.evaluate(d => {
		d.classList.add("dialog-baby-collapsed");
		const content = getComputedStyle(d, "::after").content;
		d.classList.remove("dialog-baby-collapsed");
		return content;
	}), "none");
	await messageRect();
	await page.evaluate(async () => {
		const { config } = await import("/extension/十周年UI/src/config/index.js");
		config.optimizePrompt.onclick("off");
	});
	assert.equal(await dialog.evaluate(d => getComputedStyle(d, "::after").content), "none");
	await page.evaluate(() => window.closeNianTest());
	await dialog.waitFor({ state: "detached" });
	await cdp.detach();
	console.log(kind, { first, moved, resized, expired });
}

async function run() {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		for (const board of ["babysha", "onlineUI", "othersOff"]) {
			Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], touchscreen: false,
				extension_十周年UI_newDecadeStyle: board, extension_十周年UI_optimizePrompt: "baby", extension_十周年UI_handTipFontSize: 0 });
			const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
			const errors = [];
			page.on("pageerror", error => errors.push(error.message));
			page.on("dialog", dialog => dialog.accept());
			await dependencies(page);
			for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
				if (fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8").includes("as __require")) await page.unroute("**/node_modules/.pnpm/" + file);
			}
			await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
			await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 30000 }).catch(err => { throw Error(err.message + " " + errors.join("; ")); });
			const r = await page.evaluate(async () => {
				const { game, lib, ui, get, _status } = await import("/noname.js");
				const { Content } = await import("/noname/library/element/content.js");
				const { config } = await import("/extension/十周年UI/src/config/index.js");
				const { refreshOptimizedPrompt, clearOptimizedPrompts } = await import("/extension/十周年UI/src/ui/optimizedPrompt.js");
				game.pause(); game.resume = () => {};
				game.me = game.players[0]; game.me.init("sunquan");
				const actor = game.players[1]; actor.init("guanyu");
				_status.currentPhase = game.me; _status.auto = false; _status.over = false;
				lib.config.auto_confirm = false; lib.config.skip_shan = false;
				ui.arena.classList.remove("choose-character");
				const sha = game.createCard("sha", "spade", 7);
				game.me.directgain([sha, game.createCard("shan", "heart", 8), game.createCard("tao", "heart", 3)]);
				const phase = game.createEvent("phaseUse", false); phase.player = game.me;
				const tip = () => ui.arena.querySelector(".decade-optimized-hand-tip:not(.hidden)");
				const read = () => tip()?.querySelector(".decade-official-main")?.textContent;
				async function open(e) {
					game.uncheck(); for (const dialog of [...ui.dialogs]) dialog.close(); clearOptimizedPrompts();
					e.parent = phase; e._skillChoice = []; _status.clicked = false; _status.eventManager.setStatusEvent(e, true);
					await Content[e.name][0](e, null, game.me); refreshOptimizedPrompt();
				}
				const phaseChoice = () => game.me.chooseToUse({ type: "phase" });
				await open(phaseChoice());
				const out = { option: config.optimizePrompt.item.baby, phase: read() };
				const quickButton = ui.arena.querySelector(".baby-select-all-button");
				if (quickButton) out.phaseQuickVisible = !quickButton.hidden;
				ui.click.card.call(sha); out.sha = read();
				if (quickButton) {
					out.shaQuickHidden = quickButton.hidden;
					const tiesuo = game.createCard("tiesuo", "club", 12);
					game.me.directgain([tiesuo]);
					await open(phaseChoice());
					ui.click.card.call(tiesuo);
					out.tiesuoHidden = ui.selected.cards.includes(tiesuo) && quickButton.hidden;
					_status.clicked = false; ui.click.target.call(actor);
					out.targetHidden = ui.selected.targets.includes(actor) && quickButton.hidden;
					out.targetImage = getComputedStyle(actor, "::before").backgroundImage;
					actor.classList.add("target");
					await new Promise(resolve => setTimeout(resolve, 550));
					out.targetShadow = getComputedStyle(actor).boxShadow;
					game.uncheck();
					actor.classList.remove("target");
					await new Promise(resolve => setTimeout(resolve, 80));
					out.afterShadow = getComputedStyle(actor).boxShadow;
					await open(phaseChoice()); ui.click.card.call(sha);
				}
				out.highlight = getComputedStyle(tip().querySelector("font")).color;
				out.stroke = getComputedStyle(tip().firstChild).webkitTextStrokeColor;
				out.size = getComputedStyle(tip()).fontSize;
				const fontInput = document.createElement("input"); fontInput.value = "25";
				config.handTipFontSize.onblur.call(fontInput); out.customSize = getComputedStyle(tip()).fontSize;
				fontInput.value = "0"; config.handTipFontSize.onblur.call(fontInput);
				const buttons = document.querySelector("#dui-controls .lbtn-confirm");
				if (buttons && buttons.getBoundingClientRect().height) {
					const a = tip().getBoundingClientRect(), b = buttons.getBoundingClientRect();
					out.overlap = a.bottom > b.top && b.bottom > a.top && a.right > b.left && b.right > a.left;
				}
				for (const style of ["online", "xinsha", "baby"]) {
					config.optimizePrompt.onclick(style); (out.switches ||= []).push(tip()?.dataset.optimizedPromptStyle);
				}
				await open(phaseChoice()); ui.click.skill("zhiheng"); out.skill = read();
				await open(game.me.chooseToUse({ type: "respondShan", prompt: "请使用一张闪响应杀", respondTo: [actor, sha], shanRequired: 2, prompt2: "附加条件" }));
				out.response = read(); out.detail = tip()?.querySelector(".decade-official-detail")?.textContent;
				actor.hp = -1;
				await open(game.me.chooseToUse({ type: "dying", dying: actor, prompt: get.translation(actor) + "濒死，是否帮助？" }));
				out.dying = read();
				const { buildBabyPrompt } = await import("/extension/十周年UI/src/ui/babyPrompt.js");
				lib.skill.hllifan = {};
				lib.translate.hllifan = "理烦";
				lib.translate.hllifan_info = "每轮开始或你造成伤害后，可以梳理绳结。";
				const ask = game.me.chooseBool("是否发动【理烦】？");
				out.lifan = buildBabyPrompt(ask, ask.prompt, "hllifan", lib.translate.hllifan_info);
				out.lifanExtra = buildBabyPrompt(ask, ask.prompt, "hllifan", lib.translate.hllifan_info + "<br>只能选择其他角色").detail;
				out.lifanTarget = buildBabyPrompt(ask, "痴：将目标改为关羽？", "hllifan", "").main;
				const trick = game.createCard("wuzhong", "heart", 2);
				for (const state of [1, -1]) {
					const effect = state > 0 ? "生效" : "失效";
					const prompt = get.translation(actor) + "对自己使用的" + get.translation(trick) + "即将" + effect + "。是否使用【无懈可击】？";
					await open(game.me.chooseToUse({ type: "wuxie", prompt, info_map: { state, player: actor, target: actor, card: trick } }));
					(out.wuxie ||= []).push(read());
				}
				await open(game.me.chooseToDiscard(2)); out.discard = read();
				const all = ui.arena.querySelector(".baby-select-all-button");
				if (all) {
					const sort = ui.arena.querySelector(".baby-sort-button");
					out.quickAbove = !all.hidden && all.getBoundingClientRect().bottom <= sort.getBoundingClientRect().top + 1;
					const first = get.selectableCards()[0]; _status.clicked = false; ui.click.card.call(first);
					all.click(); out.quickFill = [ui.selected.cards.length, ui.selected.cards.includes(first), all.getAttribute("aria-pressed"), all.textContent];
					out.quickSkin = getComputedStyle(all).backgroundImage; out.quickShadow = getComputedStyle(all).boxShadow;
					all.click(); out.quickClear = ui.selected.cards.length;
					game.me.directgain([game.createCard("shan", "diamond", 5)]);
					const one = game.me.chooseCard(1, card => card.name === "shan");
					await open(one);
					if (ui.selected.cards.length) all.click(); // 本体可能已经自动选中一张闪。
					all.click(); out.quickSingle = ui.selected.cards.map(card => card.name);
					game.uncheck(); out.quickHidden = all.hidden;
				}
				await open(game.me.chooseToUse({ type: "phase", prompt: "只可选择黑色锦囊牌" })); out.custom = read();
				config.optimizePrompt.onclick("off"); out.closed = !tip() && !ui.arena.dataset.decadeOptimizedActive;
				config.optimizePrompt.onclick("baby"); await open(game.me.chooseToUse({ type: "phase", prompt: false })); out.silent = !tip();
				return out;
			});
			console.log(board, r);
			assert.equal(r.option, "欢乐三国杀"); assert.equal(r.phase, "出牌阶段，请选择一张卡牌");
			assert.equal(r.sha, "请选择杀的目标"); assert.equal(r.highlight, "rgb(253, 221, 6)");
			assert.equal(r.stroke, "rgb(187, 116, 48)"); assert.equal(r.size, "16.5px");
			assert.equal(r.customSize, "25px"); assert.deepEqual(r.wuxie, ["无中生有对关羽即将生效，是否使用无懈可击", "无中生有对关羽即将失效，是否使用无懈可击"]);
			assert.notEqual(r.overlap, true); assert.deepEqual(r.switches, ["online", "xinsha", "baby"]);
			assert.equal(r.skill, "请选择你要弃置的牌"); assert.equal(r.response, "成为【杀】的目标，请使用两张【闪】");
			assert.equal(r.detail, "附加条件"); assert.match(r.dying, /濒死，需要2个桃/);
			assert.equal(r.lifan.main, "是否发动【理烦】"); assert.equal(r.lifan.detail, "");
			assert.equal(r.lifanExtra, "只能选择其他角色"); assert.equal(r.lifanTarget, "痴：将目标改为关羽？");
			assert.equal(r.discard, "弃置2张牌"); assert.equal(r.custom, "只可选择黑色锦囊牌");
			if (board === "babysha") {
				assert.ok(r.phaseQuickVisible && r.shaQuickHidden && r.tiesuoHidden && r.targetHidden);
				assert.match(r.targetImage, /h5_kapaixuanzhong_dynamic/);
				assert.equal(r.targetShadow, "none"); assert.equal(r.afterShadow, "none");
				assert.match(r.quickSkin, /selfSeatOptBtn_selected/); assert.equal(r.quickShadow, "none");
				assert.ok(r.quickAbove); assert.deepEqual(r.quickFill, [2, true, "true", "全选"]); assert.equal(r.quickClear, 0);
				assert.deepEqual(r.quickSingle, ["shan"]); assert.ok(r.quickHidden);
			} else assert.equal(r.quickFill, undefined);
			assert.ok(r.closed && r.silent); assert.deepEqual(errors, []);
			if (board === "babysha") {
				for (const [kind, message] of Object.entries({
					rope: "拖动绳子下方的绳头，把打结的部分解开",
					stairs: "请进行一次登阶，击败目标可获得技能",
					formation: "规划路线并行进于九宫阵中",
					balance: "点击选取合适的图形填入左侧天平，使两边天平平衡",
					bottles: "将任意一种颜色的种子全部放入同一樽礼器",
					music: "点击可以锁定音，下次谱乐被锁定的音不会被改变",
				})) await verifyNianWindow(page, kind, message);
				assert.deepEqual(errors, []);
			}
			await page.close();
		}
	} finally { await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
