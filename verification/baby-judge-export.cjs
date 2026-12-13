// 将官方 Laya 标记逐帧无损导出；原始下载和中间帧只保存在忽略目录。
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium, server } = require("./online-player-tips-browser.cjs");
const cache = path.resolve(__dirname, "../.codex-tmp/baby-judge");

(async () => {
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const browser = await chromium.launch({ channel: "msedge", headless: true });
	try {
		const page = await browser.newPage();
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		await page.route("**/render-baby-judge", route => route.fulfill({ contentType: "text/html", body: '<!doctype html><meta charset="utf-8">' }));
		await page.goto(`http://127.0.0.1:${server.address().port}/render-baby-judge`);
		const base = "/extension/十周年UI/.codex-tmp/";
		for (const file of ["laya.core.min.js", "laya.ani.min.js"]) await page.addScriptTag({ url: base + "baby-source/" + file });
		await page.evaluate(() => { Laya.init(256, 256); Laya.stage.bgColor = null; });
		for (const name of ["h5_paiju_eff_bing", "h5_paiju_eff_le", "h5_paiju_eff_dian"]) {
			const result = await page.evaluate(async ({ base, name }) => {
				const template = new Laya.Templet();
				await new Promise((resolve, reject) => {
					template.once(Laya.Event.COMPLETE, null, resolve);
					template.once(Laya.Event.ERROR, null, reject);
					template.loadAni(base + "baby-judge/" + name + ".sk");
				});
				const armature = template.buildArmature(2);
				const info = { duration: template.getAniDuration(0), fps: armature.player.cacheFrameRate, animation: template.getAnimation(0).name, canvas: [256, 256], origin: [128, 128] };
				armature.play(0, true, true, 0, 0, true, false);
				const frames = [];
				for (let index = 0; index < Math.ceil(info.duration * info.fps / 1000 - 1e-5); index++) {
					armature.index = index;
					const rendered = armature.drawToCanvas(256, 256, 128, 128);
					frames.push(rendered.source.toDataURL("image/png").split(",")[1]);
					rendered.destroy();
				}
				armature.destroy(); template.destroy();
				return { info, frames };
			}, { base, name });
			const directory = path.join(cache, name + "-frames");
			fs.mkdirSync(directory, { recursive: true });
			for (const [index, frame] of result.frames.entries()) fs.writeFileSync(path.join(directory, index + ".png"), Buffer.from(frame, "base64"));
			fs.writeFileSync(path.join(directory, "info.json"), JSON.stringify(result.info, null, 2));
			console.log(name, JSON.stringify({ ...result.info, frames: result.frames.length }));
		}
		if (errors.length) throw new Error(errors.join("\n"));
	} finally {
		await browser.close();
		await new Promise(resolve => server.close(resolve));
	}
	// 保留主体像素和骨骼锚点；去掉低透明黑底晕的硬边后无损编码 APNG。
	execFileSync("python", ["-c", `
from pathlib import Path
from PIL import Image, ImageChops
import json, hashlib, sys, math
root=Path(sys.argv[1]); reports=[]
for name in ['h5_paiju_eff_bing','h5_paiju_eff_le','h5_paiju_eff_dian']:
 directory=root/(name+'-frames'); info=json.loads((directory/'info.json').read_text())
 frames=[Image.open(directory/(str(i)+'.png')).convert('RGBA') for i in range(len(list(directory.glob('*.png'))))]
 boxes=[frame.getbbox() for frame in frames]; assert all(boxes), 'Empty animation frame'
 bounds=[min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]
 assert min(bounds[:2])>0 and max(bounds[2:])<256, 'Clipped source frame'
 # 原图 100px 底晕在贴图边界仍有非零黑色 alpha，直接导出会露出方框。
 # 固定72px画布收紧留白（原102px）；弱透明像素的黑底转为alpha，主体保留。
 radius=36
 crop=(128-radius,128-radius,128+radius,128+radius)
 frames=[frame.crop(crop) for frame in frames]
 mask=Image.new('L',(72,72))
 for y in range(72):
  for x in range(72):
   distance=max(abs(x-35.5),abs(y-35.5))
   progress=max(0,min(1,(distance-29.5)/5))
   mask.putpixel((x,y),round(255*(1-progress*progress*(3-2*progress))))
 for frame in frames:
  for y in range(72):
   for x in range(72):
    r,g,b,a=frame.getpixel((x,y))
    if a<128:
     brightness=max(r,g,b)
     a=round(a*brightness/255)
     if brightness:r,g,b=[round(channel*255/brightness) for channel in (r,g,b)]
     frame.putpixel((x,y),(r,g,b,a))
  frame.putalpha(ImageChops.multiply(frame.getchannel('A'),mask))
 target=root.parent.parent/'image/ui/baby'/(name+'_dynamic.png')
 duration=info['duration']/len(frames)
 frames[0].save(target,save_all=True,append_images=frames[1:],duration=duration,loop=0,disposal=0,blend=0,optimize=False)
 check=Image.open(target); assert check.n_frames>1
 source_index=0; total=0
 for i in range(check.n_frames):
  check.seek(i); span=round(check.info['duration']/duration)
  assert all(check.convert('RGBA').tobytes()==expected.tobytes() for expected in frames[source_index:source_index+span]), 'APNG frame mismatch'
  source_index+=span; total+=check.info['duration']
 assert source_index==len(frames) and abs(total-info['duration'])<0.1, 'APNG timing mismatch'
 reports.append(dict(name=name,**info,sourceFrameCount=len(frames),apngFrames=check.n_frames,outputSize=frames[0].size,originInExport=[radius,radius],sourceAlphaBounds=bounds,sha256=hashlib.sha256(target.read_bytes()).hexdigest(),bytes=target.stat().st_size))
(root/'export.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print(json.dumps(reports,indent=2))
`, cache], { stdio: "inherit" });
})().catch(error => { console.error(error.stack || error); server.close(); process.exitCode = 1; });
