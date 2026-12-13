"""核对官方座位计时条、文字和无损裁切；不执行官方客户端。"""
import hashlib
import io
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
cache = root / ".codex-tmp/baby-player-tips"
source_path = Path(sys.argv[1]) if len(sys.argv) > 1 else root / ".codex-tmp/baby-judge/current-inner.bin"
source_bytes = source_path.read_bytes()
source = source_bytes.decode("utf-8")


def class_source(name):
    start = re.search(r"class " + name + r"[ {]", source).start()
    end = source.index("class ", start + 8)
    return {"name": name, "offset": start, "sha256": hashlib.sha256(source[start:end].encode("utf-8")).hexdigest(), "source": source[start:end]}


classes = [class_source(name) for name in ("SeatOtherTopContainer", "CountdownTimerOther", "SeatRoundState", "SkillResponseManager")]
seat, timer, phases, response = [row["source"] for row in classes]
assert "SetActualSize(255*this.scaleX,10)" in seat
assert "this.x+15*this.scaleX" in seat and "this.y+350*this.scaleY" in seat
assert "this.roundText.posInteger(this.x+15*this.scaleX,this.y+245)" in seat
assert 'this.roundText.color="#ffffff"' in seat and 'this.roundText.strokeColor="#6a4623"' in seat
assert "this.roundText.fontSize=18" in seat and "this.roundText.stroke=2" in seat
assert 'this.bg.sizeGrid="2,5,2,5,0"' in timer and 'this.bar.sizeGrid="1,10,1,10,0"' in timer
assert "this.bar.width=(1-e)*this.maskStartW" in timer
assert 't="出牌思考中..."' in phases and 't="弃牌思考中..."' in phases
assert 'Word.T("seat_countdown_tips_3"),i.Name' in response

origin = "https://hlsgs.sanguosha.com/app/"
downloads = []


def download(relative):
    with urllib.request.urlopen(origin + relative, timeout=25) as res:
        raw = res.read()
    downloads.append({"url": origin + relative, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw


words = json.loads(download("res/config/words.json"))
tips = {row["id"]: row["value"] for row in words["words"] if row["id"].startswith("seat_countdown_tips_")}
assert tips["seat_countdown_tips_3"] == "{0}思考中..."
atlas = json.loads(download("res/assets/baseui/baseui_phone.atlas"))
texture = Image.open(io.BytesIO(download("res/assets/baseui/baseui_phone.png"))).convert("RGBA")
assets = []
for name in ("seatui_countdown_bg_png", "seatui_countdown_bar_png"):
    frame = atlas["frames"][name + ".png"]["frame"]
    official = texture.crop((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
    relative = "image/ui/progress/baby/" + name + ".png"
    raw = (root / relative).read_bytes()
    local = Image.open(io.BytesIO(raw)).convert("RGBA")
    assert official.size == local.size and official.tobytes() == local.tobytes(), relative
    assets.append({"path": relative, "atlasFrame": frame, "rgbaIdentical": True, "sha256": hashlib.sha256(raw).hexdigest()})

report = {
    "apk": {"package": "com.yk.happysha", "versionName": "2.4.0", "versionCode": 62, "sha256": "3a5e54b487e3a00113488f1125eb5357f11093a0c08f2e2fd78180130268dc01"},
    "observedAt": datetime.now(timezone.utc).isoformat(),
    "source": {"url": origin + "sgsGame2.sgs", "decodedSha256": hashlib.sha256(source_bytes).hexdigest()},
    "reaEvidence": ["ev_1e1909e189257196eafb8c34b949bf8d8c746d3e4e33da375accc736f7d5355b", "ev_29c3cbc71be618bcb48876f9af69a800a9eae6369a4e1f8a50cee65cb5b78181"],
    "classes": classes,
    "words": tips,
    "downloads": downloads,
    "assets": assets,
    "layout": {"seat": [263, 343], "officialSeatScale": 0.67, "bar": [15, 350, 255, "10 / seatScale"], "text": [15, "245 / seatScale", 255], "fontSize": "18 / seatScale", "color": "#ffffff", "stroke": "2 / seatScale", "strokeColor": "#6a4623", "font": "FontName.FZZY = FZZhunYuan-M02S"},
    "adaptation": "按当前263x343座位等比换算设计坐标；沿用无名杀原有150ms/125步计时和timeai/timePhase生命周期，进度宽度改为百分比。当前引擎没有官方储备时间协议，因此不虚构储备时间。技能和牌名从本体公开事件映射到官方seat_countdown_tips_3模板；没有协议上下文时保留阶段或通用思考文案。所有文字保持官方纯白，不添加其他样式的彩色高亮或提示底图。",
    "boundary": "官方APK身份、已解码服务端脚本静态核对与当前公开服务器图集RGBA比对；未运行官方Android客户端，不把静态证据或浏览器夹具当作Electron完整实局。",
}
(root / "verification/baby-player-tips-source.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("BABY_PLAYER_TIPS_SOURCE_OK: official coordinates, white/brown text, words, 2 RGBA-identical assets")
