"""Writes store/art-shot-list.md: every exercise/drill key that needs a start and end image."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "app" / "src" / "data"

ex = re.findall(r"ex\('([^']+)', '([^']+)', '([^']+)'", (D / "exercises.ts").read_text())
ply = re.findall(r"key: '([^']+)',\s*name: '([^']+)'", (D / "plyometrics.ts").read_text())
drills = re.findall(r"d\('([^']+)', '([^']+)'", (D / "basketball.ts").read_text())

out = [
    "# Exercise image shot list",
    "",
    "Two images per exercise: `<key>-start.png` and `<key>-end.png`.",
    "Same figure and style for every image. Side view unless noted. Transparent background preferred.",
    "Drop finished files in `app/public/exercises/` with these names and the app picks them up.",
    "",
    f"## Strength ({len(ex)})",
    "",
    "| key | exercise | equipment |",
    "|---|---|---|",
]
out += [f"| {k} | {n} | {e} |" for k, n, e in ex]
out += ["", f"## Plyometrics ({len(ply)})", "", "| key | exercise |", "|---|---|"]
out += [f"| {k} | {n} |" for k, n in ply]
out += [
    "",
    f"## Basketball drills ({len(drills)})",
    "",
    "Ball handling (crossover, dribbles): front view. Layups: from behind the player, facing the hoop.",
    "Stretches and warm-up walks can be one simple image each.",
    "",
    "| key | drill |",
    "|---|---|",
]
out += [f"| {k} | {n} |" for k, n in drills]
(ROOT / "store" / "art-shot-list.md").write_text("\n".join(out) + "\n")
print(len(ex), len(ply), len(drills))
