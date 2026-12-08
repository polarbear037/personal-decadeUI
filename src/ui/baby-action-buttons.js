import { lib } from "noname";

// 原图已带文字，只对相同语义隐藏 DOM 字样；重铸、换牌等自定义文案保留。
const ACTIONS = new Map([["确定", "ok"], ["取消", "cancel"], ["回合结束", "end"], ["结束出牌", "end"]]);

export function syncBabyActionButtons(confirm) {
	if (lib.config.extension_十周年UI_newDecadeStyle !== "babysha" || !confirm?.node) return;
	for (const button of [confirm.node.ok, confirm.node.cancel]) {
		if (!button) continue;
		const text = button.textContent.trim();
		const action = ACTIONS.get(text) || (button.link === "cancel" && text === "cancel" ? "cancel" : "");
		if (action) {
			if (button.dataset.babyAction !== action) button.dataset.babyAction = action;
		} else if (button.dataset.babyAction) delete button.dataset.babyAction;
	}
}
