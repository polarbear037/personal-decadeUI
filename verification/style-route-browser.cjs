// 使用真实 CSS、@import 和加载入口，检查六种风格及未知/缺省配置。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require(path.join(require("node:os").homedir(), ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright"));
const root = path.resolve(__dirname, "../../..");
const base = "/extension/十周年UI/";
const names = ["animation", "card", "component", "decadeLayout", "dialog", "effect", "equip", "layout", "meihua"];
const equipSource = fs.readFileSync(path.join(__dirname, "../src/features/equipHand.js"), "utf8")
	.replace(/^import .*;\r?\n/gm, "").replace(/^export .*;\r?\n/gm, "");
const server = http.createServer((req, res) => {
	const url = new URL(req.url, "http://local");
	if (url.pathname === "/__style-route__") {
		res.setHeader("Content-Type", "text/html; charset=utf-8");
		res.end('<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"noname":"/noname-stub.js"}}</script><body></body>');
		return;
	}
	if (url.pathname === "/noname-stub.js") {
		res.setHeader("Content-Type", "text/javascript");
		res.end("export const {lib,ui,get,game,ai,_status}=window;");
		return;
	}
	const filename = path.resolve(root, "." + decodeURIComponent(url.pathname));
	if (!filename.startsWith(root + path.sep)) return res.writeHead(403).end();
	fs.readFile(filename, (error, data) => {
		if (error) return res.writeHead(404).end();
		res.setHeader("Content-Type", { ".js": "text/javascript", ".css": "text/css" }[path.extname(filename)] || "application/octet-stream");
		res.end(data);
	});
});

async function verifyBabyComponents(page) {
	const result = await page.evaluate(async base => {
		const importExt = path => import(base + path);
		const { componentConfigs } = await importExt("src/config/definitions/component.js");
		const layout = await importExt("src/ui/dialog-ol-layout.js");
		const { syncDialogOlControls } = await importExt("src/ui/dialog-ol-controls.js");
		const { initPrecontentUI } = await importExt("src/ui/progress-bar.js");
		const { initPhaseTipsSkills } = await importExt("src/ui/phase-tips.js");
		const { animateSkill } = await importExt("src/skills/animate.js");
		const { loadPlayerCardOverrides } = await importExt("src/overrides/player/card-route.js");
		const { syncBabyActionButtons } = await importExt("src/ui/baby-action-buttons.js");
		const selected = await loadPlayerCardOverrides("babysha");
		const actionsModule = await importExt("src/overrides/player/card-actions-baby.js");
		const movementModule = await importExt("src/overrides/player/card-movement-baby.js");
		window.decadeUI = { extensionName: "十周年UI", animation: { getSpineBounds: () => null } };
		Object.assign(lib, { onover: [], skill: {} });
		Object.assign(ui, { create: { div(selector, parent) {
			const div = document.createElement("div");
			div.className = selector.slice(1);
			parent.appendChild(div);
			return div;
		} } });
		document.body.innerHTML = `<div id="window" style="position:absolute;inset:0">
			<div id="arena" class="decadeUI" style="position:absolute;inset:0">
				<div class="dialog" style="display:block">
					<div class="content-container"><div class="content">
						<div class="caption">选择一张牌</div>
						<div class="buttons" style="height:112px"><button type="button">选择</button></div>
					</div></div>
				</div>
				<div id="dui-controls"><div class="control lbtn-confirm"><div class="primary"><span>确定</span></div><div class="primary2">取消</div></div></div>
			</div></div>`;
		ui.window = document.querySelector("#window");
		ui.arena = document.querySelector("#arena");
		const dialog = document.querySelector(".dialog");
		dialog.forcebutton = true;
		dialog.hide = () => dialog.classList.add("hidden");
		dialog.show = () => dialog.classList.remove("hidden");
		dialog.close = () => dialog.remove();
		ui.update = () => {
			layout.updateDialogOlLayout(dialog, ui.arena);
			syncDialogOlControls(dialog, ui.arena, ui.window, ui.update);
		};
		lib.config.extension_十周年UI_loadingStyle = "dialog_欢杀";
		componentConfigs.loadingStyle.update();
		const arrow = dialog.querySelector(".dialog-ol-collapse");
		const frame = getComputedStyle(dialog, "::before").borderImageSource;
		const caption = dialog.querySelector(".caption");
		const title = getComputedStyle(caption).backgroundImage;
		const titleWidth = caption.getBoundingClientRect().width;
		const font = await document.fonts.load('21px "FZZhunYuan-M02S"', "欢杀");
		const labelFont = getComputedStyle(dialog.querySelector(".caption")).fontFamily;
		arrow.click();
		const collapsed = dialog.classList.contains("dialog-baby-collapsed") &&
			caption.textContent.trim() === "选择一张牌" && caption.getBoundingClientRect().width === titleWidth &&
			arrow.getAttribute("aria-expanded") === "false";
		arrow.click();
		let picked = 0;
		dialog.querySelector(".buttons button").onclick = () => picked++;
		dialog.querySelector(".buttons button").click();
		const restored = !dialog.classList.contains("dialog-baby-collapsed") && arrow.getAttribute("aria-expanded") === "true" && picked === 1;
		document.body.dataset.style = "othersOff";
		ui.update();
		const independentDialog = getComputedStyle(dialog, "::before").borderImageSource === frame &&
			!dialog.classList.contains("dialog-xinsha-layout") && getComputedStyle(dialog.querySelector(".caption")).fontFamily !== labelFont;
		dialog.close();
		const closed = !dialog.isConnected && !ui.window.querySelector(".dialog-baby-restore");
		document.body.dataset.style = "babysha";
		const ok = ui.arena.querySelector(".primary"), cancel = ui.arena.querySelector(".primary2");
		const confirm = { node: { ok, cancel } };
		syncBabyActionButtons(confirm);
		ok.classList.add("disabled");
		const disabledOkSkinBeforeLabelChange = getComputedStyle(ok).backgroundImage;
		ok.classList.remove("disabled");
		const okSkin = getComputedStyle(ok).backgroundImage;
		const cancelSkin = getComputedStyle(cancel).backgroundImage;
		ok.classList.add("disabled");
		const disabledOkSkin = getComputedStyle(ok).backgroundImage;
		const okLabel = getComputedStyle(ok.firstElementChild).color;
		ok.classList.remove("disabled");
		cancel.textContent = "回合结束";
		cancel.classList.add("disabled");
		syncBabyActionButtons(confirm);
		const endSkin = getComputedStyle(cancel).backgroundImage;
		ok.textContent = "重铸";
		syncBabyActionButtons(confirm);
		const customLabel = !ok.dataset.babyAction && getComputedStyle(ok).color !== "rgba(0, 0, 0, 0)";
		Object.assign(lib.config, {
			extension_十周年UI_jindutiaoYangshi: "6",
			extension_十周年UI_jindutiaoST: "10",
			extension_十周年UI_jindutiaoSet: "26",
			extension_十周年UI_JDTSYangshi: "4",
			extension_十周年UI_gameStartAudio: "baby",
		});
		initPrecontentUI();
		initPhaseTipsSkills();
		game.Jindutiaoplayer();
		const { bar, dispose } = game.Jindutiaoplayer({ id: "skill-window-bar", parent: ui.window, durationMs: 350, disableMoon: true });
		const live = document.querySelector("#jindutiaopl");
		const defaultWidth = live.offsetWidth;
		const fill = getComputedStyle(bar.querySelector(".decade-baby-progress-clip"), "::before").borderImageSource;
		document.documentElement.style.setProperty("--dui-progress-width", "420px");
		const configuredWidth = live.offsetWidth;
		await new Promise(resolve => setTimeout(resolve, 85));
		const shrinking = bar.firstElementChild.offsetWidth < configuredWidth - 10;
		bar.classList.add("decade-baby-progress-warning");
		const progress = bar.firstElementChild;
		const flame = getComputedStyle(progress, "::after");
		const flameImage = flame.backgroundImage;
		const aligned = Math.abs(progress.getBoundingClientRect().left - bar.getBoundingClientRect().left - 2.25) < .1 &&
			Math.abs(progress.getBoundingClientRect().top - bar.getBoundingClientRect().top) < .1 &&
			Math.abs(parseFloat(flame.left) - progress.getBoundingClientRect().width) < .1 &&
			flame.top === "1.5px" && getComputedStyle(progress).clipPath === "none";
		const liveTimer = window.timer;
		await new Promise(resolve => setTimeout(resolve, 300));
		const expired = !bar.isConnected && window.timer === liveTimer;
		dispose();
		componentConfigs.jindutiaoYangshi.update();
		const cleared = !live.isConnected && !window.timer;
		const phases = [];
		for (const name of ["phaseZhunbeiBefore", "phaseJudgeBefore", "phaseDrawBefore", "phaseUseBefore", "phaseDiscardBefore", "phaseJieshuBefore"]) {
			await lib.skill[`_jdts_${name}`].content();
			const img = _status.as_showImage.firstElementChild;
			await img.decode();
			phases.push(img.alt);
		}
		lib.config.extension_十周年UI_JDTSYangshi = "0";
		componentConfigs.JDTSYangshi.update();
		const phaseCleared = !_status.as_showImage && !_status.as_showImage_phase && !ui.window.querySelector(".decade-baby-phase-tip");
		let audioPath;
		game.removeGlobalSkill = () => {};
		game.playAudio = (_, directory, source) => { audioPath = `/extension/${directory}/${source}`; };
		await animateSkill.mx_start.content();
		const decoder = new AudioContext();
		const sound = await fetch(audioPath);
		const decoded = await decoder.decodeAudioData(await sound.arrayBuffer());
		await decoder.close();
		return {
			modules: selected.actions === actionsModule && selected.movement === movementModule,
			options: [componentConfigs.loadingStyle.item.dialog_欢杀.includes("dialog_欢杀.png") && !componentConfigs.loadingStyle.item.dialog_欢杀.includes(">dialog_欢杀<"),
				componentConfigs.jindutiaoYangshi.item[6], componentConfigs.JDTSYangshi.item[4], componentConfigs.gameStartAudio.item.baby],
			font: font.length > 0 && labelFont.includes("FZZhunYuan-M02S"),
			frame, title, collapsed, restored, independentDialog, closed, okSkin, cancelSkin, disabledOkSkinBeforeLabelChange, disabledOkSkin, okLabel, endSkin, customLabel,
			defaultWidth, configuredWidth, fill, flameImage, aligned, shrinking, expired, cleared, phases, phaseCleared, audioPath, duration: decoded.duration,
		};
	}, base);
	assert.deepEqual(result.options, [true, "欢乐三国杀进度条", "欢乐三国杀阶段提示", "欢乐三国杀"]);
	for (const name of ["modules", "font", "collapsed", "restored", "closed", "independentDialog", "customLabel", "shrinking", "expired", "cleared", "phaseCleared"]) assert.equal(result[name], true, name);
	assert.match(decodeURIComponent(result.frame), /dialog_欢杀\.png/);
	assert.match(result.title, /skillwindow_title_bg\.png/);
	assert.match(result.okSkin, /selfSeatOkBtn1_normal\.png/);
	assert.match(result.cancelSkin, /selfSeatCancelBtn1_normal\.png/);
	assert.match(result.disabledOkSkinBeforeLabelChange, /selfSeatOkBtn1_disabled\.png/);
	assert.match(result.disabledOkSkin, /selfSeatOkBtn1_disabled\.png/);
	assert.equal(result.okLabel, "rgba(0, 0, 0, 0)");
	assert.match(result.endSkin, /selfSeatEndBtn_disabled\.png/);
	assert.match(result.fill, /selfSeatCountdownBar\.png/);
	assert.match(result.flameImage, /selfseatcounteffect_dynamic\.png/);
	assert.equal(result.aligned, true);
	assert.equal(result.defaultWidth, 381);
	assert.equal(result.configuredWidth, 420);
	assert.deepEqual(result.phases, ["回合开始", "判定阶段", "摸牌阶段", "出牌阶段", "弃牌阶段", "回合结束"]);
	assert.match(result.audioPath, /game_start_baby\.mp3$/);
	assert.ok(result.duration > 0);
	console.log("baby components: PASS (module entries, font, dialog interaction, action skins, countdown, phases, decoded start audio)");
}

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${server.address().port}`;
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		for (const style of ["on", "off", "othersOff", "onlineUI", "babysha", "codename", "unknown", null]) {
			const page = await browser.newPage();
			const errors = [];
			page.on("pageerror", error => errors.push(error.message));
			page.on("response", response => {
				const pathname = decodeURIComponent(new URL(response.url()).pathname);
				if (response.status() >= 400 && (pathname.endsWith(".css") || /\/baby\/|dialog_欢杀|FZZhunYuan|game_start_baby/.test(pathname))) errors.push(response.url());
			});
			await page.route("**/src/utils/version.js", route => route.fulfill({ contentType: "text/javascript", body: "export function checkVersionCompatibility(){}" }));
			await page.route("**/src/ui/prefixMark.js", route => route.fulfill({ contentType: "text/javascript", body: "export const prefixMarkModule={setupShowCharacterHook(){}};" }));
			await page.route("**/src/libs/spine.js?*", route => route.fulfill({ contentType: "text/javascript", body: "/* 样式路由验证不启动 Spine */" }));
			await page.goto(origin + "/__style-route__");
			await page.evaluate(({ style, base, origin }) => {
				window.lib = { assetURL: origin + "/", config: {}, element: {}, extensionPack: { 十周年UI: { version: "route-check" } } };
				if (style !== null) lib.config.extension_十周年UI_newDecadeStyle = style;
				window.ui = { css: { layout: { href: "layout/long2/layout.css" } } };
				window.get = { mode: () => "identity" };
				window.game = {};
				window.ai = {};
				window._status = {};
				window.decadeUIPath = base;
			}, { style, base, origin });
			await page.evaluate(async base => {
				window.getStyleFile = (await import(base + "src/styles/style-route.js")).getStyleFile;
				await (await import(base + "src/core/decadeModule.js")).initDecadeModule();
			}, base);
			await page.addScriptTag({ content: `(function(){${equipSource}\nwindow.loadLateEquipStyle=loadLateEquipStyle;})();` });
			await page.evaluate(() => loadLateEquipStyle());
			await page.waitForLoadState("networkidle");
			const result = await page.evaluate(() => {
				const files = new Set();
				function visit(sheet) {
					if (sheet.href) files.add(decodeURIComponent(new URL(sheet.href).pathname).split("/").pop());
					for (const rule of sheet.cssRules) if (rule.styleSheet) visit(rule.styleSheet);
				}
				for (const sheet of document.styleSheets) visit(sheet);
				return { files: [...files], late: new URL(document.getElementById("decade-equip-style-override").href).pathname.split("/").pop(), style: document.body.dataset.style };
			});
			const suffix = style === "onlineUI" ? "-online" : style === "othersOff" ? "-xinsha" : style === "babysha" ? "-baby" : "";
			for (const name of names) {
				assert.ok(result.files.includes(`${name}${suffix}.css`), `${style}: missing ${name}`);
				for (const otherSuffix of ["", "-online", "-xinsha", "-baby"].filter(value => value !== suffix)) {
					assert.ok(!result.files.includes(`${name}${otherSuffix}.css`), `${style}: mixed ${name}${otherSuffix}`);
				}
			}
			assert.equal(result.late, `equip${suffix}.css`);
			assert.equal(result.style, style ?? "on");
			if (style === "othersOff") {
				const jsRoute = await page.evaluate(async base => {
					const route = await import(base + "src/overrides/player/card-route.js");
					const selected = await route.loadPlayerCardOverrides("othersOff");
					const actions = await import(base + "src/overrides/player/card-actions-xinsha.js");
					const movement = await import(base + "src/overrides/player/card-movement-xinsha.js");
					const fallbackActions = await import(base + "src/overrides/player/card-actions.js");
					const fallbackMovement = await import(base + "src/overrides/player/card-movement.js");
					return {
						skin: selected.skin,
						actions: selected.actions === actions && actions.playerUseCard !== fallbackActions.playerUseCard,
						movement: selected.movement === movement && movement.playerDraw !== fallbackMovement.playerDraw,
						exports: Object.values(actions).every(value => typeof value === "function") && Object.values(movement).every(value => typeof value === "function"),
					};
				}, base);
				assert.deepEqual(jsRoute, { skin: "xinsha", actions: true, movement: true, exports: true });
			}
			assert.equal(result.files.includes("fonts-baby.css"), style === "babysha");
			if (style === "babysha") await verifyBabyComponents(page);
			assert.deepEqual(errors, []);
			console.log(`${style ?? "default"}: PASS (nine styles, nested imports, late equipment, no CSS load/page errors)`);
			await page.close();
		}
	} finally {
		await browser.close();
		server.close();
	}
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
