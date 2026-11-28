#!/usr/bin/env python3
"""
Limitations poids lourd de France en carreaux (extraction hebdomadaire, GitHub Actions).

Entrée : GeoJSON séquentiel (osmium export) des voies et nœuds OpenStreetMap portant
maxheight, maxheight:physical, maxweight, maxweightrating, maxwidth, hgv=no|destination,
ou barrier=height_restrictor.
Sortie : un fichier JSON par carreau de 0,1° (« {lat*10}_{lon*10}.json », coin sud-ouest),
au format des réponses Overpass (type, id, tags, geometry / lat-lon) pour être lu tel quel
par l'appli conducteur, plus index.json (date, liste des carreaux, emprise).

Données © contributeurs OpenStreetMap, licence ODbL : la base dérivée reste sous ODbL.
"""
import json, math, sys, os, datetime, collections

SRC, OUT = sys.argv[1], sys.argv[2]
KEEP = ['highway', 'name', 'ref', 'bridge', 'tunnel', 'barrier', 'maxheight', 'maxheight:physical',
        'maxweight', 'maxweightrating', 'maxwidth', 'hgv', 'service', 'amenity', 'parking']
NOT_FOR_TRUCKS = {'footway', 'path', 'cycleway', 'pedestrian', 'steps', 'track', 'bridleway', 'corridor'}
PARKING_NAMES = ('parking', 'q-park', 'indigo', 'effia', 'interparking', 'saemes')
GRID = 0.1


def irrelevant(t):
    if t.get('highway') in NOT_FOR_TRUCKS: return True
    if t.get('service') in ('parking_aisle', 'drive-through'): return True
    if t.get('amenity') == 'parking' or 'parking' in t: return True
    if t.get('highway') == 'service' and any(p in t.get('name', '').lower() for p in PARKING_NAMES): return True
    # Voie de service à moins de 3 m : entrée de parking, de garage ou de cour, jamais pour un PL.
    if t.get('highway') == 'service':
        h = [x for x in (to_m(t.get('maxheight')), to_m(t.get('maxheight:physical'))) if x is not None]
        if h and min(h) < 3 and not any(k in t for k in ('maxweight', 'maxwidth', 'hgv')): return True
    return False


def to_m(v):
    try:
        return float(str(v).lower().replace(',', '.').replace('m', '').strip())
    except (TypeError, ValueError):
        return None


def useful(t, is_node):
    if is_node:
        return t.get('barrier') == 'height_restrictor' or 'maxheight' in t
    if 'highway' not in t: return False
    return any(k in t for k in ('maxheight', 'maxheight:physical', 'maxweight', 'maxweightrating', 'maxwidth')) \
        or t.get('hgv') in ('no', 'destination')


tiles = collections.defaultdict(list)
count = 0
with open(SRC, encoding='utf-8') as f:
    for raw in f:
        raw = raw.strip().lstrip('\x1e')
        if not raw: continue
        feat = json.loads(raw)
        props = feat.get('properties') or {}
        geom = feat.get('geometry') or {}
        osm_id = str(feat.get('id') or props.get('@id') or '')
        kind = 'node' if geom.get('type') == 'Point' else 'way'
        tags = {k: v for k, v in props.items() if not k.startswith('@')}
        if not useful(tags, kind == 'node') or irrelevant(tags): continue
        tags = {k: v for k, v in tags.items() if k in KEEP}
        num = int(''.join(ch for ch in osm_id if ch.isdigit()) or 0)
        if kind == 'node':
            lon, lat = geom['coordinates'][:2]
            el = {'type': 'node', 'id': num, 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': tags}
            pts = [(lat, lon)]
        else:
            if geom.get('type') != 'LineString': continue
            pts = [(c[1], c[0]) for c in geom['coordinates']]
            el = {'type': 'way', 'id': num, 'tags': tags,
                  'geometry': [{'lat': round(a, 6), 'lon': round(b, 6)} for a, b in pts]}
        cells = {(math.floor(a / GRID), math.floor(b / GRID)) for a, b in pts}
        for c in cells: tiles[c].append(el)
        count += 1

os.makedirs(OUT, exist_ok=True)
for (la, lo), els in tiles.items():
    with open(os.path.join(OUT, f'{la}_{lo}.json'), 'w', encoding='utf-8') as f:
        json.dump({'elements': els}, f, ensure_ascii=False, separators=(',', ':'))
keys = sorted(f'{la}_{lo}' for la, lo in tiles)
lats = [la for la, _ in tiles] or [0]; lons = [lo for _, lo in tiles] or [0]
index = {
    'v': 1, 'grid': GRID,
    'generated': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
    'source': 'OpenStreetMap (Geofabrik France), © contributeurs OpenStreetMap, ODbL',
    'bbox': [min(lats) * GRID, min(lons) * GRID, (max(lats) + 1) * GRID, (max(lons) + 1) * GRID],
    'features': count, 'tiles': keys,
}
with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f:
    json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
print(f'{count} limitations, {len(keys)} carreaux')
