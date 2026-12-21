"""Athletic silhouette figures (side view and front/back view) built from joint positions.

Solid single-color shapes with muscle contours: head + neck, deltoids, chest, waist, hips,
quads/hamstrings, calves, biceps/forearms, hands and feet. The far side is drawn a shade darker.
"""
import math

NEAR = "#e2e8f0"
FARC = "#8b98ad"


def _ang(a, b):
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))


def _len(a, b):
    return math.hypot(b[0] - a[0], b[1] - a[1])


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def _off(a, b, t, d):
    """Point at fraction t along a->b, pushed d units to the segment's left normal."""
    x, y = lerp(a, b, t)
    L = _len(a, b) or 1
    nx, ny = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
    return (x + nx * d, y + ny * d)


def seg(a, b, ra, rb, c):
    L = _len(a, b) or 1
    nx, ny = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
    pts = [(a[0] + nx * ra, a[1] + ny * ra), (b[0] + nx * rb, b[1] + ny * rb), (b[0] - nx * rb, b[1] - ny * rb), (a[0] - nx * ra, a[1] - ny * ra)]
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return (f'<polygon points="{d}" fill="{c}"/><circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="{ra:.1f}" fill="{c}"/>'
            f'<circle cx="{b[0]:.1f}" cy="{b[1]:.1f}" r="{rb:.1f}" fill="{c}"/>')


def muscle(a, b, t, frac, width, c, shift=0.0):
    """Ellipse along a segment: a muscle belly. shift pushes it to one side (e.g. calf behind the shin)."""
    cx, cy = _off(a, b, t, shift)
    rx = _len(a, b) * frac / 2
    return f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{width:.1f}" transform="rotate({_ang(a, b):.1f} {cx:.1f} {cy:.1f})" fill="{c}"/>'


def foot_side(ankle, toe, c):
    """Side-view foot: heel behind the ankle, sole to the toe."""
    L = _len(ankle, toe) or 1
    ux, uy = (toe[0] - ankle[0]) / L, (toe[1] - ankle[1]) / L
    heel = (ankle[0] - ux * 4 + uy * 1, ankle[1] - uy * 4 - ux * 1)
    return seg(heel, toe, 4.6, 3.6, c) + f'<circle cx="{ankle[0]:.1f}" cy="{ankle[1]:.1f}" r="4.4" fill="{c}"/>'


def leg_side(hip, knee, ankle, toe, c, facing):
    s = -facing  # muscle side: quad in front, calf behind
    return (seg(hip, knee, 9.5, 6.2, c) + muscle(hip, knee, 0.45, 0.85, 9.2, c, shift=1.5 * s)
            + seg(knee, ankle, 6.2, 3.6, c) + muscle(knee, ankle, 0.3, 0.6, 6.8, c, shift=-2.2 * s)
            + foot_side(ankle, toe, c))


def arm(sh, el, ha, c):
    return (seg(sh, el, 6.2, 4.6, c) + muscle(sh, el, 0.45, 0.8, 6.2, c)
            + seg(el, ha, 4.6, 3.2, c) + muscle(el, ha, 0.3, 0.55, 5.0, c)
            + f'<ellipse cx="{ha[0]:.1f}" cy="{ha[1]:.1f}" rx="5" ry="4.2" transform="rotate({_ang(el, ha):.1f} {ha[0]:.1f} {ha[1]:.1f})" fill="{c}"/>')


def head(hd, nk, c, rx=9.8, ry=11.5):
    return (seg(lerp(nk, hd, 0.15), lerp(nk, hd, 0.55), 5.2, 4.4, c)
            + f'<ellipse cx="{hd[0]:.1f}" cy="{hd[1]:.1f}" rx="{rx}" ry="{ry}" transform="rotate({_ang(nk, hd) + 90:.1f} {hd[0]:.1f} {hd[1]:.1f})" fill="{c}"/>')


def _toe(p, foot, knee, facing):
    if "toe" in p and foot is p["foot"]:
        return p["toe"]
    return (foot[0] + 13 * facing, foot[1] + 1) if knee[1] < foot[1] else (foot[0] + 4 * facing, foot[1] + 12)


def side(p):
    """Side view. p: head, neck, shoulder, hip, elbow, hand, knee, foot[, toe][, f_*][, face=1|-1]."""
    f = p.get("face", 1)
    g = lambda k, d: p.get(k, p[d])
    fk, ff, fe, fh = g("f_knee", "knee"), g("f_foot", "foot"), g("f_elbow", "elbow"), g("f_hand", "hand")
    nk, hp, sh = p["neck"], p["hip"], p["shoulder"]
    out = [leg_side(hp, fk, ff, _toe(p, ff, fk, f), FARC, f), arm(sh, fe, fh, FARC)]
    # torso: chest in front, back behind, narrower waist, glutes
    out.append(seg(lerp(nk, hp, 0.05), lerp(nk, hp, 0.8), 12, 10, NEAR))
    out.append(muscle(nk, hp, 0.3, 0.55, 14.5, NEAR, shift=2.5 * f))      # chest / lats
    out.append(muscle(nk, hp, 0.88, 0.45, 12.5, NEAR, shift=-2.0 * f))      # hips / glutes
    out.append(head(p["head"], nk, NEAR))
    out.append(f'<circle cx="{sh[0]:.1f}" cy="{sh[1]:.1f}" r="8.2" fill="{NEAR}"/>')  # deltoid
    out.append(leg_side(hp, p["knee"], p["foot"], _toe(p, p["foot"], p["knee"], f), NEAR, f))
    out.append(arm(sh, p["elbow"], p["hand"], NEAR))
    return "".join(out)


def front(p):
    """Front (or back) view. Keys: head, neck, ls, rs (shoulders), lh, rh (hips), le, re, lw, rw (hands),
    lk, rk, lf, rf (ankles). 'l' = figure's left as seen on the page's left."""
    out = []
    nk = p["neck"]
    # legs
    for h, k, a in ((p["lh"], p["lk"], p["lf"]), (p["rh"], p["rk"], p["rf"])):
        out.append(seg(h, k, 10, 6.5, NEAR) + muscle(h, k, 0.45, 0.85, 9.5, NEAR)
                   + seg(k, a, 6.5, 3.8, NEAR) + muscle(k, a, 0.32, 0.6, 6.8, NEAR))
        out.append(f'<ellipse cx="{a[0]:.1f}" cy="{a[1] + 3:.1f}" rx="5.5" ry="4.5" fill="{NEAR}"/>')
    # torso: V-shape from shoulders to waist, then hips
    ls, rs, lh, rh = p["ls"], p["rs"], p["lh"], p["rh"]
    lw = lerp(ls, lh, 0.7)
    rw = lerp(rs, rh, 0.7)
    lw = (lw[0] + 3, lw[1])
    rw = (rw[0] - 3, rw[1])
    pts = [ls, (nk[0], nk[1] - 1), rs, rw, (rh[0] + 2, rh[1]), (rh[0] - 3, rh[1] + 9), ((lh[0] + rh[0]) / 2, rh[1] + 10), (lh[0] + 3, lh[1] + 9), (lh[0] - 2, lh[1]), lw]
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    out.append(f'<polygon points="{d}" fill="{NEAR}" stroke="{NEAR}" stroke-width="7" stroke-linejoin="round"/>')
    out.append(head(p["head"], nk, NEAR, rx=9.6, ry=11.5))
    for s in (ls, rs):
        out.append(f'<circle cx="{s[0]:.1f}" cy="{s[1] + 2:.1f}" r="8.2" fill="{NEAR}"/>')
    out.append(arm(ls, p["le"], p["lw"], NEAR))
    out.append(arm(rs, p["re"], p["rw"], NEAR))
    return "".join(out)
