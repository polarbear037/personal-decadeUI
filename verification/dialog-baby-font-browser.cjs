const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require(path.join(require("node:os").homedir(), ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright"));
const root = path.resolve(__dirname, "../../..");
const prefix = "/extension/十周年UI/";
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://local").pathname);
  if (pathname === "/__font_fixture__") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end("<!doctype html><meta charset='utf-8'><body></body>");
  }
  const file = path.resolve(root, "." + pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, data) => {
    if (error) return res.writeHead(404).end();
    res.setHeader("Content-Type", { ".css": "text/css", ".ttf": "font/ttf" }[path.extname(file)] || "application/octet-stream");
    res.end(data);
  });
});
(async () => {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/__font_fixture__`);
    await page.setContent(`<!doctype html><meta charset="utf-8"><body data-style="babysha"><div id="arena" class="decadeUI"><div class="dialog dialog-ol-layout"><div class="dialog-ol-caption">选择一张牌</div><div class="dialog-content">欢乐三国杀对话框正文</div></div><div id="dui-controls"><div class="lbtn-confirm"><div class="primary"><span>确定</span></div><div class="primary2">取消</div></div></div></div>`);
    await page.addStyleTag({ url: `http://127.0.0.1:${server.address().port}${prefix}ui/styles/fonts-baby.css` });
    await page.addStyleTag({ content: `body[data-style="babysha"] #arena .dialog-ol-layout .dialog-ol-caption, body[data-style="babysha"] #arena .dialog-ol-layout .dialog-content, body[data-style="babysha"] .lbtn-confirm > .primary, body[data-style="babysha"] .lbtn-confirm > .primary > span { font-family: yuanli; }` });
    const result = await page.evaluate(async () => {
      await document.fonts.load('20px "FZZhunYuan-M02S"', "欢乐三国杀");
      await document.fonts.ready;
      const selectors = [".dialog-ol-caption", ".dialog-content", ".lbtn-confirm > .primary", ".lbtn-confirm > .primary > span"];
      return { fontsLoaded: document.fonts.check('20px "FZZhunYuan-M02S"', "欢乐三国杀"), families: selectors.map(selector => getComputedStyle(document.querySelector(selector)).fontFamily) };
    });
    assert.equal(result.fontsLoaded, true, "欢乐字体未加载");
    for (const family of result.families) assert.match(family, /FZZhunYuan-M02S/, family);
    assert.deepEqual(errors, []);
    console.log("dialog-baby-font: PASS (font loaded; dialog caption/body and confirm label use FZZhunYuan-M02S)");
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });

