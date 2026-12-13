"""Check visible scale, solid artwork, transparent edges and black-matte removal."""
import hashlib
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
cache = root / ".codex-tmp/baby-judge"
results = []
comparison = Image.new("RGB", (900, 324))

for row, name in enumerate(["bing", "le", "dian"]):
    filename = "h5_paiju_eff_" + name + "_dynamic.png"
    current = Image.open(root / "image/ui/baby" / filename)
    previous = Image.open(cache / "before-edge-fix" / filename)
    assert current.size == (72, 72) and current.n_frames == 28
    assert current.info["loop"] == 0
    time = 0
    min_scale = 10
    checked = 0
    for index in range(current.n_frames):
        current.seek(index)
        previous.seek(index)
        frame = current.convert("RGBA")
        old = previous.convert("RGBA")
        alpha = frame.getchannel("A")
        for edge in [(0, 0, 72, 1), (0, 71, 72, 72), (0, 0, 1, 72), (71, 0, 72, 72)]:
            assert alpha.crop(edge).getextrema() == (0, 0), "Nontransparent rectangular boundary"
        old_box = old.getchannel("A").point(lambda value: 255 if value >= 128 else 0).getbbox()
        box = alpha.point(lambda value: 255 if value >= 128 else 0).getbbox()
        scale = ((box[2] - box[0]) / 72) / ((old_box[2] - old_box[0]) / 102)
        min_scale = min(min_scale, scale)
        assert scale >= 1.35, "Visible icon did not grow enough"
        # 不变的中心60px内，实色主体必须保留；弱透明像素须去掉黑色杂质。
        for y in range(6, 66):
            for x in range(6, 66):
                pixel = frame.getpixel((x, y))
                original = old.getpixel((x + 15, y + 15))
                if original[3] >= 128:
                    assert pixel == original, "Solid icon artwork changed"
                if 0 < pixel[3] < 128:
                    assert max(pixel[:3]) == 255, "Black matte remained in translucent glow"
                checked += 1
        time += current.info["duration"]
    assert abs(time - 2000) < 0.1
    results.append({"name": name, "frames": current.n_frames, "durationMs": time, "minimumVisibleWidthScale": min_scale,
                    "centerPixelsChecked": checked, "transparentOuterEdges": True, "solidArtworkPreserved": True,
                    "blackMatteRemoved": True, "sha256": hashlib.sha256((root / "image/ui/baby" / filename).read_bytes()).hexdigest()})
    current.seek(0)
    previous.seek(0)
    for col, background in enumerate(["#aab4df", "#ffffff", "#343434"]):
        panel = Image.new("RGBA", (300, 108), background)
        # 同一40px判定槽，左为修前，右为修后，预览再整体放大。
        for offset, animation in [(30, previous), (170, current)]:
            icon = animation.convert("RGBA").resize((80, 80), Image.Resampling.LANCZOS)
            panel.alpha_composite(icon, (offset, 14))
        comparison.paste(panel.convert("RGB"), (col * 300, row * 108))

comparison.save(root / "verification/baby-judge-alpha-comparison.png")
(root / "verification/baby-judge-alpha-results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
print("BABY_JUDGE_ALPHA_OK", json.dumps(results))
