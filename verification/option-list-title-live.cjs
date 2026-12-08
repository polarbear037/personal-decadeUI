const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
    const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
    try {
        const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'http://localhost:8089/app.html');
        if (!page) throw Error('Current noname page not found');
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const source = fs.readFileSync(path.resolve(__dirname, '../../雷的ol/utils/optionListBeautify.js'), 'utf8');
        const result = await page.evaluate(async source => {
            const { lib, game, ui, get, _status } = await import('/noname.js');
            const event = _status.event;
            const panel = document.querySelector('.lei-ol-option-panel');
            const heading = panel?.querySelector('.lei-ol-option-title > span');
            if (!heading) throw Error('Current option panel not found');
            const buttons = [...panel.querySelectorAll('button')];
            const contents = [...panel.querySelectorAll('.lei-ol-option-choice')].map(node => node.innerHTML);
            const selectedCards = [...ui.selected.cards], selectedButtons = [...ui.selected.buttons];
            const hand = game.me.getCards('h');
            const controls = [...event.controls];
            const moduleUrl = URL.createObjectURL(new Blob([source + '\nexport {optionSourceTitle};'], {type:'text/javascript'}));
            let title;
            try { title = (await import(moduleUrl)).optionSourceTitle(event, lib, get); }
            finally { URL.revokeObjectURL(moduleUrl); }
            if (!title) throw Error('Current option source title not found');
            const before = heading.textContent;
            heading.textContent = title;
            panel.setAttribute('aria-label', title);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const same = (left, right) => left.length === right.length && left.every((item, i) => item === right[i]);
            const rect = heading.getBoundingClientRect();
            return {
                before, after: heading.innerText, accessibleTitle: panel.getAttribute('aria-label'),
                event: event.name, source: event.parent?.name,
                stateUnchanged: event === _status.event && same(controls, event.controls) &&
                    same(buttons, [...panel.querySelectorAll('button')]) &&
                    same(contents, [...panel.querySelectorAll('.lei-ol-option-choice')].map(node => node.innerHTML)) &&
                    same(hand, game.me.getCards('h')) && same(selectedCards, ui.selected.cards) && same(selectedButtons, ui.selected.buttons),
                titleVisible: rect.width > 0 && rect.height > 0 && getComputedStyle(heading).visibility !== 'hidden',
            };
        }, source);
        result.errors = errors;
        fs.writeFileSync(path.join(__dirname, 'option-list-title-live-results.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
        assert.equal(result.stateUnchanged, true);
        assert.equal(result.titleVisible, true);
        assert.equal(result.after, result.accessibleTitle);
        assert.deepEqual(errors, []);
        console.log('OPTION_LIST_TITLE_LIVE_OK', JSON.stringify(result));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
