const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { dependencies } = require("./xinsha-prompt-engine.cjs");
const { server, chromium, seed } = require("./online-player-tips-browser.cjs");
const baseline = process.argv.includes("--baseline");
const prefix = "/extension/十周年UI/";

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${server.address().port}`;
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	const report = { baseline, scenes: [], errors: [], dialogs: [], consoleErrors: [], failedResponses: [], assetFailures: [] };
	try {
		Object.assign(seed, { mode: "identity", characters: ["standard"], cards: ["standard", "extra"], touchscreen: false,
			extension_十周年UI_newDecadeStyle: "babysha", extension_十周年UI_loadingStyle: "off" });
		const page = await browser.newPage({ viewport: { width: 1500, height: 850 } });
		page.on("pageerror", error => report.errors.push(error.message));
		page.on("console", message => { if (message.type() === "error") report.consoleErrors.push(message.text()); });
		page.on("response", response => {
			if (response.status() < 400) return;
			report.failedResponses.push({ status: response.status(), path: decodeURIComponent(new URL(response.url()).pathname) });
			if (/\/baby\/|lbtn\/baby|common\.css/.test(response.url())) report.assetFailures.push(response.url());
		});
		page.on("dialog", dialog => { report.dialogs.push({ type: dialog.type(), message: dialog.message() }); return dialog.accept(); });
		await dependencies(page);
		// 本机部分依赖已带 ESM 导出，旧桥接不能再追加同名 __require。
		for (const file of ["core-js-bundle@3.48.0/node_modules/core-js-bundle/index.js", "stackframe@1.3.4/node_modules/stackframe/stackframe.js", "error-stack-parser@2.1.4/node_modules/error-stack-parser/error-stack-parser.js", "stacktrace-gps@3.1.2/node_modules/stacktrace-gps/stacktrace-gps.js"]) {
			if (/as __require/.test(fs.readFileSync(path.resolve(__dirname, "../../../node_modules/.pnpm", file), "utf8"))) await page.unroute("**/node_modules/.pnpm/" + file);
		}
		if (baseline) await page.route("**/ui/styles/lbtn/baby-official.css", route => {
			const css = fs.readFileSync(path.resolve(__dirname, "../ui/styles/lbtn/baby-official.css"), "utf8")
				.replaceAll('body[data-style="babysha"] #window #arena #dui-controls > .lbtn-confirm', 'body[data-style="babysha"] .lbtn-confirm')
				.replace(/\/\* BABY_ACTION_PSEUDO_BEGIN \*\/[\s\S]*?\/\* BABY_ACTION_PSEUDO_END \*\//, "");
			return route.fulfill({ contentType: "text/css", body: css });
		});
		await page.goto(origin + "/player-tips-probe");
		await page.locator("#arena > .player").nth(1).waitFor({ state: "attached", timeout: 45000 }).catch(error => {
			console.error("STARTUP_PAGE_ERRORS", JSON.stringify(report.errors)); throw error;
		});
		await page.evaluate(async () => {
			const { game, lib, ui, _status } = await import("/noname.js");
			Object.assign(window, { game, lib, ui, _status });
			game.pause(); game.resume = () => {}; game.resume2 = () => {};
			game.me = game.players[0]; game.me.init("sunquan");
			_status.auto = false; _status.over = false; _status.currentPhase = game.me;
			lib.config.auto_confirm = false;
			ui.arena.classList.remove("choose-character");
			document.querySelector(".decade-welcome-overlay")?.remove();
			for (const dialog of [...ui.dialogs]) dialog.close();
			for (const control of [...ui.controls]) control.close();
			const event = game.me.chooseTarget("指定一名角色", () => true);
			_status.eventManager.setStatusEvent(event, true);
			ui.create.confirm("c");
			window.readBabyButton = node => {
				const s = getComputedStyle(node), before = getComputedStyle(node, "::before");
				return { text: node.textContent, action: node.dataset.babyAction, disabled: node.classList.contains("disabled"),
					background: s.backgroundImage, size: s.backgroundSize, repeat: s.backgroundRepeat, color: s.color, filter: s.filter,
					before: { content: before.content, borderImage: before.borderImageSource }, rect: node.getBoundingClientRect().toJSON() };
			};
		});
		// Load the actual offending extension stylesheet after all game styles, preserving its relative image URLs.
		await page.addStyleTag({ url: origin + "/extension/雷的ol/css/common.css" });
		await page.waitForTimeout(600);
		const disabled = await page.evaluate(() => readBabyButton(ui.confirm.node.ok));
		report.scenes.push({ scene: "native-create-confirm-disabled-with-real-ol-css", state: disabled });
		if (baseline) {
			assert.equal(disabled.background, "none");
			assert.match(disabled.before.borderImage, /seatui_btns_confirm_1_gray\.png/);
			await page.locator("#dui-controls").screenshot({ path: path.join(__dirname, "baby-action-buttons-before.png") });
			console.log("BABY_ACTION_BASELINE_REPRODUCED: native confirm background=none, OL ::before gray texture");
		} else {
			assert.match(disabled.background, /selfSeatOkBtn1_disabled\.png/);
			assert.equal(disabled.before.content, "none");
			assert.equal(disabled.before.borderImage, "none");
			assert.equal(disabled.color, "rgba(0, 0, 0, 0)");
			assert.equal(disabled.filter, "none");
			await page.locator("#dui-controls").screenshot({ path: path.join(__dirname, "baby-action-buttons-after.png") });
			await page.evaluate(() => {
				window.nativeButtonClicks = [];
				ui.confirm.custom = link => nativeButtonClicks.push(link);
				ui.confirm.node.ok.click();
			});
			assert.deepEqual(await page.evaluate(() => nativeButtonClicks), [], "Disabled button must not submit");
			for (const flags of ["oc", "c", "oc", "c", "oc"]) {
				await page.evaluate(flags => ui.create.confirm(flags, link => nativeButtonClicks.push(link)), flags);
				const state = await page.evaluate(() => readBabyButton(ui.confirm.node.ok));
				assert.match(state.background, flags.includes("o") ? /selfSeatOkBtn1_normal\.png/ : /selfSeatOkBtn1_disabled\.png/);
				assert.equal(state.before.content, "none");
				report.scenes.push({ scene: flags, state });
			}
			const ok = page.locator("#dui-controls > .lbtn-confirm > .primary");
			await ok.hover(); await page.mouse.down();
			const pressed = await page.evaluate(() => readBabyButton(ui.confirm.node.ok));
			assert.match(pressed.background, /selfSeatOkBtn1_down\.png/);
			await page.mouse.up();
			assert.deepEqual(await page.evaluate(() => nativeButtonClicks), ["ok"]);
			report.scenes.push({ scene: "pressed-and-native-click", state: pressed });
			const custom = await page.evaluate(async () => {
				const { syncBabyActionButtons } = await import("/extension/十周年UI/src/ui/baby-action-buttons.js");
				ui.confirm.node.ok.textContent = "重铸"; syncBabyActionButtons(ui.confirm);
				return readBabyButton(ui.confirm.node.ok);
			});
			assert.equal(custom.action, undefined); assert.notEqual(custom.color, "rgba(0, 0, 0, 0)");
			report.scenes.push({ scene: "custom-recast-label", state: custom });
			await page.evaluate(async () => {
				ui.confirm.node.ok.textContent = "确定"; ui.confirm.node.cancel.textContent = "回合结束";
				const { syncBabyActionButtons } = await import("/extension/十周年UI/src/ui/baby-action-buttons.js");
				syncBabyActionButtons(ui.confirm); ui.create.confirm("");
			});
			const end = await page.evaluate(() => readBabyButton(ui.confirm.node.cancel));
			assert.match(end.background, /selfSeatEndBtn_disabled\.png/); assert.equal(end.before.content, "none");
			report.scenes.push({ scene: "end-disabled", state: end });
		}
		assert.deepEqual(report.errors, []); assert.deepEqual(report.assetFailures, []);
		assert.deepEqual(report.dialogs.filter(dialog => /(?:ReferenceError|TypeError|SyntaxError)/.test(dialog.message)), []);
		await page.close();
		if (!baseline) {
			// On other styles the new baby rules must not suppress the existing OL gray layer.
			for (const style of ["onlineUI", "othersOff", "on", "off", "codename"]) {
				const isolated = await browser.newPage();
				await isolated.route("**/__baby-isolation__", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><body data-style="${style}"><div id="window"><div id="arena"><div id="dui-controls"><div class="control lbtn-confirm"><div class="control primary disabled" data-baby-action="ok">确定</div></div></div></div></div>` }));
				await isolated.goto(origin + "/__baby-isolation__");
				await isolated.addStyleTag({ url: origin + "/extension/雷的ol/css/common.css" });
				const read = () => isolated.locator(".primary").evaluate(node => ({ bg: getComputedStyle(node).backgroundImage, before: getComputedStyle(node, "::before").borderImageSource, content: getComputedStyle(node, "::before").content }));
				const before = await read();
				await isolated.addStyleTag({ url: origin + prefix + "ui/styles/lbtn/baby-official.css" });
				assert.deepEqual(await read(), before, style + " isolation");
				report.scenes.push({ scene: style + "-isolated", state: before });
				await isolated.close();
			}
			console.log("BABY_ACTION_BUTTONS_OK", report.scenes.map(scene => scene.scene).join(", "));
		}
		fs.writeFileSync(path.join(__dirname, baseline ? "baby-action-buttons-before.json" : "baby-action-buttons-results.json"), JSON.stringify(report, null, 2) + "\n");
	} finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
