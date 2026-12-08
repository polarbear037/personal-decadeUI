// 在独立浏览器中用实际模块运行原生选择流程，不改动当前牌局。
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const candidate = fs.readFileSync(path.resolve(__dirname, '../../雷的ol/utils/optionListBeautify.js'), 'utf8');
const fixture = path.resolve(__dirname, '../../雷的ol/verification/option-list-dialog-browser.cjs');
let test = fs.readFileSync(fixture, 'utf8');
test = test.replace("await page.goto(origin + '/__card_verification__');", `
        await page.route('**/extension/%E9%9B%B7%E7%9A%84ol/utils/optionListBeautify.js', route => route.fulfill({contentType:'text/javascript',body:${JSON.stringify(candidate)}}));
        await page.goto(origin + '/__card_verification__');`);
test = test.replace('window.startChoice = prompt => {', 'window.startChoice = (prompt, parentName, prompt2) => {');
test = test.replace(".forResult('control', 'index');", ".set('prompt2', prompt2).forResult('control', 'index');");
test = test.replace('event.player = player;', `event.player = player;
                lib.translate.olfengyan = '讽言'; lib.skill.olfengyan = {};
                lib.skill.olfengyan_sub = {sourceSkill:'olfengyan'};
                lib.translate.wuzhong = '无中生有'; lib.card.wuzhong = {};
                if (parentName) event.name = parentName;
                if (parentName === 'useCard') {event.type = 'card';event.card = {name:'wuzhong'};event.skill = 'olfengyan';}`);
test = test.replace("const cases = [", `const cases = [
            [undefined, '讽言', '', 'olfengyan'],
            ['请选择一项', '讽言', '请选择一项', 'olfengyan'],
            ['请选择一项', '讽言', '请选择一项', 'olfengyan_sub'],
            ['请选择一项', '无中生有', '请选择一项', 'useCard'],`);
test = test.replace('const cases = [', "const cases = [['请选择一项', '讽言', '保留补充说明', 'olfengyan', '保留补充说明'],");
test = test.replace('for (const [prompt, title, hint] of cases)', 'for (const [prompt, title, hint, parentName, prompt2] of cases)');
test = test.replace('await page.evaluate(prompt => startChoice(prompt), prompt);', 'await page.evaluate(args => startChoice(args.prompt, args.parentName, args.prompt2), {prompt,parentName,prompt2});');
test = test.replace("if (prompt === cases[1][0])", "if (prompt === '是否发动【福绵】？')");
test = test.replace("prompt === cases[1][0] ?", "prompt === '是否发动【福绵】？' ?");
test = test.replace("await page.screenshot({ path: path.join(__dirname, 'option-list-dialog-fumian.png') });", '// 不生成其他项目的截图。');
test = test.replace('OPTION_LIST_DIALOG_BROWSER_OK', 'OPTION_LIST_TITLE_BROWSER_OK');
const runner = new Module(fixture, module);
runner.filename = fixture;
runner.paths = Module._nodeModulePaths(path.dirname(fixture));
runner._compile(test, fixture);
