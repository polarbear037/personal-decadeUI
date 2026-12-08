import { lib, game, ui } from "noname";

const sizeSettings = {
	handTipFontSize: { property: "--hand-tip-font-size" },
	jindutiaoWidth: { property: "--dui-progress-width" },
};

function normalizeSize(value) {
	value = parseFloat(value);
	return Number.isFinite(value) && value > 0 ? value : 0;
}

// 设置未改动时显示当前样式实际尺寸，不把内部的“沿用原样式”值0展示给用户。
export function getUiSizeValue(key) {
	const configured = normalizeSize(lib.config[`extension_十周年UI_${key}`]);
	if (configured) return configured;
	const font = key === "handTipFontSize";
	const host = font ? ui.arena : ui.window || document.body;
	const active = font
		? [...document.querySelectorAll(".dialog-xinsha-prompt-overlay, #arena > .hand-tip")].find(node => !node.closed && !node.hidden && !node.classList.contains("hidden") && getComputedStyle(node).display !== "none" && getComputedStyle(node).visibility !== "hidden")
		: document.querySelector("#jindutiaopl, [data-yjcm-progress]");
	if (active) {
		const value = parseFloat(getComputedStyle(active)[font ? "fontSize" : "width"]);
		if (value > 0) return Math.round(value * 100) / 100;
	}
	const style = lib.config.extension_十周年UI_newDecadeStyle;
	const prompt = lib.config.extension_十周年UI_optimizePrompt;
	const fallback = font ? (style === "onlineUI" ? 20 : style === "othersOff" ? 22 : 17)
		: ({ 1: 620, 2: 400, 3: 400, 4: 582, 5: style === "onlineUI" ? 748 * 2 / 3 : 568, 6: 381 })[lib.config.extension_十周年UI_jindutiaoYangshi] || 400;
	if (!host) return Math.round(fallback * 100) / 100;
	const probe = document.createElement("div");
	probe.hidden = true;
	probe.style.cssText = "position:fixed;transition:none;pointer-events:none";
	if (font) {
		probe.className = "hand-tip";
		if (prompt === true || prompt === "online" || prompt === "xinsha") {
			probe.classList.add("decade-optimized-hand-tip");
			probe.dataset.optimizedPromptStyle = prompt === "xinsha" ? "xinsha" : "online";
		}
	} else probe.style.width = String(lib.config.extension_十周年UI_jindutiaoYangshi) === "4" ? "var(--yjcm-progress-width, 582px)" : `${fallback}px`;
	host.appendChild(probe);
	const value = parseFloat(getComputedStyle(probe)[font ? "fontSize" : "width"]);
	probe.remove();
	return Math.round((value > 0 ? value : fallback) * 100) / 100;
}

function updateSize(key) {
	const setting = sizeSettings[key];
	const value = normalizeSize(lib.config[`extension_十周年UI_${key}`]);
	const root = document.documentElement;
	if (value) root.style.setProperty(setting.property, `${value}px`);
	else root.style.removeProperty(setting.property);
	if (key === "handTipFontSize") root.toggleAttribute("data-hand-tip-font-size", value > 0);
	const menu = lib.extensionMenu?.extension_十周年UI?.[key];
	if (menu?.nodeType === 1) {
		if (menu.tagName === "INPUT") menu.value = String(getUiSizeValue(key));
		else menu.textContent = String(getUiSizeValue(key));
	}
	document.dispatchEvent(new Event("decade-ui-size-change"));
}

function saveSize(input, key) {
	const value = normalizeSize(input.tagName === "INPUT" ? input.value : input.textContent);
	if (input.tagName === "INPUT") input.value = String(value);
	else input.textContent = String(value);
	game.saveConfig(`extension_十周年UI_${key}`, value);
	updateSize(key);
	if (input.tagName === "INPUT") input.value = String(getUiSizeValue(key));
	else input.textContent = String(getUiSizeValue(key));
}

export function onHandTipFontSizeBlur() { saveSize(this, "handTipFontSize"); }
export function onHandTipFontSizeUpdate() { updateSize("handTipFontSize"); }
export function onJindutiaoWidthBlur() { saveSize(this, "jindutiaoWidth"); }
export function onJindutiaoWidthUpdate() { updateSize("jindutiaoWidth"); }
export function initializeUiSizeSettings() {
	for (const key of Object.keys(sizeSettings)) updateSize(key);
}
