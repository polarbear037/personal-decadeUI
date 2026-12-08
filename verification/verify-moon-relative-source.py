"""只读核对两个指定APK中的进度条布局，复用已匹配的解密缓存。"""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import plistlib
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sha = lambda data: hashlib.sha256(data).hexdigest()
spec = importlib.util.spec_from_file_location("lua", ROOT / "verification/verify-yjcm-dialog-layout-source.py")
lua = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lua)
with zipfile.ZipFile("G:/yoka_sgs.x_g_android_6.4.5.apk") as apk:
    packed = apk.read("assets/res/lib/game.zip")
    assert packed == (ROOT / ".codex-tmp/yjcm-buttons/game.packed").read_bytes()
    atlas = plistlib.loads(apk.read("assets/res/new/tex/plist/gameinfo.plist"))["frames"]
    frames = {key: atlas[key] for key in ["xf_newTimeBar_3.png", "xf_newTimeBar_1.png", "newTimeBar.png", "newTimeBarBg.png"]}
    for name, size in [("xf_newTimeBar_3.png", "{501,17}"), ("xf_newTimeBar_1.png", "{560,17}"), ("newTimeBar.png", "{520,26}"), ("newTimeBarBg.png", "{522,28}")]:
        assert frames[name]["sourceSize"] == size
modules = []
with zipfile.ZipFile(ROOT / ".codex-tmp/yjcm-buttons/game.zip") as archive:
    for name, ids in [("app.view.game.GameSelfSeatUi", ["0.120"]), ("app.ui.TimeBar", ["0.1", "0.9"])]:
        data = archive.read(name)
        chunk = lua.Chunk(data)
        chunk.function()
        assert chunk.position == len(data)
        functions = [row for row in chunk.rows if row["id"] in ids]
        if "GameSelfSeat" in name:
            functions[0]["instructions"] = [row for row in functions[0]["instructions"] if 288 <= row["pc"] <= 348]
        modules.append(dict(member=name, sha256=sha(data), functions=functions))
with zipfile.ZipFile("G:/yoka.game_g_android_4.0.3.7.apk") as apk:
    member = "assets/cache/https.__web.sanguosha.com_220_sgsolApp/217defbb"
    raw = zipfile.ZipFile(io.BytesIO(apk.read(member))).read("main.sgs")
    assert sha(raw) == "96d15864277953305d37aa7098762ba849ee4e1aa3c518544f1e61d1825142ee"
    source = raw.decode("utf-8-sig")
    constructor = "createCountdownTimer(){this.countdownTimer||(this.countdownTimer=new JNs,this.countdownTimer.SetActualSize(748,15),this.countdownTimer.SetSeat(this.seat))}"
    assert constructor in source
    excerpts = {}
    for name in ["DQi", "vQi"]:
        start = source.index("class " + name + " ")
        end = source.index("class ", start + 6)
        excerpts[name] = source[start:end]
    prior = json.loads((ROOT / "verification/online-progress-source.json").read_text("utf-8"))
    for name, excerpt in excerpts.items():
        assert prior["excerpts"][name] == excerpt
report = dict(
    clients={"online": dict(apk="G:/yoka.game_g_android_4.0.3.7.apk", apk_sha256="14e6a8e34c3afa255315bd0db9f1a7951eaf0fb2d99c6666fffbc1b0002ef976", main_member=member + "!main.sgs", main_sha256=sha(raw), rea_evidence="ev_6f7eb9d4ada2282773ac84e17a4de2e6246e3334e71116fc00a8b3d4a2d4fa21"),
             "xinsha": dict(apk="G:/yoka_sgs.x_g_android_6.4.5.apk", apk_sha256="12a3a7bb9bef360ed8f652efb3efb13be6494ba40701b8c0b04e3a4dd25c9202", packed_sha256=sha(packed), decoded_cache_matches_apk=True, rea_evidence="ev_207f70388174dcfa30c7cd0fcfe52e3cbe5e959ffe096d32d3cf7138cc263e23")},
    xinsha=dict(frames=frames, modules=modules, relation=dict(normal=[501,17], window_normal=[560,17], moon=[520,26], moon_background=[522,28], anchor="both CENTER_BOTTOM(width/2,195)", normal_scale_x="ui.factorX(1)", moon_scale_x=1, main_width_ratio="520 / (501 * factorX)", height_ratio="26 / 17", bottom_delta=0),
                adaptation="Skill-window normal art is560x17; no separate native skill-window moon switch was observed. Local skill-window reserve uses520/560,26/17 and the existing ordinary-bar bottom anchor."),
    online=dict(excerpts=excerpts, constructor=constructor, relation=dict(normal=[748,15], normal_fill=[1,0,746,11], moon_fill=[42,0,691,11], moon_background=[0,-6,748,28], container=[748,50], background_caps=[42,28], fill_caps=[11,11]),
                adaptation="Use actual current ordinary width/748 and height/15 independently, including texture caps and effect offsets. Keep the existing centered APNG origin adaptation and original animation/timer behavior."),
    limitation="Static packaged JavaScript/Lua bytecode and original atlas geometry; not an official Android runtime observation.",
)
(ROOT / "verification/moon-progress-relative-source.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("MOON_RELATIVE_SOURCE_OK: current APK members/cache and packaged layout verified")
