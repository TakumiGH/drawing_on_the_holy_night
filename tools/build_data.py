import json, math, sys, os
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT + '/c', exist_ok=True)
L = lambda f: json.load(open(os.path.join(RAW, f), encoding='utf-8'))
bounds, stars, lines, cons, names = L('constellations.bounds.json'), L('stars.6.json'), L('constellations.lines.json'), L('constellations.json'), L('starnames.json')
R = math.pi / 180
def vec(ra, de):
    return (math.cos(de*R)*math.cos(ra*R), math.cos(de*R)*math.sin(ra*R), math.sin(de*R))
def densify(ring, step=0.25):
    out = []
    for i in range(len(ring) - 1):
        (a1, d1), (a2, d2) = ring[i], ring[i+1]
        da = ((a2 - a1 + 540) % 360) - 180
        n = max(1, int(math.ceil(max(abs(da) * math.cos(max(abs(d1), abs(d2)) * R), abs(d2 - d1)) / step)))
        for k in range(n):
            t = k / n; out.append((a1 + da * t, d1 + (d2 - d1) * t))
    return out
def proj(ra0, de0):
    s0, c0 = math.sin(de0*R), math.cos(de0*R)
    def f(ra, de):
        dra = (ra - ra0) * R; sd, cd = math.sin(de*R), math.cos(de*R)
        cosc = s0*sd + c0*cd*math.cos(dra)
        if cosc < -0.5: return None
        k = 2 / (1 + cosc)
        x = k * cd * math.sin(dra); y = k * (c0*sd - s0*cd*math.cos(dra))
        return (round(-x / R, 3), round(y / R, 3))  # east to the left, north up
    return f
def pip(pt, poly):
    x, y = pt; ins = False; n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i+1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: ins = not ins
    return ins
allstars = []
for f in stars['features']:
    ra, de = f['geometry']['coordinates']; p = f['properties']
    nm = names.get(str(f['id']), {})
    try: bv = float(p.get('bv') or 0.6)
    except ValueError: bv = 0.6
    allstars.append(dict(id=f['id'], ra=ra, de=de, mag=p['mag'], bv=round(bv, 2), v=vec(ra, de),
        ja=nm.get('ja', ''), name=nm.get('name', ''), desig=nm.get('desig', '') or nm.get('bayer', '') or (nm.get('flam') or '')))
meta = {f['id']: f['properties'] for f in cons['features']}
rings = {}
for f in bounds['features']:
    rings.setdefault(f['id'], []).append(f['geometry']['coordinates'][0])
lineby = {}
for f in lines['features']: lineby.setdefault(f['id'], []).extend(f['geometry']['coordinates'])
ZOD = ['Ari','Tau','Gem','Cnc','Leo','Vir','Lib','Sco','Sgr','Cap','Aqr','Psc']
index = []
for cid, rs in sorted(rings.items()):
    dense = [densify(r) for r in rs]
    sx = sy = sz = 0
    for d in dense:
        for ra, de in d:
            v = vec(ra, de); sx += v[0]; sy += v[1]; sz += v[2]
    n = math.sqrt(sx*sx + sy*sy + sz*sz); ra0 = math.atan2(sy, sx) / R % 360; de0 = math.asin(sz / n) / R
    P = proj(ra0, de0)
    polys = [[P(ra, de) for ra, de in d] for d in dense]
    cv = vec(ra0, de0)
    # max angular radius of boundary
    rad = max(math.acos(max(-1, min(1, sum(a*b for a, b in zip(vec(ra, de), cv))))) / R for d in dense for ra, de in d)
    inside, ext = [], []
    for s in allstars:
        if sum(a*b for a, b in zip(s['v'], cv)) < math.cos((rad + 1) * R): continue
        p = P(s['ra'], s['de'])
        if p and any(pip(p, poly) for poly in polys): inside.append((s, p))
    inside.sort(key=lambda t: t[0]['mag'])
    sid = {s['id']: i for i, (s, p) in enumerate(inside)}
    out_stars = [[p[0], p[1], s['mag'], s['bv'], s['ja'] or s['name'], s['desig']] for s, p in inside]
    # IAU lines -> star index pairs
    segs, extra = [], []
    def find(ra, de):
        v = vec(ra, de); best, bd = None, 0.25
        for s in allstars:
            if abs(s['de'] - de) > bd: continue
            d = math.acos(max(-1, min(1, sum(a*b for a, b in zip(s['v'], v))))) / R
            if d < bd: best, bd = s, d
        return best
    miss = 0
    for strip in lineby.get(cid, []):
        prev = None
        for ra, de in strip:
            s = find(ra, de)
            if s is None:
                miss += 1; prev = None; continue
            if s['id'] not in sid:
                p = P(s['ra'], s['de'])
                sid[s['id']] = len(out_stars); out_stars.append([p[0], p[1], s['mag'], s['bv'], s['ja'] or s['name'], s['desig'], 1])
            i = sid[s['id']]
            if prev is not None and prev != i and [prev, i] not in segs and [i, prev] not in segs: segs.append([prev, i])
            prev = i
    m = meta[cid]
    allpts = [p for poly in polys for p in poly]
    xs = [p[0] for p in allpts]; ys = [p[1] for p in allpts]
    data = dict(id=cid, ja=m['ja'], la=m['name'], gen=m['gen'], ra=round(ra0, 3), de=round(de0, 3),
                bbox=[min(xs), min(ys), max(xs), max(ys)], bounds=polys, stars=out_stars, nIn=len(inside), lines=segs)
    json.dump(data, open(f'{OUT}/c/{cid}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    index.append(dict(id=cid, ja=m['ja'], la=m['name'], n=len(inside), zod=cid in ZOD, de=round(de0, 1), ra=round(ra0, 1)))
    print(cid, m['ja'], len(inside), 'lines', len(segs), 'ext', len(out_stars) - len(inside), 'miss', miss, file=sys.stderr)
json.dump(index, open(f'{OUT}/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---- Milky Way brightness grid per constellation ----
import numpy as np
from matplotlib.path import Path
mw = L('mw.json')
levels = []
for f in mw['features']:
    rs = [np.array(r) for poly in f['geometry']['coordinates'] for r in poly]
    levels.append([Path(r) for r in rs])
for cid in sorted(rings):
    fn = f'{OUT}/c/{cid}.json'; d = json.load(open(fn, encoding='utf-8'))
    x0, y0, x1, y1 = d['bbox']; pad = 0.08 * max(x1 - x0, y1 - y0)
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad
    W = 72; H = max(8, int(round(W * (y1 - y0) / (x1 - x0))))
    if H > 72: H = 72; W = max(8, int(round(H * (x1 - x0) / (y1 - y0))))
    gx, gy = np.meshgrid(np.linspace(x0, x1, W), np.linspace(y1, y0, H))
    X = -gx.ravel() * R; Y = gy.ravel() * R
    rho = np.hypot(X, Y) + 1e-12; c = 2 * np.arctan(rho / 2)
    d0 = d['de'] * R; ra0 = d['ra'] * R
    dec = np.arcsin(np.cos(c) * np.sin(d0) + Y * np.sin(c) * np.cos(d0) / rho)
    ra = ra0 + np.arctan2(X * np.sin(c), rho * np.cos(d0) * np.cos(c) - Y * np.sin(d0) * np.sin(c))
    ra = (np.degrees(ra) + 180) % 360 - 180
    pts = np.column_stack([ra, np.degrees(dec)])
    val = np.zeros(len(pts), dtype=int)
    for li, paths in enumerate(levels):
        inside = np.zeros(len(pts), dtype=bool)
        for p in paths: inside ^= p.contains_points(pts)
        val = np.where(inside, li + 1, val)
    d['mw'] = dict(w=W, h=H, box=[round(x0, 3), round(y0, 3), round(x1, 3), round(y1, 3)], v=''.join(map(str, val)))
    json.dump(d, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
