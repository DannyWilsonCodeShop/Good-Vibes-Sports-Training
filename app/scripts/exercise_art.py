"""Start/end position pictograms for exercises, drawn from a simple side-view figure model.

Each exercise = two poses (start, end) + equipment. Output: app/public/exercises/<key>.svg
Run: python3 app/scripts/exercise_art.py [key ...]
"""
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "exercises"

BODY = "#e2e8f0"      # near limbs
FAR = "#64748b"       # far limbs (depth)
GEAR = "#94a3b8"      # bench, floor, machines
METAL = "#c9a3ea"     # bar / dumbbells (purple tint)
MOVE = "#eb8121"      # motion arrow (orange)
W, H = 200, 200
GROUND = 182


def line(a, b, color, w):
    return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{color}" stroke-width="{w}" stroke-linecap="round"/>'


def poly(pts, color, w):
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return f'<polyline points="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def figure(p):
    """p: dict of joints. Optional far limbs: f_elbow, f_hand, f_knee, f_foot (default = near)."""
    out = []
    g = lambda k, d=None: p.get(k, p.get(d) if d else None)
    # far side first (behind)
    out.append(poly([p["shoulder"], g("f_elbow", "elbow"), g("f_hand", "hand")], FAR, 9))
    out.append(poly([p["hip"], g("f_knee", "knee"), g("f_foot", "foot")], FAR, 11))
    # torso + head
    out.append(line(p["neck"], p["hip"], BODY, 16))
    out.append(f'<circle cx="{p["head"][0]:.1f}" cy="{p["head"][1]:.1f}" r="11" fill="{BODY}"/>')
    # near leg, arm
    out.append(poly([p["hip"], p["knee"], p["foot"]], BODY, 11))
    if "toe" in p:
        out.append(line(p["foot"], p["toe"], BODY, 8))
    out.append(poly([p["shoulder"], p["elbow"], p["hand"]], BODY, 9))
    return "".join(out)


def bar(c, half=46):
    x, y = c
    return (line((x - half, y), (x + half, y), METAL, 5)
            + f'<rect x="{x - half - 6:.1f}" y="{y - 13:.1f}" width="8" height="26" rx="2" fill="{METAL}"/>'
            + f'<rect x="{x + half - 2:.1f}" y="{y - 13:.1f}" width="8" height="26" rx="2" fill="{METAL}"/>')


def bar_end(c):
    """Barbell seen end-on (side view): a plate circle."""
    return f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="13" fill="none" stroke="{METAL}" stroke-width="5"/><circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="3" fill="{METAL}"/>'


def dumbbell(c):
    x, y = c
    return f'<rect x="{x - 11:.1f}" y="{y - 6:.1f}" width="22" height="12" rx="4" fill="{METAL}"/>'


def bench(x0, x1, top):
    return (f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="9" rx="3" fill="{GEAR}"/>'
            + line(((x0 + x1) / 2, top + 9), ((x0 + x1) / 2, GROUND), GEAR, 6))


def floor():
    return line((12, GROUND + 6), (188, GROUND + 6), "#334155", 3)


# ---------------------------------------------------------------- poses
EX = {}

# Bench Press: lying on a flat bench, bar over the chest.
_lying = dict(head=(46, 112), neck=(60, 116), shoulder=(64, 118), hip=(124, 118),
              knee=(156, 104), foot=(168, 176), toe=(182, 178))
EX["bench-press"] = {
    "name": "Bench Press",
    "gear": lambda pose: bench(36, 150, 126),
    "start": {**_lying, "elbow": (54, 124), "hand": (66, 98), "_bar": (66, 96)},
    "end": {**_lying, "elbow": (66, 82), "hand": (68, 46), "_bar": (68, 44)},
    "bar": "end-on",
}

# Back Squat: bar across the upper back.
EX["back-squat"] = {
    "name": "Back Squat",
    "gear": lambda pose: "",
    "start": dict(head=(100, 30), neck=(100, 44), shoulder=(100, 50), hip=(100, 104),
                  knee=(103, 142), foot=(100, 180), toe=(116, 181),
                  elbow=(84, 62), hand=(92, 48), _bar=(98, 50)),
    "end": dict(head=(112, 66), neck=(106, 80), shoulder=(104, 86), hip=(66, 128),
                knee=(116, 132), foot=(100, 180), toe=(116, 181),
                elbow=(90, 100), hand=(98, 84), _bar=(102, 86)),
    "bar": "end-on",
}

# Leap Ups: quarter dip, then jump straight up.
EX["leap-ups"] = {
    "name": "Leap Ups",
    "gear": lambda pose: "",
    "start": dict(head=(104, 52), neck=(102, 66), shoulder=(102, 72), hip=(92, 122),
                  knee=(112, 146), foot=(100, 180), toe=(116, 181),
                  elbow=(88, 100), hand=(72, 114)),
    "end": dict(head=(100, 14), neck=(100, 28), shoulder=(100, 34), hip=(100, 88),
                knee=(102, 124), foot=(100, 156), toe=(112, 162),
                elbow=(108, 12), hand=(114, -6), f_elbow=(92, 12), f_hand=(88, -6)),
    "bar": None,
    "air": True,
}


def panel(ex, which, ox):
    pose = ex[which]
    parts = [f'<g transform="translate({ox},0)">', floor(), ex["gear"](pose)]
    if ex.get("bar") == "end-on":
        parts.append(figure(pose))
        parts.append(bar_end(pose["_bar"]))
    elif ex.get("bar") == "dumbbells":
        parts.append(figure(pose))
        parts.append(dumbbell(pose["hand"]))
    else:
        parts.append(figure(pose))
    if ex.get("air") and which == "end":
        parts.append(f'<path d="M86 172 q14 -10 28 0" fill="none" stroke="#475569" stroke-width="3" stroke-dasharray="4 4"/>')
    label = "START" if which == "start" else "END"
    parts.append(f'<text x="100" y="{H + 16}" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1.5" fill="#94a3b8" font-family="-apple-system, Segoe UI, Roboto, sans-serif">{label}</text>')
    parts.append("</g>")
    return "".join(parts)


def render(key):
    ex = EX[key]
    arrow = (f'<path d="M206 100 h28" stroke="{MOVE}" stroke-width="5" stroke-linecap="round"/>'
             f'<path d="M228 90 l12 10 l-12 10" fill="none" stroke="{MOVE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -20 440 242" role="img" aria-label="{ex["name"]}: start and end position">'
           + panel(ex, "start", 0) + arrow + panel(ex, "end", 240) + "</svg>")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{key}.svg").write_text(svg)
    return OUT / f"{key}.svg"


if __name__ == "__main__":
    keys = sys.argv[1:] or list(EX)
    for k in keys:
        print("wrote", render(k))
