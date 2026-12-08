const assert = require("node:assert/strict");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");
const path = require("node:path");
const fs = require("node:fs");

async function checkStyle(browser, style) {
	Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], extension_十周年UI_newDecadeStyle: style });
	const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
	const errors = [];
	page.on("response", res => { if (res.status() >= 400 && res.url().includes("/image/ui/hand/")) errors.push(res.status() + " " + res.url()); });
	page.on("pageerror", e => errors.push(e.message));
	page.on("dialog", dialog => dialog.accept());
	try {
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8").includes("as __require")) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({state:"attached", timeout:45000});
		await page.evaluate(async () => {
			const { game, ui, lib, _status } = await import("/noname.js");
			game.pause();
			for (const dialog of [...ui.dialogs]) dialog.close();
			ui.arena.classList.remove("choose-character");
			game.me = game.players[0];
			const mate = game.players[1];
			game.me.init("liubei"); mate.init("guanyu");
			_status.over = false;
			lib.skill.handstrip_probe = {charlotte:true, ai:{viewHandcard:true, skillTagFilter:(player, tag, target) => target === mate}};
			game.me.addSkill("handstrip_probe");
			window.populateStrip = count => {
				mate.node.handcards1.replaceChildren();
				mate.node.handcards2.replaceChildren();
				for (let i = 0; i < count; i++) {
					const name = ["sha", "guohe", "wuxie", "tao", "jiu", "shan"][i % 6];
					mate.node.handcards1.append(game.createCard(name, "heart", 4, i === 0 ? "fire" : undefined));
				}
				mate.decadeUI_updateShowCards();
				return mate.node.showCards;
			};
			window.populateStrip(6);
		});
		await page.evaluate(() => document.fonts.ready);
		for (const zoom of [1, 1.5]) {
			await page.evaluate(z => { document.documentElement.style.zoom = z; }, zoom);
			for (const count of [1, 4, 5, 6, 10, 4, 0]) {
				const state = await page.evaluate(count => {
					const panel = populateStrip(count), rect = panel.getBoundingClientRect();
					const rows = Array.from(panel.querySelectorAll(".handcard"), label => {
						const range = document.createRange();
						range.selectNodeContents(label);
						const lines = Array.from(range.getClientRects());
						return {name:label.textContent, lines:lines.length, fits:lines.every(r => r.left >= rect.left - 1 && r.right <= rect.right + 1 && r.bottom <= rect.bottom + 1), box:label.getBoundingClientRect().toJSON(), font:getComputedStyle(label).fontSize};
					});
					const dot = panel.querySelector(".handcard-more");
					const seat = panel.parentNode.getBoundingClientRect();
					return {rows, seat:seat.toJSON(), bottom:getComputedStyle(panel).bottom, dot:dot?.getBoundingClientRect().toJSON(), panel:rect.toJSON(), hidden:panel.classList.contains("hidden"), bg:getComputedStyle(panel).borderImageSource};
				}, count);
				if (!count) { assert(state.hidden); continue; }
				const message = JSON.stringify({style,zoom,count,state});
				assert(!state.hidden && state.bg.includes(style === "onlineUI" ? "other_hand_card_bg" : "landlord_handcards_seat"), message);
				assert.equal(state.rows.length, Math.min(style === "onlineUI" ? 4 : 5, count), message);
				assert.equal(Boolean(state.dot), count >= 5, message);
				assert.equal(state.rows[0].name, "火杀", message);
				if (count >= 2) assert.equal(state.rows[1].name, style === "onlineUI" ? "过拆" : "过河", message);
				assert(Math.abs(state.panel.bottom - state.seat.bottom) < 2, message);
				assert(state.panel.right <= state.seat.left + 1 || state.panel.left >= state.seat.right - 1, message);
				assert(state.rows.every(row => row.lines === 1 && row.fits), message);
				const unit = state.panel.width / (style === "onlineUI" ? 47 : 40);
				for (let i = 1; i < state.rows.length; i++) {
					assert(Math.abs(state.rows[i].box.top - state.rows[i-1].box.bottom) < 0.2, message);
				}
				assert(Math.abs(parseFloat(state.rows[0].font) * zoom / unit - (style === "onlineUI" ? 20 : 18)) < 0.2, message);
				if (state.dot) assert(state.dot.bottom <= state.panel.bottom + 1 && state.dot.height > 0, message);
			}
		}
		assert.deepEqual(errors, []);
		console.log(style, "PASS (1x/1.5x, 1/4/5/6/10/4/0 cards)");
	} finally { await page.close(); }
}

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({channel:"msedge",headless:true});
	try { for (const style of ["onlineUI","othersOff"]) await checkStyle(browser, style); }
	finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(e => {console.error(e);process.exitCode=1;});
