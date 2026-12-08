const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.USERPROFILE + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [], rows = [];
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 800 }, deviceScaleFactor: 1 });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/__camp_star_fixture', route => route.fulfill({contentType:'text/html', body:'<!doctype html><meta charset="utf-8"><body data-style="babysha"><div id="arena"></div>'}));
    await page.goto('http://localhost:8089/__camp_star_fixture');
    await page.addStyleTag({url:'http://localhost:8089/extension/十周年UI/src/styles/player5.css?camp-star-check=1'});
    await page.addStyleTag({content:'body{margin:0;background:#607080}div{position:absolute}#arena{left:0;top:0;width:600px;height:500px}.player{left:40px!important;top:20px!important;width:138px!important;height:180px!important}.camp-wrap{overflow:visible}.camp-border{background-clip:border-box}'});
    await page.evaluate(() => {
      const levels = ['one','two','three','four','five'];
      document.getElementById('arena').innerHTML = [false,true].flatMap(dead => levels.map((level,i) => `<div class="player${dead?' dead':''}" data-border-level="${level}" style="margin-left:${i*100}px;margin-top:${dead?90:0}px"><div class="camp-wrap"><div class="camp-border"></div></div></div>`)).join('');
    });
    await page.evaluate(async () => { for (const name of ['seatminiStar','dead_seatminiStar']) { const image = new Image(); image.src = '/extension/十周年UI/image/ui/baby/' + name + '.png'; await image.decode(); } });
    const baseline = await page.addStyleTag({content:'body[data-style="babysha"] .player>.camp-wrap>.camp-border{inset:0;padding-left:0;background-origin:padding-box}'});
    for (const zoom of [1,1.5]) {
      await page.evaluate(zoom => document.body.style.zoom=zoom, zoom);
      await page.screenshot({path:path.join(__dirname,`baby-camp-star-before-${zoom}.png`)});
      await baseline.evaluate(node => node.disabled=true);
      for (const item of await page.locator('.player').all()) {
        const geometry = await item.evaluate(player => {
          const node=player.querySelector('.camp-border'), s=getComputedStyle(node), p=player.getClientRects()[0], r=node.getClientRects()[0];
          return {level:player.dataset.borderLevel,dead:player.classList.contains('dead'),left:r.left,playerLeft:p.left,padding:parseFloat(s.paddingLeft),origin:s.backgroundOrigin,positions:s.backgroundPosition};
        });
        assert(Math.abs(geometry.left+4*zoom-geometry.playerLeft)<.05);
        assert.equal(geometry.padding,4); assert(geometry.origin.split(', ').every(value=>value==='content-box'));
        rows.push({zoom,...geometry});
      }
      await page.screenshot({path:path.join(__dirname,`baby-camp-star-after-${zoom}.png`)});
      await baseline.evaluate(node => node.disabled=false);
    }
    await baseline.evaluate(node => node.remove());
    for (const style of ['onlineUI','othersOff','on','off','codename']) {
      const value=await page.evaluate(style=>{document.body.dataset.style=style;const s=getComputedStyle(document.querySelector('.camp-border'));return {padding:s.paddingLeft,origin:s.backgroundOrigin};},style);
      assert.equal(value.padding,'0px',style); assert(value.origin.split(', ').every(part=>part==='padding-box'),style);
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(__dirname,'baby-camp-star-results.json'),JSON.stringify({rows,errors,otherStyles:5},null,2)+'\n');
    console.log('BABY_CAMP_STAR_OK',rows.length,'cases; 5 other styles isolated; no browser errors');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
