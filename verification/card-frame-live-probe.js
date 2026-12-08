(async () => {
	const { lib, game, ui, _status } = await import('/noname.js');
	const inspect = node => {
		if (!node) return null;
		const s = getComputedStyle(node), rect = node.getBoundingClientRect();
		return { className: node.className, name: node.name, style: node.getAttribute('style'), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
			border: s.border, boxSizing: s.boxSizing, padding: s.padding, backgroundOrigin: s.backgroundOrigin, shadow: s.boxShadow, source: s.borderImageSource,
			after: (() => { const a = getComputedStyle(node, '::after'); return { inset: a.inset, source: a.borderImageSource, width: a.borderImageWidth }; })(),
			children: [...node.children].map(c => ({ className: c.className, style: c.getAttribute('style'), width: c.clientWidth, height: c.clientHeight, inset: getComputedStyle(c).inset })) };
	};
	return { style: document.body.dataset.style, config: lib.config.extension_十周年UI_newDecadeStyle, frame: lib.config.extension_十周年UI_cardkmh,
		viewport: { width: innerWidth, height: innerHeight }, event: _status.event?.name, skill: _status.event?.skill, handCount: game.me?.countCards('h'),
		hand: [...(game.me?.node.handcards1.children || [])].slice(0, 2).map(inspect), dialogs: [...document.querySelectorAll('.dialog .card')].slice(0, 2).map(inspect) };
})();
