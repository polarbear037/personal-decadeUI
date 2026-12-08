import { createBackgroundSelector } from "./online-background-selector.js";

// 欢乐三国杀 gamebgconfig.json 的 GameBgItemConf。
const entries = [
	["tablegamebg_-1", "随机背景"],
	["tablegamebg_default", "默认背景"],
	["tablegamebg", "攻城掠地"],
	["tablegamebg_athletics", "久经沙场"],
	["tablegamecompetebg", "庙宇之争"],
	["tablegamebg_0", "赤壁之战"],
	["tablegamebg_1", "凭栏听雨"],
	["tablegamebg_2", "鬼神再临"],
	["tablegamebg_3", "三顾茅庐"],
	["tablegamebg_4", "2025新春"],
	["tablegamebg_5", "文武登阶"],
	["tablegamebg_6", "喵呜学院"],
	["tablegamebg_7", "浮刻魅影"],
	["tablegamebg_8", "摸金地宫"],
	["tablegamebg_9", "灯映良宵"],
].map(([key, name]) => ({
	key,
	name,
	thumb: `thumb/${key}.png`,
	image: key === "tablegamebg_-1" ? null : `${key}.jpg`,
	random: key === "tablegamebg_-1",
}));

export function createBabyBackgroundSelector(lib, game, ui, get, _status) {
	return createBackgroundSelector(lib, game, ui, get, _status, {
		style: "babysha",
		assetPath: "extension/十周年UI/ui/assets/lbtn/baby/background/",
		configKey: "extension_十周年UI_babyBackground",
		titleText: "切换桌面",
		panelSize: [1280, 720],
		entries,
	});
}
