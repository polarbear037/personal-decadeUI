const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  try {
    const page = browser.contexts().flatMap(context => context.pages()).find(page => page.url() === 'http://localhost:8089/app.html');
    if (!page) throw new Error('Current noname page not found');
    const css = fs.readFileSync(path.join(__dirname, '../src/styles/dialog-online.css'), 'utf8');
    const clip = css.match(/clip-path:\s*(polygon\([\s\S]*?\));/)[1];
    await page.screenshot({ path: path.join(__dirname, 'dialog-ol-seam-live-before.png'), timeout: 10000 });
    const result = await page.evaluate(async clip => {
      if (document.body.dataset.style !== 'onlineUI') throw new Error('Expected onlineUI style');
      const { game, ui, _status } = await import('/noname.js');
      const dialog = ui.arena.querySelector(':scope > .dialog.dialog-ol-layout');
      if (!dialog) throw new Error('Current OL dialog not found');
      const event = _status.event, selectedCards = [...ui.selected.cards], selectedButtons = [...ui.selected.buttons];
      const hand = game.me.getCards('h'), text = dialog.innerText;
      const bounds = () => { const r = dialog.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
      const beforeBounds = bounds(), changed = [], visited = new Set();
      function visit(sheet) {
        if (!sheet || visited.has(sheet)) return;
        visited.add(sheet);
        for (const rule of sheet.cssRules) {
          if (rule.styleSheet) visit(rule.styleSheet);
          if (rule.selectorText?.includes('.dialog.dialog-ol-layout') && rule.selectorText.endsWith('::before') && rule.style?.clipPath.includes('--dialog-ol-title-original-width')) {
            changed.push({ selector: rule.selectorText, before: rule.style.clipPath });
            rule.style.clipPath = clip;
          }
        }
      }
      [...document.styleSheets].forEach(visit);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const afterHand = game.me.getCards('h');
      return { style: document.body.dataset.style, title: dialog.content?.firstElementChild?.textContent, event: event.name,
        changed, afterClip: getComputedStyle(dialog, '::before').clipPath, beforeBounds, afterBounds: bounds(), handCount: hand.length,
        stateUnchanged: event === _status.event && dialog === ui.dialog && text === dialog.innerText && hand.length === afterHand.length && hand.every((card, index) => card === afterHand[index]) && selectedCards.length === ui.selected.cards.length && selectedCards.every((card, index) => card === ui.selected.cards[index]) && selectedButtons.length === ui.selected.buttons.length && selectedButtons.every((button, index) => button === ui.selected.buttons[index]) };
    }, clip);
    await page.screenshot({ path: path.join(__dirname, 'dialog-ol-seam-live-after.png'), timeout: 10000 });
    fs.writeFileSync(path.join(__dirname, 'dialog-ol-seam-live-results.json'), JSON.stringify(result, null, 2) + '\n');
    assert.equal(result.changed.length, 1, 'updated only the OL dialog frame clip');
    assert.equal(result.stateUnchanged, true, 'game event, hand, selection and dialog text unchanged');
    assert.deepEqual(result.afterBounds, result.beforeBounds, 'dialog geometry unchanged');
    console.log(JSON.stringify({ title: result.title, changed: result.changed.length, handCount: result.handCount, event: result.event, stateUnchanged: result.stateUnchanged }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
