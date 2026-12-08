// 仅离线提取/渲染指定 OL APK；正式运行使用原图与 APNG，不创建 WebGL 上下文。
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { server, chromium } = require('../../雷的ol/verification/card-beautify-browser.cjs');
const root = path.resolve(__dirname, '..');
const scratch = path.join(root, '.codex-tmp/online-progress');
execFileSync('python', ['-c', String.raw`
import hashlib,io,json,struct,zipfile,zlib
from pathlib import Path
from PIL import Image
import texture2ddecoder
root=Path.cwd();out=root/'.codex-tmp/online-progress';out.mkdir(exist_ok=True)
target=root/'image/ui/progress/online';target.mkdir(parents=True,exist_ok=True)
apk=Path('G:/yoka.game_g_android_4.0.3.7.apk');z=zipfile.ZipFile(apk)
prefix='assets/cache/https.__web.sanguosha.com_220_sgsolApp/';records=[]
def read(resource):
 member=prefix+f'{zlib.crc32(resource.encode()):08x}';b=z.read(member)
 records.append(dict(resource=resource,member=member,sha256=hashlib.sha256(b).hexdigest()));return b
main=zipfile.ZipFile(io.BytesIO(z.read(prefix+'217defbb'))).read('main.sgs')
assert hashlib.sha256(main).hexdigest()=='96d15864277953305d37aa7098762ba849ee4e1aa3c518544f1e61d1825142ee'
source=main.decode('utf-8-sig');excerpts={}
for name in ['DQi','JNs','vQi','aH']:
 start=source.index('class '+name+' ');end=source.index('class ',start+6);excerpts[name]=source[start:end]
atlas=json.loads(read('/res/assets/game/gameBase.atlas'))
def decode_ktx(b):
 v=struct.unpack('<13I',b[12:64]);assert v[4]==0x93b0
 return Image.frombytes('RGBA',(v[6],v[7]),texture2ddecoder.decode_astc(b[68+v[12]:],v[6],v[7],4,4),'raw','BGRA')
# 同包旧 PNG 与当前 ASTC 图集布局不同；atlas 必须配实际 KTX。
sheet=decode_ktx(read('/res/assets/game/gameBase.ktx'));frames=[]
for name in ['sliderBar_bg_newgame','sliderBar_bar_newgame','sliderBar_bar_newgame_light','self_old_excountdown_bg','self_old_excountdown_bar']:
 frame=atlas['frames'][name+'.png'];f=frame['frame'];image=sheet.crop((f['x'],f['y'],f['x']+f['w'],f['y']+f['h']))
 file=target/(name+'.png');image.save(file);frames.append(dict(name=name,frame=frame,file=file.relative_to(root).as_posix(),sha256=hashlib.sha256(file.read_bytes()).hexdigest()))
base='/res/assets/animate/game/fight/yuguangbaohe.'
for ext in ['skel','atlas.txt']:(out/('yuguangbaohe.'+ext)).write_bytes(read(base+ext))
decode_ktx(read(base+'ktx')).save(out/'yuguangbaohe.png')
report=dict(apk_sha256=hashlib.file_digest(apk.open('rb'),'sha256').hexdigest(),main_member=prefix+'217defbb!main.sgs',main_sha256=hashlib.sha256(main).hexdigest(),rea_evidence=['ev_b41f553e89d74366c99610447671a8efec6a80280c49ea4b6854cca43999ce4d'],excerpts=excerpts,resources=records,frames=frames,official=dict(normal_size=[748,15],fill_rect=[1,0,746,11],head_pivot=[67,0],head_offset=[5,-5],reserve_insets=[42,15],reserve_background_y=-6,entry_action='play',entry_pos=[145,9],loop_action='play3',loop_y=9),adaptation='OL controls use 28/42=2/3 of official design pixels. Normal duration retains 568 ticks. Reserve follows existing local five-times duration and stops at 5 percent. 30fps APNGs render original Spine4.0.56 with original ASTC4x4 texture. No official Android runtime observation.')
(root/'verification/online-progress-source.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
`], { cwd: root, stdio: 'inherit' });

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/__card_verification__`);
    await page.addScriptTag({ content: fs.readFileSync(path.resolve(root, '../皮肤切换/spine-lib/spine_4_0.js'), 'utf8') });
    const clips = await page.evaluate(async () => {
      const s = spine_4, base = '/extension/十周年UI/.codex-tmp/online-progress/';
      const canvas = document.createElement('canvas');
      const context = new s.ManagedWebGLRenderingContext(canvas, { alpha: true, preserveDrawingBuffer: true });
      const assets = new s.AssetManager(context, base);
      assets.loadBinary('yuguangbaohe.skel'); assets.loadTextureAtlas('yuguangbaohe.atlas.txt');
      await new Promise((resolve, reject) => { const poll = () => assets.hasErrors() ? reject(new Error(JSON.stringify(assets.getErrors()))) : assets.isLoadingComplete() ? resolve() : setTimeout(poll, 10); poll(); });
      const data = new s.SkeletonBinary(new s.AtlasAttachmentLoader(assets.get('yuguangbaohe.atlas.txt'))).readSkeletonData(assets.get('yuguangbaohe.skel'));
      const renderer = new s.SceneRenderer(canvas, context);
      const result = [];
      for (const name of ['play', 'play3']) {
        const skeleton = new s.Skeleton(data); skeleton.opacity = 1;
        const state = new s.AnimationState(new s.AnimationStateData(data)); state.setAnimation(0, name, false);
        const duration = data.findAnimation(name).duration, count = Math.round(duration * 30);
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < count; i++) {
          state.getCurrent(0).trackTime = i / 30; state.apply(skeleton); skeleton.updateWorldTransform();
          const off = new s.Vector2(), size = new s.Vector2(); skeleton.getBounds(off, size);
          if (size.x > 0 && size.y > 0) { minX = Math.min(minX, off.x); minY = Math.min(minY, off.y); maxX = Math.max(maxX, off.x + size.x); maxY = Math.max(maxY, off.y + size.y); }
        }
        minX = Math.floor(minX) - 2; minY = Math.floor(minY) - 2; maxX = Math.ceil(maxX) + 2; maxY = Math.ceil(maxY) + 2;
        canvas.width = maxX - minX; canvas.height = maxY - minY;
        renderer.camera.position.set((minX + maxX) / 2, (minY + maxY) / 2, 0);
        renderer.camera.setViewport(canvas.width, canvas.height); renderer.camera.update();
        context.gl.viewport(0, 0, canvas.width, canvas.height);
        const frames = [];
        for (let i = 0; i < count; i++) {
          state.getCurrent(0).trackTime = i / 30; state.apply(skeleton); skeleton.updateWorldTransform();
          context.gl.clearColor(0, 0, 0, 0); context.gl.clear(context.gl.COLOR_BUFFER_BIT);
          renderer.begin(); renderer.drawSkeleton(skeleton, false); renderer.end();
          frames.push(canvas.toDataURL('image/png').split(',')[1]);
        }
        result.push({ name, duration, count, bounds: { minX, minY, maxX, maxY }, frames });
      }
      renderer.dispose(); assets.dispose(); context.gl.getExtension('WEBGL_lose_context')?.loseContext();
      return result;
    });
    const report = JSON.parse(fs.readFileSync(path.join(__dirname, 'online-progress-source.json'), 'utf8'));
    report.entry_alignment = { origin_in_apng:[400,59], local_anchor:'current progress width / 2, y=9 design units', local_left:'50% - 400 design units', reason:'Current play artwork expands around skeleton x=0. The legacy DQi x=145 is not the local bar center. Keep original pixels, size, y and duration; only adapt the local horizontal anchor.', verification:'online-progress-entry-browser.cjs: actual bright pixels and skeleton origin at five zoom/unit/parent-scale combinations' };
    report.clips = [];
    for (const clip of clips) {
      fs.writeFileSync(path.join(scratch, clip.name + '.json'), JSON.stringify(clip.frames));
      execFileSync('python', ['-c', String.raw`
from PIL import Image
from pathlib import Path
import json,base64,io,sys
name=sys.argv[1];frames=[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGBA') for x in json.loads(Path('.codex-tmp/online-progress/'+name+'.json').read_text())]
assert any(f.getbbox() for f in frames),'Transparent rendered animation'
frames[0].save('image/ui/progress/online/yuguangbaohe_'+name+'.png',save_all=True,append_images=frames[1:],duration=[33,33,34]*(len(frames)//3),loop=1 if name=='play' else 0,disposal=0,blend=0)
`, clip.name], { cwd: root, stdio: 'inherit' });
      const { frames, ...metadata } = clip;
      metadata.file = `image/ui/progress/online/yuguangbaohe_${clip.name}.png`;
      metadata.sha256 = createHash('sha256').update(fs.readFileSync(path.join(root, metadata.file))).digest('hex');
      report.clips.push(metadata);
    }
    fs.writeFileSync(path.join(__dirname, 'online-progress-source.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report.clips));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
