import { game, lib, _status } from "noname";

const pendingBatches = new Set();
let monitorFrame = 0;

function monitorBatches() {
	monitorFrame = 0;
	for (const batch of pendingBatches) {
		if (_status.over || document.hidden || lib.config.extension_十周年UI_newDecadeStyle !== "othersOff" ||
			batch.player.isConnected === false || !batch.cards.some(card => card.isConnected)) batch.cancel();
	}
	if (pendingBatches.size) monitorFrame = requestAnimationFrame(monitorBatches);
}

// 在排入下一绘制帧时就返回完成通知；gain 的等待不能先于真正起播到期。
export function queueXinshaCardsToSeat(cards, player, decadeUI, fromSelf = false) {
	if (player === game.me || lib.config.extension_十周年UI_newDecadeStyle !== "othersOff") {
		decadeUI.queueNextFrameTick(() => moveXinshaCardsToSeat(cards, player, decadeUI, fromSelf));
		return;
	}
	let resolve;
	const completion = new Promise(done => { resolve = done; });
	const batch = { cards, player, done: false, motion: null };
	const finish = () => {
		if (batch.done) return;
		batch.done = true;
		pendingBatches.delete(batch);
		clearTimeout(batch.timeout);
		document.removeEventListener("visibilitychange", onVisibility);
		if (!pendingBatches.size && monitorFrame) { cancelAnimationFrame(monitorFrame); monitorFrame = 0; }
		resolve();
	};
	batch.cancel = () => {
		if (batch.done) return;
		batch.motion?.cancel();
		for (const card of cards) if (card.isConnected) card.remove();
		finish();
	};
	const onVisibility = () => { if (document.hidden) batch.cancel(); };
	document.addEventListener("visibilitychange", onVisibility);
	// 动画被第三方暂停或绘制队列失效时仍须释放本次得牌等待。
	batch.timeout = setTimeout(batch.cancel, 10000);
	pendingBatches.add(batch);
	if (!monitorFrame) monitorFrame = requestAnimationFrame(monitorBatches);
	decadeUI.queueNextFrameTick(() => {
		if (batch.done) return;
		const failed = error => { console.error("[十周年UI] 得牌飞行动画失败", error); batch.cancel(); };
		try {
			batch.motion = moveXinshaCardsToSeat(cards, player, decadeUI, fromSelf);
			Promise.resolve(batch.motion).then(finish, failed);
		} catch (error) { failed(error); }
	});
	return completion;
}

// MoveCardController.defaultAction：本人移出18/30秒，其他来源13/30秒，均为EaseSineIn。
// 仅承载飞向其他座位的副本；本人入手、处理区和装备仍走各自路径。
export function moveXinshaCardsToSeat(cards, player, decadeUI, fromSelf = false) {
	if (player === game.me || lib.config.extension_十周年UI_newDecadeStyle !== "othersOff") {
		decadeUI.layoutDrawCards(cards, player);
		decadeUI.delayRemoveCards(cards, 460, 220);
		return;
	}
	const duration = fromSelf ? 600 : 1300 / 3;
	const starts = cards.map(card => ({
		card,
		from: new DOMMatrix(getComputedStyle(card).transform),
		transition: card.style.getPropertyValue("transition-property"),
		priority: card.style.getPropertyPriority("transition-property"),
	}));
	for (const { card } of starts) card.style.setProperty("transition-property", "opacity, left, top", "important");
	decadeUI.layoutDrawCards(cards, player);
	if (cards.length) getComputedStyle(cards[0]).transform;
	const animations = starts.map(({ card, from, transition, priority }) => {
		const to = new DOMMatrix(card.style.transform);
		if (transition) card.style.setProperty("transition-property", transition, priority);
		else card.style.removeProperty("transition-property");
		const frames = Array.from({ length: 121 }, (_, index) => {
			const t = index / 120, move = 1 - Math.cos(t * Math.PI / 2);
			return { offset: t, transform: `translate(${from.e + (to.e - from.e) * move}px,${from.f + (to.f - from.f) * move}px) scale(${from.a + (to.a - from.a) * t},${from.d + (to.d - from.d) * t})` };
		});
		const animation = card.animate(frames, { duration, easing: "linear", fill: "both" });
		animation.id = "xinsha-seat-card-motion";
		animation.pause(); animation.currentTime = 0;
		let complete;
		const completion = new Promise(resolve => { complete = resolve; });
		// 由真实动画完成启动淡出；墙钟定时器可能早于WAAPI最后一帧，不能并行倒计时删牌。
		animation.onfinish = () => {
			animation.onfinish = animation.oncancel = null;
			animation.cancel();
			try { if (card.isConnected) decadeUI.delayRemoveCards([card], 100, 220); }
			finally { complete(); }
		};
		animation.oncancel = () => { if (card.isConnected) card.remove(); complete(); };
		return { card, animation, complete, completion };
	});
	// 保留首个可见帧，不让同步结算先消耗飞行时间；一批副本共用一个起播时钟。
	requestAnimationFrame(() => {
		const now = performance.now();
		for (const { card, animation, complete } of animations) {
			if (!card.isConnected || lib.config.extension_十周年UI_newDecadeStyle !== "othersOff") {
				animation.onfinish = animation.oncancel = null; animation.cancel(); complete();
				if (card.isConnected) card.remove();
				continue;
			}
			animation.play(); animation.startTime = now;
		}
	});
	const completion = Promise.all(animations.map(state => state.completion));
	completion.cancel = () => {
		for (const { card, animation, complete } of animations) {
			animation.onfinish = animation.oncancel = null;
			animation.cancel();
			if (card.isConnected) card.remove();
			complete();
		}
	};
	return completion;
}
