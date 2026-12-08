const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { server, chromium } = require('./online-player-tips-browser.cjs');
const source = require('./baby-seat-layout-source.json');
const baseline = process.argv.includes('--baseline');
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < .06, `${label}: ${actual} != ${expected}`);
// Only replay this pure layout routine, with inert seats and explicit branch inputs.
const officialLayout = vm.runInNewContext(`(class { ${source.snippets['SeatUIContainer.layoutSeatUi'].source} })`, {
  AdapterManager: { GetInstance: () => ({ IsVertical: false }) },
  GameContext: { IsXianYuanHui: false, IsHuLaoGuan: false },
  Global: { DengAiSeatSwitch: false }, SystemContext: { gameWidth: 1442 },
}).prototype.layoutSeatUi;

function expectedSeats(width, height, seatHeight, count) {
  const unit = seatHeight / (343 * .67);
  const cappedWidth = count === 8 ? Math.min(width, 1442 * unit) : width;
  const inset = (width - cappedWidth) / 2;
  const seats = Array.from({ length: count }, (_, index) => ({
    Seat: { IsSelf: index === 0 }, UnscaledWidth: 263 * .67, UnscaledHeight: 343 * .67,
    pos(x, y) { this.x = x * unit + inset; this.y = y * unit; },
  }));
  const self = seats[0];
  Object.assign(self, { selfHeight: 354, height: 354, SetActualSize() {} });
  officialLayout.call({ selfSeatUi: self, seatUIs: seats, width: cappedWidth / unit, height: height / unit,
    paddingTop: 3, paddingBottom: 0, paddingLeft: 0, paddingRight: 0, paddingLeftTopExtra: 0,
    leftRightTop: 75, topHorizontalGapScale: .02 });
  return seats.slice(1).map(seat => ({ x: seat.x, y: seat.y }));
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const results = { baseline, rows: [], errors: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 2100, height: 1000 } });
    page.on('pageerror', error => results.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') results.errors.push(message.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/favicon.ico`).catch(() => {});
    await page.setContent('<!doctype html><meta charset="utf-8"><body><div id="arena"></div>');
    await page.addStyleTag({ content: `body{margin:0}#arena{position:absolute;left:22px;top:11px;height:540px;width:1196px}
      .player{position:absolute;width:var(--baby-seat-width);height:var(--baby-seat-height);left:25px;top:400px}
      body{--baby-seat-height:180px;--baby-seat-width:calc(var(--baby-seat-height) * 263 / 343)}` });
    const file = baseline ? '../.codex-tmp/baby-source/baby-seat-layout.before.css' : '../src/styles/decadeLayout-baby.css';
    await page.addStyleTag({ content: fs.readFileSync(path.join(__dirname, file), 'utf8') });
    for (const count of [2, 3, 4, 5, 6, 7, 8]) {
      for (const scene of [{ width:1196, height:540, seatHeight:180, zoom:1.65115 },
        { width:1600, height:650, seatHeight:180, zoom:1 },
        { width:1050, height:560, seatHeight:180, zoom:1.25 },
        { width:1460, height:800, seatHeight:220, zoom:1 }]) {
        const actual = await page.evaluate(({ count, scene }) => {
          document.body.dataset.style = 'babysha'; document.body.style.zoom = scene.zoom;
          document.body.style.setProperty('--baby-seat-height', scene.seatHeight + 'px');
          const arena = document.getElementById('arena');
          arena.dataset.number = count; arena.dataset.newDecadeStyle = 'babysha';
          arena.style.width = scene.width + 'px'; arena.style.height = scene.height + 'px';
          arena.innerHTML = Array.from({ length:count }, (_, i) => `<div class="player" data-position="${i}"></div>`).join('');
          return [...arena.children].map(node => {
            const s = getComputedStyle(node); return { x:parseFloat(s.left), y:parseFloat(s.top), w:parseFloat(s.width), h:parseFloat(s.height) };
          });
        }, { count, scene });
        const expected = expectedSeats(scene.width, scene.height, scene.seatHeight, count);
        near(actual[0].x, 25, 'self unchanged'); near(actual[0].y, 400, 'self top unchanged');
        actual.slice(1).forEach((seat, i) => {
          near(seat.x, expected[i].x, `count ${count} seat ${i + 1} x`);
          near(seat.y, expected[i].y, `count ${count} seat ${i + 1} y`);
          near(seat.w, scene.seatHeight * 263 / 343, 'seat width'); near(seat.h, scene.seatHeight, 'seat height');
        });
        results.rows.push({ count, ...scene, seats:actual });
      }
    }
    for (const style of ['onlineUI', 'othersOff', 'on', 'off', 'codename']) {
      const actual = await page.evaluate(style => {
        document.body.dataset.style = style;
        document.getElementById('arena').dataset.newDecadeStyle = style;
        return [...document.querySelectorAll('.player')].map(node => ({ x:getComputedStyle(node).left, y:getComputedStyle(node).top }));
      }, style);
      assert(actual.every(seat => seat.x === '25px' && seat.y === '400px'), style + ' isolated');
    }
    assert.deepEqual(results.errors, []);
    console.log('BABY_SEAT_LAYOUT_OK', results.rows.length, 'geometry cases; 5 other styles isolated');
  } finally {
    fs.writeFileSync(path.join(__dirname, baseline ? 'baby-seat-layout-baseline-results.json' : 'baby-seat-layout-results.json'), JSON.stringify(results, null, 2) + '\n');
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
