import { lib, ui } from "noname";

const layouts = new WeakMap();
const properties = ["--self-judge-x", "--self-judge-bottom", "--self-judge-scale-x", "--self-judge-scale-y"];
const geometryTransition = /^(transform|translate|scale|left|right|top|bottom|width|height|zoom)$/;

export function clearSelfJudgeLayout(player) {
	const state = layouts.get(player);
	if (!state) return;
	state.resize.disconnect();
	state.mutations.disconnect();
	cancelAnimationFrame(state.frame);
	for (const node of state.nodes) node.removeEventListener("transitionrun", state.onTransition);
	layouts.delete(player);
	const judges = player?.node?.judges;
	if (!judges) return;
	delete judges.dataset.xinshaJudgeLayout;
	delete judges.dataset.babyJudgeLayout;
	for (const property of properties) judges.style.removeProperty(property);
}

// 保留判定节点归属，将画面上的目标锚点换入武将的局部坐标。
export function syncSelfJudgeLayout(player) {
	const judges = player?.node?.judges;
	if (!judges) return;
	const skin = lib.config.extension_十周年UI_newDecadeStyle;
	const baby = skin === "babysha";
	if ((!baby && skin !== "othersOff") || player.dataset.position !== "0" || !player.isConnected || !judges.children.length || (baby && !ui.me)) {
		clearSelfJudgeLayout(player);
		return;
	}
	let state = layouts.get(player);
	if (state && state.skin !== skin) {
		clearSelfJudgeLayout(player);
		state = null;
	}
	if (!state) {
		const schedule = () => {
			if (state.frame) return;
			state.frame = requestAnimationFrame(() => { state.frame = 0; syncSelfJudgeLayout(player); });
		};
		const nodes = [ui.window, ui.arena, player];
		if (baby) nodes.push(ui.me);
		state = { skin, frame: 0, schedule, nodes, resize: new ResizeObserver(schedule), mutations: new MutationObserver(schedule) };
		state.onTransition = event => {
			if (event.target === event.currentTarget && geometryTransition.test(event.propertyName)) schedule();
		};
		for (const node of state.nodes) {
			state.resize.observe(node);
			state.mutations.observe(node, { attributes: true, attributeFilter: ["style", "class", "data-position", "data-right-layout", "data-alone-equip", "data-layout"] });
			node.addEventListener("transitionrun", state.onTransition);
		}
		state.mutations.observe(judges, { childList: true });
		layouts.set(player, state);
	}
	const view = ui.window.getBoundingClientRect(), seat = player.getBoundingClientRect();
	if (!view.width || !view.height || !seat.width || !seat.height) return;
	const zoomX = view.width / ui.window.clientWidth, zoomY = view.height / ui.window.clientHeight;
	const scaleX = seat.width / player.offsetWidth, scaleY = seat.height / player.offsetHeight;
	let left, edge, unitX, unitY;
	if (baby) {
		const hand = player.node.handcards1.getBoundingClientRect();
		unitX = unitY = Math.min(view.width / 1280, view.height / 720);
		// 欢乐横屏：首枚从手牌起点右移 151-145，图标底边距常态手牌上沿 4.81。
		left = hand.left + 20 * zoomX + 6 * unitX;
		edge = hand.top - (343 * .67 - 23 - 40 - (182 + 10 - 30)) * unitY;
		judges.dataset.babyJudgeLayout = "true";
	} else {
		const style = getComputedStyle(ui.window);
		const unit = parseFloat(style.getPropertyValue("--yjcm-unit")) || Math.min(ui.window.clientWidth / 1334, ui.window.clientHeight / 750);
		const sceneX = parseFloat(style.getPropertyValue("--yjcm-scene-x")) || 0;
		const sceneY = parseFloat(style.getPropertyValue("--yjcm-scene-y")) || 0;
		unitX = unit * zoomX;
		unitY = unit * zoomY;
		left = view.left + (sceneX + 108 * unit) * zoomX;
		edge = view.bottom - (sceneY + 194 * unit) * zoomY;
		judges.dataset.xinshaJudgeLayout = "true";
	}
	// 欢乐的 65px 动画框比原版 40px 槽大 25px，在座位局部坐标中向左、下补齐。
	const x = (left - seat.left) / scaleX - player.clientLeft - (baby ? 12 : 0);
	const bottom = (seat.bottom - edge) / scaleY - (player.offsetHeight - player.clientHeight - player.clientTop) - (baby ? 13 : 0);
	const values = [`${x}px`, `${bottom}px`, String(unitX / scaleX), String(unitY / scaleY)];
	properties.forEach((property, index) => {
		if (judges.style.getPropertyValue(property) !== values[index]) judges.style.setProperty(property, values[index]);
	});
	// 本体角色入场/换位有位置过渡，仅在这段过渡内跟随；静止时不轮询。
	if (state.nodes.some(node => node.getAnimations().some(animation => animation.playState === "running" && geometryTransition.test(animation.transitionProperty)))) state.schedule();
}
