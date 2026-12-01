"""Render README scenes from the local pilot's executed skill and artifact trace."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 920, 400
INK = "#edf4fc"
MUTED = "#adbed1"
ACCENT = "#82ebc8"
EDGE = "#354a62"


def cli(*arguments):
    result = subprocess.run(["node", *arguments], cwd=ROOT, check=True, capture_output=True, text=True, encoding="utf-8")
    return json.loads(result.stdout)


def fonts(font_path):
    windows = Path(os.environ.get("WINDIR", "C:/Windows"))
    candidates = [font_path] if font_path else [windows / "Fonts" / "consola.ttf", "DejaVuSansMono.ttf"]
    for path in candidates:
        try:
            return tuple(ImageFont.truetype(str(path), size) for size in (27, 17, 15))
        except OSError:
            continue
    raise SystemExit("Provide a readable monospaced font with --font.")


def frame(number, title, description, rows, details, faces, command=None):
    large, body, small = faces
    image = Image.new("RGB", (WIDTH, HEIGHT), "#0a1320")
    draw = ImageDraw.Draw(image)

    def label(x, y, text, face, color=INK):
        if x + draw.textlength(text, font=face) > WIDTH - 43:
            raise ValueError(f"Text exceeds the frame width: {text}")
        draw.text((x, y), text, fill=color, font=face)

    draw.rounded_rectangle((18, 18, WIDTH - 19, HEIGHT - 19), radius=17, fill="#111e30", outline=EDGE, width=2)
    draw.line((19, 61, WIDTH - 20, 61), fill=EDGE, width=1)
    label(42, 34, "aio-deep-research  /  synthetic pilot", small, MUTED)
    label(750, 34, f"0{number} / 04", small, ACCENT)
    label(42, 84, title, large)
    label(43, 122, description, small, MUTED)

    y = 160
    if command:
        draw.rounded_rectangle((42, y, WIDTH - 43, y + 33), radius=7, fill="#0a1422")
        label(53, y + 8, "$ " + command, small, ACCENT)
        y += 48
    if rows:
        label(43, y, "OUTPUT", small, MUTED)
        label(234, y, "SKILL AND SCRIPT", small, MUTED)
        y += 24
        for row in rows:
            draw.line((42, y, WIDTH - 43, y), fill=EDGE, width=1)
            label(43, y + 7, row["artifact"], body, ACCENT)
            label(234, y + 7, row["skill"], body)
            label(235, y + 26, f"{row['phase']}  /  {row['script']}", small, MUTED)
            y += 48
    for line in details:
        label(43, y + 7, line, small)
        y += 19
    if y > 355:
        raise ValueError("Demo details exceed the usable frame height.")

    for index, stage in enumerate(("RUN", "BUILD", "CLAIM", "VERIFY")):
        x = 43 + index * 213
        draw.line((x, HEIGHT - 45, x + 166, HEIGHT - 45), fill=ACCENT if index + 1 <= number else EDGE, width=2)
        label(x, HEIGHT - 40, stage, small, ACCENT if index + 1 <= number else MUTED)
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scratch", type=Path, required=True, help="Existing location for disposable run artifacts")
    parser.add_argument("--output", type=Path, default=ROOT / "docs" / "media" / "research-pilot.gif")
    parser.add_argument("--font", help="Path to a local monospaced TrueType font")
    options = parser.parse_args()
    faces = fonts(options.font)
    pilot = "examples/synthetic-experiment/pilot.mjs"
    catalog = {entry["id"]: entry for entry in cli("bin/aio-deep-research.mjs", "list", "--json")}
    with tempfile.TemporaryDirectory(dir=options.scratch, prefix="aio-readme-") as temporary:
        output = Path(temporary) / "aio-demo-output"
        run = cli(pilot, "run", str(output))
        verification = cli(pilot, "verify", str(output))
        receipt = json.loads((output / "run.json").read_text(encoding="utf-8"))
        claim = json.loads((output / "claim.json").read_text(encoding="utf-8"))
    artifacts = ["run.json", "results.json", "table.csv", "plot.svg", "claim.json"]
    by_artifact = {step["artifact"]: {**step, "phase": catalog[step["skill"]]["phase"]} for step in run["skillRuns"]}
    if (run["status"] != "completed" or verification["status"] != "verified" or run["artifacts"] != artifacts
            or verification["artifacts"] != artifacts or list(by_artifact) != artifacts
            or len(run["skillRuns"]) != len(artifacts) or verification["skillRuns"] != run["skillRuns"]
            or run["claimCheck"] != run["skillRuns"][-1] or verification["claimCheck"] != run["claimCheck"]):
        raise SystemExit("Pilot run and verification did not report the expected executed skill trace.")
    frames = [
        frame(1, "Run the study", "The experiment writes a receipt for a frozen synthetic fixture.",
              [by_artifact["run.json"]], [f"Recorded pairs: {receipt['result']['pairCount']}"], faces,
              f"node {pilot} run ./aio-demo-output"),
        frame(2, "Build the result", "One structured ledger supplies both the table and the plot.",
              [by_artifact[name] for name in ("results.json", "table.csv", "plot.svg")], [], faces),
        frame(3, "Check the claim", "The claim script links descriptive text to the exact ledger.",
              [by_artifact["claim.json"]], textwrap.wrap(claim["text"], width=85), faces),
        frame(4, "Verify the same outputs", "A fresh rerun must match the original files byte for byte.", [],
              [f"Status: {verification['status']}", f"{len(verification['artifacts'])} artifacts matched; {len(set(s['skill'] for s in verification['skillRuns']))} skill bundles used.",
               "The pilot runs bundled scripts. No agent or model is invoked."], faces,
              f"node {pilot} verify ./aio-demo-output"),
    ]
    options.output.parent.mkdir(parents=True, exist_ok=True)
    # Omitting the GIF loop extension plays the sequence once.
    frames[0].save(options.output, save_all=True, append_images=frames[1:], duration=[2700, 3500, 3500, 3500], optimize=True)
    print(f"Rendered {len(frames)} CLI scenes from {len(by_artifact)} verified artifact handoffs ({options.output.stat().st_size} bytes).")


if __name__ == "__main__":
    main()
