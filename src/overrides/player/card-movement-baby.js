import { game, get, ui, _status } from "noname";
import { playerThrowordered2 as throwToDiscard, playerGive as giveToExpansion } from "./card-movement.js";
import { giveAlongCurve, animateGainCards, layoutBabyHandCopies, setDrawCardStartPosition } from "./card-movement-online.js";
import { applyCardBorder } from "../../ui/cardStyles.js";
import { applyHandCardPosition } from "../../utils/hand-card-position.js";
import { getBabyGainOwners } from "../../ui/hand-gain-baby.js";

export {
	playerAddVirtualJudge, playerDirectgain, playerDirectgains, playerPhaseJudge, playerThrow,
} from "./card-movement.js";
export { playerDraw, setBasePlayerDraw } from "./card-movement-online.js";

const discardOwners = new WeakMap();
const flights = new WeakMap();
const EQUIP_COPY_SCALE = 1.5; // 副本起飞和展示的大小，1 为原版设计尺寸。
const EQUIP_COPY_DELAY_MS = 0; // 弃牌到位且装备确认后，再等多少毫秒显示副本。

export function playerGive(cards, target, log, record) {
	const event = _status.event;
	const expansion = event?.name === "addToExpansion" ? event : event?.getParent?.("addToExpansion", false, true);
	if (expansion?.player === target && event?.name !== "gain") return giveToExpansion.call(this, cards, target, log, record);
	const handArrival = event?.name === "gain" && event.player === target && event.cards?._duiHandDraws &&
		(event.animate === "give" || event.animate === "giveAuto");
	return giveAlongCurve.call(this, cards, target, log, record, !!handArrival, true);
}

export function playerGain2(cards, log) {
	if (get.itemtype(cards) === "card") cards = [cards];
	if (get.itemtype(cards) !== "cards") return;
	if (log === true) game.log(this, "获得了", cards);
	game.broadcast(function (player, cards) { player.$gain2(cards); }, this, cards);

	const dui = window.decadeUI;
	const gains = [], draws = [], transfers = new Set();
	const local = this === game.me && (cards.duiMod || cards._duiHandDraws);
	const event = _status.event?.name === "gain" && _status.event.player === this ? _status.event : null;
	const owners = getBabyGainOwners(event);
	for (const card of cards) {
		const shown = card.clone?.parentNode === ui.arena ? card.clone : null;
		(shown ? gains : draws).push(card);
	}
	if (gains.length) game.addVideo("gain2", this, get.cardsInfo(gains));
	if (draws.length) game.addVideo("drawCard", this, get.cardsInfo(draws));
	if (local) return;

	const deck = [], flights = [], bySource = new Map(), localHandTargets = new Map();
	for (const card of cards) {
		const shown = card.clone?.parentNode === ui.arena ? card.clone : null;
		const copy = card.copy("thrown", "gainingcard");
		copy.fixed = true;
		if (this !== game.me) applyCardBorder(copy, this);
		flights.push(copy);
		// 五谷先调用 $gain2，再将实体牌入手；到下一帧按同一张实体的新牌位落下。
		if (this === game.me) localHandTargets.set(copy, card);
		const source = owners.get(card) || event?.source;
		if (source && source !== this) {
			transfers.add(copy);
			if (!applyHandCardPosition(card, copy, source, dui.boundsCaches.arena)) {
				if (!bySource.has(source)) bySource.set(source, []);
				bySource.get(source).push(copy);
			}
		} else if (shown) {
			copy.style.transform = getComputedStyle(shown).transform;
			transfers.add(copy);
		} else deck.push(copy);
	}
	for (const [source, copies] of bySource) dui.layoutDrawCards(copies, source);
	setDrawCardStartPosition(deck);
	ui.arena.append(...flights);
	dui.queueNextFrameTick(() => animateGainCards(flights, () => {
		if (layoutBabyHandCopies(flights, this, localHandTargets)) return;
		this.checkBoundsCache?.(true);
		dui.layoutDrawCards(flights, this, false, { compact: true });
		return { followPlayer: this };
	}, undefined, undefined, undefined, card => transfers.has(card)));
}

export function playerThrowordered2(card, ...args) {
	const shown = throwToDiscard.call(this, card, ...args);
	if (shown !== card || !ui.thrown?.includes(card) || card.judge) return shown;
	const event = _status.event;
	const use = event?.name === "useCard" ? event : event?.blameEvent?.name === "useCard" ? event.blameEvent : event?.getParent?.("useCard", true);
	const usedEquip = use?.player === this && get.type(use.card, null, this) === "equip" &&
		(use.cards?.some(source => source.clone === card) || use.card.name === card.name && !use.cards?.length);
	if (!usedEquip && get.type(card, null, this) !== "equip") return shown;
	const original = card.moveDelete;
	card.moveDelete = function (destination, ...rest) {
		// 装备结算先通知弃牌副本，再插入实体。普通得牌仍走原来的 moveDelete。
		const equip = _status.event;
		if ((equip?.name === "equip" && equip.cards?.some(source => source.clone === card)) ||
			(usedEquip && destination === (use.targets?.[0] || use.player) && equip === use)) {
			discardOwners.set(card, destination);
			return;
		}
		discardOwners.delete(card);
		return original.call(this, destination, ...rest);
	};
	return shown;
}

export function showBabyEquippedCard(player, target, materials) {
	const equips = player.node.equips;
	if (flights.has(target)) return;
	const source = [target, ...materials].map(card => card.clone).find(node => node && discardOwners.get(node) === player && node.parentNode === ui.arena);
	if (!source) return;
	discardOwners.delete(source);
	// 标记补充按同一张弃牌展示节点和目的武将判断这次入栏是否已有飞牌。
	source.decadeEquipFlightTarget = player;
	target.classList.add("baby-equip-arriving");
	let copy, animation, timer;
	// 最高速度下用牌间隔短于飞牌。让当前 AI 用牌事件收尾时等自己的入栏，
	// 避免下一件抢先起飞；移出装备栏、取消动画也由同一 finish 释放。
	const use = _status.event?.getParent?.("useCard", true, true);
	let release;
	if (!game.online && !_status.video && use?.player === player && (player !== game.me || _status.auto)) {
		const arrival = new Promise(resolve => { release = resolve; });
		use.insertAfter(async () => { await arrival; }, {});
	}
	const finish = () => {
		if (flights.get(target) !== finish) return;
		clearTimeout(timer);
		observer.disconnect();
		animation?.cancel();
		copy?.remove();
		target.classList.remove("baby-equip-arriving");
		flights.delete(target);
		release?.();
	};
	const observer = new MutationObserver(() => {
		if (target.parentNode !== equips) finish();
	});
	observer.observe(equips, { childList: true });
	flights.set(target, finish);
	function startFlight() {
		if (!target.isConnected || !source.isConnected || target.parentNode !== equips) return finish();
		const arena = ui.arena, bounds = arena.getBoundingClientRect();
		const origin = source.getBoundingClientRect(), slot = target.getBoundingClientRect();
		const view = ui.window.getBoundingClientRect();
		if (!origin.width || !slot.width || !bounds.width || !bounds.height || !view.width || !view.height) return finish();
		const zoomX = bounds.width / arena.offsetWidth, zoomY = bounds.height / arena.offsetHeight;
		// 入栏实体已包含视为后的牌面。走 Card.copy 保留美化所需的牌数据，false 保留原弃牌副本引用。
		copy = target.copy(false);
		copy.removeAttribute("id");
		copy.querySelectorAll(".used-info").forEach(node => node.remove());
		copy.classList.remove("baby-equip-arriving", "thrown", "invalided", "removing", "start");
		copy.classList.add("baby-equip-flight");
		copy.setAttribute("aria-hidden", "true");
		for (const key of ["left", "top", "right", "bottom", "transform", "opacity", "visibility", "transition", "animation"]) copy.style.removeProperty(key);
		arena.appendChild(copy);
		// EffectCardUI 使用顶层舞台的 NORMAL_SIZE。弃牌堆的 CardScale 只影响来源位置。
		const width = 100, height = 141;
		copy.style.width = width + "px";
		copy.style.height = height + "px";
		const stageScale = Math.min(view.width / 1280, view.height / 720);
		const baseScale = stageScale / zoomX;
		const scale = baseScale * EQUIP_COPY_SCALE;
		// 原版从弃牌左上角出现；DOM 以中心缩放，先补偿两种坐标原点之差。
		const x = (origin.left - bounds.left) / zoomX + width * (scale - 1) / 2;
		const y = (origin.top - bounds.top) / zoomY + height * (scale - 1) / 2;
		const toX = (slot.left + slot.width / 2 - bounds.left) / zoomX - width / 2;
		const toY = (slot.top + slot.height / 2 - bounds.top) / zoomY - height / 2;
		const transform = (x, y, scale) => `translate(${x}px,${y}px) scale(${scale})`;
		const lift = transform(x, y - 30 * baseScale, 1.1 * scale);
		animation = copy.animate([
			{ transform: transform(x, y, scale), offset: 0 },
			{ transform: lift, offset: 1 / 3 },
			{ transform: lift, offset: 1 / 2 },
			{ transform: transform(toX, toY, .2 * baseScale), offset: 1 },
		], { duration: 600, easing: "linear", fill: "both" });
		animation.finished.then(finish, finish);
	}
	function onDiscardLayout() {
		if (flights.get(target) !== finish) return;
		if (!source.isConnected || target.parentNode !== equips) return finish();
		const motion = source.getAnimations().find(a => a.transitionProperty === "transform" && a.playState !== "finished");
		if (motion) {
			// 弃牌重排可能替换当前过渡，取消后重新读取正在播放的位移。
			motion.finished.then(onDiscardLayout, onDiscardLayout);
		} else if (EQUIP_COPY_DELAY_MS > 0) timer = setTimeout(startFlight, EQUIP_COPY_DELAY_MS);
		else startFlight();
	}
	// 快速结算时，弃牌的目标 transform 会在下一帧布局中才写入。
	if (window.decadeUI._discardFrameTickPending) window.decadeUI.queueNextFrameTick(onDiscardLayout);
	else onDiscardLayout();
}
