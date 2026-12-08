import { lib, _status } from "noname";

const normalTicks = 568;
const activeBars = new Set();
let lifecycleObserver;
let overHookInstalled = false;
let entrySequence = 0;

// DQi/JNs/vQi 及原骨骼的布局参数与来源见 verification/online-progress-source.json。
export function createOnlineProgress(options) {
	const isolated = options && typeof options === "object";
	const durationMs = isolated && Number.isFinite(options.durationMs) && options.durationMs > 0 ? options.durationMs : 0;
	const disableMoon = isolated && options.disableMoon === true;
	const parent = isolated && options.parent?.appendChild ? options.parent : document.body;
	if (!isolated) {
		document.getElementById("jindutiaopl")?._decadeProgressDispose?.();
		for (const key of ["timer", "timer2"]) { clearInterval(window[key]); delete window[key]; }
		document.getElementById("jindutiaopl")?.remove();
		delete window.jindutiaoTeshu;
	}
	const bar = document.createElement("div");
	bar.id = isolated && options.id ? options.id : "jindutiaopl";
	bar.dataset.yjcmProgress = "5";
	bar.dataset.onlineProgress = "normal";
	bar.style.cssText = `position:fixed;left:50%;bottom:${parseFloat(lib.config.extension_十周年UI_jindutiaoSet)}%;width:var(--dui-progress-width, calc(748 * var(--online-progress-unit)));height:calc(20 * var(--online-progress-unit));--online-progress-unit:0.666666667px;--online-progress-x:calc(var(--dui-progress-width, calc(748 * var(--online-progress-unit))) / 748);--online-progress-y:calc(20 * var(--online-progress-unit) / 15);transform:translateX(-50%);transition:none;pointer-events:none;overflow:visible;z-index:91;`;
	const normalWidthStyle = bar.style.width, normalHeightStyle = bar.style.height;
	const asset = name => `${lib.assetURL || ""}extension/十周年UI/image/ui/progress/online/${name}.png`;
	const element = (style, host = bar) => {
		const node = document.createElement("div");
		node.style.cssText = `position:absolute;margin:0;padding:0;border:0;box-sizing:border-box;pointer-events:none;transition:none;${style}`;
		host.appendChild(node); return node;
	};
	const image = (name, style, host = bar) => {
		const node = document.createElement("img");
		node.style.cssText = `position:absolute;margin:0;pointer-events:none;transition:none;${style}`;
		node.src = asset(name); host.appendChild(node); return node;
	};
	const background = image("sliderBar_bg_newgame", "left:0;top:0;width:100%;height:100%;");
	const fill = element("left:calc(1 * var(--online-progress-x));top:0;width:calc(746 * var(--online-progress-x));height:calc(14 * var(--online-progress-unit));overflow:hidden;");
	fill.data = normalTicks;
	image("sliderBar_bar_newgame", "left:0;top:0;width:calc(746 * var(--online-progress-x));height:100%;", fill);
	const head = image("sliderBar_bar_newgame_light", "top:calc(-5 * var(--online-progress-unit));width:calc(67 * var(--online-progress-x));height:calc(25 * var(--online-progress-unit));");
	const reserve = element("left:0;top:0;width:100%;height:calc(50 * var(--online-progress-y));display:none;");
	const reserveBackground = element("left:0;top:calc(-6 * var(--online-progress-y));width:100%;height:calc(28 * var(--online-progress-y));", reserve);
	const reserveFill = element("left:calc(42 * var(--online-progress-x));top:0;width:calc(691 * var(--online-progress-x));height:calc(11 * var(--online-progress-y));", reserve);
	// APNG 保留骨骼原点：(400,59)。play 围绕原点展开，横向锚到当前条中心；
	// 不能沿用旧容器的 x=145（145-400=-255），否则整段演出会向左偏229设计单位。
	const intro = image("yuguangbaohe_play", "display:none;left:calc(50% - 400 * var(--online-progress-x));top:calc(-50 * var(--online-progress-y));width:calc(799 * var(--online-progress-x));height:calc(114 * var(--online-progress-y));", reserve);
	const flame = image("yuguangbaohe_play3", "display:none;top:calc(-20 * var(--online-progress-y));width:calc(84 * var(--online-progress-x));height:calc(52 * var(--online-progress-y));", reserve);
	let scaleX = 2 / 3, scaleY = 8 / 9;
	let reserveRemaining = 1;
	const slices = [
		{ host: reserveBackground, source: new Image(), left: 42, right: 28, height: 28 },
		{ host: reserveFill, source: new Image(), left: 11, right: 11, height: 11 },
	];
	// 原图九宫格先在整数像素画布内拼成一张图，避免CSS切片各自抗锯齿产生竖缝。
	const paintReserve = () => {
		if (!["reserve", "stopped"].includes(bar.dataset.onlineProgress)) return;
		for (const slice of slices) {
			if (!slice.source.complete || !slice.source.naturalWidth) continue;
			const width = (slice.host === reserveFill ? 691 * reserveRemaining : 748) * scaleX;
			const ratio = window.devicePixelRatio || 1;
			const canvas = slice.canvas ||= document.createElement("canvas");
			if (!canvas.parentNode) {
				canvas.setAttribute("aria-hidden", "true");
				canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;transition:none;";
				slice.host.appendChild(canvas);
			}
			const pixelWidth = Math.max(1, Math.round(width * ratio));
			const pixelHeight = Math.max(1, Math.round(slice.height * scaleY * ratio));
			const capScale = Math.min(1, width / ((slice.left + slice.right) * scaleX));
			const left = Math.round(slice.left * scaleX * capScale * pixelWidth / width);
			const right = Math.round(slice.right * scaleX * capScale * pixelWidth / width);
			const paintKey = `${pixelWidth}:${pixelHeight}:${left}:${right}`;
			if (slice.paintKey === paintKey) continue;
			slice.paintKey = paintKey;
			canvas.width = pixelWidth;
			canvas.height = pixelHeight;
			const context = canvas.getContext("2d");
			const sourceX = [0, slice.left, slice.source.naturalWidth - slice.right, slice.source.naturalWidth];
			const destX = [0, left, canvas.width - right, canvas.width];
			for (let x = 0; x < 3; x++) {
				if (destX[x + 1] <= destX[x]) continue;
				context.drawImage(slice.source, sourceX[x], 0, sourceX[x + 1] - sourceX[x], slice.source.naturalHeight, destX[x], 0, destX[x + 1] - destX[x], canvas.height);
			}
		}
	};
	slices.forEach((slice, index) => {
		slice.source.onload = paintReserve;
		slice.source.src = asset(index ? "self_old_excountdown_bar" : "self_old_excountdown_bg");
	});
	// 解码静态首帧预热；入场时重新挂 src，确保每次从原版首帧播放。
	const introReady = intro.decode().catch(() => { });
	let timer = null, introTimer = null, entryFrame = null, disposed = false, ticks = 0;
	const stopTimer = () => {
		if (timer !== null) { clearInterval(timer); if (!isolated && window.timer === timer) delete window.timer; timer = null; }
	};
	const dispose = () => {
		if (disposed) return;
		disposed = true; stopTimer(); clearTimeout(introTimer); cancelAnimationFrame(entryFrame);
		geometryObserver.disconnect();
		for (const slice of slices) { slice.source.onload = null; if (slice.canvas) slice.canvas.width = slice.canvas.height = 0; }
		activeBars.delete(controller); delete bar._decadeProgressDispose; bar.remove();
		if (!activeBars.size) { lifecycleObserver?.disconnect(); lifecycleObserver = null; }
	};
	const valid = () => !disposed && bar.isConnected && lib.config.extension_十周年UI_newDecadeStyle === "onlineUI" && String(lib.config.extension_十周年UI_jindutiaoYangshi) === "5" && !_status.over;
	const startTimer = (callback, interval = Math.max(1, parseFloat(lib.config.extension_十周年UI_jindutiaoST) || 35)) => {
		timer = setInterval(() => { if (!valid()) return dispose(); callback(); }, interval);
		if (!isolated) window.timer = timer;
	};
	const setReserveWidth = remaining => {
		reserveRemaining = remaining;
		const width = 691 * remaining;
		reserveFill.style.width = `calc(${width} * var(--online-progress-x))`;
		flame.style.left = `calc(${42 + width - 19} * var(--online-progress-x))`;
		reserveFill.data = remaining;
		paintReserve();
	};
	const startReserve = () => {
		if (!valid()) return dispose();
		intro.style.display = "none";
		reserveBackground.style.display = reserveFill.style.display = flame.style.display = "";
		bar.dataset.onlineProgress = "reserve";
		setReserveWidth(1);
		startTimer(() => {
			// 与一将本地逻辑一致：五倍慢速，精确保留5%，不提交选择或改变规则倒计时。
			const remaining = Math.max(0.05, 1 - ++ticks / (normalTicks * 5));
			setReserveWidth(remaining);
			if (remaining <= 0.05) { bar.dataset.onlineProgress = "stopped"; stopTimer(); }
		});
	};
	const enterReserve = () => {
		if (disableMoon) return dispose();
		stopTimer();
		bar.dataset.yjcmMoonProgress = "true";
		bar.dataset.onlineProgress = "entry";
		background.style.display = fill.style.display = head.style.display = "none";
		reserve.style.display = "";
		reserveBackground.style.display = reserveFill.style.display = "none";
		introReady.then(async () => {
			if (!valid()) return dispose();
			// Chromium 会共享同 URL 的 APNG 播放进度；每次入场使用独立资源身份。
			intro.src = `${asset("yuguangbaohe_play")}?entry=${++entrySequence}`;
			await intro.decode().catch(() => { });
			if (!valid()) return dispose();
			entryFrame = requestAnimationFrame(() => {
				if (!valid()) return dispose();
				intro.style.display = "";
				introTimer = setTimeout(startReserve, 500);
			});
		});
	};
	const controller = { bar, dispose, valid, get timer() { return timer; }, get timer2() { return null; } };
	bar._decadeProgressDispose = dispose;
	parent.appendChild(bar); activeBars.add(controller);
	// 只在普通条尺寸改变时测量；倒计时每一帧只更新填充和绘图，不反复读布局。
	const updateGeometry = () => {
		const style = getComputedStyle(bar);
		scaleX = (parseFloat(style.width) || 748 * 2 / 3) / 748;
		scaleY = (parseFloat(style.height) || 20 * 2 / 3) / 15;
		const x = bar.style.width === normalWidthStyle ? "calc(var(--dui-progress-width, calc(748 * var(--online-progress-unit))) / 748)" : `${scaleX}px`;
		const y = bar.style.height === normalHeightStyle ? "calc(20 * var(--online-progress-unit) / 15)" : `${scaleY}px`;
		if (bar.style.getPropertyValue("--online-progress-x") !== x) bar.style.setProperty("--online-progress-x", x);
		if (bar.style.getPropertyValue("--online-progress-y") !== y) bar.style.setProperty("--online-progress-y", y);
		paintReserve();
	};
	const geometryObserver = new ResizeObserver(updateGeometry);
	geometryObserver.observe(bar);
	updateGeometry();
	if (!lifecycleObserver) {
		lifecycleObserver = new MutationObserver(checkLifecycle);
		// 换风格不等下一次倒计时（储备条停在5%后也必须清理）。
		lifecycleObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-style"] });
	}
	if (!overHookInstalled && lib.onover) { lib.onover.push(() => { for (const entry of activeBars) entry.dispose(); }); overHookInstalled = true; }
	head.style.left = `calc(${1 + 746 + 5 - 67} * var(--online-progress-x))`;
	const started = performance.now();
	startTimer(() => {
		const remaining = durationMs ? Math.max(0, 1 - (performance.now() - started) / durationMs) : Math.max(0, --fill.data / normalTicks);
		if (durationMs) fill.data = normalTicks * remaining;
		fill.style.width = `calc(${746 * remaining} * var(--online-progress-x))`;
		head.style.left = `calc(${1 + 746 * remaining + 5 - 67} * var(--online-progress-x))`;
		if (remaining === 0) enterReserve();
	}, durationMs ? 16 : undefined);
	return isolated ? controller : undefined;
}

function checkLifecycle() {
	for (const controller of activeBars) if (!controller.valid()) controller.dispose();
}
