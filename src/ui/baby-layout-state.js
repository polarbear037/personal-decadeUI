// 牌桌级状态由直属窗口维护，避免 :has() 将卡牌/技能按钮的局部变更传播到全桌。
let dispose;

export function observeBabyLayoutState(arena) {
	dispose?.();
	const body = document.body, viewport = arena.parentElement;
	const hosts = new Map();
	let progress, progressObserver;
	const set = (node, name, value) => {
		if (value) {
			if (node.getAttribute(name) !== value) node.setAttribute(name, value);
		} else if (node.hasAttribute(name)) node.removeAttribute(name);
	};
	function sync() {
		const baby = arena.dataset.loadingStyle === "dialog_欢杀";
		let frame = false, message = "";
		for (const host of hosts.keys()) {
			const localProgress = Array.from(host.children).some(node => node.classList.contains("hl-nian-window-progress"));
			set(host, "data-baby-window-progress", localProgress ? "true" : "");
			if (!baby || host.matches(".hidden,.removing,.dialog-baby-collapsed")) continue;
			if (host.matches(".dialog.dialog-ol-layout:not(.prompt,.no-background)")) frame = true;
			if (host.matches(".sf-hl-music-dialog")) message = "music";
			else if (!message && host.matches('.hl-nian-game-dialog[data-nian-game="bottles"]')) message = "bottles";
		}
		set(arena, "data-baby-frame-open", frame ? "true" : "");
		set(body, "data-baby-seat-message", baby && arena.hasAttribute("data-baby-operation-prompt") ? message : "");
		set(body, "data-baby-progress", baby && progress ? "true" : "");
		set(body, "data-baby-official-progress", baby && progress?.classList.contains("decade-baby-progress") ? "true" : "");
		set(viewport, "data-baby-game-menu", Array.from(viewport.children).some(node => node.classList.contains("baby-game-menu-button")) ? "true" : "");
	}
	function bindProgress() {
		const next = Array.from(body.children).find(node => node.id === "jindutiaopl");
		if (next !== progress) {
			progressObserver?.disconnect();
			progress = next;
			if (progress) {
				progressObserver = new MutationObserver(sync);
				progressObserver.observe(progress, { attributes: true, attributeFilter: ["class"] });
			}
		}
		sync();
	}
	function bindHosts() {
		for (const [host, observer] of hosts) if (host.parentElement !== arena) {
			observer.disconnect(); hosts.delete(host); host.removeAttribute("data-baby-window-progress");
		}
		for (const host of arena.children) {
			if (hosts.has(host) || !host.matches(".dialog,[data-hs-window]")) continue;
			const observer = new MutationObserver(sync);
			observer.observe(host, { childList: true, attributes: true, attributeFilter: ["class", "data-nian-game", "data-hs-window"] });
			hosts.set(host, observer);
		}
		sync();
	}
	const arenaObserver = new MutationObserver(bindHosts);
	arenaObserver.observe(arena, { childList: true, attributes: true, attributeFilter: ["data-loading-style", "data-baby-operation-prompt"] });
	const bodyObserver = new MutationObserver(bindProgress);
	bodyObserver.observe(body, { childList: true });
	const viewportObserver = new MutationObserver(sync);
	viewportObserver.observe(viewport, { childList: true });
	dispose = () => {
		arenaObserver.disconnect(); bodyObserver.disconnect(); viewportObserver.disconnect(); progressObserver?.disconnect();
		for (const [host, observer] of hosts) { observer.disconnect(); host.removeAttribute("data-baby-window-progress"); }
		hosts.clear();
		arena.removeAttribute("data-baby-frame-open");
		for (const name of ["data-baby-seat-message", "data-baby-progress", "data-baby-official-progress"]) body.removeAttribute(name);
		viewport.removeAttribute("data-baby-game-menu");
	};
	bindHosts(); bindProgress();
	return dispose;
}
