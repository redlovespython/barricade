"""Looks up what was played at each past show on setlist.fm and writes content/setlists.json."""
import datetime, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

KEY = os.environ.get('SETLISTFM_KEY') or sys.exit('Add the SETLISTFM_KEY secret first.')
OUT = 'content/setlists.json'
DAYS = 30  # how far away another night can be and still count


def get(**q):
    time.sleep(0.6)
    url = 'https://api.setlist.fm/rest/1.0/search/setlists?' + urllib.parse.urlencode(q)
    r = urllib.request.Request(url, headers={'x-api-key': KEY, 'Accept': 'application/json', 'User-Agent': 'setlists/1.0'})
    try:
        return json.load(urllib.request.urlopen(r, timeout=20)).get('setlist', [])
    except urllib.error.HTTPError as e:
        if e.code == 404:  # setlist.fm's way of saying nothing found
            return []
        sys.exit(f'setlist.fm answered {e.code}. Nothing was changed.')


def plain(s):
    return re.sub(r'[^\w]|_', '', re.sub(r'^the\s+', '', s.lower()))


def tidy(x, act):
    songs = []
    for part in x['sets']['set']:
        for s in part['song']:
            if s.get('name') and not s.get('tape'):
                songs.append({'name': s['name'], **({'by': s['cover']['name']} if s.get('cover') else {}), **({'encore': True} if part.get('encore') else {})})
    d = datetime.datetime.strptime(x['eventDate'], '%d-%m-%Y').date()
    return {'artist': act, 'date': d.isoformat(), 'city': x['venue']['city']['name'], 'url': x['url'], 'songs': songs}


def away(x, day):
    return abs((datetime.date.fromisoformat(x['date']) - day).days)


def look(act, day, city):
    tonight = [x for x in get(artistName=act, date=day.strftime('%d-%m-%Y')) if plain(x['artist']['name']) == plain(act)]
    here = [x for x in tonight if plain(x['venue']['city']['name']) == plain(city)]
    found = [t for t in (tidy(x, act) for x in here) if t['songs']]
    if found:
        return found[0]
    if here:
        others = get(artistMbid=here[0]['artist']['mbid'])
    else:
        others = [x for x in get(artistName=act) if plain(x['artist']['name']) == plain(act)]
        if len({x['artist']['mbid'] for x in others}) != 1:  # two bands share the name, so don't guess
            return None
    near = [t for t in (tidy(x, act) for x in others) if len(t['songs']) > 2 and 0 < away(t, day) <= DAYS]
    return min(near, key=lambda t: away(t, day), default=None)


shows = json.load(open('content/shows.json', encoding='utf-8'))
try:
    old = json.load(open(OUT, encoding='utf-8'))
except FileNotFoundError:
    old = {}
new, today = {}, datetime.date.today()
for s in shows:
    try:
        day = datetime.date.fromisoformat((s.get('date') or '')[:10])
    except ValueError:
        continue
    if day > today or not s.get('id') or not s.get('artist'):
        continue
    acts = [a for a in s.get('headliners') or [] if a] or [s['artist']]
    acts += [a.strip() for a in re.sub(r'\s+and more$', '', s.get('support') or '').split(',') if a.strip()]
    sets = []
    for act in acts:
        had = [x for x in old.get(s['id'], []) if x['artist'] == act and away(x, day) <= DAYS]
        now = look(act, day, s.get('city') or '')
        best = min(([now] if now else []) + had, key=lambda x: away(x, day), default=None)
        if best:
            sets.append(best)
    if sets:
        new[s['id']] = sets
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(new, f, ensure_ascii=False, indent=2)
    f.write('\n')
print(sum(map(len, new.values())), 'sets for', len(new), 'shows')
