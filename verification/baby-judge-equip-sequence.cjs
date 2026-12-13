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
			mode_config: { identity: { player_number: "2" } }, extension_十周年UI_newDecadeStyle: "babysha" });
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.on("dialog", dialog => { console.log(dialog.message().slice(0, 900)); return dialog.accept(); });
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 });
		await page.evaluate(async speed => {
			const { game, ui, lib, _status } = await import("/noname.js");
			lib.config.extension_十周年UI_cardPrettify = "off";
			const { installCardBeautify } = await import("/extension/雷的欢杀/utils/cardBeautify.js");
			if (!await installCardBeautify()) throw Error("Card skin provider did not load");
			const result = window.sequence = { flights: [], peak: 0, layouts: [], delays: [] };
			lib.config.game_speed = speed;
			lib.skill._checkBabySequence = {
				trigger: { global: "phaseUseBegin" }, forced: true, silent: true, firstDo: true,
				filter: () => !result.started,
				async content() {
					result.started = true;
					const self = game.me, ai = game.players.find(p => p !== self);
					self.init("liubei"); ai.init("guanyu");
					for (const player of [self, ai]) {
						for (const name of ["lebu", "shandian", "bingliang"]) {
							const card = game.createCard(name);
							player.$addVirtualJudge(card, [card]);
						}
					}
					const handCard = game.createCard("shan");
					self.directgain([handCard]);
					for (const side of ["on", "off"]) {
						ui.arena.dataset.rightLayout = side;
						await new Promise(resolve => setTimeout(resolve, 450));
						const view = ui.window.getBoundingClientRect(), hand = self.node.handcards1.firstElementChild.getBoundingClientRect();
						const unit = Math.min(view.width / 1280, view.height / 720);
						const marks = [...self.node.judges.children].map(card => card.node.judgeMark.node.judge.getBoundingClientRect());
						const seat = self.getBoundingClientRect();
						result.layouts.push({ side, unit, scaleX: seat.width / self.offsetWidth, scaleY: seat.height / self.offsetHeight, dx: (marks[0].left - hand.left) / unit,
							gap: (hand.top - marks[0].bottom) / unit, width: marks[0].width / unit,
							steps: marks.slice(1).map((mark, i) => (mark.left - marks[i].left) / unit) });
					}
					const isVisible = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && node.getBoundingClientRect().width > 0;
					result.judges = [...self.node.judges.children].map(card => ({
						name: card.name,
						hasFace: !!card.querySelector(".lei-huansha-card-face"),
						mark: isVisible(card.node.judgeMark.node.judge) && getComputedStyle(card.node.judgeMark.node.judge).backgroundImage !== "none",
						extra: [...card.children].filter(node => node !== card.node.judgeMark && isVisible(node)).map(node => node.className),
						surface: [getComputedStyle(card).backgroundImage, getComputedStyle(card).boxShadow],
						pseudo: ["::before", "::after"].filter(p => {
							const style = getComputedStyle(card, p);
							return style.content !== "none" && style.display !== "none" && style.visibility === "visible" && Number(style.opacity) > 0;
						}),
					}));
					const record = records => {
						for (const record of records) for (const node of record.addedNodes) {
							if (node.classList?.contains("baby-equip-flight")) result.flights.push(node.name);
						}
						result.peak = Math.max(result.peak, ui.arena.querySelectorAll(".baby-equip-flight").length);
					};
					const observer = new MutationObserver(record);
					observer.observe(ui.arena, { childList: true });
					for (const name of ["guanshi", "bagua", "chitu"]) {
						const card = game.createCard(name);
						ai.directgain([card]);
						const event = ai.useCard(card, ai);
						result.delays.push(event.delayx !== false);
						await event;
					}
					await new Promise(resolve => setTimeout(resolve, 1200));
					observer.disconnect();
					result.equips = ai.getVCards("e").map(card => card.name);
					result.done = true;
					game.pause();
				}
			};
			game.addGlobalSkill("_checkBabySequence");
			if (!_status.auto) ui.click.auto("forced");
			game.resume2(); game.resume();
		}, process.argv[2] || "mid");
		await page.waitForFunction(() => window.sequence.done, null, { timeout: 45000 }).catch(async error => {
			console.log(errors, await page.evaluate(async () => [sequence, (await import("/noname.js"))._status.event?.name]));
			throw error;
		});
		const result = await page.evaluate(() => sequence);
		console.log(JSON.stringify(result));
		assert.deepEqual(errors, []);
		for (const judge of result.judges) {
			assert(judge.hasFace && judge.mark, judge.name);
			assert.deepEqual(judge.extra, [], judge.name);
			assert.deepEqual(judge.pseudo, [], judge.name);
			assert.deepEqual(judge.surface, ["none", "none"], judge.name);
		}
		assert.deepEqual(result.flights, ["guanshi", "bagua", "chitu"]);
		assert.equal(result.peak, 1);
		assert(result.delays.every(Boolean));
		for (const name of result.flights) assert(result.equips.includes(name));
		for (const layout of result.layouts) {
			const dx = 6 - 12 * layout.scaleX / layout.unit;
			const gap = 4.81 - 13 * layout.scaleY / layout.unit;
			assert(Math.abs(layout.dx - dx) < 2 && Math.abs(layout.gap - gap) < 2);
			assert([layout.width, ...layout.steps].every(value => Math.abs(value - 65) < 1));
		}
	} finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
