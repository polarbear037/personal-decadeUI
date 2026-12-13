"""Verify the shipped server code and exact official atlas pixels; no app execution."""
import hashlib
import io
import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
code_path = Path(sys.argv[1])
code_bytes = code_path.read_bytes()
code = code_bytes.decode("utf-8")
recorded = json.loads((root / "verification/baby-style-source.json").read_text(encoding="utf-8"))
expected = next(item["sha256"] for item in recorded["downloads"] if item["name"] == "sgsGame2.js")
assert hashlib.sha256(code_bytes).hexdigest() == expected, "Official decoded source SHA-256 mismatch"


def class_source(name):
    start = code.index("class " + name + " ")
    end = code.index("class ", start + 8)
    return code[start:end], start


button, offset = class_source("SgsFlatFilterButton")
bar, bar_offset = class_source("GameButtonBar")
assert 'this.btnOk.InitSkin("selfSeatOkBtn1_normal","selfSeatOkBtn1_normal","selfSeatOkBtn1_down","selfSeatOkBtn1_disabled")' in bar
assert "if(!this._enabled)e=this._selected?this.skins[5]:this.skins[3]" in button
assert 'e==""&&(e=this.skins[0])' in button
assert "e===this.skins[0]?this.background.colorFilter=a:this.background.colorFilter=null" in button

origin = "https://hlsgs.sanguosha.com/app/"


def download(relative):
    with urllib.request.urlopen(origin + relative, timeout=25) as response:
        return response.read()


atlas_bytes = download("res/assets/game/selfseat.atlas")
texture_bytes = download("res/assets/game/selfseat.png")
atlas = json.loads(atlas_bytes)
texture = Image.open(io.BytesIO(texture_bytes)).convert("RGBA")
assets = []
for prefix in ("selfSeatOkBtn1", "selfSeatCancelBtn1", "selfSeatEndBtn"):
    for state in ("normal", "down", "disabled"):
        name = f"{prefix}_{state}.png"
        frame = atlas["frames"][name]["frame"]
        crop = texture.crop((frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"]))
        local_bytes = (root / "image/ui/baby" / name).read_bytes()
        local = Image.open(io.BytesIO(local_bytes)).convert("RGBA")
        assert local.size == crop.size and local.tobytes() == crop.tobytes(), f"Official atlas pixel mismatch: {name}"
        assets.append({"path": "image/ui/baby/" + name, "frame": frame, "rgbaIdentical": True, "sha256": hashlib.sha256(local_bytes).hexdigest()})

report = {
    "observedAt": datetime.now(timezone.utc).isoformat(),
    "sourceSha256": expected,
    "origin": origin,
    "gameButtonBarOffset": bar_offset,
    "flatFilterButtonOffset": offset,
    "flatFilterButtonSource": button,
    "conclusion": "GameButtonBar supplies a distinct skins[3] disabled texture. changeState clears background.colorFilter for that texture. Grayscale is a fallback only when skins[0] is selected.",
    "atlasSha256": hashlib.sha256(atlas_bytes).hexdigest(),
    "textureSha256": hashlib.sha256(texture_bytes).hexdigest(),
    "assets": assets,
    "boundary": "Static server-code inspection plus fresh public-server atlas RGBA comparison; no official Android execution.",
}
(root / "verification/baby-action-buttons-source.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("BABY_OFFICIAL_SOURCE_OK: distinct disabled texture; colorFilter=null; all 9 local textures RGBA-identical to fresh official atlas")
print(json.dumps({key: report[key] for key in ("sourceSha256", "flatFilterButtonOffset", "atlasSha256", "textureSha256")}, ensure_ascii=False))
