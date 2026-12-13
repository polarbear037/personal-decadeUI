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
			extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_aloneEquip: true });
		const page = await browser.newPage({viewport: {width: 1500, height: 850}});
		const errors = [];
		page.on("pageerror", e => errors.push(e.message));
		page.on("response", r => { if (r.status() >= 400 && /equip\/baby/.test(decodeURI(r.url()))) errors.push(r.url()); });
		page.on("dialog", d => d.accept());
		await dependencies(page);
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js","stackframe@1.3.4/node_modules/stackframe/stackframe.js","error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js","stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		await page.goto(`http://127.0.0.1:${server.address().port}/player-tips-probe`);
		await page.locator("#arena > .player").nth(1).waitFor({state:"attached", timeout:45000});
		await page.evaluate(async () => {
			const {game, ui, lib} = await import("/noname.js");
			const {refreshEquipLayout, restoreEquipPresentation} = await import("/extension/十周年UI/src/ui/equip-layout.js");
			game.pause(); game.pause2();
			for (const d of [...ui.dialogs]) d.close();
			document.querySelector(".decade-welcome-overlay")?.remove();
			ui.arena.classList.remove("choose-character");
			game.me = game.players[0]; game.me.init("sunquan");
			const player = game.players[1]; player.init("guanyu");
			Object.assign(window, {game, ui, lib, player, refreshEquipLayout, restoreEquipPresentation});
			window.equip = (player, name, suit = "diamond", number = 5) => {
				const card = game.createCard(name, suit, number);
				player.$addVirtualEquip(card, [card]); player.$handleEquipChange();
				return [...player.node.equips.children].find(node => node[node.cardSymbol] === card || node === card);
			};
			window.rect = node => node.getBoundingClientRect().toJSON();
			window.sample = player => {
				const host = player.node.equips;
				return { seat: rect(player), host: rect(host), cards: [...host.children].filter(c => c.node.name2.dataset.babyEquip).map(c => ({
					name:c.name, box:rect(c), face:rect(c.node.name2), images:[...c.node.name2.querySelectorAll("img")].map(n=>[n.alt,n.naturalWidth,rect(n)]),
					text:c.node.name2.querySelector(".decade-equip-name").textContent, range:c.node.name2.querySelector(".decade-equip-range").textContent,
					background:getComputedStyle(c.node.name2).backgroundImage,
					texture:c.node.name2.firstChild.getAttribute("src"), row:c.style.getPropertyValue("--equip-row"),
				})) };
			};
			equip(player,"guanshi");
		});
		const ready = () => page.waitForFunction(() => [...document.querySelectorAll(".name2[data-baby-equip] img:not([hidden])")].every(n=>n.complete && n.naturalWidth));
		await ready(); await page.waitForTimeout(1000);
		const sparse = await page.evaluate(()=>sample(player));
		const near = (a,b) => assert.ok(Math.abs(a-b)<.008, `${a} != ${b}`);
		function check(data, names, x=60) {
			for (const [name, row] of names) {
				const c = data.cards.find(c=>c.name===name);
				assert.equal(+c.row,row); near(c.box.width/data.seat.width,155/263); near(c.box.height/data.seat.height,30/343);
				near((c.box.x-data.seat.x)/data.seat.width,x/263);
				near((c.box.y-data.seat.y)/data.seat.height,(175+2/.67+(row-1)*30)/343);
				near(c.face.width/c.box.width,1); near(c.face.height/c.box.height,1);
				assert.match(c.background,/equip\/baby\/background\.png/);
				const [,point,suit] = c.images;
				near((point[2].x-c.face.x)/c.face.width,114/155); near((suit[2].x-c.face.x)/c.face.width,130/155);
			}
		}
		check(sparse,[["guanshi",2]]); assert.match(sparse.cards[0].texture,/weapon.png$/);
		assert.equal(sparse.cards[0].range,"3"); assert.equal(sparse.cards[0].text,"贯石斧");
		await page.evaluate(()=>{ for (const name of ["chitu","bagua","jueying","muniu"]) equip(player,name); });
		await ready(); await page.waitForTimeout(1000);
		const full = await page.evaluate(()=>sample(player));
		check(full,[["muniu",1],["guanshi",2],["bagua",3],["jueying",4],["chitu",5]]);
		for (const [id, icon, range] of [["chitu","horse","-1"],["jueying","horse","+1"],["muniu","treasure","0"],["bagua","armor",""]]) {
			const card = full.cards.find(c => c.name === id);
			assert(card.texture.endsWith(icon + ".png")); assert.equal(card.range,range);
		}
		await page.locator("#arena > .player").nth(1).screenshot({path:path.join(__dirname,"baby-equip-player.png")});
		const other = await page.evaluate(()=>{
			const treasure = [...player.node.equips.children].find(c=>c.name==="muniu");
			const weapon = [...player.node.equips.children].find(c=>c.name==="guanshi");
			function numberLayout(c) {
				const n = c.node.name2.querySelector(".decade-equip-range"), s = getComputedStyle(n);
				return [s.fontSize,s.fontFamily,s.lineHeight,s.textAlign,s.left,s.top,s.width,s.height,
					c.node.name2.querySelector(".decade-equip-name").offsetLeft];
			}
			const layouts = [numberLayout(weapon),numberLayout(treasure)];
			treasure[treasure.cardSymbol].storages = [{},{}]; player.updateMark("muniu_skill");
			const count = treasure.node.name2.querySelector(".decade-equip-range").textContent;
			layouts.push(numberLayout(treasure));
			treasure[treasure.cardSymbol].storages = Array(12); player.updateMark("muniu_skill");
			const twoDigits = numberLayout(treasure);
			treasure[treasure.cardSymbol].storages = []; player.updateMark("muniu_skill");
			layouts.push(numberLayout(treasure));
			const selfCard = equip(game.me,"guanshi","heart",13);
			const separate = {host: game.me.node.equips.parentNode.className, box:rect(selfCard), row:selfCard.style.getPropertyValue("--equip-row")};
			game.me.append(game.me.node.equips); refreshEquipLayout(game.me);
			lib.card.baby_test = {type:"equip",subtype:"equip2"}; lib.translate.baby_test="扩展防具";
			const fallback = equip(game.me,"baby_test");
			const fallbackName = fallback.node.name2.querySelector(".decade-equip-name").textContent;
			player.expandedSlots={equip1:1}; player.$syncExpand(); equip(player,"cixiong");
			const expanded = sample(player).cards;
			return {count,layouts,twoDigits,separate,rows:expanded.map(c=>c.row),short:expanded.find(c=>c.name==="cixiong").text,fallbackName};
		});
		assert.equal(other.count,"2"); assert.equal(other.fallbackName,"扩展防具");
		for (const layout of other.layouts) assert.deepEqual(layout,other.layouts[0]);
		assert(other.twoDigits.at(-1) > other.layouts[0].at(-1));
		assert.equal(other.short,"雌雄剑");
		assert.equal(other.separate.row,"2"); assert.match(other.separate.host,/equips-wrap/);
		near(other.separate.box.width/other.separate.box.height,155/30);
		assert.equal(new Set(other.rows).size,6);
		await ready(); await page.waitForTimeout(1000); check(await page.evaluate(()=>sample(game.me)),[["guanshi",2]],63);
		const restored = await page.evaluate(()=>{
			const c = [...game.me.node.equips.children].find(c=>c.name==="guanshi");
			c.remove(); restoreEquipPresentation(c);
			return [c.node.name2.dataset.babyEquip,!!c.node.name2.querySelector(".decade-equip-type-icon")];
		});
		assert.deepEqual(restored,[undefined,false]);
		const cases = await page.evaluate(async () => {
			await document.fonts.ready;
			lib.card.baby_long_weapon = {type:"equip",subtype:"equip1",distance:{attackRange:() => 12}};
			lib.translate.baby_long_weapon = "扩展自制长柄破阵双手大剑";
			const weapon = equip(game.me,"baby_long_weapon","spade",1);
			lib.card.baby_mount = {type:"equip",subtype:"equip6",distance:{globalTo:2,globalFrom:-2}};
			lib.translate.baby_mount = "双向坐骑";
			const mount = equip(game.me,"baby_mount","club",11);
			const name = weapon.node.name2.querySelector(".decade-equip-name");
			const actualText = document.createRange(); actualText.selectNodeContents(name);
			const other = game.players[2];
			other.disabledSlots = {equip1:1,equip2:1,equip3:1,equip4:1,equip5:1}; other.$syncDisable(); other.$handleEquipChange();
			return {name:name.textContent, fits:actualText.getBoundingClientRect().width <= rect(name).width + 1,
				range:weapon.node.name2.children[1].textContent, mount:mount.node.name2.children[1].textContent, slot:mount.dataset.equipSlot,
				points:[weapon,mount].map(c=>c.node.name2.children[3].getAttribute("src").split("/").pop()),
				disabled:[...other.node.equips.querySelectorAll(".feichu")].map(c=>getComputedStyle(c.node.name2).backgroundImage)};
		});
		assert.equal(cases.name,"扩展自制长柄破阵双手大剑"); assert(cases.fits); assert.equal(cases.range,"12");
		assert.equal(cases.mount,"+2/-2"); assert.equal(cases.slot,"6"); assert.deepEqual(cases.points,["Equip_black_A.png","Equip_black_J.png"]);
		assert.equal(cases.disabled.length,5); assert(cases.disabled.every(image=>image.includes("equip_abolish_other.png")));
		assert.deepEqual(errors,[]);
		console.log("BABY_EQUIP_OK: five fixed rows, suit and point geometry, separate and embedded self, storage count, expanded slots, fallback, restore");
	} finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
