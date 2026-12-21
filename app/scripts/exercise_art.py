"""Start/end position pictograms for exercises, drawn from a simple side-view figure model.

Each exercise = two poses (start, end) + equipment. Output: app/public/exercises/<key>.svg
Run: python3 app/scripts/exercise_art.py [key ...]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import silhouette as sil  # noqa: E402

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


SHIRT = "#7d27bd"     # purple top (near side)
SHIRT_FAR = "#4c1a75"
SHORTS = "#334155"
SHORTS_FAR = "#273449"
SKIN = "#e2e8f0"      # simple light limbs, no faces
SKIN_FAR = "#94a3b8"
SHOE = "#eb8121"      # orange shoes


def _toe(p, foot, knee):
    """Shoe direction: given toe, or forward from the shin."""
    if "toe" in p and foot is p["foot"]:
        return p["toe"]
    return (foot[0] + 14, foot[1] + 1) if knee[1] < foot[1] else (foot[0] + 4, foot[1] + 12)


def _limb(a, b, c, color, w1, w2):
    return line(a, b, color, w1) + line(b, c, color, w2)


HAIR = "#1e1b2e"
import math


def seg(a, b, ra, rb, color):
    """Tapered capsule from a (radius ra) to b (radius rb): a limb with real shape."""
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    d = math.hypot(dx, dy) or 1
    nx, ny = -dy / d, dx / d
    pts = [(ax + nx * ra, ay + ny * ra), (bx + nx * rb, by + ny * rb), (bx - nx * rb, by - ny * rb), (ax - nx * ra, ay - ny * ra)]
    poly_pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return (f'<polygon points="{poly_pts}" fill="{color}"/>'
            f'<circle cx="{ax:.1f}" cy="{ay:.1f}" r="{ra:.1f}" fill="{color}"/>'
            f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{rb:.1f}" fill="{color}"/>')


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def leg(hip, knee, foot, toe, short, skin, shoe):
    calf = lerp(knee, foot, 0.3)
    return (seg(hip, knee, 10.5, 8, short)                    # thigh in shorts
            + seg(lerp(hip, knee, 0.82), calf, 7, 6.5, skin)    # knee to calf
            + seg(calf, foot, 6.5, 4.2, skin)                   # calf tapering to ankle
            + seg(foot, toe, 5.2, 4.6, shoe))                   # shoe


def arm(shoulder, elbow, hand, sleeve, skin):
    return (seg(shoulder, lerp(shoulder, elbow, 0.55), 7.5, 6.5, sleeve)
            + seg(lerp(shoulder, elbow, 0.5), elbow, 6, 5, skin)
            + seg(elbow, hand, 5, 3.8, skin)
            + f'<ellipse cx="{hand[0]:.1f}" cy="{hand[1]:.1f}" rx="5.2" ry="4.4" fill="{skin}"/>')


def figure(p):
    """Flat, faceless athlete from joints, with tapered limbs, a shaped torso and hair."""
    out = []
    g = lambda k, d: p.get(k, p[d])
    fk, ff = g("f_knee", "knee"), g("f_foot", "foot")
    fe, fh = g("f_elbow", "elbow"), g("f_hand", "hand")
    out.append(leg(p["hip"], fk, ff, _toe(p, ff, fk), SHORTS_FAR, SKIN_FAR, SHOE))
    out.append(arm(p["shoulder"], fe, fh, SHIRT_FAR, SKIN_FAR))
    # torso: broad chest tapering to the waist, then hips in shorts
    neck, hip = p["neck"], p["hip"]
    chest = lerp(neck, hip, 0.22)
    waist = lerp(neck, hip, 0.72)
    out.append(seg(p["head"], neck, 4.5, 5.5, SKIN))          # neck
    out.append(seg(chest, waist, 13.5, 10.5, SHIRT))
    out.append(seg(lerp(neck, hip, 0.08), chest, 10, 13.5, SHIRT))  # shoulders round into chest
    out.append(seg(waist, hip, 11, 11.5, SHORTS))
    # head: hair at the back and top, faceless
    hx, hy = p["head"]
    face = p.get("face", 1)  # 1 = facing right, -1 = left
    out.append(f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="11.5" fill="{SKIN}"/>')
    out.append(f'<path d="M{hx - 11.5:.1f} {hy + 1:.1f} a11.5 11.5 0 0 1 {23 if face > 0 else 23} 0 q-6 -3 -12 -2 q-6 1 -11 2 z" fill="{HAIR}" transform="rotate({-25 * face:.0f} {hx:.1f} {hy:.1f})"/>')
    out.append(leg(hip, p["knee"], p["foot"], _toe(p, p["foot"], p["knee"]), SHORTS, SKIN, SHOE))
    out.append(arm(p["shoulder"], p["elbow"], p["hand"], SHIRT, SKIN))
    return "".join(out)


def figure_old(p):
    """Flat, faceless athlete from joints. Far limbs (f_*) are drawn darker, behind the body."""
    out = []
    g = lambda k, d: p.get(k, p[d])
    fk, ff = g("f_knee", "knee"), g("f_foot", "foot")
    fe, fh = g("f_elbow", "elbow"), g("f_hand", "hand")
    # far leg + arm
    out.append(line(p["hip"], fk, SHORTS_FAR, 17) + line(fk, ff, SKIN_FAR, 12))
    out.append(line(ff, _toe(p, ff, fk), SHOE, 10))
    out.append(line(p["shoulder"], fe, SHIRT_FAR, 12) + line(fe, fh, SKIN_FAR, 9))
    out.append(f'<circle cx="{fh[0]:.1f}" cy="{fh[1]:.1f}" r="5" fill="{SKIN_FAR}"/>')
    # torso (shirt) + hips (shorts) + head
    out.append(line(p["neck"], p["hip"], SHIRT, 26))
    mid = (p["hip"][0] * 0.75 + p["neck"][0] * 0.25, p["hip"][1] * 0.75 + p["neck"][1] * 0.25)
    out.append(line(mid, p["hip"], SHORTS, 26))
    out.append(f'<circle cx="{p["head"][0]:.1f}" cy="{p["head"][1]:.1f}" r="12.5" fill="{SKIN}"/>')
    # near leg + arm
    out.append(line(p["hip"], p["knee"], SHORTS, 18) + line(p["knee"], p["foot"], SKIN, 13))
    out.append(line(p["foot"], _toe(p, p["foot"], p["knee"]), SHOE, 11))
    out.append(line(p["shoulder"], p["elbow"], SHIRT, 13) + line(p["elbow"], p["hand"], SKIN, 10))
    out.append(f'<circle cx="{p["hand"][0]:.1f}" cy="{p["hand"][1]:.1f}" r="5.5" fill="{SKIN}"/>')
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


# DB Curls: standing, elbows pinned, curl the dumbbell up.
_stand = dict(head=(100, 30), neck=(100, 44), shoulder=(100, 50), hip=(100, 104),
              knee=(102, 142), foot=(100, 180), toe=(116, 181))
EX["db-curls"] = {
    "name": "DB Curls",
    "gear": lambda pose: "",
    "start": {**_stand, "elbow": (102, 88), "hand": (105, 124)},
    "end": {**_stand, "elbow": (102, 88), "hand": (122, 62)},
    "bar": "dumbbells",
}


def cable_tower(pose):
    """Pulldown station: upright, top pulley, cable to the bar, seat and knee pad."""
    bx, by = pose["_bar"]
    return (line((150, -14), (150, GROUND), GEAR, 7)
            + line((150, -14), (bx, -14), GEAR, 6)
            + f'<circle cx="{bx}" cy="-14" r="6" fill="{GEAR}"/>'
            + line((bx, -14), (bx, by), METAL, 2.5)
            + bench(60, 118, 128)
            + f'<rect x="112" y="106" width="22" height="9" rx="4" fill="{GEAR}"/>')


_seated = dict(head=(94, 56), neck=(92, 70), shoulder=(93, 76), hip=(90, 122),
               knee=(130, 118), foot=(132, 180), toe=(146, 181))
EX["lat-pulldown"] = {
    "name": "Lat Pulldown",
    "gear": cable_tower,
    "start": {**_seated, "elbow": (102, 40), "hand": (104, 6), "_bar": (104, 6)},
    "end": {**_seated, "elbow": (80, 104), "hand": (102, 72), "_bar": (102, 72)},
    "bar": "end-on-small",
}

# Push Ups: plank with straight arms, lower until the chest is near the floor.
EX["push-ups"] = {
    "name": "Push Ups",
    "gear": lambda pose: "",
    "start": dict(head=(46, 120), neck=(56, 126), shoulder=(60, 130), hip=(116, 152),
                  knee=(144, 164), foot=(172, 178), elbow=(60, 154), hand=(60, 178)),
    "end": dict(head=(44, 152), neck=(54, 156), shoulder=(60, 160), hip=(116, 166),
                knee=(144, 172), foot=(172, 178), elbow=(80, 150), hand=(60, 178)),
    "bar": None,
}


def step_block(pose):
    return f'<rect x="108" y="160" width="62" height="22" rx="3" fill="{GEAR}"/>'


# Calf Raises (plyometrics): one leg on a step, heel below the edge, rise up on the toes.
_calf = dict(neck=(100, 34), shoulder=(100, 40), elbow=(96, 72), hand=(94, 100),
             f_knee=(104, 130), f_foot=(86, 142))
EX["calf-raises"] = {
    "name": "Calf Raises",
    "gear": step_block,
    "start": {**_calf, "head": (100, 20), "hip": (100, 94), "knee": (100, 132), "foot": (98, 168), "toe": (114, 160)},
    "end": {**{k: (x, y - 12) for k, (x, y) in _calf.items()}, "head": (100, 8), "hip": (100, 82),
            "knee": (102, 120), "foot": (106, 148), "toe": (116, 160)},
    "bar": None,
}


# ---------------------------------------------------------------- basketball
BALL = "#eb8121"


def ball(c, r=10):
    x, y = c
    return (f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{BALL}"/>'
            f'<path d="M{x - r:.1f} {y:.1f} h{2 * r}" stroke="#7c2d12" stroke-width="1.6"/>'
            f'<path d="M{x:.1f} {y - r:.1f} v{2 * r}" stroke="#7c2d12" stroke-width="1.6"/>'
            f'<path d="M{x - r * 0.7:.1f} {y - r * 0.7:.1f} q{r * 0.55:.1f} {r * 0.7:.1f} 0 {r * 1.4:.1f}" fill="none" stroke="#7c2d12" stroke-width="1.4"/>'
            f'<path d="M{x + r * 0.7:.1f} {y - r * 0.7:.1f} q{-r * 0.55:.1f} {r * 0.7:.1f} 0 {r * 1.4:.1f}" fill="none" stroke="#7c2d12" stroke-width="1.4"/>')


def hoop(x=178):
    return (line((x + 14, -14), (x + 14, GROUND), GEAR, 5)
            + f'<rect x="{x + 6}" y="-14" width="5" height="34" rx="1.5" fill="#cbd5e1"/>'
            + line((x - 18, 14), (x + 6, 14), BALL, 3.5)
            + f'<path d="M{x - 16} 15 l4 14 h12 l4 -14" fill="none" stroke="#cbd5e1" stroke-width="1.4"/>')


def with_ball(extra=None):
    """Gear function: draws the ball at pose['_ball'] (plus optional extra gear)."""
    def gear(pose):
        return (extra(pose) if extra else "") + (ball(pose["_ball"]) if "_ball" in pose else "")
    return gear


_ready = dict(head=(100, 28), neck=(100, 42), shoulder=(100, 48), hip=(98, 102),
              knee=(108, 140), foot=(100, 180), toe=(116, 181), f_knee=(94, 140), f_foot=(86, 180))

EX["form-shooting"] = {
    "name": "Form Shooting",
    "gear": with_ball(),
    "start": {**_ready, "hip": (96, 104), "knee": (110, 140), "f_knee": (96, 142),
              "elbow": (112, 66), "hand": (110, 40), "f_elbow": (108, 76), "f_hand": (116, 46), "_ball": (113, 30)},
    "end": {**_ready, "head": (100, 24), "neck": (100, 38), "shoulder": (100, 44), "hip": (100, 98),
            "knee": (102, 138), "foot": (102, 176), "toe": (118, 178), "f_knee": (98, 138), "f_foot": (92, 176),
            "elbow": (114, 20), "hand": (126, 2), "f_elbow": (112, 40), "f_hand": (122, 30), "_ball": (150, -6), "face": 1},
    "front": True,
}

EX["chest-pass"] = {
    "name": "Chest Pass",
    "gear": with_ball(),
    "start": {**_ready, "elbow": (92, 84), "hand": (114, 76), "f_elbow": (96, 86), "f_hand": (116, 78), "_ball": (124, 74)},
    "end": {**_ready, "head": (106, 30), "neck": (104, 44), "shoulder": (104, 50), "hip": (96, 102),
            "knee": (118, 140), "foot": (126, 180), "toe": (142, 181), "f_knee": (90, 140), "f_foot": (78, 180),
            "elbow": (128, 62), "hand": (150, 64), "f_elbow": (126, 66), "f_hand": (148, 68), "_ball": (176, 66)},
    "front": True,
}

_low = dict(head=(104, 42), neck=(102, 56), shoulder=(102, 62), hip=(92, 112),
            knee=(118, 140), foot=(110, 180), toe=(126, 181), f_knee=(78, 144), f_foot=(76, 180))
EX["crossover"] = {
    "name": "Crossover",
    "gear": with_ball(),
    "start": {**_low, "elbow": (120, 96), "hand": (132, 124), "f_elbow": (88, 92), "f_hand": (84, 112), "_ball": (136, 156)},
    "end": {**_low, "elbow": (110, 96), "hand": (112, 124), "f_elbow": (80, 96), "f_hand": (70, 124), "_ball": (66, 156)},
    "front": True,
}

EX["layup"] = {
    "name": "Right-Hand Layup",
    "gear": with_ball(lambda pose: hoop()),
    "start": {**_ready, "head": (70, 28), "neck": (70, 42), "shoulder": (70, 48), "hip": (68, 100),
              "knee": (86, 128), "foot": (80, 168), "toe": (96, 170), "f_knee": (60, 140), "f_foot": (48, 178),
              "elbow": (82, 74), "hand": (92, 62), "f_elbow": (80, 78), "f_hand": (92, 70), "_ball": (100, 64)},
    "end": {**_ready, "head": (126, 6), "neck": (124, 20), "shoulder": (124, 26), "hip": (118, 80),
            "knee": (140, 102), "foot": (134, 138), "toe": (148, 140), "f_knee": (114, 120), "f_foot": (106, 156),
            "elbow": (138, 4), "hand": (150, -10), "f_elbow": (132, 30), "f_hand": (140, 22), "_ball": (158, -16)},
    "air": True,
    "front": True,
}


# Crossover, front view: wide low stance, ball crosses from the right hand to the left hand.
_cross = dict(head=(100, 40), neck=(100, 54), ls=(84, 62), rs=(116, 62), lh=(88, 108), rh=(112, 108),
              lk=(72, 140), rk=(128, 140), lf=(70, 178), rf=(130, 178))
EX["crossover"] = {
    "name": "Crossover",
    "gear": lambda pose: "",
    "start": {**_cross, "le": (74, 90), "lw": (72, 112), "re": (128, 92), "rw": (140, 122), "_ball": (146, 160)},
    "end": {**_cross, "le": (72, 92), "lw": (60, 122), "re": (126, 90), "rw": (128, 112), "_ball": (54, 160)},
    "front": True,
}


def hoop_back(pose):
    """Hoop seen from behind the shooter: backboard square, rim, net."""
    return (f'<rect x="62" y="-16" width="76" height="46" rx="3" fill="none" stroke="#cbd5e1" stroke-width="3"/>'
            f'<rect x="88" y="4" width="24" height="18" fill="none" stroke="#cbd5e1" stroke-width="2"/>'
            f'<ellipse cx="100" cy="30" rx="14" ry="3.5" fill="none" stroke="{BALL}" stroke-width="3"/>'
            f'<path d="M87 31 l4 14 h18 l4 -14" fill="none" stroke="#cbd5e1" stroke-width="1.4"/>')


# Right-hand layup, goal facing (we see the player's back): gather, then jump off the left foot,
# right knee up, right hand lays the ball up at the rim.
EX["layup"] = {
    "name": "Right-Hand Layup",
    "gear": hoop_back,
    "start": dict(head=(100, 74), neck=(100, 86), ls=(86, 92), rs=(114, 92), lh=(90, 132), rh=(110, 132),
                  le=(80, 114), lw=(98, 110), re=(122, 112), rw=(108, 108),
                  lk=(86, 154), rk=(118, 150), lf=(84, 178), rf=(122, 172), _ball=(104, 104)),
    "end": dict(head=(104, 64), neck=(104, 76), ls=(90, 82), rs=(118, 80), lh=(94, 120), rh=(114, 120),
                le=(80, 100), lw=(76, 118), re=(118, 56), rw=(108, 40), lk=(90, 150), rk=(122, 140),
                lf=(88, 178), rf=(118, 164), _ball=(104, 30)),
    "front": True,
    "air": True,
}


def figure_any(pose):
    return sil.front(pose) if "ls" in pose else sil.side(pose)


def panel(ex, which, ox):
    pose = ex[which]
    parts = [f'<g transform="translate({ox},0)">', floor(), ex["gear"](pose)]
    if ex.get("bar") == "end-on":
        parts.append(figure_any(pose))
        parts.append(bar_end(pose["_bar"]))
    elif ex.get("bar") == "end-on-small":
        parts.append(figure_any(pose))
        x, y = pose["_bar"]
        parts.append(line((x - 9, y), (x + 9, y), METAL, 6))
    elif ex.get("bar") == "dumbbells":
        parts.append(figure_any(pose))
        parts.append(dumbbell(pose["hand"]))
    else:
        parts.append(figure_any(pose))
    if ex.get("front") and "_ball" in pose:
        parts.append(ball(pose["_ball"]))  # ball in front of the hands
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


SKETCH_OUT = Path(__file__).resolve().parents[2] / ".agents" / "art" / "sketch"


def render_sketch(key, which):
    """One pose as a black line drawing on white, square, for Bedrock's sketch-to-image model."""
    global BODY, FAR, GEAR, METAL
    saved = (BODY, FAR, GEAR, METAL)
    BODY, FAR, GEAR, METAL = "#111111", "#555555", "#777777", "#333333"
    try:
        ex = EX[key]
        pose = ex[which]
        parts = [line((12, GROUND + 6), (188, GROUND + 6), "#999999", 3), ex["gear"](pose), figure(pose)]
        if ex.get("bar") == "end-on":
            parts.append(bar_end(pose["_bar"]))
        elif ex.get("bar") == "end-on-small":
            x, y = pose["_bar"]
            parts.append(line((x - 9, y), (x + 9, y), METAL, 6))
        elif ex.get("bar") == "dumbbells":
            parts.append(dumbbell(pose["hand"]))
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 -24 200 224">'
               f'<rect x="0" y="-24" width="200" height="224" fill="#ffffff"/>' + "".join(parts) + "</svg>")
        SKETCH_OUT.mkdir(parents=True, exist_ok=True)
        path = SKETCH_OUT / f"{key}-{which}.svg"
        path.write_text(svg)
        return path
    finally:
        BODY, FAR, GEAR, METAL = saved


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--sketch":
        for k in args[1:] or list(EX):
            for w in ("start", "end"):
                print("sketch", render_sketch(k, w))
    else:
        for k in args or list(EX):
            print("wrote", render(k))
