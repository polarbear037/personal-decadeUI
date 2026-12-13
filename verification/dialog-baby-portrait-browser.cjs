const { assert, server, chromium, bootstrap, script } = require("../../雷的ol/verification/card-beautify-browser.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const root = path.resolve(__dirname, "../../..");
// REA 检查的欢乐 2.4.0 远端 sgsGame2.js，SHA-256 d3ec25e7d1c89b753783b268fda5b61bac6bca27f1359f36c35e9a15fbe4f69e。
// FguiSkilWindowBg / SkilWindowBgView.changeGeneralPos / SkillNormalStyleWindow.ShowSelfGeneral：
// ev_6495248527e4964f0d55db6c0a9443813904061b4c60d722cea954644c1f9ceb；skillwindow.json 指定 430×430。
// 六个念系窗口：ev_ae0c724730a06221a13130b0463b01fe84a26336f026a0146079a67df52a0ea5。

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const origin = "http://127.0.0.1:" + server.address().port;
	const browser = await chromium.launch({ channel: "msedge" });
	try {
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
		const errors = [], checks = [];
		page.on("pageerror", e => errors.push(e.message));
		await page.exposeFunction("sawWarmChecks", () => checks.includes("资源文件夹/lihui/bailingyun蝶翼婉渡.png") &&
			checks.includes("资源文件夹/lihui/baosanniang.png"));
		await bootstrap(page, origin, false);
		for (const sheet of ["layout-baby", "dialog-baby-frame"]) {
			await page.addStyleTag({ url: origin + "/extension/十周年UI/src/styles/" + sheet + ".css" });
		}
		await page.exposeFunction("statPortrait", async (name, directory) => {
			checks.push(name);
			const target = path.resolve(root, name);
			assert.ok(target.startsWith(root + path.sep));
			const stat = await fs.stat(target).catch(() => null);
			return !stat ? -1 : (directory ? stat.isDirectory() : stat.isFile()) ? 1 : 0;
		});
		await page.addScriptTag({ type: "importmap", content: JSON.stringify({ imports: {
			noname: "data:text/javascript,export const lib=window.lib,get=window.get,game=window.game,ui=window.ui,_status=window._status;"
		} }) });
		await page.addScriptTag({ content: script("noname/library/element/dialog.js", "window.EngineDialog=Dialog;") });
		await page.addStyleTag({ url: origin + "/extension/雷的欢杀/css/card-windows.css" });
		await page.evaluate(async () => {
			document.body.dataset.style = "babysha";
			ui.arena.dataset.loadingStyle = "dialog_欢杀";
			ui.arena.style.cssText = "position:absolute;inset:0";
			ui.create.caption = (text, parent) => { const n = ui.create.div(".caption", parent); n.textContent = text; return n; };
			ui.update = () => {};
			ui.create.dialog = (...args) => new EngineDialog(...args);
			get.itemtype = () => "";
			const portrait = await import("/extension/十周年UI/src/ui/dialog-baby-portrait.js");
			portrait.observeBabyWindows(ui.arena, () => _status.event);
			const layout = await import("/extension/十周年UI/src/ui/dialog-ol-layout.js");
			const { createNianDialog } = await import("/extension/三服新武将/character/hl_nian_common/ui.js");
			game.promises = { checkDir: name => statPortrait(name, true), checkFile: name => statPortrait(name, false) };
			window.source = { name1: "bailingyun", name2: "baosanniang" };
			lib.skill.testSkill = {};
			get.character = id => id === "baosanniang" ? ["testSkill"] : [];
			window.baseEvent = { name: "chooseButton", player: { name: "responder" }, parent: { name: "useCard", player: source } };
			window.openTest = (evt = baseEvent, nian = false) => {
				window.testDialog?.remove();
				const dialog = nian ? createNianDialog(ui, "定乱").dialog : ui.create.dialog("标题", "hidden", "forcebutton");
				layout.prepareDialogOlOpen(dialog, ui.arena, "", evt);
				ui.arena.append(dialog);
				window.testDialog = dialog;
			};
			window.warm = () => portrait.warmBabyPortraits(source, [source.name1, source.name2]);
			lib.config.qhly_skinset = { skin: { bailingyun: "蝶翼婉渡.jpg" } };
		});
		for (const setting of ["", false, "../../../../../outside", "https://example.invalid/a", "//foreign/share", "bad%2F..%2Fa"]) {
			await page.evaluate(setting => { lib.config.tl_theme_skin_lihuiPath_famous = setting; warm(); openTest(); }, setting);
			assert.equal(await page.locator(".dialog-baby-portrait").count(), 0);
		}
		assert.deepEqual(checks, []);
		await page.evaluate(async () => {
			lib.config.tl_theme_skin_lihuiPath_famous = "../../资源文件夹/不存在的立绘目录";
			warm(); openTest();
			await new Promise(requestAnimationFrame);
		});
		assert.deepEqual(checks, ["资源文件夹/不存在的立绘目录"]);
		assert.equal(await page.locator(".dialog-baby-portrait").count(), 0);
		checks.length = 0;
		await page.evaluate(() => { lib.config.tl_theme_skin_lihuiPath_famous = location.origin + "/资源文件夹/lihui"; warm(); });
		await page.waitForFunction(() => sawWarmChecks());
		await page.evaluate(() => openTest());
		const img = page.locator(".dialog-baby-portrait");
		await img.waitFor();
		await img.evaluate(img => img.decode());
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("bailingyun蝶翼婉渡.png"));
		assert.equal(checks.filter(x => x.endsWith("bailingyun蝶翼婉渡.png")).length, 1);
		assert.equal(checks.filter(x => x === "资源文件夹/lihui").length, 1);
		const geometry = await img.evaluate(node => {
			const dialog = node.parentElement, r = node.getBoundingClientRect(), d = dialog.getBoundingClientRect();
			return [r.width, r.height, r.x + r.width / 2 - d.x - d.width / 2, d.bottom - r.bottom,
				getComputedStyle(dialog, "::before").zIndex, getComputedStyle(node).zIndex, getComputedStyle(node).pointerEvents];
		});
		assert.deepEqual(geometry, [322.5, 322.5, 337.5, 1.5, "-2", "-1", "none"]);
		await page.evaluate(() => testDialog.classList.add("dialog-baby-collapsed"));
		assert.equal(await img.isVisible(), false);
		await page.evaluate(() => { testDialog.classList.remove("dialog-baby-collapsed"); lib.config.qhly_skinset.skin.bailingyun = "不存在.jpg"; openTest(); });
		await img.waitFor(); await img.evaluate(img => img.decode());
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("/bailingyun.png"));
		for (const [name, skin] of [["nanhualaoxian", "冠绝天下"], ["zhengxuan", "注经卫道"]]) {
			await page.evaluate(([name, skin]) => {
				lib.config.qhly_skinset.skin[name] = skin + ".jpg";
				openTest({ name: "useCard", player: { name1: name } });
			}, [name, skin]);
			await img.waitFor();
			await img.evaluate(node => node.decode());
			assert.equal(decodeURI(await img.getAttribute("src")), origin + "/资源文件夹/lihui/" + name + skin + ".jpg");
		}
		await page.evaluate(() => openTest({ name: "chooseButton", player: {}, parent: { name: "testSkill", player: source } }));
		await img.waitFor();
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("/baosanniang.png"));
		// 实局时序：discardPlayerCard.open 后 checkEnd 接管同一个窗口，首次异步探图尚未完成。
		await page.evaluate(async () => {
			const layout = await import("/extension/十周年UI/src/ui/dialog-ol-layout.js");
			const owner = { name1: "hl_nian_dongzhuo" };
			lib.config.qhly_skinset.skin[owner.name1] = "幻境新生.png";
			const event = { name: "discardPlayerCard", player: owner, target: source, parent: { name: "guohe", player: owner } };
			openTest(event);
			testDialog.dataset.hsWindow = "choose";
			testDialog.classList.add("noupdate");
			testDialog.classList.remove("dialog-ol-layout");
			layout.updateDialogOlLayout(testDialog, ui.arena);
		});
		await img.waitFor(); await img.evaluate(img => img.decode());
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("/hl_nian_dongzhuo幻境新生.png"));
		assert.deepEqual(await img.evaluate(node => [node.naturalWidth, node.naturalHeight, getComputedStyle(node).width,
			getComputedStyle(node.parentElement, "::after").content, getComputedStyle(node.parentElement, "::before").zIndex]),
			[430, 430, "430px", "none", "-2"]);
		await page.evaluate(() => testDialog.classList.add("hs-collapsed"));
		assert.equal(await img.isVisible(), false);
		// 未知名称、独立根节点，无 dialog.open；异步装饰时当前事件已切换到另一名玩家。
		await page.evaluate(() => {
			testDialog.remove();
			const host = document.createElement("section");
			host.babyPortraitSource = { name: "judge", player: { name1: "hl_nian_dongzhuo" } };
			_status.event = baseEvent;
			ui.arena.append(host);
			host.dataset.hsWindow = "future-judge";
			window.testDialog = host;
		});
		await img.waitFor(); await img.evaluate(node => node.decode());
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("/hl_nian_dongzhuo幻境新生.png"));
		await page.evaluate(() => { testDialog.dataset.babyPortrait = "off"; });
		await img.waitFor({ state: "detached" });
		await page.evaluate(() => { delete testDialog.dataset.babyPortrait; });
		await img.waitFor();
		await page.evaluate(() => testDialog.replaceChildren(document.createElement("article")));
		await img.waitFor();
		assert.equal(await img.count(), 1);
		await page.evaluate(() => {
			testDialog.remove();
			const next = document.createElement("section");
			next.dataset.hsWindow = "future-skill";
			_status.event = { name: "chooseButton", parent: { name: "testSkill", player: source } };
			ui.arena.append(next);
			window.testDialog = next;
		});
		await img.waitFor();
		assert.ok(decodeURI(await img.getAttribute("src")).endsWith("/baosanniang.png"));
		const previousChecks = checks.length;
		await page.evaluate(() => openTest(baseEvent, true));
		assert.equal(await page.locator(".hl-nian-game-dialog").getAttribute("data-baby-portrait"), "off");
		assert.equal(await img.count(), 0);
		await page.evaluate(() => { ui.arena.dataset.loadingStyle = "dialog_ol"; openTest(); });
		assert.equal(await img.count(), 0);
		assert.equal(checks.length, previousChecks);
		await page.evaluate(() => {
			ui.arena.dataset.loadingStyle = "dialog_欢杀";
			openTest({ name: "chooseButton", player: { name: "missing_art" } });
		});
		await page.exposeFunction("checkedMissingJpg", () => checks.includes("资源文件夹/lihui/missing_art.jpg"));
		await page.waitForFunction(() => checkedMissingJpg());
		await page.evaluate(() => new Promise(requestAnimationFrame));
		assert.equal(await img.count(), 0);
		assert.deepEqual(errors, []);
		console.log("PASS 合法目录、选将预查复用、PNG 与 JPG 立绘解码、原画回退、双将来源、缺图、图层定位、收起、念系参数、其他样式");
	} finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
