import { game, lib, ui, _status } from "noname";
import { babyFlightFrames, getOfficialBezierControlPoint } from "../overrides/player/card-movement-online.js";

const arrivals = new WeakMap();

export function getBabyGainOwners(event) {
	const owners = new Map();
	const players = _status.connectMode ? lib.playerOL : game.playerMap;
	for (const [id, [cards]] of Object.entries(event?.losing_map || {})) {
		const owner = players?.[id];
		if (owner) for (const card of cards) owners.set(card, owner);
	}
	return owners;
}

export function prepareBabyHandDraws(cards, event, layoutHandDraws, options) {
	const owners = getBabyGainOwners(event);
	const groups = new Map();
	for (const card of cards) {
		const source = owners.get(card) || cards.duiMod;
		if (!groups.has(source)) groups.set(source, []);
		groups.get(source).push(card);
	}
	for (const [source, group] of groups) {
		group.duiMod = source;
		layoutHandDraws(group, options ?? { fromArenaCenter: true });
		for (const card of group) {
			const fromSeat = source && source !== game.me;
			const fromTable = card.clone && !card.clone.fixed && card.clone.parentNode === ui.arena;
			arrivals.set(card, { origin: card.style.transform, transfer: !!(fromSeat || fromTable) });
		}
	}
}

export function commitBabyHandOrigins(cards) {
	// 同步结算可能在同一帧插牌并排手牌。整批起点只需提交一次样式计算。
	const first = cards.find(card => arrivals.has(card));
	if (first) getComputedStyle(first).transform;
}

// 改写本次入手的原生过渡。后续选牌、整理、离手时由浏览器照常中断它。
export function curveBabyHandArrival(card) {
	const arrival = arrivals.get(card);
	if (!arrival) return;
	arrivals.delete(card);
	const transition = card.getAnimations().find(animation => animation.transitionProperty === "transform");
	if (!transition) return;
	const effect = transition.effect;
	// Chromium 的 CSS 过渡关键帧可能已包含页面缩放。曲线两端都取布局写下的 CSS 坐标。
	const from = new DOMMatrix(arrival.origin);
	const to = new DOMMatrix(card.style.transform);
	const start = { x: from.e, y: from.f, scale: from.a, scaleY: from.d };
	const end = { x: to.e, y: to.f, scale: to.a, scaleY: to.d };
	const control = getOfficialBezierControlPoint(start, end, arrival.transfer);
	if (!arrival.transfer) control.y = (start.y + end.y) / 2;
	effect.setKeyframes(babyFlightFrames(start, end, control));
	effect.updateTiming({ duration: 450, easing: "linear" });
}
