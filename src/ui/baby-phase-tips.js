import { game, lib, ui, _status } from "noname";

// SeatRoundState.START / JUDGE / DESKTOP_DEAL / DEAL / DISCARD / OVER。
const stages = {
	hhks: [1, "回合开始"],
	zbjd: [1, "回合开始"],
	pdjd: [2, "判定阶段"],
	mpjd: [3, "摸牌阶段"],
	cpjd: [4, "出牌阶段"],
	qpjd: [5, "弃牌阶段"],
	jsjd: [6, "回合结束"],
	hhjs: [6, "回合结束"],
};

export function showBabyPhaseTip(phase, time) {
	const stage = stages[phase];
	if (!ui.window) return false;
	if (!stage) {
		// 等待响应和对方思考沿用原欢乐提示，官方阶段图集没有对应帧。
		if (phase !== "ddxy" && phase !== "dfsk") return false;
		return game.as_showImage(`extension/十周年UI/ui/assets/lbtn/tips/${phase}.jpg`, [7, 61.5, 8, 4.4], time);
	}
	const [frame, label] = stage;
	game.as_removeImage();
	const tip = ui.create.div(".decade-baby-phase-tip", ui.window);
	tip.dataset.phase = phase;
	const height = parseFloat(lib.config.extension_十周年UI_jindutiaoSet);
	if (Number.isFinite(height)) document.documentElement.style.setProperty("--dui-baby-progress-bottom", `${height}%`);
	const img = document.createElement("img");
	img.src = `${lib.assetURL}extension/十周年UI/image/ui/baby/SeatRoundState_${frame}.png`;
	img.alt = label;
	tip.appendChild(img);
	let expiry;
	tip._decadePhaseTipRemove = () => {
		clearTimeout(expiry);
		if (_status.as_showImage === tip) delete _status.as_showImage;
		tip.remove();
	};
	_status.as_showImage = tip;
	if (_status.as_showText) tip.hide();
	if (typeof time === "number") expiry = setTimeout(tip._decadePhaseTipRemove, Math.max(0, time) * 1000);
	return true;
}
