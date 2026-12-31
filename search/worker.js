/* Searches setlist.fm for the site and keeps the key private. Runs on Cloudflare Workers, with the key saved there as SETLISTFM_KEY. */
const SITES = /^(https:\/\/redlovespython\.github\.io|http:\/\/localhost(:\d+)?)$/;
const API = 'https://api.setlist.fm/rest/1.0/';
const KEYS = ['artistMbid', 'artistName', 'cityName', 'venueName', 'year', 'p'];

const plain = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* setlist.fm says 404 when it finds nothing. */
async function ask(env, path, q = {}) {
  const url = API + path + (Object.keys(q).length ? '?' + new URLSearchParams(q) : '');
  for (let n = 0; ; n++) {
    const r = await fetch(url, {
      headers: { 'x-api-key': env.SETLISTFM_KEY, Accept: 'application/json' },
      cf: { cacheEverything: true, cacheTtlByStatus: { 200: 3600, 404: 600, '500-599': 0 } },
    });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status !== 429 || n > 1) throw Error(String(r.status));
    await wait(700);
  }
}

function tidy(x) {
  const [d, m, y] = x.eventDate.split('-'),
    c = x.venue?.city || {},
    k = c.country || {};
  return {
    id: x.id,
    artist: x.artist.name,
    date: `${y}-${m}-${d}`,
    venue: x.venue?.name || '',
    city: c.name || '',
    region: ['US', 'CA', 'AU'].includes(k.code) ? c.stateCode || '' : k.name || '',
    url: x.url,
    songs: (x.sets?.set || []).flatMap((s) =>
      s.song
        .filter((t) => t.name && !t.tape)
        .map((t) => ({
          name: t.name,
          ...(t.cover ? { by: t.cover.name } : {}),
          ...(s.encore ? { encore: true } : {}),
        })),
    ),
  };
}

async function page(env, q) {
  const r = await ask(env, 'search/setlists', q);
  if (!r?.setlist?.length) return null;
  const p = +(q.p || 1);
  return {
    shows: r.setlist.map(tidy),
    more: p * r.itemsPerPage < r.total ? String(new URLSearchParams({ ...q, p: p + 1 })) : '',
  };
}

/* setlist.fm wants to know what each word is. Try the band, then the venue, then the city, then a band with a city. */
async function search(env, text) {
  const band = async (t, extra) => {
    const a = (await ask(env, 'search/artists', { artistName: t, sort: 'relevance' }))?.artist || [],
      same = a.filter((x) => plain(x.name) === plain(t));
    return {
      near: a.length > 0,
      hit: same.length
        ? await page(env, {
            ...(same.length === 1 ? { artistMbid: same[0].mbid } : { artistName: t }),
            ...extra,
          })
        : null,
    };
  };
  const whole = await band(text, {});
  if (whole.hit) return whole.hit;
  const year = text.match(/\b(19[5-9]\d|20[0-4]\d)\b/)?.[0],
    t = year ? text.replace(year, '').replace(/\s+/g, ' ').trim() : text,
    extra = year ? { year } : {};
  if (!t) return page(env, { year });
  const b = year ? await band(t, extra) : whole;
  if (b.hit) return b.hit;
  const one =
    (await page(env, { venueName: t, ...extra })) ||
    (b.near && (await page(env, { artistName: t, ...extra }))) ||
    (await page(env, { cityName: t, ...extra }));
  if (one) return one;
  const w = t.split(' ');
  for (let i = w.length - 1; i > 0 && i > w.length - 4; i--) {
    const artistName = w.slice(0, i).join(' '),
      rest = w
        .slice(i)
        .join(' ')
        .replace(/^(in|at)\s+/i, '');
    const r =
      (await page(env, { artistName, cityName: rest, ...extra })) ||
      (await page(env, { artistName, venueName: rest, ...extra }));
    if (r) return r;
  }
  return null;
}

export default {
  async fetch(req, env) {
    const from = req.headers.get('Origin') || '',
      ok = SITES.test(from);
    const say = (o, status = 200) =>
      new Response(JSON.stringify(o), {
        status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': status === 200 ? 'public, max-age=600' : 'no-store',
          Vary: 'Origin',
          ...(ok ? { 'Access-Control-Allow-Origin': from } : {}),
        },
      });
    if (!ok || req.method !== 'GET') return say({ error: 'This only works from the site.' }, 403);
    if (!env.SETLISTFM_KEY) return say({ error: 'Add the SETLISTFM_KEY secret first.' }, 500);
    const u = new URL(req.url).searchParams,
      id = u.get('id'),
      more = u.get('more'),
      q = (u.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    try {
      if (id) {
        const x = /^[0-9a-f]{6,10}$/.test(id) && (await ask(env, 'setlist/' + id));
        return x ? say({ shows: [tidy(x)], more: '' }) : say({ shows: [], more: '' });
      }
      if (more) {
        const o = Object.fromEntries([...new URLSearchParams(more)].filter(([k]) => KEYS.includes(k)));
        return say((await page(env, o)) || { shows: [], more: '' });
      }
      if (q.length < 2) return say({ shows: [], more: '' });
      return say((await search(env, q)) || { shows: [], more: '' });
    } catch (e) {
      return say({ error: 'setlist.fm didn’t answer.' }, e.message === '429' ? 429 : 502);
    }
  },
};
