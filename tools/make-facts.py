# 지도 자료로 알 수 있는 코트 환경 만들기: 코트가 놓인 방향, 조명, 가까운 화장실·정수기·벤치·주차장 → public/facts-map.js
# python3 -m venv v && v/bin/pip install pyarrow shapely && v/bin/python tools/make-facts.py 2026-12-16.0
# HTTPS_PROXY와 SSL_CERT_FILE이 있으면 그대로 쓴다. 지도에 없는 것은 "없음"이 아니라 "모름"이라 적지 않는다
import json, math, os, subprocess, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
REL = sys.argv[1]; F = pc.field
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"), tls_ca_file_path=os.environ.get("SSL_CERT_FILE"))
box = (F("bbox", "xmin") > 124.5) & (F("bbox", "xmax") < 131) & (F("bbox", "ymin") > 33) & (F("bbox", "ymax") < 38.7)
def read(kind, classes):
    rows = ds.dataset(f"overturemaps-us-west-2/release/{REL}/theme=base/type={kind}/", filesystem=s3, format="parquet").to_table(columns=["id", "class", "source_tags", "geometry"], filter=box & F("class").isin(classes)).to_pylist()
    for r in rows:
        r["tags"] = dict(r["source_tags"] or []); r["g"] = shapely.from_wkb(r["geometry"]); c = r["g"].centroid; r["at"] = (c.y, c.x)
    return rows
def meters(a, b): return math.hypot((a[0] - b[0]) * 110950, (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0])))
def flat(g, at): return shapely.transform(g, lambda p: (p - [at[1], at[0]]) * [111320 * math.cos(math.radians(at[0])), 110950])
def near(rows, at, far): return sorted(((shapely.distance(flat(r["g"], at), shapely.Point(0, 0)), r) for r in rows if abs(r["at"][0] - at[0]) < .006 and abs(r["at"][1] - at[1]) < .007), key=lambda x: x[0])
# 한 면만 그린 네모(가로 9~22m, 세로 20~42m)에서만 긴 쪽을 치는 방향으로 본다. 여러 면을 한 덩어리로 그린 것은 방향을 알 수 없다
def axis(r):
    q = flat(r["g"], r["at"]).minimum_rotated_rectangle
    if q.geom_type != "Polygon": return None
    p = list(q.exterior.coords); (a, da), (b, _) = sorted(((math.dist(p[i], p[i + 1]), math.degrees(math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])) % 180) for i in (0, 1)), reverse=True)
    return da if 20 <= a <= 42 and 8.5 <= b <= 22 and a / b > 1.5 and flat(r["g"], r["at"]).area / q.area > .9 else None
# 홀수 면을 한 줄로 그린 덩어리는 한 가지로만 놓인다(짝수 면은 두 줄일 수도 있어 알 수 없다)
def block(r, n):
    q = flat(r["g"], r["at"]).minimum_rotated_rectangle
    if q.geom_type != "Polygon" or n % 2 == 0 or n < 3: return None
    p = list(q.exterior.coords); (_, _), (b, db) = sorted(((math.dist(p[i], p[i + 1]), math.degrees(math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])) % 180) for i in (0, 1)), reverse=True); a = q.area / b
    return db if 28 <= b <= 42 and 14 <= a / n <= 20 and flat(r["g"], r["at"]).area / q.area > .9 else None
def common(xs):
    if not xs: return None
    r = [math.radians(2 * x) for x in xs]; m = math.degrees(math.atan2(sum(map(math.sin, r)), sum(map(math.cos, r)))) / 2 % 180
    return round(m) % 180 if all(min(abs(x - m), 180 - abs(x - m)) <= 12 for x in xs) else None # 면마다 방향이 다르면 적지 않는다

courts = json.loads(subprocess.check_output(["node", "-e", 'for(const f of ["courts","geo","courts-kr"])require("./public/"+f+".js");console.log(JSON.stringify(COURTS.map(c=>[c.id,c.kind,c.indoor,GEO[c.id]||null,+(/^\\D*(\\d+)면$/.exec(c.courts||"")||[])[1]||0])))']))
land = [r for r in read("land_use", ["pitch"]) if "tennis" in r["tags"].get("sport", "").split(";") and r["tags"].get("access") != "private"]
infra = read("infrastructure", ["toilets", "drinking_water", "bench", "parking"]); by = {k: [r for r in infra if r["class"] == k and r["tags"].get("access") not in ("private", "no")] for k in ("toilets", "drinking_water", "bench", "parking")}
out = {}
for cid, kind, indoor, geo, n in courts:
    if not geo or geo[2] > 1 or kind == "lesson" or (kind != "public" and indoor is True): continue
    at = (geo[0], geo[1]); hit = [r for d, r in near(land, at, 60) if d <= 60]
    if not hit and (geo[2] or kind != "public"): continue # 자리를 정확히 모르면 주변 시설도 재지 않는다
    group = [r for d, r in near(land, hit[0]["at"], 90) if d <= 90] if hit else []
    f = {}
    a = common([x for x in map(axis, group) if x is not None])
    if a is None and len(group) == 1: a = common([x for x in [block(group[0], n)] if x is not None])
    if a is not None and indoor is not True: f["a"] = a
    lit = {r["tags"].get("lit") for r in group} - {None}
    if lit == {"yes"}: f["l"] = 1
    here = group or [{"g": shapely.Point(at[1], at[0]), "at": at}]
    for k, name, far in (("t", "toilets", 150), ("w", "drinking_water", 150), ("p", "parking", 200), ("b", "bench", 25)):
        ds_ = [shapely.distance(flat(r["g"], c["at"]), flat(c["g"], c["at"])) for c in here for _, r in near(by[name], c["at"], far)]
        if ds_ and min(ds_) <= far: f[k] = max(10, round(min(ds_) / 10) * 10)
    if f: out[cid] = f
key = lambda f: "{" + ",".join(f"{k}:{v}" for k, v in f.items()) + "}"
with open("public/facts-map.js", "w", encoding="utf8") as o:
    o.write(f"// tools/make-facts.py가 만든 파일. a 치는 방향(북쪽에서 시계 방향 각도, 0~179), l 조명 있음, 가까운 t 화장실 w 음수대 p 주차장 b 벤치까지 미터\n// 출처: Overture Maps {REL}, © OpenStreetMap contributors (ODbL)\nglobalThis.FACTMAP = {{\n" + ",\n".join(json.dumps(k, ensure_ascii=False) + ":" + key(f) for k, f in out.items()) + "\n};\n")
print(len(out), {k: sum(k in f for f in out.values()) for k in "altwpb"})
