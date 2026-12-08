import { get, lib, ui } from "noname";

// mQi.showCrowdedTxt 使用排版后的间距。入手动画途中的屏幕坐标会短暂重合。
export function updateOnlineCardNames(zone, cards, enabled) {
	const bounds = window.decadeUI?.boundsCaches?.hand;
	const ordinary = cards.filter(card => !card.classList.contains("glows") && !card.classList.contains("lei-ol-muniu-card"));
	let crowded = false;
	let expanded = -1;
	if (enabled && ordinary.length > 1 && bounds) {
		bounds.check();
		const cardWidth = bounds.cardWidth * bounds.cardScale;
		const reserve = parseFloat(zone.style.getPropertyValue("--lei-ol-muniu-width")) || 0;
		const width = zone === ui.handcards1 ? bounds.width : zone.parentElement?.clientWidth;
		const available = width - (reserve ? reserve + 15 * bounds.cardHeight * bounds.cardScale / 174 : 0);
		const step = (available - cardWidth) / (ordinary.length - 1);
		const minimum = lib.config.fold_card ? bounds.cardScale * (parseFloat(lib.config.extension_十周年UI_handFoldMin) || 9) : 0;
		crowded = available > 0 && cardWidth > 0 && Math.max(step, minimum) <= .4 * cardWidth;
		if (crowded && step >= minimum) expanded = ui.getSpreadOffset?.(ordinary, { cardWidth, currentMargin: step })?.spreadIndex ?? -1;
	}
	const focus = ui._handcardHover || ui.selected?.cards?.at(-1);
	const virtual = ordinary.some(card => card.dataset.tempCard === "true");
	const tagged = new Set();
	if (crowded) for (const [index, card] of ordinary.entries()) {
		if (index === ordinary.length - 1 || index === expanded || card === focus || (virtual && card.dataset.tempCard !== "true")) continue;
		const name = get.name(card) || card.name;
		if (!name) continue;
		const nature = name === "sha" && get.nature(card);
		const text = (nature ? get.translation(nature) : "") + get.translation(name);
		let label = card.querySelector(":scope > .dui-online-card-name");
		if (!label) {
			label = document.createElement("span");
			label.className = "dui-online-card-name";
			label.hidden = true;
			label.setAttribute("aria-hidden", "true");
			card.append(label);
		}
		if (label.textContent !== text) label.textContent = text;
		tagged.add(label);
	}
	for (const label of zone.querySelectorAll(":scope > .card > .dui-online-card-name")) {
		if (!tagged.has(label)) label.remove();
	}
	return crowded;
}
