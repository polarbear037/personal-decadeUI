const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const { dependencies } = require("./xinsha-prompt-engine.cjs");

(async () => {
	Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"],
		extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_cardGhostEffect: false,
		extension_十周年UI_cardMovementDiagnostics: true, hp_style: "round" });
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 }, deviceScaleFactor: 2 });
		const errors = [];
		page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
		page.on("dialog", dialog => dialog.accept());
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(2).waitFor({ state: "attached", timeout: 45000 });
		const rows = await page.evaluate(async () => {
			const { game, ui, _status } = await import("/noname.js");
			const { createContentGain } = await import("/extension/十周年UI/src/overrides/content.js");
			const { broadcastAnimatedDeal } = await import("/extension/十周年UI/src/overrides/opening-deal.js");
			game.pause(); game.resume = () => {};
			game.me = game.players[0];
			const [me, left, right] = game.players;
			for (const [index, player] of [me, left, right].entries()) {
				player.init("caocao");
				player.playerid ||= "curve-" + index;
				game.playerMap[player.playerid] = player;
			}
			ui.arena.classList.remove("choose-character");
			for (const dialog of [...ui.dialogs]) dialog.close();
			const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
			const point = node => {
				const matrix = new DOMMatrix(getComputedStyle(node).transform);
				return { x: matrix.e, y: matrix.f };
			};
			await wait(600);
			document.body.style.zoom = "0.846154";
			me.directgain(Array.from({ length: 4 }, () => game.createCard("tao")), false);
			await wait(550);
			const gain = createContentGain([null, null])[0], rows = [];
			for (const [animate, player, source] of [["opening", me], ["draw", me], ["give", me, left], ["giveAuto", me, right],
				["gain2", me], ["draw", left], ["giveAuto", right, me], ["give", right, left], ["gain2", right, left]]) {
				const cards = [game.createCard("sha", "heart", 8), game.createCard("shan", "spade", 7)];
				if (source === me) { me.directgain(cards, false); await wait(500); }
				const event = Object.assign(game.createEvent("gain", false), { animate, player, source, cards, log: false, gaintag: [],
					losing_map: source ? { [source.playerid]: [cards.slice(), cards.slice(), []] } : {} });
				_status.eventManager.setStatusEvent(event, true);
				const existing = new Set(ui.arena.children);
				if (animate === "opening") broadcastAnimatedDeal(player, cards);
				else await gain(event, null, player);
				const copies = [...ui.arena.children].filter(node => !existing.has(node) && node.matches(".gainingcard,.drawingcard"));
				const nodes = player === me ? cards : copies;
				const tracks = nodes.map(point).map(start => [start]);
				const startTime = performance.now();
				let beforeFinish;
				while (performance.now() - startTime < 850) {
					await new Promise(requestAnimationFrame);
					if (player === me && !beforeFinish) {
						const moves = cards.map(card => card.getAnimations().find(a => a.transitionProperty === "transform" && a.effect.getKeyframes().length === 25));
						if (moves.every(move => move && move.currentTime >= 260)) {
							// 取结束前的真实绘制位置，防止动画越过终点后被行内布局拉回。
							for (const move of moves) move.currentTime = move.effect.getTiming().duration - 1;
							beforeFinish = cards.map(card => card.getBoundingClientRect());
						}
					}
					nodes.forEach((node, i) => { if (node.isConnected) tracks[i].push(point(node)); });
				}
				await wait(220);
				const deviations = tracks.map(track => {
					const a = track[0], b = track.at(-1);
					const dx = b.x - a.x, dy = b.y - a.y;
					return Math.max(...track.map(p => Math.abs(dx * (p.y-a.y) - dy * (p.x-a.x)) / (Math.hypot(dx,dy) || 1)));
				});
				rows.push({ animate, local: player === me, copies: copies.length, deviations,
					landingError: beforeFinish?.map((r, i) => {
						const end = cards[i].getBoundingClientRect();
						return Math.hypot(r.left - end.left, r.top - end.top);
					}),
					start: tracks[0]?.[0], end: tracks[0]?.at(-1), cleaned: copies.every(card => !card.isConnected),
					owned: cards.every(card => card.parentNode === player.node.handcards1) });
				for (const card of cards) card.remove();
				_status.eventManager.popStatusEvent();
			}
			return rows;
		});
		for (const row of rows) console.log(JSON.stringify(row));
		for (const row of rows) {
			assert.equal(row.copies, row.local ? 0 : 2);
			assert(row.owned && row.cleaned);
			if (row.local) assert(row.landingError?.every(d => d < 1), JSON.stringify(row));
			if (Math.abs(row.start.x - row.end.x) > 20 && Math.abs(row.start.y - row.end.y) > 20)
				assert(row.deviations.every(distance => distance > 4), "缺少弧线 " + JSON.stringify(row));
		}
		const arrivals = await page.evaluate(async () => {
			const { game, ui, lib } = await import("/noname.js");
			const { playerGain2 } = await import("/extension/十周年UI/src/overrides/player/card-movement-baby.js");
			const { layoutBabyHandCopies } = await import("/extension/十周年UI/src/overrides/player/card-movement-online.js");
			const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), results = [];
			const settled = node => {
				const copy=node.cloneNode(false);copy.style.transition="none";copy.style.visibility="hidden";
				node.parentNode.append(copy);const rect=copy.getBoundingClientRect().toJSON();copy.remove();return rect;
			};
			for (const zoom of [1, .846154]) for (const count of [0,3,15]) for (const insertedFirst of [false,true]) {
				document.body.style.zoom=String(zoom);
				ui.handcards1.replaceChildren();
				game.me.directgain(Array.from({length:count},()=>game.createCard("sha")),false);
				await wait(550);
				const cards=[game.createCard("shan"),game.createCard("tao")];
				if(insertedFirst)game.me.directgain(cards,false);
				const before=new Set(ui.arena.children);
				playerGain2.call(game.me,cards);
				if(!insertedFirst)game.me.directgain(cards,false);
				const flying=[...ui.arena.children].filter(n=>!before.has(n)&&n.matches('.gainingcard'));
				const deadline=performance.now()+2000;
				while(!flying.every(n=>n.getAnimations().some(a=>a.effect.getKeyframes().length===25))&&performance.now()<deadline)await new Promise(requestAnimationFrame);
				const errors=flying.map((n,i)=>{const a=settled(n),b=settled(cards[i]);return Math.max(...['left','right','top','bottom'].map(edge=>Math.abs(a[edge]-b[edge])));});
				results.push({zoom,count,insertedFirst,copies:flying.length,errors});
				await wait(850);
			}
			const oldStyle=lib.config.extension_十周年UI_newDecadeStyle;
			for(const style of ['onlineUI','on','off','othersOff','codename']) {
				lib.config.extension_十周年UI_newDecadeStyle=style;
				if(layoutBabyHandCopies([ui.handcards1.firstElementChild],game.me)!==false)throw Error(style+' changed by baby hand layout');
			}
			lib.config.extension_十周年UI_newDecadeStyle=oldStyle;
			return results;
		});
		for(const row of arrivals){console.log(JSON.stringify(row));assert.equal(row.copies,2);assert(row.errors.every(error=>error<1),JSON.stringify(row));}
		const copies = await page.evaluate(async () => {
			const { game, ui } = await import("/noname.js");
			const { playerDraw, playerGain2, playerGive } = await import("/extension/十周年UI/src/overrides/player/card-movement-baby.js");
			const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
			const results = [];
			for (const node of [...ui.handcards1.children]) node.remove();
			for (const kind of ["empty", "gain2", "draw", "give", "mapped", "folded"]) {
				if (kind === "gain2") {
					game.me.directgain([game.createCard("sha"), game.createCard("tao"), game.createCard("shan")], false);
					await wait(550);
				}
				if (kind === "folded") {
					ui.arena.dataset.rightLayout = ui.arena.dataset.rightLayout === "on" ? "off" : "on";
					game.me.directgain(Array.from({ length: 16 }, () => game.createCard("sha")), false);
					await wait(550);
				}
				for (const n of ui.handcards1.children) n.style.setProperty("height", "127px", "important");
				const { hand, arena } = decadeUI.boundsCaches;
				hand.check(); arena.check();
				const zoom = ui.arena.getBoundingClientRect().width / ui.arena.offsetWidth;
				const viewport = ui.handcards1Container.getBoundingClientRect();
				const gap = 2 * ui.handcards1.getBoundingClientRect().width / ui.handcards1.offsetWidth;
				const oldRight = ui.handcards1.children.length ? Math.max(...[...ui.handcards1.children].filter(n=>{const r=n.getBoundingClientRect();return r.right>viewport.left&&r.left<viewport.right;}).map(n => n.getBoundingClientRect().right)) : null;
				const expected = oldRight != null ? oldRight + gap :
					ui.handcards1.getBoundingClientRect().left + (20 + hand.cardWidth * hand.cardScale) * zoom;
				const batch = kind === "mapped" ? [ui.handcards1.firstElementChild] : Array.from({ length: 8 }, () => game.createCard("sha"));
				const target = kind === "mapped" ? batch[0] : ui.handcards1.lastElementChild;
				const rect = target?.getBoundingClientRect();
				const top = rect?.top ?? ui.handcards1.getBoundingClientRect().top;
				const bottom = rect?.bottom ?? (top + hand.cardHeight * hand.cardScale * ui.arena.getBoundingClientRect().height / ui.arena.offsetHeight);
				if (kind === "draw") playerDraw.call(game.me, batch, false);
				else if (kind === "give" || kind === "mapped") playerGive.call(game.players[1], batch, game.me, false, false);
				else playerGain2.call(game.me, batch);
				const flying = [...ui.arena.querySelectorAll(":scope > .drawingcard,:scope > .gainingcard")];
				for (const n of flying) {
					n.style.setProperty("height", "176px", "important");
					n.style.top = "13px";
					n.style.transformOrigin = "38% 30%";
				}
				let writes = 0;
				const observer = new MutationObserver(records => { writes += records.length; });
				const deadline = performance.now() + 1500;
				while (!flying[0]?.getAnimations().some(a => a.effect.getKeyframes().length === 25) && performance.now() < deadline)
					await new Promise(requestAnimationFrame);
				const motions = flying.map(node => node.getAnimations().find(a => a.effect.getKeyframes().length === 25));
				if (motions.some(motion => !motion)) throw Error(kind + " missing copy flight");
				let overshoot = 0;
				for (const t of [.65, .8, .95, .9999]) {
					for (const motion of motions) motion.currentTime = motion.effect.getTiming().duration * t;
					if (kind !== "give" && kind !== "mapped") {
						for (const node of flying) overshoot = Math.max(overshoot, node.getBoundingClientRect().bottom - bottom);
					}
				}
				const verticalError = Math.max(...flying.map(n => {
					const r = n.getBoundingClientRect();
					return Math.max(Math.abs(r.top - top), Math.abs(r.bottom - bottom));
				}));
				const edges = flying.map(n => n.getBoundingClientRect().right);
				for (const node of flying) observer.observe(node, { attributes: true, attributeFilter: ["style"] });
				await Promise.all(motions.map(a => a.finished));
				const actual = Math.max(...edges);
				observer.disconnect();
				await wait(1000);
				const width = rect?.width ?? hand.cardWidth * hand.cardScale * zoom;
				const finalRight = oldRight != null ? expected + batch.length * width + (batch.length - 1) * gap : expected + (batch.length - 1) * (width + gap);
				results.push({ kind, expected: kind === "mapped" ? rect.right : finalRight, actual, verticalError, overshoot, spread: actual - Math.min(...edges), expectedSpread: kind === "mapped" ? 0 : (batch.length - 1) * (width + gap), writes, count: flying.length, cleaned: flying.every(n => !n.isConnected) });
			}
			return results;
		});
		for (const row of copies) {
			console.log(JSON.stringify(row));
			assert.equal(row.count, row.kind === "mapped" ? 1 : 8);
			assert(row.verticalError < 1, JSON.stringify(row));
			assert(row.overshoot < 1, JSON.stringify(row));
			assert(Math.abs(row.spread-row.expectedSpread) < 1, row.kind);
			assert(row.cleaned && Math.abs(row.expected - row.actual) < 2, row.kind);
			assert(row.writes <= row.count * 3, "飞行期间重复写行内样式 " + row.kind);
		}
		assert.deepEqual(errors, []);
		fs.writeFileSync(path.join(__dirname,'baby-gain-curve-results.json'),JSON.stringify({rows,arrivals,copies,errors},null,2)+'\n');
	} finally {
		await browser.close(); server.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
