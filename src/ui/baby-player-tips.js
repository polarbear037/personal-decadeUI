import { lib, game, get, ui, _status } from "noname";

// SeatOtherTopContainer / SeatRoundState / words，见 verification/baby-player-tips-source.json。
const choices = new Set([
	"chooseBool", "chooseCard", "chooseTarget", "chooseCardTarget", "chooseButton", "chooseControl",
	"chooseToUse", "chooseToRespond", "chooseToDiscard", "choosePlayerCard", "discardPlayerCard",
	"gainPlayerCard", "chooseToCompare", "chooseToCompareMultiple", "chooseToMove",
]);
const phases = {
	phaseBefore: "开始阶段", phaseBegin: "开始阶段", phaseZhunbei: "开始阶段",
	phaseJudge: "判定阶段", phaseDraw: "摸牌阶段", phaseUse: "出牌思考中...", phaseDiscard: "弃牌思考中...",
};
const seats = new Map();
let installed = false;

function eventChain(event) {
	const chain = [], seen = new Set();
	while (event && !seen.has(event) && chain.length < 32) {
		seen.add(event);
		chain.push(event);
		if (/^(?:game|phase)/.test(event.name)) break;
		event = event.parent || event.getParent?.();
	}
	return chain;
}

function plainName(value) {
	const holder = document.createElement("div");
	holder.innerHTML = String(value || "");
	return holder.textContent.trim();
}

function skillName(event, player) {
	if (event.player && event.player !== player) return "";
	const candidates = [event.skill, event._skill, event.sourceSkill, event.hsskill, event.result?.skill];
	if (!choices.has(event.name) && !/^(?:game|phase)/.test(event.name)) candidates.push(event.name);
	for (let skill of candidates.flat()) {
		if (typeof skill !== "string") continue;
		skill = skill.replace(/_(?:cost|backup)$/, "");
		skill = get.sourceSkillFor?.(skill) || skill;
		const info = lib.skill[skill];
		if (!info || info.charlotte || info.nopop || !lib.translate[skill]) continue;
		return plainName(get.skillTranslation?.(skill, player) || get.translation(skill));
	}
	return "";
}

function cardName(event, chain) {
	if (event.type === "wuxie") return "无懈可击";
	if (event.type === "dying") return "桃";
	const required = typeof event.filterCard === "object" ? event.filterCard?.name : null;
	if (typeof required === "string" && lib.card[required]) return plainName(get.translation(required));
	const card = event.result?.card || event.card;
	if (card?.name && lib.card[card.viewAs || card.name]) return plainName(get.translation({ name: card.viewAs || card.name, nature: card.nature }));
	if (choices.has(event.name)) {
		const incoming = event.respondTo?.[1] || chain.find(parent => parent.name === "useCard")?.card;
		const response = { sha: "shan", nanman: "sha", juedou: "sha", wanjian: "shan" }[incoming?.name];
		if (response) return plainName(get.translation(response));
	}
	return "";
}

function thinkingText(player, chain) {
	for (let index = 0; index < chain.length; index++) {
		const event = chain[index];
		if (event.finished) continue;
		if (choices.has(event.name)) {
			// 无懈询问公开给所有倒计时座位，不能读取手牌判断谁有无懈。
			if (event.type === "wuxie") return "无懈可击思考中...";
			if (event.player !== player) return "";
			for (const context of chain.slice(index)) {
				if (context.player && context.player !== player || /^(?:game|phase)/.test(context.name)) break;
				const skill = skillName(context, player);
				if (skill) return `${skill}思考中...`;
			}
			if (event.name === "chooseToDiscard" && chain.some(parent => parent.name === "phaseDiscard" && parent.player === player)) return phases.phaseDiscard;
			const card = cardName(event, chain.slice(index));
			if (card) return `${card}思考中...`;
		} else if (event.player) {
			if (event.player !== player) return "";
			const subject = skillName(event, player) || (["useCard", "respond"].includes(event.name) && cardName(event, chain.slice(index)));
			if (subject) return `${subject}思考中...`;
		}
		if (phases[event.name] && event.player === player && _status.currentPhase === player) return phases[event.name];
	}
	return "";
}

function clearBabyPlayerTips() {
	for (const node of seats.values()) node.remove();
	seats.clear();
}

function refreshBabyPlayerTips() {
	if (lib.config.extension_十周年UI_newDecadeStyle !== "babysha" || !_status.gameStarted || _status.over || ui.arena?.classList.contains("choose-character")) return clearBabyPlayerTips();
	const chain = eventChain(_status.event);
	if (chain.some(event => /^chooseCharacter/.test(event.name))) return clearBabyPlayerTips();
	const players = new Set((game.players || []).filter(player => player !== game.me && !player.isDead?.() && player.isConnected !== false));
	for (const [player, node] of seats) {
		if (!players.has(player)) { node.remove(); seats.delete(player); }
	}
	for (const player of players) {
		let node = seats.get(player);
		const progress = player.querySelector(":scope > .timeai, :scope > .timePhase");
		if (!progress) { node?.remove(); seats.delete(player); continue; }
		const text = thinkingText(player, chain);
		// 同一倒计时交接到结算子事件时保留文案；新的倒计时不能继承旧操作。
		if (!text && node?.babyProgress === progress && node.parentNode === player) continue;
		if (!node || node.parentNode !== player) {
			node?.remove();
			node = document.createElement("div");
			node.className = "tipshow playertip decade-baby-player-tip";
			node.setAttribute("role", "status");
			player.appendChild(node);
			seats.set(player, node);
		}
		node.babyProgress = progress;
		const content = text || "思考中...";
		if (node.textContent !== content) node.textContent = content;
	}
}

// 本体在 die 第一步就添加 dead，等整次阵亡结算退出事件栈再显示离开。
function syncBabyDeathState([current, previous]) {
	if (current?.name === "die" && current.player && !current.finished && lib.config.extension_十周年UI_newDecadeStyle === "babysha") {
		current.player.toggleAttribute("data-baby-dying", true);
	}
	if (previous?.name === "die" && previous.finished && !_status.eventManager.eventStack.includes(previous)) {
		previous.player?.removeAttribute("data-baby-dying");
	}
}

function initBabyPlayerTips() {
	if (installed) return;
	installed = true;
	const timer = setInterval(refreshBabyPlayerTips, 100);
	lib.announce.subscribe("Noname.Game.Event.Changed", syncBabyDeathState);
	lib.announce.subscribe("Noname.Game.Event.Changed", refreshBabyPlayerTips);
	lib.hooks.checkEnd.add(refreshBabyPlayerTips);
	lib.onover.push(() => { clearInterval(timer); clearBabyPlayerTips(); });
}

export { initBabyPlayerTips, refreshBabyPlayerTips, clearBabyPlayerTips };
