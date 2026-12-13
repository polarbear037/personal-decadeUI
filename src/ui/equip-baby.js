import { get, lib } from "noname";

const slotIcons = ["", "weapon", "armor", "horse", "horse", "treasure", "horse"];
const slotNames = ["", "武器", "防具", "防御马", "进攻马", "宝物", "坐骑"];
const suits = { spade: "♠", heart: "♥", club: "♣", diamond: "♦" };

export function updateBabyMuniuCount(card) {
	const label = card.node?.name2;
	const equip = card[card.cardSymbol] || card;
	if (label?.dataset.babyEquip && equip.name === "muniu") {
		const range = label.querySelector(".decade-equip-range");
		const name = label.querySelector(".decade-equip-name");
		updateEquipText(range, name, String(equip.storages?.length || 0), name.textContent);
	}
}

function updateEquipText(range, name, value, displayName) {
	if (range.textContent !== value) range.textContent = value;
	if (name.textContent !== displayName) name.textContent = displayName;
	// 155px 横条上左侧图标占30px，右侧点数从114px开始。按距离和实际名称长度适配扩展牌。
	const rangeWidth = value ? Math.min(42, value.length * 11 + 2) : 0;
	range.style.width = `calc(100% * ${rangeWidth} / 155)`;
	const nameLeft = 30 + rangeWidth;
	const nameWidth = 114 - nameLeft;
	name.style.left = `calc(100% * ${nameLeft} / 167)`;
	name.style.width = `calc(100% * ${nameWidth} / 155)`;
	name.style.fontSize = `min(66cqh, ${nameWidth * 100 / 155 / Math.max(1, Array.from(displayName).length)}cqw)`;
	name.style.fontWeight = "bold";
	range.style.fontSize = `min(75cqh, ${rangeWidth * 100 / 124 / Math.max(1, value.length) * 1.55}cqw)`;
}

function rangeText(slot, distance, virtualCard, player) {
	if (virtualCard.name === "muniu") return String(virtualCard.storages?.length || 0);
	if (slot === 1) {
		if (typeof distance.attackRange === "function") return player ? String(player.getEquipRange([virtualCard])) : "";
		return String(1 - (distance.attackFrom || 0));
	}
	if (![3, 4, 6].includes(slot)) return "";
	return [distance.globalTo, distance.globalFrom].filter(value => Number.isFinite(value) && value !== 0)
		.map(value => value > 0 ? "+" + value : String(value)).join("/");
}

export function updateBabyEquipPresentation(card, virtualCard, slot, suit, number, displayName, player) {
	const label = card.node.name2;
	if (!label.dataset.babyEquip || !label.firstElementChild?.classList.contains("decade-equip-type-icon")) {
		label.replaceChildren();
		for (const [part, tag] of [["type-icon", "img"], ["range", "span"], ["name", "span"], ["number", "img"], ["suit", "img"]]) {
			const node = label.ownerDocument.createElement(tag);
			node.className = "decade-equip-" + part;
			if (tag === "img") node.draggable = false;
			label.appendChild(node);
		}
	}
	delete label.dataset.xinshaEquip;
	delete card.dataset.xinshaEquip;
	label.dataset.babyEquip = "1";
	label.dataset.decadeEquip = "1";
	if (card.dataset.babyEquip !== "1") card.dataset.babyEquip = "1";
	const base = (window.decadeUIPath || `${lib.assetURL || ""}extension/十周年UI/`) + "image/ui/equip/baby/";
	const [icon, range, name, point, flower] = label.children;
	function image(node, file, alt) {
		node.hidden = !file;
		if (file) {
			const url = base + file + ".png";
			if (node.getAttribute("src") !== url) node.src = url;
		} else node.removeAttribute("src");
		node.alt = alt;
	}
	image(icon, slotIcons[slot], slotNames[slot] || "装备");
	const distance = rangeText(slot, get.info(virtualCard, false)?.distance || {}, virtualCard, player);
	updateEquipText(range, name, distance, displayName);
	image(flower, suits[suit] && "Equip_" + suit, suits[suit] || "");
	const color = suit === "heart" || suit === "diamond" ? "red" : "black";
	image(point, /^(?:[2-9]|10|[AJQK])$/.test(number) && `Equip_${color}_${number}`, number);
}
