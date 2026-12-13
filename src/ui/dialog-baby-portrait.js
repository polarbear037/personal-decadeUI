import { game, get, lib } from "noname";
import { observeBabyLayoutState } from "./baby-layout-state.js";

let cachedSetting, directory;
const assetBase = new URL(lib.assetURL || "../../../../", import.meta.url);
const sources = new WeakMap();
const portraits = new WeakMap();
let windowObserver;

// 雷霆选择器保存本机资源 URL；旧设置也可相对雷霆扩展目录。
function localDirectory(value) {
	if (typeof value !== "string") return "";
	let path = value.trim().replaceAll("\\", "/");
	if (!path || path.startsWith("//") || /[?#]/.test(path)) return "";
	try {
		if (/^[a-z][\w+.-]*:/i.test(path)) {
			const url = new URL(path);
			if (!["http:", "https:", "file:"].includes(url.protocol) || !url.href.startsWith(assetBase.href)) return "";
			path = url.href.slice(assetBase.href.length);
		} else if (path.startsWith("../../")) path = path.slice(6);
		else if (path.startsWith("../")) path = "extension/" + path.slice(3);
		else if (path.startsWith("/")) path = path.slice(1);
		else if (!/^(?:extension|资源文件夹|image)\//.test(path)) path = "extension/雷霆/" + path.replace(/^\.\//, "");
		path = decodeURIComponent(path).replace(/\/+$/, "");
		return path && path.split("/").every(validPart) ? path : "";
	} catch { return ""; }
}

function validPart(value) {
	return typeof value === "string" && !!value.trim() && value !== "." && value !== ".." &&
		!/[\\/:*?"<>|#%\u0000-\u001f]/.test(value) && !/[. ]$/.test(value);
}

function getDirectory() {
	const config = lib.config;
	const theme = config.tl_theme_theme === "新版OL" ? "newOL" : "famous";
	const setting = config[`tl_theme_skin_lihuiPath_${theme}`] ??
		(config.tl_themeScopedConfigMigration ? undefined : config.tl_skin_lihuiPath);
	if (setting !== cachedSetting) {
		cachedSetting = setting;
		const path = localDirectory(setting);
		directory = path ? { path, files: new Map() } : undefined;
	}
	return directory;
}

function skinFor(player, name) {
	const avatar = name === player.name2 ? player.node?.avatar2 : player.node?.avatar;
	const mini = avatar?.dataset?.miniStaticSkin;
	let file;
	if (mini) file = mini.slice(mini.indexOf("/") + 1);
	else if (typeof game.qhly_getSkin === "function") file = game.qhly_getSkin(name);
	else {
		const config = lib.config;
		file = config.tl_skin_skinConfig === "使用独立设置" ? config.tl_skinSet?.skin?.[name] :
			config.qhly_skinset?.skin?.[name] ?? config.tl_skinSet?.skin?.[name];
		file ??= config.extension_皮肤切换_dynamicSkin?.[name];
		if (!file && Array.isArray(config.skin?.[name])) file = config.skin[name][0];
	}
	const skin = typeof file === "string" ? file.replace(/\.(?:png|jpe?g|webp|gif|avif)$/i, "") : "";
	return validPart(skin) && skin !== "经典形象" && skin !== name ? skin : "";
}

function probe(dir, file) {
	const files = dir.files;
	if (!files.has(file)) {
		dir.exists ??= game.promises.checkDir(dir.path).then(result => result === 1).catch(() => false);
		files.set(file, dir.exists.then(async exists => {
			if (!exists) return "";
			for (const extension of [".png", ".jpg"]) {
				const path = dir.path + "/" + file + extension;
				if (await game.promises.checkFile(path) === 1) {
					return new URL(path.split("/").map(encodeURIComponent).join("/"), assetBase).href;
				}
			}
			return "";
		}).catch(() => ""));
	}
	return files.get(file);
}

async function portraitFor(dir, name, skin) {
	return (skin && await probe(dir, name + skin)) || probe(dir, name);
}

export function warmBabyPortraits(player, names) {
	const dir = getDirectory();
	if (dir && game.promises?.checkDir && game.promises.checkFile) {
		for (const name of names) if (validPart(name)) void portraitFor(dir, name, skinFor(player, name));
	}
}

function initiator(event) {
	let fallback;
	const seen = new Set();
	while (event && !seen.has(event)) {
		seen.add(event);
		if (/^chooseCharacter/.test(event.name)) return;
		if (event.name === "game" || /^phase(?:$|Zhunbei|Judge|Draw|Use|Discard|Jieshu)/.test(event.name)) break;
		const skill = [event.sourceSkill, event.skill, event.name?.replace(/_(?:cost|backup)$/, "")]
			.find(id => typeof id === "string" && lib.skill?.[id]);
		if (event.player && skill) return { player: event.player, skill };
		if (event.respondTo?.[0]) return { player: event.respondTo[0] };
		if (event.player && (event.name === "useCard" || event.type === "card")) return { player: event.player };
		fallback ??= event.source || event.player;
		event = event.getParent?.(1, true) || event.parent;
	}
	if (fallback) return { player: fallback };
}

function generalFor(player, skill) {
	const main = player.name1 || player.name, deputy = player.name2;
	const visible = index => player === game.me || !player.isUnseen?.(index);
	if (deputy && skill && visible(1)) {
		const source = get.sourceSkillFor?.(skill) || skill;
		if (get.character(deputy, 3)?.includes(source) && !get.character(main, 3)?.includes(source)) return deputy;
	}
	return (visible(0) && main) || (visible(1) && deputy);
}

function clearPortrait(host) {
	portraits.get(host)?.image.remove();
	portraits.delete(host);
}

function showPortrait(dialog, arena) {
	if (arena.dataset.loadingStyle !== "dialog_欢杀" || !dialog.matches(".dialog-ol-layout,[data-hs-window]") ||
		dialog.dataset.babyPortrait === "off" || dialog.matches(".prompt,.no-background")) {
		clearPortrait(dialog);
		return;
	}
	const dir = getDirectory();
	const actor = dir && initiator(dialog.babyPortraitSource ?? sources.get(dialog));
	const name = actor && generalFor(actor.player, actor.skill);
	if (!validPart(name) || !game.promises?.checkDir || !game.promises.checkFile) {
		clearPortrait(dialog);
		return;
	}
	const skin = skinFor(actor.player, name);
	const previous = portraits.get(dialog);
	if (previous && previous.dir === dir && previous.name === name && previous.skin === skin) {
		if (previous.image.hasAttribute("src") && !previous.image.parentNode) dialog.append(previous.image);
		return;
	}
	clearPortrait(dialog);
	const image = new Image();
	portraits.set(dialog, { image, dir, name, skin });
	const active = () => portraits.get(dialog)?.image === image && dir === getDirectory() && dialog.isConnected &&
		dialog.parentElement === arena && arena.dataset.loadingStyle === "dialog_欢杀" && dialog.dataset.babyPortrait !== "off" &&
		dialog.matches(".dialog-ol-layout,[data-hs-window]");
	void portraitFor(dir, name, skin).then(url => {
		if (!url || !active()) return;
		image.className = "dialog-baby-portrait";
		image.alt = "";
		image.draggable = false;
		image.onerror = async () => {
			image.removeAttribute("src");
			image.remove();
			const classic = await probe(dir, name);
			if (classic && classic !== url && active()) {
				image.onerror = () => { image.removeAttribute("src"); image.remove(); };
				image.src = classic;
				dialog.append(image);
			}
		};
		image.src = url;
		dialog.append(image);
	});
}

// 原生 dialog 在 open 时绑定事件。后续 checkEnd 接管和五谷轮流选牌都复用这个来源。
export function prepareBabyPortrait(dialog, arena, event) {
	sources.set(dialog, event);
	showPortrait(dialog, arena);
}

// 专用窗口只需在 arena 直属根节点设置 data-hs-window。兼容先插入再标记、独立 DOM 和更换宿主。
export function observeBabyWindows(arena, currentEvent) {
	observeBabyLayoutState(arena);
	windowObserver?.disconnect();
	function sync(host) {
		if (!sources.has(host)) sources.set(host, host.babyPortraitSource ?? currentEvent());
		showPortrait(host, arena);
	}
	function syncExisting() {
		for (const host of arena.querySelectorAll(":scope > [data-hs-window], :scope > .dialog-ol-layout")) sync(host);
	}
	windowObserver = new MutationObserver(records => {
		const hosts = new Set();
		for (const { type, target, attributeName, addedNodes, removedNodes } of records) {
			if (target === arena && attributeName === "data-loading-style") {
				syncExisting();
			} else if (target === arena && type === "childList") {
				for (const node of removedNodes) {
					if (node.parentElement !== arena) {
						clearPortrait(node);
						sources.delete(node);
					}
				}
				for (const node of addedNodes) if (node.hasAttribute?.("data-hs-window")) hosts.add(node);
			} else if (type === "childList" && target.parentElement === arena && target.hasAttribute("data-hs-window")) {
				const image = portraits.get(target)?.image;
				if (image && Array.from(removedNodes).includes(image)) hosts.add(target);
			} else if (type === "attributes" && target.parentElement === arena &&
				(attributeName === "data-hs-window" || target.matches("[data-hs-window],.dialog-ol-layout"))) hosts.add(target);
		}
		for (const host of hosts) if (host.parentElement === arena) sync(host);
	});
	windowObserver.observe(arena, { childList: true, subtree: true, attributes: true,
		attributeFilter: ["data-hs-window", "data-baby-portrait", "data-loading-style"] });
	syncExisting();
}
