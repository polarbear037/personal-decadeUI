const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { connect } = require('F:/noname/后台调试/noname-debug.cjs');

(async () => {
	const connection = await connect();
	try {
		const result = await connection.evaluate(`(async () => {
			const { lib, game, ui, _status } = await import('/noname.js');
			if (lib.config.extension_十周年UI_newDecadeStyle !== 'othersOff') throw new Error('Expected othersOff style');
			const event = _status.event, cards = [...game.me.node.handcards1.children];
			const selected = [...ui.selected.cards], transforms = cards.map(c => c.style.transform);
			const measure = () => cards.map(c => {
				const f = c.querySelector('.lei-yijiang-card-face'); if (!f) return null;
				const a = getComputedStyle(c, '::after'), s = getComputedStyle(f), r = c.getBoundingClientRect();
				return { name: c.name, frame: [a.left,a.top,a.width,a.height], face: [s.left,s.top,s.width,s.height], rect: [r.x,r.y,r.width,r.height] };
			});
			const before = measure(), changed = [], visited = new Set();
			const visit = sheet => {
				if (!sheet || visited.has(sheet)) return; visited.add(sheet);
				for (const rule of sheet.cssRules) {
					if (rule.styleSheet) visit(rule.styleSheet);
					if (rule.selectorText?.includes('.card.lei-yijiang-card:not(.mark)::after') && rule.style.inset === '-1px') {
						rule.style.inset = '0'; changed.push(rule.selectorText);
					}
				}
			};
			[...document.styleSheets].forEach(visit);
			const after = measure();
			return { style: document.body.dataset.style, frame: lib.config.extension_十周年UI_cardkmh, changed, before, after,
				stateUnchanged: _status.event === event && cards.length === game.me.node.handcards1.children.length
					&& cards.every((c,i) => c === game.me.node.handcards1.children[i] && c.style.transform === transforms[i])
					&& selected.length === ui.selected.cards.length && selected.every((c,i) => c === ui.selected.cards[i]),
				event: event.name, handCount: game.me.countCards('h') };
		})();`);
		assert.ok(result.changed.length > 0, 'updated cached CSS rule');
		assert.ok(result.stateUnchanged, 'event/hand/selection/transforms unchanged');
		for (let i = 0; i < result.after.length; i++) {
			if (!result.after[i]) continue;
			assert.deepEqual(result.after[i].frame, result.after[i].face, 'live card frame fits face');
			assert.deepEqual(result.after[i].rect, result.before[i].rect, 'live card bounds unchanged');
		}
		fs.writeFileSync(path.join(__dirname, 'card-frame-live-results.json'), JSON.stringify(result, null, 2) + '\n');
		console.log(JSON.stringify({ changed: result.changed.length, handCards: result.after.length, stateUnchanged: result.stateUnchanged, event: result.event }));
	} finally { connection.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
