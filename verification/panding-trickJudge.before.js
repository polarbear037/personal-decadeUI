const STATUS_CLASS = "lei-ol-trick-judge-status";
const TRACKER_KEY = "_leiOlTrickJudgeTracker";
const SCOPE_KEY = "_leiOlTrickJudgeScope";
const PHASE_CARD_KEY = "_leiOlJudgePhaseCard";
const activeOrderingNodes = new Map();

function installOrderingCleanupGuard(deps) {
	const runtime = deps.decadeUI || (typeof window !== 'undefined' ? window.decadeUI : null);
	// 十周年 ui.clear 统一转入 clearout。只延后活动出牌副本的移除，
	// 不设置 fixed（会退出处理区布局），也不替换可被广播序列化的 ui.clear。
	if (typeof runtime?.layout?.clearout === 'function' && !runtime.layout.clearout._leiOlTrickGuard) {
		const original = runtime.layout.clearout;
		const clearout = function (node, ...args) {
			const tracker = activeOrderingNodes.get(node);
			if (tracker && !tracker.closed) { tracker.pendingClear = true; return; }
			return original.call(this, node, ...args);
		};
		clearout._leiOlTrickGuard = true;
		runtime.layout.clearout = clearout;
	}
}

function releaseOrderingNode(tracker, deps) {
	const node = tracker.node;
	if (activeOrderingNodes.get(node) !== tracker) return;
	activeOrderingNodes.delete(node);
	if (!tracker.pendingClear || !node || node.isConnected === false) return;
	const runtime = deps.decadeUI || (typeof window !== 'undefined' ? window.decadeUI : null);
	runtime?.layout?.clearout?.(node);
}

function phaseCardToken(card) {
	return card?.cardid ?? card?.cardId ?? card?.id ?? card ?? null;
}

function preparePhaseJudge(event) {
	if (!event) return null;
	const token = phaseCardToken(event.card);
	if (token != null && event[PHASE_CARD_KEY] !== token) {
		event[PHASE_CARD_KEY] = token;
		event._leiOlJudgeJudgeStarted = false;
	}
	return token;
}

export function isWuxieCard(card) {
	return ["wuxie", "wuxie_keji"].includes(card?.viewAs || card?.name);
}

export function isTrickCard(card, deps) {
	if (!card || isWuxieCard(card)) return false;
	const type = deps.get?.type2?.(card) || deps.get?.type?.(card) || card.type;
	return type === "trick" || type === "delay";
}

function isDelayCard(card, deps) {
	if (!card) return false;
	const name = card.viewAs || card.name;
	const type = deps.get?.type?.(card) || deps.lib?.card?.[name]?.type || card.type;
	return type === "delay";
}

function parentOf(event) {
	return event?.parent || event?.getParent?.();
}

function findUseEvent(event) {
	const seen = new Set();
	for (let current = event; current && !seen.has(current); current = parentOf(current)) {
		seen.add(current);
		if (current.name === "useCard") return current;
	}
	return null;
}

export function removeTrickJudgeStatus(node) {
	node?.querySelector?.(`.${STATUS_CLASS}`)?.remove();
}

function showStatus(tracker, deps) {
	if (!tracker.node || tracker.node.isConnected === false || tracker.closed || tracker.scope?.settled) return;
	let status = tracker.node.querySelector(`.${STATUS_CLASS}`);
	if (!status) {
		status = tracker.node.ownerDocument.createElement("img");
		status.className = STATUS_CLASS;
		status.alt = "";
		status.draggable = false;
		status.setAttribute("aria-hidden", "true");
		tracker.node.appendChild(status);
	}
	status.dataset.status = String(tracker.status);
	status.src = `${deps.lib.assetURL || ""}extension/雷的ol/image/cards/judge_status_${tracker.status}.png`;
}

function ensureTracker(use, deps) {
	if (!use || !isTrickCard(use.card, deps)) return null;
	if (use[TRACKER_KEY]) return use[TRACKER_KEY];
	const delay = isDelayCard(use.card, deps);
	const tracker = use[TRACKER_KEY] = {
		use,
		node: null,
		scope: null,
		delay,
		status: delay ? 0 : 1,
		closed: false,
	};
	// 出牌中途被技能终止时也清理；正常 useCardAfter 已处理则此处不再播放。
	use.insertAfter?.(async () => cleanupUse(use, deps), {});
	return tracker;
}

function attachClone(tracker, node, deps) {
	if (!tracker || tracker.closed || !node?.appendChild) return;
	installOrderingCleanupGuard(deps);
	if (tracker.node && tracker.node !== node) {
		removeTrickJudgeStatus(tracker.node);
		releaseOrderingNode(tracker, deps);
	}
	tracker.node = node;
	if (!tracker.delay) activeOrderingNodes.set(node, tracker);
	showStatus(tracker, deps);
}

function hideSourceVisual(node, deps) {
	if (!node) return;
	if (typeof deps?.hideJudgeSourceNode === "function") deps.hideJudgeSourceNode(node, deps);
	else {
		node._ap?.stopSpineAll?.();
		if (node.style && node._leiOlJudgeSourceVisibilitySaved === undefined) {
			node._leiOlJudgeSourceVisibilitySaved = node.style.visibility;
			node.style.visibility = "hidden";
		}
	}
}

function attachExistingClone(tracker, deps) {
	if (!tracker || tracker.node) return;
	// 只认本次出牌的实体引用，不按牌名搜索其他处理区牌或手牌。
	const source = [tracker.use.card, ...(tracker.use.cards || [])].find(card => card?.clone?.appendChild);
	if (source) attachClone(tracker, source.clone, deps);
}

function playResult(tracker, success, deps) {
	removeTrickJudgeStatus(tracker.node);
	if (tracker.node?.isConnected === false) return;
	// scope.settled 对每个目标去重；后续目标必须重新播放自己的结果。
	const runtime = deps.decadeUI || (typeof window !== "undefined" ? window.decadeUI : null);
	runtime?.playTrickJudgeResult?.(tracker.node, success);
}

function settleScope(scope, success, deps) {
	if (!scope || scope.settled) return;
	scope.settled = true;
	if (scope.tracker.scope === scope) playResult(scope.tracker, success, deps);
}

function beginScope(target, deps) {
	if (isWuxieCard(target.card) || target[SCOPE_KEY]) return;
	const use = findUseEvent(parentOf(target));
	if (!use || use.card !== target.card) return;
	const tracker = ensureTracker(use, deps);
	if (!tracker || tracker.closed) return;
	attachExistingClone(tracker, deps);
	const scope = { event: target, tracker, settled: false };
	target[SCOPE_KEY] = tracker.scope = scope;
	tracker.status = tracker.delay ? 0 : 1;
	showStatus(tracker, deps);
	// neutralize 会 untrigger 并跳过内容及 End/After 触发，after 队列仍会执行。
	target.insertAfter(async () => {
		settleScope(scope, !target._neutralized && !target._cancelled, deps);
	}, {});
}

function findResponseScope(use) {
	const seen = new Set();
	for (let current = parentOf(use); current && !seen.has(current); current = parentOf(current)) {
		seen.add(current);
		const scope = current[SCOPE_KEY] || current._trigger?.[SCOPE_KEY];
		if (scope) return scope;
	}
	return null;
}

function countResponse(use, deps) {
	if (!isWuxieCard(use?.card) || use._leiOlTrickJudgeResponseHandled) return;
	use._leiOlTrickJudgeResponseHandled = true;
	const scope = findResponseScope(use);
	if (!scope || scope.settled) return;
	if (scope.tracker.delay && scope.tracker.status === 0) scope.tracker.status = 2;
	else scope.tracker.status = scope.tracker.status === 1 ? 2 : 1;
	showStatus(scope.tracker, deps);
}

function cleanupUse(use, deps) {
	const tracker = use?.[TRACKER_KEY];
	if (!tracker || tracker.closed) return;
	if (tracker.scope) settleScope(tracker.scope, !tracker.scope.event._neutralized && !tracker.scope.event._cancelled, deps);
	else playResult(tracker, !use._cancelled, deps);
	tracker.closed = true;
	removeTrickJudgeStatus(tracker.node);
	releaseOrderingNode(tracker, deps);
	delete use[TRACKER_KEY];
}

export function installTrickJudge(deps = {}) {
	const { lib, game } = deps;
	if (!lib || !game) return false;
	if (lib._leiOlTrickJudgeInstalled) return true;
	// 某些旧版本缺少全局技能接口，保留原有判定功能。
	if (typeof game.addGlobalSkill !== "function" || !game.globalEventHandlers?.pushHandler) return true;
	lib._leiOlTrickJudgeOnCardThrown = (node, event) => {
		const direct = event?.name === "phaseJudge" || event?.name === "executeDelayCardEffect";
		const use = direct ? event : (event?.blameEvent || event);
		if (use?.name === "useCard") attachClone(ensureTracker(use, deps), node, deps);
		else if (use?.name === "phaseJudge") {
			preparePhaseJudge(use);
			deps.startJudgeSourcePreview?.(use, deps);
			hideSourceVisual(node, deps);
		} else if (use?.name === "executeDelayCardEffect") {
			hideSourceVisual(node, deps);
		}
	};
	game.globalEventHandlers.pushHandler("useCard", (use, option) => {
		if (option?.state === "begin") ensureTracker(use, deps);
		else if (option?.state === "end") {
			attachExistingClone(use[TRACKER_KEY], deps);
			countResponse(use, deps);
		}
	});
	game.globalEventHandlers.pushHandler("phaseJudge", (event, option) => {
		const cardToken = preparePhaseJudge(event);
		deps.captureJudgeSourceSnapshot?.(event, event?.player, deps);
		if (option?.state === "end") {
			const previewToken = event._leiOlJudgeSourcePreviewToken;
			setTimeout(() => {
				if (event[PHASE_CARD_KEY] !== cardToken) return;
				if (event._leiOlJudgeSourcePreviewToken !== previewToken) return;
				if (!event._leiOlJudgeJudgeStarted) deps.cleanupJudgeSourcePreview?.(event, event?.player, cardToken, previewToken);
			}, 0);
		}
	});
	game.globalEventHandlers.pushHandler("judge", (event, option) => {
		if (option?.state !== "begin") return;
		for (let current = event; current; current = parentOf(current)) {
			if (current.name === "phaseJudge") {
				preparePhaseJudge(current);
				current._leiOlJudgeJudgeStarted = true;
				break;
			}
		}
	});
	lib.skill ||= {};
	lib.skill._leiOlTrickJudgeBegin = {
		trigger: { global: ["useCardToBefore", "useCard0"] },
		firstDo: true, priority: 100, forced: true, silent: true, popup: false, charlotte: true,
		filter: event => Boolean(event.card),
		async content(event, trigger) {
			if (event.triggername === "useCard0") {
				attachExistingClone(trigger[TRACKER_KEY], deps);
				countResponse(trigger, deps);
			} else beginScope(trigger, deps);
		},
	};
	lib.skill._leiOlTrickJudgeResult = {
		trigger: { global: ["useCardToBegin", "useCardAfter", "useCardCancelled"] },
		lastDo: true, priority: -100, forced: true, silent: true, popup: false, charlotte: true,
		filter: event => Boolean(event[SCOPE_KEY] || event[TRACKER_KEY]),
		async content(event, trigger) {
			if (event.triggername === "useCardToBegin") {
				settleScope(trigger[SCOPE_KEY], !trigger._neutralized && !trigger._cancelled, deps);
			} else cleanupUse(trigger, deps);
		},
	};
	game.addGlobalSkill("_leiOlTrickJudgeBegin");
	game.addGlobalSkill("_leiOlTrickJudgeResult");
	lib._leiOlTrickJudgeInstalled = true;
	return true;
}
