import { get, lib } from "noname";
import { cardForPrompt, plainPrompt, selectionRange, skillNameForPrompt, targetRangeForPrompt } from "./officialPrompt.js";
import { formatOfficialTemplate } from "./officialPromptBridge.js";
import { babyWords, babyCardTips, babyDefenseTips, babySkillTips, babyAskTips } from "./babyPromptData.js";

// 本体点击这些技能时直接提供操作说明，逐字匹配才可替换，保留扩展追加的限制。
const nativeSkillPrompts = {
	wusheng: "将一张红色牌当杀使用或打出",
	new_rewusheng: "将一张红色牌当杀使用或打出",
	zhiheng: "弃置任意张牌并摸等量的牌",
	qingguo: "将一张黑色手牌当闪使用或打出",
	huoji: "将一张红色牌当火攻使用",
	kanpo: "将一张黑色手牌当无懈可击使用",
};

function responseTip(event, main) {
	const [source, attack] = event.respondTo || [];
	const id = attack?.name;
	if (!source || !["sha", "juedou", "nanman", "wanjian"].includes(id)) return "";
	const name = get.translation(id);
	if (main && main !== "请使用一张闪响应杀" && main !== "请打出一张牌" && main !== `请打出一张牌响应${name}`) return "";
	const parent = event.getParent?.() || event.parent;
	const count = event.shanRequired ?? event.shaRequired ?? parent?.shanRequired ?? parent?.shaRequired ?? 1;
	if (!Number.isInteger(count) || count < 1 || count > 10) return "";
	const numeral = "一两三四五六七八九十"[count - 1];
	if (id === "sha" && count > 1) return formatOfficialTemplate(babyDefenseTips.shan, { 0: numeral });
	if (count > 1 && id !== "juedou") return "";
	// 决斗轮流出杀，本体 respondTo 的首项始终可能是最初的出牌人。
	const opponent = id === "juedou" ? event.source || source : source;
	return formatOfficialTemplate(babyDefenseTips[id], { Source: get.translation(opponent), 0: numeral });
}

function sceneTemplate(event, main, skill, name) {
	const phase = event.name === "chooseToUse" && event.type === "phase";
	const defaultUse = !main || main === "请选择要使用的牌" || main === "请选择一张卡牌";
	const simpleAsk = !main || main === name || main.replace(/[“”【】？?]/g, "") === "是否发动" + name;
	if (event.skill && (defaultUse || simpleAsk || main === nativeSkillPrompts[event.skill]) && Object.hasOwn(babySkillTips, event.skill)) {
		// 主动技只接管出牌阶段；响应转化仅接管可用于该阶段的龙胆、倾国、看破。
		if (phase || (["chooseToUse", "chooseToRespond"].includes(event.name) && ["longdan", "qingguo", "kanpo"].includes(event.skill))) return babySkillTips[event.skill];
	}
	if (phase && !event.skill && defaultUse) {
		const card = cardForPrompt(event);
		if (!card) return babyWords.phase;
		const id = get.name?.(card) || card.name;
		if (id === "tao") return babyCardTips.tao.split("|")[0];
		if (id === "tiesuo") {
			const range = targetRangeForPrompt(event, card);
			if (range?.[0] === 1 && range[1] === 2) return babyWords.tiesuoTargets;
		}
		if (Object.hasOwn(babyCardTips, id) && id !== "wuxie") return babyCardTips[id];
	}
	if (event.type === "dying" && !event.skill && event.dying && event.dying !== event.player) {
		const dying = get.translation(event.dying);
		if (!main || main === dying + "濒死，是否帮助？") return formatOfficialTemplate(babyCardTips.tao.split("|")[1], { Source: dying, Count: Math.max(1, 1 - event.dying.hp) });
	}
	if (event.type === "wuxie" && !event.skill) {
		const info = event.info_map || event.getParent?.()?._info_map;
		const original = info?._source || info;
		if (!original?.card) return main ? "" : babyWords.wuxie;
		const targets = original.multitarget ? original.targets : [original.target];
		const targetNames = targets?.filter(Boolean).map(player => get.translation(player)).join("、");
		const effect = info.state > 0 ? babyWords.effective : babyWords.ineffective;
		const nativeEnding = `即将${effect}。是否使用【无懈可击】？`;
		const cardName = get.translation(original.card);
		const subject = original.isJudge ? get.translation(original.target) + "的" + cardName :
			get.translation(original.player) + (targetNames ? "对" + (original.multitarget ? get.translation(targets) : original.target === original.player ? "自己" : targetNames) : "") + "使用的" + cardName;
		if (targetNames && (!main || main === subject + nativeEnding)) return formatOfficialTemplate(babyCardTips.wuxie, { 0: get.translation(original.card.viewAs || original.card.name), 1: targetNames, 2: effect });
		return "";
	}
	if (!event.skill && event.respondTo && ["chooseToRespond", "chooseToUse"].includes(event.name)) return responseTip(event, main);
	if (event.name === "chooseToDiscard" && !skill && event.prompt == null && (!event.position || event.position === "h" || event.position === "he")) {
		const range = selectionRange(event.selectCard);
		if (range && range[0] === range[1] && range[0] > 0 && (!main || /^请弃置[一二三四五六七八九十百两\d]+张(?:手)?牌$/.test(main))) return formatOfficialTemplate(babyWords.discard, { 0: range[0] });
	}
	if (event.type === "compare" && event.source && name && (!main || main === "请选择拼点牌")) {
		return formatOfficialTemplate(babyWords.compare, { Source: get.translation(event.source), SpellName: name });
	}
	if (event.name === "chooseBool" && name && simpleAsk) {
		const base = skill?.replace(/_cost$/, "");
		return Object.hasOwn(babyAskTips, base) ? babyAskTips[base] : formatOfficialTemplate(babyWords.ask, { 0: name });
	}
	if (event.name === "chooseControl" && main === "选择下一个触发的技能") return babyWords.trigger;
	if (!main && ["chooseControl", "chooseButton"].includes(event.name)) return babyWords.choice;
	return "";
}

export function buildBabyPrompt(event, rawMain, skill, rawDetail) {
	const combined = typeof rawMain === "string" && /^###([\s\S]*?)###([\s\S]*)$/.exec(rawMain);
	const main = plainPrompt(combined ? combined[1] : rawMain);
	let detail = plainPrompt(rawDetail || combined?.[2]);
	if (skill && detail) {
		const base = skill.replace(/_(?:cost|backup)$/, "");
		const source = get.sourceSkillFor?.(base) || base;
		// 只移除已知技能说明的完整段落。多段说明一起匹配，保留前后的独立操作条件。
		const descriptions = [get.skillInfoTranslation?.(source, event.player), lib.translate?.[source + "_info"]];
		for (const description of new Set(descriptions)) {
			const rules = plainPrompt(description);
			if (rules) detail = ("\n" + detail + "\n").replace("\n" + rules + "\n", "\n").trim();
		}
	}
	const name = skillNameForPrompt(skill, event.player);
	const richMain = sceneTemplate(event, main, skill, name);
	const text = richMain ? plainPrompt(richMain) : main;
	return text ? { main: text, detail, richMain } : null;
}

export function renderBabyPrompt(tip, prompt) {
	delete tip.dataset.officialSkillId;
	delete tip.dataset.officialPromptField;
	delete tip.dataset.officialPromptMode;
	tip.replaceChildren();
	const main = document.createElement("span");
	main.className = "decade-official-main";
	if (prompt.richMain) {
		// 仅解析官方模板的配色；动态武将名已转义，本体自定义文字走 textContent。
		const template = document.createElement("template");
		template.innerHTML = prompt.richMain;
		main.append(template.content);
	} else main.textContent = prompt.main;
	tip.append(main);
	if (prompt.detail && prompt.detail !== prompt.main) {
		const detail = document.createElement("span");
		detail.className = "decade-official-detail";
		detail.textContent = prompt.detail;
		tip.append(detail);
	}
}
