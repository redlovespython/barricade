/* Everything editable lives in content/: shows.json is the show list, site.json is the wording and colors. */
(async () => {
  const load = (f) =>
    fetch('content/' + f, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw Error(f);
      return r.json();
    });
  let site, showList, setlists;
  try {
    [site, showList, setlists] = await Promise.all([
      load('site.json'),
      load('shows.json'),
      load('setlists.json').catch(() => ({})),
      window.design?.ready,
    ]);
  } catch {
    document.querySelector('#app').innerHTML =
      '<section class="sec" style="padding-top:36px"><h1>The site didn’t load</h1><p style="margin-top:16px">Refresh the page to try again.</p></section>';
    return;
  }
  const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
  /* Known poster sizes, so the page doesn't wait on them. New posters get measured. */
  const sizes = {
    'posters/tax.jpg': [720, 720],
    'posters/lonely.jpg': [720, 720],
    'posters/angel.jpg': [468, 655],
    'posters/univ.jpg': [630, 1000],
    'posters/echo.jpg': [474, 474],
    'posters/pool.jpg': [720, 900],
    'posters/wombo.jpg': [720, 900],
    'posters/wrongs.jpg': [720, 883],
    'posters/honeys.jpg': [720, 900],
    'posters/colin.jpg': [720, 932],
    'posters/uranium.jpg': [720, 956],
    'posters/krooked.jpg': [720, 900],
    'posters/trophy.jpg': [720, 863],
    'posters/action.jpg': [720, 900],
    'posters/knife.jpg': [720, 897],
  };
  /* Reads a poster's size, and picks a page color from it when nobody chose one. */
  const measure = (s) =>
    new Promise((done) => {
      const i = new Image(),
        end = () => done(s);
      setTimeout(end, 6000);
      i.onerror = end;
      i.onload = () => {
        s.w = i.naturalWidth;
        s.h = i.naturalHeight;
        if (!isHex(s.c))
          try {
            const c = document.createElement('canvas'),
              x = c.getContext('2d');
            c.width = c.height = 24;
            x.drawImage(i, 0, 0, 24, 24);
            const d = x.getImageData(0, 0, 24, 24).data,
              m = [0, 0, 0];
            for (let k = 0; k < d.length; k++) if (k % 4 < 3) m[k % 4] += d[k] / 576;
            s.c = '#' + m.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
          } catch {}
        end();
      };
      i.src = s.img;
    });
  const base = await Promise.all(
    (Array.isArray(showList) ? showList : [])
      .filter((s) => s && s.artist && /^\d{4}-\d{2}-\d{2}/.test(s.date || ''))
      .map((s) => {
        const img = String(s.poster || '').replace(/^\//, ''),
          [w, h] = sizes[img] || [0, 0],
          hl = (s.headliners || []).filter(Boolean);
        const o = {
          id: String(s.id || s.artist + '-' + s.date.slice(0, 10))
            .toLowerCase()
            .replace(/[^\w-]+/g, '-'),
          artist: s.artist,
          date: s.date.slice(0, 10),
          venue: s.venue || '',
          city: s.city || '',
          sup: s.support || '',
          note: s.note || '',
          set: (s.tracks || []).filter(Boolean),
          img,
          w,
          h,
          c: isHex(s.color) ? s.color : '',
          listen: /^https?:\/\//.test(s.listen || '') ? s.listen : '',
          ...(hl.length > 1 ? { hl } : {}),
        };
        return img && (!w || !o.c) ? measure(o) : o;
      }),
  );
  const tx = (k) => String(site.text?.[k] ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
  {
    const c = site.colors || {},
      pick = (k, d) => (isHex(c[k]) ? c[k] : d),
      st = document.createElement('style');
    st.textContent = `:root{--pg:light-dark(${pick('light_page', '#ffffff')},${pick('dark_page', '#111111')});--fg:light-dark(${pick('light_text', '#111111')},${pick('dark_text', '#f4f4f4')})}${site.pattern === false ? 'html{background-image:none!important}' : ''}`;
    document.head.append(st);
    if (site.title) document.title = site.title;
    for (const e of document.querySelectorAll('[data-t]'))
      if (site.text?.[e.dataset.t]) e.textContent = site.text[e.dataset.t];
  }
  const $ = (s) => document.querySelector(s),
    esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
  /* c is the page colour for each poster. note says when a cover stands in for a flyer. */
  const pad = (n) => String(n).padStart(2, '0'),
    today = () => {
      const d = new Date();
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
  const day = (d, o = { month: 'long', day: 'numeric', year: 'numeric' }) => {
    const [y, m, n] = d.split('-').map(Number);
    return new Date(y, m - 1, n).toLocaleDateString('en-US', o);
  };
  const isD = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
  /* A festival runs from date to end; a show is one night. */
  const when = (s, long) => {
    if (!s.fest || !isD(s.end) || s.end <= s.date)
      return day(
        s.date,
        long ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' } : undefined,
      );
    const y = s.date.slice(0, 4) === s.end.slice(0, 4),
      m = y && s.date.slice(5, 7) === s.end.slice(5, 7);
    return `${day(s.date, y ? { month: 'long', day: 'numeric' } : undefined)} to ${day(s.end, m ? { day: 'numeric' } : { month: 'long', day: 'numeric' })}, ${s.end.slice(0, 4)}`;
  };
  const days = (s) => {
    if (!s.fest || !isD(s.end) || s.end <= s.date) return [];
    const o = [],
      [y, m, d] = s.date.split('-').map(Number);
    for (let i = 0; i < 14; i++) {
      const t = new Date(y, m - 1, d + i),
        k = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
      if (k > s.end) break;
      o.push(
        t.toLocaleDateString('en-US', { weekday: 'long' }) +
          (s.end.slice(0, 8) === s.date.slice(0, 8) && +s.end.slice(8) - d < 7 ? '' : ' ' + t.getDate()),
      );
    }
    return o;
  };
  const up = (s) => s.date > today(),
    clone = (x) => JSON.parse(JSON.stringify(x));

  /* Diaries: one per person, {logs:{showId:log},going:{showId:true},said:{id:comment}}. null marks something removed. */
  let me = 'me',
    people = { me: {} },
    names = {},
    db = null,
    assets = null,
    downloads = null,
    ready = false,
    canWrite = true,
    saved = false,
    queue = Promise.resolve();
  const LK = 'barricade-diary-3';
  const merge = (a, b) => {
    for (const k in b)
      a[k] =
        b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])
          ? merge(a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k])
          : b[k];
    return a;
  };
  const okShow = (s) =>
    s &&
    typeof s.artist === 'string' &&
    typeof s.venue === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(s.date) &&
    /^[\w-]+$/.test(s.id);
  /* Everything on setlist.fm, through the helper in search/worker.js. site.search holds its address; without one this stays off. */
  const helper = /^(https:\/\/[\w.-]+|http:\/\/localhost:\d+)\/?$/.test(site.search || '') ? site.search : '',
    farSets = {};
  const far = { q: '', rows: [], more: '', st: '' };
  let farT = 0,
    farN = 0;
  const askFar = async (o) => {
    const r = await fetch(helper + '?' + new URLSearchParams(o), { signal: AbortSignal.timeout(20000) }),
      d = await r.json();
    if (!r.ok || !Array.isArray(d.shows)) throw Error(String(r.status));
    const rows = d.shows
      .filter((x) => x && /^[0-9a-f]{6,10}$/.test(x.id) && x.artist && /^\d{4}-\d\d-\d\d$/.test(x.date))
      .map((x) => {
        const id = 'sf-' + x.id;
        const g = (v, n = 200) => String(v ?? '').slice(0, n);
        farSets[id] = {
          region: g(x.region),
          show: {
            id,
            artist: g(x.artist),
            date: x.date,
            venue: g(x.venue),
            city: g(x.city),
            sup: '',
            note: '',
            set: [],
            img: '',
            w: 0,
            h: 0,
            c: '',
            listen: '',
          },
          sets: [
            {
              artist: g(x.artist),
              date: x.date,
              city: g(x.city),
              url: g(x.url, 400),
              songs: (Array.isArray(x.songs) ? x.songs : []).filter((s) => s && typeof s.name === 'string'),
            },
          ],
        };
        return id;
      });
    return { rows, more: typeof d.more === 'string' ? d.more : '' };
  };
  const lookFar = (q, more) => {
    clearTimeout(farT);
    const n = ++farN;
    q = q.trim();
    if (!helper) return;
    if (!more) Object.assign(far, { q, rows: [], more: '', st: q.length > 2 ? 'busy' : '' });
    else far.st = 'more';
    fillFar();
    if (!far.st) return;
    farT = setTimeout(
      async () => {
        try {
          const d = await askFar(more ? { more: far.more } : { q });
          if (n !== farN) return;
          far.rows = [...new Set([...far.rows, ...d.rows])];
          far.more = d.more;
          far.st = 'done';
        } catch {
          if (n !== farN) return;
          far.st = 'fail';
        }
        fillFar();
      },
      more ? 0 : 600,
    );
  };
  /* A show already on the site wins over its copy on setlist.fm. */
  const twinOf = (s) =>
    shows().find((x) => x.date === s.date && !x.fest && bill(x).some((a) => same(a, s.artist)));
  const fillFar = () => {
    for (const box of document.querySelectorAll('[data-far]')) {
      const log = box.dataset.far === 'log',
        typed = $(log ? '#n-q' : '#q')?.value.trim() || '';
      if (!helper || typed.length < 3) {
        box.innerHTML = '';
        continue;
      }
      if (far.q !== typed) {
        lookFar(typed);
        return;
      }
      const seen = new Set(),
        rows = far.rows.flatMap((id) => {
          const f = farSets[id],
            t = twinOf(f.show),
            s = t || f.show;
          if (seen.has(s.id) || (log && up(s))) return [];
          seen.add(s.id);
          return [
            `<li><a href="#${log ? 'log' : 'show'}-${s.id}"><h3>${esc(f.show.artist)}</h3><span>${esc([s.venue, s.city, f.region].filter(Boolean).join(', '))}</span><span class="q">${when(s)}</span></a></li>`,
          ];
        });
      box.innerHTML = `<h2>On setlist.fm</h2>${rows.length ? `<ul class="far">${rows.join('')}</ul>` : ''}${
        far.st === 'busy' || far.st === 'more'
          ? '<p class="q" role="status">Searching…</p>'
          : far.st === 'fail'
            ? `<p role="status">setlist.fm didn’t answer.</p><button type="button" class="btn" data-a="farAgain">Try again</button>`
            : far.more
              ? `<button type="button" class="btn" data-a="farMore">Show more</button>`
              : rows.length
                ? ''
                : '<p role="status">Nothing there by that name. Check the spelling, or try just the band.</p>'
      }`;
    }
  };
  /* Opens a setlist.fm show from its address, and gets the songs for one already in a diary. */
  const tried = {};
  const fetchFar = async (id) => {
    if (!helper || farSets[id] || tried[id]) return;
    tried[id] = 'busy';
    try {
      await askFar({ id: id.slice(3) });
      tried[id] = 'done';
    } catch {
      tried[id] = 'fail';
    }
    if (location.hash.slice(1).replace(/^(show|log)-/, '') === id) draw();
  };
  const customs = () => {
    const m = {};
    for (const p of Object.values(people))
      for (const l of [...Object.values(p.logs || {}), ...Object.values(p.going || {})])
        if (l && okShow(l.show) && (!m[l.show.id] || (+l.show.v || 0) > (+m[l.show.id].v || 0)))
          m[l.show.id] = { sup: '', note: '', city: '', set: [], ...l.show };
    return Object.values(m).filter((s) => !base.some((b) => b.id === s.id));
  };
  const shows = () => [...base, ...customs()],
    show = (id) => shows().find((s) => s.id === id) || farSets[id]?.show;
  const logs = () =>
    Object.entries(people).flatMap(([u, p]) =>
      Object.entries(p.logs || {})
        .filter(([s, l]) => l && show(s))
        .map(([s, l]) => ({
          ...l,
          acts: (Array.isArray(l.acts) ? l.acts : []).filter((a) => a && typeof a.n === 'string'),
          u,
          s,
        })),
    );
  const listed = (id) => base.some((b) => b.id === id);
  const pack = (s) => ({
    ...(s.fest ? { fest: true, end: s.end || s.date } : {}),
    ...(s.v ? { v: s.v } : {}),
    id: s.id,
    artist: s.artist,
    venue: s.venue,
    date: s.date,
    city: s.city || '',
    sup: s.sup || '',
    img: s.img || '',
    w: +s.w || 0,
    h: +s.h || 0,
    c: hex(s),
  });
  /* A picked poster stays in the browser until its show is saved, then uploads. */
  const upImg = async (s) => {
    if (!db || !/^data:/.test(s.img || '')) return;
    if (!ready || !canWrite) throw Error('Saving isn’t available yet. Try again in a moment.');
    const y = Uint8Array.from(atob(s.img.split(',')[1]), (c) => c.charCodeAt());
    try {
      s.img = (await assets.upload(new Blob([y], { type: 'image/jpeg' }))).id;
    } catch (x) {
      throw Error('The picture didn’t upload. ' + (x?.message || 'Try again.'));
    }
  };
  const fixable = (id) => !listed(id) && !!(mine(id) || people[me]?.going?.[id]);
  const mine = (id) => people[me]?.logs?.[id];
  /* Profiles live in the same record as the diary: {prof:{name,city,venue,about,link,pic,top,col}}. col is a colour or the id of a show. */
  const PF = { name: 40, city: 60, venue: 60, about: 240, link: 200 };
  const prof = (u) => {
    const p = people[u]?.prof || {},
      o = {};
    for (const k in PF) o[k] = typeof p[k] === 'string' ? p[k].trim().slice(0, PF[k]) : '';
    for (const k of ['pic', 'top'])
      o[k] = p[k] && typeof p[k].id === 'string' && src({ img: p[k].id }) ? p[k] : null;
    o.col = typeof p.col === 'string' ? p.col : '';
    return o;
  };
  const colOf = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : c && show(c) ? hex(show(c)) : '');
  const web = (l) => {
    try {
      const u = new URL(/^https?:\/\//i.test(l) ? l : 'https://' + l);
      return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username ? u : null;
    } catch {
      return null;
    }
  };
  const ava = (u, z = 40) => {
    const p = prof(u).pic;
    return `<span class="av" style="--s:${z}px">${p ? `<img src="${psrc(p)}" alt="">` : ic('who')}</span>`;
  };
  const near = (a, b) => {
    const [x, y] = [a, b].map((s) =>
      s
        .toLowerCase()
        .split(',')
        .map((z) => z.trim()),
    );
    return !!x[0] && x[0] === y[0] && (!x[1] || !y[1] || x[1] === y[1]);
  };
  const nm = (u) => (u === me ? 'You' : prof(u).name || names[u] || 'Someone');
  const lastFirst = (a, b) => show(b.s).date.localeCompare(show(a.s).date);
  const put = (patch) => {
    /* resolves once stored, rejects with a readable message */
    if (!ready) return Promise.reject(Error('Still connecting. Try that again in a moment.'));
    if (!canWrite) return Promise.reject(Error('You can look around, but you can’t save here yet.'));
    const before = clone(people[me] || {});
    people[me] = merge(clone(before), patch);
    if (!db) {
      try {
        localStorage.setItem(LK, JSON.stringify(people.me));
        return Promise.resolve();
      } catch {
        people[me] = before;
        return Promise.reject(Error('This browser is out of space for saving.'));
      }
    }
    const w = queue.then(async () => {
      const r = db.doc('diaries/' + me);
      if (saved) await r.update(patch);
      else {
        await r.set(clone(people[me]));
        saved = true;
      }
    });
    queue = w.catch(() => {});
    return w.catch(() => {
      people[me] = before;
      throw Error('That didn’t save. Check your connection and try again.');
    });
  };

  const ic = (n, c = '') =>
    `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${{ l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', dots: 'M5 12h.01M12 12h.01M19 12h.01', find: 'M8.500 4.200l5.400-.4 4 4-.3 5.600-4 4.200-5.500-.2-3.900-4 .2-5.300zM16.300 16.300L21 21', say: 'M4 5h16v11H11l-4.500 4v-4H4z', pin: 'M12 21L5.200 12l.6-6L10 3l5.200.3L19 6.800l-.6 5.400zM10.200 7.800l3.600-.2.2 3.400-3.700.2z', link: 'M10 5H4.500v14.500H19V14M13.500 4H20v6.500M19.500 4.500L10.500 13.500', cam: 'M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4zM9.200 10.400l5.300-.4.400 5.600-5.500.4z', play: 'M8 5.500v13l10.500-6.500z', yes: 'M5 12.500l4.500 4.500L19 7', pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', bin: 'M5 7h14M10 4h4M7 7l1 13h8l1-13', add: 'M12 5v14M5 12h14', who: 'M9 3.800l6-.3 1.200 5.200-2.200 3.600-4.400-.2-2-3.500zM4.500 20.500l1.200-4.700 6.300-1.300 6.500 1.500 1 4.500', house: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6', star: 'M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z', crop: 'M7 2.500V17h14.500M2.500 7H17v14.500', tune: 'M9 18V6l10-2v12M9 18l-.4 2.300-4.300.4-.3-4.500 5-.4zM19 16l-.4 2.300-4.300.4-.3-4.500 5-.4z' }[n]}"${n === 'dots' ? ' stroke-width="3"' : ''}/></svg>`;
  /* Posters and page colour */
  const src = (s) =>
    /^posters\/[\w ()-][\w. ()-]*\.(jpe?g|png|webp|gif|avif)$/i.test(s.img)
      ? s.img
      : /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(s.img)
        ? s.img
        : /^[\w-]{6,}$/.test(s.img || '')
          ? '/_blob/' + s.img
          : '';
  const ar = (s) => (+s.w > 0 && +s.h > 0 ? Math.min(2, Math.max(0.4, s.w / s.h)) : 0.8);
  const hex = (s) => (/^#[0-9a-f]{6}$/i.test(s?.c) ? s.c : '#d9d9d6'),
    rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) =>
    c
      .map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const poster = (s, lazy = 1) =>
    src(s)
      ? `<img src="${src(s)}" width="${+s.w}" height="${+s.h}" alt="${esc(s.artist)}, ${esc(s.venue)}" ${lazy ? 'loading="lazy"' : ''} draggable="false" data-p="${s.id}">`
      : `<svg viewBox="0 0 200 250" role="img" aria-label="${esc(s.artist)}" data-p="${s.id}"><path fill="#f4f4f2" d="M0 0h200v250H0z"/>${s.artist
          .split(/\s+/)
          .slice(0, 6)
          .map(
            (w, i) =>
              `<text x="13" y="${40 + i * 31}" font-size="32" font-weight="500" letter-spacing="-1" fill="#111" font-family="Host Grotesk,Helvetica,sans-serif" ${w.length > 9 ? 'textLength="174" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(w)}</text>`,
          )
          .join(
            '',
          )}<text x="13" y="236" font-size="11" fill="#111" font-family="Host Grotesk,Helvetica,sans-serif">${when(s)}</text></svg>`;
  const paint = (c) => {
    const r = document.documentElement;
    if (!c) {
      r.style.cssText = '';
      delete r.dataset.ink;
      return;
    }
    const dark = lum(c) < 0.19,
      k = dark ? 'w' : 'b';
    if (r.dataset.ink !== k) r.dataset.ink = k;
    r.style.setProperty('--pg', `rgb(${c.map(Math.round)})`);
    r.style.setProperty('--fg', dark ? '#fff' : '#111');
    r.style.colorScheme = dark ? 'dark' : 'light';
  };

  /* Who played: the headliner first, then everyone else on the bill */
  const bill = (s) => [
    ...(s.fest ? [] : s.hl || [s.artist]),
    ...String(s.sup || '')
      .replace(/ and more$/, '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ];
  const hash = (c) => {
      let h = 5381;
      for (const x of c) h = ((h * 33) ^ x.charCodeAt()) >>> 0;
      return h.toString(36);
    },
    ah = (n) => 'a-' + hash(n.toLowerCase());
  const al = (n) => `<a class="ln" href="#${ah(n)}">${esc(n)}</a>`;
  const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase(),
    others = (s) => (s.fest ? bill(s) : bill(s).slice(1));
  const acts = (l) =>
    [...bill(show(l.s)), ...(l.acts || []).map((a) => a.n)].filter(
      (n, i, a) => a.findIndex((x) => same(x, n)) === i,
    );
  const actR = (l, n) =>
    !show(l.s).fest && same(bill(show(l.s))[0], n) ? +l.r : +(l.acts || []).find((a) => same(a.n, n))?.r || 0;
  const listen = (n, u) =>
    `<a class="btn" href="${u ? esc(u) : 'https://open.spotify.com/search/' + encodeURIComponent(n)}" target="_blank" rel="noopener" aria-label="${u ? 'Listen to' : 'Look up'} ${esc(n)}${u ? '' : ' on Spotify'}">${ic('play')}${u ? 'Listen' : 'Find on Spotify'}</a>`;
  const psrc = (p) => src({ img: p.id }),
    okP = (l) => (Array.isArray(l.pics) ? l.pics : []).filter((p) => p && psrc(p));
  const pics = (l, who) => {
    const P = okP(l);
    return P.length
      ? `<div class="pho">${P.map((p, i) => (p.k === 'v' ? `<video src="${psrc(p)}" style="--ar:${ar(p)}" controls playsinline preload="metadata" aria-label="Clip by ${esc(who)}"></video>` : `<button data-a="zoom" data-v="${psrc(p)}" style="--ar:${ar(p)}" aria-label="Open photo ${i + 1}"><img src="${psrc(p)}" alt="Photo by ${esc(who)}" loading="lazy"></button>`)).join('')}</div>`
      : '';
  };
  const both = (u) =>
    logs()
      .filter((l) => l.u === u && mine(l.s))
      .map((l) => ({ s: show(l.s), a: +mine(l.s).r, b: +l.r }));

  let busy = 0,
    at = 2,
    q = '',
    drafts = {},
    said = {},
    dq = '',
    sort = 'new';
  const fresh0 = {},
    shelf = () => LK + '-draft-' + me;
  const touched = (id) => JSON.stringify(drafts[id]) !== fresh0[id];
  const stow = () => {
    if (!ready) return;
    const o = {};
    for (const k in drafts)
      if (
        k === 'new'
          ? Object.values(drafts.new || {}).some(Boolean)
          : ['made', 'want', 'city'].includes(k) || touched(k)
      )
        o[k] = drafts[k];
    try {
      Object.keys(o).length
        ? localStorage.setItem(shelf(), JSON.stringify(o))
        : localStorage.removeItem(shelf());
    } catch {}
  };
  const unstow = () => {
    try {
      const o = JSON.parse(localStorage.getItem(shelf()));
      if (o && typeof o === 'object') drafts = { ...o, ...drafts };
    } catch {}
  };
  let st;
  const stowSoon = () => {
    clearTimeout(st);
    st = setTimeout(stow, 300);
  };
  addEventListener('pagehide', stow);
  const place = (s) => esc(s.venue) + (s.city ? ', ' + esc(s.city) : '');
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
  const goers = (id) =>
    !up(show(id))
      ? []
      : Object.keys(people)
          .filter((u) => u !== me && people[u].going?.[id])
          .map((u) => esc(nm(u)));
  const action = (s) =>
    up(s)
      ? `<button class="go" id="go-${s.id}" data-a="going" data-v="${s.id}" aria-pressed="${!!people[me]?.going?.[s.id]}">${people[me]?.going?.[s.id] ? ic('yes') + 'You’re going' : 'I’m going'}</button>`
      : `<a class="go" href="#log-${s.id}">${mine(s.id) ? 'Edit your entry' : 'I was there'}</a>`;
  const caption = (s) => {
    const g = goers(s.id);
    return `<div><h1>${esc(s.artist)}</h1><p>${place(s)}<br>${when(s)}${g.length ? `<br>${list(g)} ${g.length > 1 ? 'are' : 'is'} going` : ''}</p></div><div class="do">${action(s)}<span><button class="ib on" id="prev" data-a="step" data-v="-1" aria-label="Previous poster">${ic('l')}</button><button class="ib on" id="next" data-a="step" data-v="1" aria-label="Next poster">${ic('r')}</button></span></div>`;
  };
  const gal = (a) =>
    a
      .map(
        (s) =>
          `<li style="--ar:${ar(s)}"><a href="#show-${s.id}">${poster(s)}<h3>${esc(s.artist)}</h3><p class="sm q">${esc(s.venue)}<br>${when(s)}</p></a></li>`,
      )
      .join('');
  const found = () => {
    const k = q.trim().toLowerCase(),
      f = shows().filter((s) => [s.artist, s.sup, s.venue, s.city].join(' ').toLowerCase().includes(k)),
      p = f.filter((s) => !up(s)).sort((a, b) => b.date.localeCompare(a.date)),
      n = f.filter(up).sort((a, b) => a.date.localeCompare(b.date));
    return (
      (n.length ? `<h2>Coming up</h2><ul class="gal">${gal(n)}</ul>` : '') +
        (p.length
          ? `<h2 style="margin-top:${n.length ? 72 : 0}px">Already happened</h2><ul class="gal">${gal(p)}</ul>`
          : '') ||
      (helper && k.length > 2
        ? ''
        : `<p class="empty">No shows match that.</p><a class="btn" href="#log">${ic('add')}Add the show</a>`)
    );
  };
  const comments = (l) =>
    Object.entries(people)
      .flatMap(([u, p]) =>
        Object.entries(p.said || {})
          .filter(([, c]) => c && c.to === l.u && c.s === l.s)
          .map(([id, c]) => ({ ...c, id, u })),
      )
      .sort((a, b) => a.at - b.at);
  const news = () =>
    logs()
      .filter((l) => l.u === me)
      .flatMap((l) => comments(l).filter((c) => c.u !== me && c.at > (people[me].read?.[l.s] || 0)));
  const seen = (id) => {
    const n = news().filter((c) => c.s === id);
    if (n.length && ready && canWrite)
      put({ read: { [id]: Math.max(Date.now(), ...n.map((c) => c.at)) } }).then(badge, () => {});
  };
  /* Cities someone follows. Their profile city counts until they turn it off (null). */
  const ck = (c) => 'c' + hash(c.toLowerCase().trim());
  const cities = () => {
    const m = people[me]?.cities || {},
      o = Object.entries(m)
        .filter(([, v]) => v && typeof v.n === 'string')
        .sort((a, b) => a[1].at - b[1].at)
        .map(([k, v]) => ({ k, n: v.n })),
      h = prof(me).city;
    if (h && m[ck(h)] === undefined && !o.some((c) => near(c.n, h))) o.unshift({ k: ck(h), n: h });
    return o;
  };
  const coming = (c) =>
    shows()
      .filter((s) => up(s) && s.city && near(s.city, c))
      .sort((a, b) => a.date.localeCompare(b.date));
  const asked = () =>
    Object.keys(people[me]?.going || {})
      .filter((k) => people[me].going[k] && show(k) && !up(show(k)) && !mine(k))
      .map(show);
  const unseen = () => {
    const S = people[me]?.seen || {};
    return [
      ...new Set([
        ...cities()
          .flatMap((c) => coming(c.n))
          .map((s) => 'c-' + s.id),
        ...asked().map((s) => 'h-' + s.id),
      ]),
    ].filter((k) => !S[k]);
  };
  const lit = new Set();
  const markAll = () => {
    const U = unseen(),
      N = news();
    U.forEach((k) => lit.add(k));
    N.forEach((c) => lit.add(c.id));
    if (!(U.length + N.length) || !ready || !canWrite) return;
    const p = {};
    if (U.length) p.seen = Object.fromEntries(U.map((k) => [k, Date.now()]));
    if (N.length)
      p.read = Object.fromEntries(
        N.map((c) => [c.s, Math.max(Date.now(), ...N.filter((x) => x.s === c.s).map((x) => x.at))]),
      );
    put(p).then(badge, () => {});
  };
  const alerts = () => {
    if (!ready)
      return `<section class="sec" style="padding-top:36px"><h1>${tx('alerts_title')}</h1><p style="margin-top:16px">Opening your notifications…</p></section>`;
    const R = logs()
        .filter((l) => l.u === me)
        .flatMap((l) => comments(l).filter((c) => c.u !== me))
        .sort((a, b) => b.at - a.at)
        .slice(0, 20),
      A = asked(),
      C = cities(),
      n = (k) => (lit.has(k) ? 'class="new"' : '');
    const row = (s, h, k, b, sub, x) =>
      `<li><a href="#${h}${s.id}" tabindex="-1" aria-hidden="true">${poster(s)}</a><a href="#${h}${s.id}"><b ${n(k)}>${b}</b><br><span class="sm q">${sub}</span></a>${x}</li>`;
    return `<section class="sec" style="padding-top:36px"><div class="nt"><h1>${tx('alerts_title')}</h1>
${A.length ? `<section><h2>${tx('log_rating')}</h2><ul>${A.map((s) => row(s, 'log-', 'h-' + s.id, esc(s.artist), `${esc(s.venue)}, ${when(s)}`, `<a class="btn" href="#log-${s.id}" aria-label="Rate ${esc(s.artist)}">Rate it</a>`)).join('')}</ul></section>` : ''}
${R.length ? `<section><h2>Replies</h2><ul>${R.map((c) => row(show(c.s), 'show-', c.id, `${esc(nm(c.u))} on ${esc(show(c.s).artist)}`, esc(c.t), '')).join('')}</ul></section>` : ''}
<section><h2 style="margin-bottom:8px">${tx('cities_title')}</h2><p class="q">${tx('cities_help')}</p><form data-city="1" class="row" style="margin-top:16px"><label class="fld sugw" style="flex:1">${ic('pin')}<input type="text" id="ct" data-sug="towns" maxlength="60" autocomplete="off" aria-label="Follow a city" placeholder="Add a city" value="${esc(drafts.city)}"></label><button class="btn">Follow</button></form>
${C.map((c) => {
  const S = coming(c.n);
  return `<div class="ch"><h3>${esc(c.n)}</h3><button class="ib" data-a="uncity" data-v="${c.k}" aria-label="Stop following ${esc(c.n)}">${ic('x')}</button></div>${
    S.length
      ? `<ul>${S.map((s) => {
          const g = !!people[me]?.going?.[s.id];
          return row(
            s,
            'show-',
            'c-' + s.id,
            esc(s.artist),
            `${esc(s.venue)}<br>${when(s)}`,
            `<button class="btn" id="ng-${c.k}-${s.id}" data-a="going" data-v="${s.id}" aria-pressed="${g}" aria-label="${g ? 'You’re going to' : 'I’m going to'} ${esc(s.artist)}">${g ? ic('yes') + 'Going' : 'I’m going'}</button>`,
          );
        }).join('')}</ul>`
      : '<p class="q">Nothing coming up yet.</p>'
  }`;
}).join('')}</section></div></section>`;
  };
  const badge = () => {
    const n = news().length + unseen().length,
      a = $('.bell');
    a.querySelector('.dot')?.remove();
    if (n) a.insertAdjacentHTML('beforeend', `<span class="dot">${n > 99 ? '99+' : n}</span>`);
    a.setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
  };
  const reply = (k, to) =>
    `<form data-k="${esc(k)}"><input type="text" id="c-${esc(k)}" data-c="${esc(k)}" aria-label="${to}" placeholder="Write a reply" maxlength="400" autocomplete="off" value="${esc(said[k])}"><button class="btn">Send</button></form>`;
  /* Replies stay folded in the diary and open on a show's own page. */
  const opened = new Set();
  addEventListener(
    'toggle',
    (e) => {
      const m = e.target;
      if (m.matches?.('.menu')) {
        m.classList.remove('up');
        if (
          m.open &&
          m.lastElementChild.getBoundingClientRect().bottom > innerHeight - (innerWidth < 721 ? 76 : 10)
        )
          m.classList.add('up');
      }
      const k = m.dataset?.o;
      if (k) opened[e.target.open ? 'add' : 'delete'](k);
    },
    true,
  );
  const thread = (l, full) => {
    const k = l.u + '|' + l.s,
      C = comments(l),
      mineOnly = l.u === me && !C.some((c) => c.u !== me);
    if (l.u === me && !C.length) return '';
    return `<details class="cm" data-o="${esc(k)}" ${(full && C.length) || opened.has(k) || said[k] ? 'open' : ''}><summary>${ic('say')}${C.length ? `${C.length} ${C.length > 1 ? 'replies' : 'reply'}` : 'Reply'}</summary>${C.length ? `<ul>${C.map((c) => `<li>${ava(c.u, 32)}<div><b class="lk">${esc(nm(c.u))}</b><br>${esc(c.t)}</div>${c.u === me ? `<button class="ib" data-a="unsay" data-v="${esc(c.id)}" aria-label="Remove your reply">${ic('x')}</button>` : ''}</li>`).join('')}</ul>` : ''}${mineOnly ? '' : reply(k, l.u === me ? 'Reply on your entry' : 'Reply to ' + esc(nm(l.u)))}</details>`;
  };
  const more = (l) =>
    l.u !== me
      ? ''
      : `<details class="menu"><summary class="ib" aria-label="Options for your ${esc(show(l.s).artist)} entry">${ic('dots')}</summary><div><a href="#log-${l.s}">${ic('pen')}Edit</a><button data-a="pin" data-v="${l.s}">${ic('star')}${people[me]?.pins?.[l.s] ? 'Unpin from profile' : 'Pin to profile'}</button><button data-a="del" data-v="${l.s}">${ic('bin')}Delete</button></div></details>`;
  const num = (l) => `<span class="num" aria-label="${+l.r} out of 5">${(+l.r).toFixed(1)}</span>`;
  const byDay = (s, a) => {
    const D = days(s),
      g = [
        ...D.map((n, i) => [n, a.filter((x) => x.d === i)]),
        ['', a.filter((x) => !(x.d >= 0 && x.d < D.length))],
      ];
    return g.filter((x) => x[1].length);
  };
  const sets = (l) => {
    const g = byDay(show(l.s), l.acts);
    return g.length
      ? `<div class="sets">${g
          .map(
            ([n, a]) =>
              `${n ? `<h3>${n}</h3>` : ''}<ul>${[...a]
                .sort((x, y) => (+y.r || 0) - (+x.r || 0))
                .map(
                  (x) =>
                    `<li><a href="#${ah(x.n)}">${esc(x.n)}</a><span>${+x.r ? (+x.r).toFixed(1) : 'Saw them'}</span></li>`,
                )
                .join('')}</ul>`,
          )
          .join('')}</div>`
      : '';
  };
  const entry = (l, full) => {
    const s = show(l.s),
      d = [
        ['Sound', l.snd && (+l.snd).toFixed(1)],
        ['Crowd', l.crd && (+l.crd).toFixed(1)],
        ...(s.fest ? [] : l.acts || []).filter((a) => a.r).map((a) => [a.n, (+a.r).toFixed(1)]),
        ['Best song', l.best],
        ['Spot', l.spot],
      ].filter((x) => x[1]);
    return `${l.text ? `<p class="say">${esc(l.text)}</p>` : ''}${d.length ? `<dl class="fx">${d.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${s.fest ? sets(l) : ''}${
      full
        ? pics(l, nm(l.u))
        : pics(l, nm(l.u))
            .replace('class="pho"', 'class="strip"')
            .replace(/ controls/g, ' muted')
    }${l.u === me && l.later ? `<a class="btn" style="margin-top:16px" href="#log-${l.s}">${ic('pen')}Finish writing</a>` : ''}${thread(l, full)}`;
  };
  const diary = (L, by) =>
    `<div class="ents">${L.map((l) => {
      const s = show(l.s);
      return `<article class="ent"><a href="#show-${s.id}" style="--ar:${ar(s)}">${poster(s)}</a><div>${by ? `<a class="by" href="#${uh(l.u)}">${ava(l.u, 32)}${esc(nm(l.u))}</a>` : ''}<div class="hd"><div><h2><a href="#show-${s.id}">${esc(s.artist)}</a></h2><p class="sm q" style="margin-top:5px">${place(s)}<br>${when(s)}</p></div>${num(l)}${more(l)}</div>${entry(l)}</div></article>`;
    }).join('')}</div>`;
  /* Setlists from setlist.fm, looked up by .github/setlists.py. When nobody has added the night itself, it's the nearest one. */
  const played = (id) => (Array.isArray(setlists?.[id]) ? setlists[id] : farSets[id]?.sets || []);
  const setsFor = (s) =>
    played(s.id)
      .map((x, i) => {
        const same = x.date === s.date,
          link = /^https:\/\/www\.setlist\.fm\//.test(x.url) ? esc(x.url) : 'https://www.setlist.fm';
        if (!x.songs.length)
          return up(s)
            ? ''
            : `<p style="margin-top:34px">Nobody has added the songs yet. <a class="lk" href="${link}" target="_blank" rel="noopener">Add them on setlist.fm</a></p>`;
        return `<details class="played" ${same && !i ? 'open' : ''}><summary><h2>What ${esc(x.artist)} played${same ? '' : ` in ${esc(x.city)}`}</h2></summary>${same ? '' : `<p class="q">That was ${day(x.date)}. This night’s set isn’t on setlist.fm yet.</p>`}<ol class="trk">${x.songs.map((t) => `<li>${esc(t.name)}${t.by || t.encore ? ` <span class="q">${[t.by && esc(t.by) + ' cover', t.encore && 'encore'].filter(Boolean).join(', ')}</span>` : ''}</li>`).join('')}</ol><p class="q"><a href="${link}" target="_blank" rel="noopener">See it on setlist.fm</a></p></details>`;
      })
      .join('');
  const uh = (u) => 'u-' + hash(u);

  const view = {
    home() {
      const s = shows();
      at = Math.min(at, s.length - 1);
      const f = logs()
        .filter((l) => l.u !== me)
        .sort(lastFirst)
        .slice(0, 4);
      return `${ready && !logs().some((l) => l.u === me) ? '<p class="hi">Keep a diary of the shows you go to, and see what your friends thought.</p>' : ''}<div class="rail" id="rail" tabindex="0" aria-label="Posters, use the left and right arrow keys">${s.map((s, i) => `<a href="#show-${s.id}" data-i="${i}" style="--ar:${ar(s)}" tabindex="-1" draggable="false">${poster(s, i > 5)}</a>`).join('')}</div><div class="cap" id="cap">${caption(s[at])}</div>
${f.length ? `<section class="sec"><h2>From your friends</h2>${diary(f, 1)}</section>` : ''}
<section class="sec"><div class="bar"><h2>Find a show</h2><label class="fld" style="flex:0 1 380px">${ic('find')}<input type="search" id="q" aria-label="Search shows" placeholder="Search bands, venues, cities" value="${esc(q)}"></label></div><div id="res">${found()}</div><div class="farbox" data-far="show"></div></section>`;
    },
    show(id) {
      const s = show(id);
      if (!s) return lost();
      const L = logs().filter((l) => l.s === id),
        av = (k) => {
          const a = L.map((l) => +l[k]).filter(Boolean);
          return a.length > 1 ? (a.reduce((x, y) => x + y) / a.length).toFixed(1) : '';
        },
        g = goers(id);
      paint(rgb(hex(s)));
      return `<div class="one"><div class="pic" style="--ar:${ar(s)}">${poster(s, 0)}</div><div><div class="hdx"><h1>${esc(s.artist)}</h1>${fixable(id) ? `<details class="menu"><summary class="ib" aria-label="Show options">${ic('dots')}</summary><div><button data-a="fix" data-v="${id}">${ic('pen')}Fix show details</button></div></details>` : ''}</div><p class="facts">${place(s)}<br>${when(s, 1)}${others(s).length ? `<br>with ${list(others(s).map(al))}${/ and more$/.test(s.sup) ? ' and more' : ''}` : ''}</p>${goers(id).length ? `<p style="margin:-8px 0 22px">${list(g)} ${g.length > 1 ? 'are' : 'is'} going</p>` : ''}<div class="do">${action(s)}${s.fest ? '' : `${listen(bill(s)[0], s.listen)}<a class="btn" href="#${ah(bill(s)[0])}">More shows</a>`}</div>${wanted(s) ? `<p style="margin-top:22px">${wanted(s)}</p>` : ''}${s.note ? `<p class="hint" style="max-width:44ch;margin-top:22px">${esc(s.note)}</p>` : ''}
<div class="logs">${av('r') ? `<p class="avg"><span class="num">${av('r')}</span> average from ${L.length} people</p>` : ''}${L.map((l) => `<article class="log"><div class="top"><a class="by" href="#${l.u === me ? 'diary' : uh(l.u)}">${ava(l.u)}${esc(nm(l.u))}</a>${num(l)}${more(l)}</div>${entry(l, 1)}</article>`).join('')}</div>
${setsFor(s)}${s.set.length ? `<h2>On the album</h2><ol class="trk">${s.set.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}</div></div>`;
    },
    diary() {
      return book(me);
    },
    friends() {
      const o = Object.keys(people).filter(
        (u) =>
          u !== me &&
          (Object.values(people[u].logs || {}).some(Boolean) || Object.values(prof(u)).some(Boolean)),
      );
      return `<section class="sec" style="padding-top:36px"><h1 style="margin-bottom:36px">${tx('friends_title')}</h1>${
        o.length
          ? o
              .map((u) => {
                const L = logs()
                    .filter((l) => l.u === u)
                    .sort(lastFirst),
                  n = both(u).length;
                return `<div class="fr"><a class="by" href="#${uh(u)}">${ava(u, 58)}<span>${esc(nm(u))}<small>${[prof(u).city && esc(prof(u).city), `${L.length} show${L.length === 1 ? '' : 's'}`, n && `${n} in common`].filter(Boolean).join(', ')}</small></span></a>${
                  L.length
                    ? `<div class="row1">${L.slice(0, 12)
                        .map((l) => show(l.s))
                        .map((s) => `<a href="#show-${s.id}" style="--ar:${ar(s)}">${poster(s)}</a>`)
                        .join('')}</div>`
                    : ''
                }</div>`;
              })
              .join('') + `<p class="hint">${tx('friends_help')}</p>`
          : `<p class="empty">${ready ? tx('friends_empty') : 'Opening diaries…'}</p>`
      }</section>`;
    },
    profile() {
      if (!ready)
        return '<section class="sec" style="padding-top:36px"><h1>Your profile</h1><p style="margin-top:16px">Opening your profile…</p></section>';
      if (!drafts.prof) {
        drafts.prof = clone(prof(me));
        fresh0.prof = JSON.stringify(drafts.prof);
      }
      const f = drafts.prof,
        c = colOf(f.col),
        S = [
          ...new Set(
            logs()
              .filter((l) => l.u === me)
              .sort(lastFirst)
              .map((l) => l.s),
          ),
        ].map(show);
      if (c || S[0]) paint(rgb(c || hex(S[0])));
      const T = (k, l, ph, x = '') =>
          `<div><label for="p-${k}">${l}</label><div class="sugw"><input type="text" id="p-${k}" data-pf="${k}" maxlength="${PF[k]}" placeholder="${esc(ph)}" value="${esc(f[k])}" ${x}></div></div>`,
        file = (k) =>
          `<input type="file" class="vh" id="p-${k}" data-pic="${k}" accept="image/*" ${busy ? 'disabled' : ''}>`,
        own = /^#/.test(f.col) && !['#ffffff', '#111111'].includes(f.col);
      const B = (v, c, l) =>
        `<button type="button" id="pc-${v.replace('#', '') || 0}" data-a="tint" data-v="${v}" style="--c:${c}" aria-pressed="${f.col === v}" aria-label="${l}" title="${l}"></button>`;
      return `<section class="sec" style="padding-top:20px"><form class="f" data-pf="1" novalidate style="max-width:680px;margin:0 auto"><div class="hdx"><h1>Edit profile</h1><button type="button" class="ib on" data-a="cancel" aria-label="Cancel">${ic('x')}</button></div>
${
  !db || assets
    ? `<div class="edc">${f.top ? `<img src="${psrc(f.top)}" alt="Your cover"><div class="tr"><button type="button" class="ib" data-a="recrop" data-v="top" aria-label="Crop cover">${ic('crop')}</button><button type="button" class="ib" data-a="unface" data-v="top" aria-label="Remove cover">${ic('x')}</button></div>` : ''}<div><label class="btn">${file('top')}${ic('cam')}${f.top ? 'Change cover' : 'Add a cover'}</label></div></div>
<div class="edp"><label class="ed">${file('pic')}<span class="av">${f.pic ? `<img src="${psrc(f.pic)}" alt="Your photo">` : ''}<span>${ic('cam')}</span></span><b class="vh">${f.pic ? 'Change your photo' : 'Add a photo'}</b></label>${f.pic ? `<button type="button" class="btn" data-a="recrop" data-v="pic" aria-label="Crop photo">${ic('crop')}Crop</button><button type="button" class="btn" data-a="unface" data-v="pic" aria-label="Remove photo">Remove</button>` : ''}</div>`
    : ''
}
<div class="two2">${T('name', 'Name', names[me] || '', 'autocomplete="nickname"')}${T('city', 'City', '', 'data-sug="towns" autocomplete="off"')}${T('venue', 'Usual venue', '', 'data-sug="rooms" autocomplete="off"')}${T('link', 'Link', 'bandcamp.com/you', 'inputmode="url" autocapitalize="off" autocomplete="off"')}</div>
<label for="p-about">About</label><textarea id="p-about" data-pf="about" rows="3" maxlength="${PF.about}">${esc(f.about)}</textarea>
<span class="lab">Page color</span><div class="sp" style="margin-top:12px"><button type="button" id="pc-0" data-a="tint" data-v="" aria-pressed="${!f.col}">Match my latest show</button></div><div class="sws">${S.map((s) => B(s.id, hex(s), `From ${esc(s.artist)}, ${when(s)}`)).join('')}${B('#ffffff', '#ffffff', 'White')}${B('#111111', '#111111', 'Black')}<label class="sw" style="--c:${own ? f.col : 'transparent'}" title="Choose your own">${own ? '' : ic('add')}<input type="color" id="p-col" aria-label="Choose your own color" ${own ? 'data-on' : ''} value="${c || (S[0] ? hex(S[0]) : '#111111')}"></label></div><p class="hint" id="cn">${f.col && !/^#/.test(f.col) && show(f.col) ? `From the ${esc(show(f.col).artist)} poster` : S.length ? 'The first few come from posters in your diary.' : ''}</p>
<div class="save"><p class="err" id="err" role="alert"></p><div><button class="go" ${busy ? 'disabled' : ''}>Save profile</button><button type="button" class="btn" data-a="cancel">Cancel</button></div></div></form></section>`;
    },
    pick() {
      if (drafts.new?.edit) delete drafts.new;
      const n = (drafts.new ??= { q: '', artist: '', venue: '', date: '', img: '' });
      return `<section class="sec" style="padding-top:36px">${ready && !canWrite ? '<p style="margin-bottom:26px;max-width:44ch">You can look around, but you can’t save here yet.</p>' : ''}<form class="f" data-n="1" novalidate style="max-width:none"><h1 style="margin-bottom:24px">${tx('log_title')}</h1><label class="fld" style="max-width:680px">${ic('find')}<input type="search" class="big" id="n-q" data-n="q" maxlength="60" autocomplete="off" aria-label="Who did you see?" placeholder="Band, artist or venue" value="${esc(n.q)}"></label><div class="res" id="picks" style="margin-top:22px">${picks()}</div><div class="farbox" data-far="log"></div><div class="res" id="own" style="margin-top:22px">${own()}</div></form></section>`;
    },
    fresh() {
      const n = (drafts.new ??= { q: '', artist: '', venue: '', date: '', img: '' });
      return `<section class="sec" style="padding-top:36px"><form class="f" data-n="1" novalidate style="max-width:680px;margin:0 auto"><div class="hdx"><h1>${n.edit ? 'Fix show details' : `Add a ${n.fest ? 'festival' : 'show'}`}</h1><button type="button" class="ib on" data-a="cancel" aria-label="Cancel">${ic('x')}</button></div><div class="sp" ${n.edit ? 'hidden' : ''} style="margin-top:16px"><button type="button" id="k-0" data-a="kind" data-v="" aria-pressed="${!n.fest}">One show</button><button type="button" id="k-1" data-a="kind" data-v="1" aria-pressed="${!!n.fest}">Festival</button></div><label for="n-artist">${n.fest ? 'Festival' : 'Band or artist'}</label><input type="text" id="n-artist" data-n="artist" maxlength="60" value="${esc(n.artist)}">${n.fest ? '' : `<label for="n-sup">Who else played? (optional)</label><input type="text" id="n-sup" data-n="sup" maxlength="200" placeholder="Separate names with commas" value="${esc(n.sup)}">`}<label for="n-venue">${n.fest ? 'Where' : 'Venue'}</label><div class="sugw"><input type="text" id="n-venue" data-n="venue" data-sug="rooms" autocomplete="off" maxlength="60" value="${esc(n.venue)}"></div><label for="n-city">City</label><div class="sugw"><input type="text" id="n-city" data-n="city" data-sug="towns" autocomplete="off" maxlength="60" value="${esc(n.city)}"></div><label for="n-date">${n.fest ? 'First day' : 'Date'}</label><input type="date" id="n-date" data-n="date" value="${esc(n.date)}">${n.fest ? `<label for="n-end">Last day</label><input type="date" id="n-end" data-n="end" value="${esc(n.end)}">` : ''}
${!db || assets ? `<span class="lab">Poster, flyer or a photo from the night</span>${n.img ? `<img src="${src(n)}" alt="Your picture" style="height:200px;margin-top:14px">` : ''}<label class="btn" style="margin-top:14px"><input type="file" class="vh" id="n-img" accept="image/*">${ic('cam')}${n.img ? 'Change picture' : 'Add a picture'}</label>` : ''}<div class="save"><p class="err" id="err" role="alert"></p><div><button class="go">${n.edit ? 'Save changes' : 'Continue'}</button><button type="button" class="btn" data-a="cancel">Cancel</button></div></div></form></section>`;
    },
    log(id) {
      const s = show(id) || (drafts.made?.id === id && drafts.made);
      if (!s || up(s)) return lost();
      paint(rgb(hex(s)));
      if (!ready)
        return `<div class="one logging"><div class="pic" style="--ar:${ar(s)}">${poster(s, 0)}</div><div><h1>${esc(s.artist)}</h1><p class="q">Opening your diary…</p></div></div>`;
      const o = clone(mine(id) || {}),
        had = !!drafts[id],
        f = (drafts[id] ??= { r: 0, snd: 0, crd: 0, spot: '', best: '', text: '', ...o });
      f.acts ??= [];
      f.pics ??= [];
      for (const n of others(s)) if (!f.acts.some((a) => same(a.n, n))) f.acts.push({ n, r: 0 });
      if (!had) fresh0[id] = JSON.stringify(f);
      const R = (k, l, c = '') =>
        `<div class="rt ${c}"><label for="f-${k}">${l}</label><output id="o-${k}">${f[k] ? (+f[k]).toFixed(1) : ''}</output><input type="range" id="f-${k}" data-f="${k}" min="0" max="5" step=".5" value="${+f[k]}" style="--p:${f[k] * 20}%"></div>`;
      return `<div class="one logging"><div class="pic" style="--ar:${ar(s)}">${poster(s, 0)}</div><form class="f" data-s="${s.id}" novalidate style="max-width:680px"><div class="hdx"><h1>${esc(s.artist)}</h1><button type="button" class="ib on" data-a="cancel" aria-label="Cancel">${ic('x')}</button></div><p class="q">${place(s)}<br>${when(s)}</p>${ready && !canWrite ? '<p style="margin-bottom:26px;max-width:44ch">You can look around, but you can’t save here yet.</p>' : ''}${R('r', (s.fest ? 'How was the whole thing?' : tx('log_rating')) + ' <span class="q" style="font-weight:400">Out of 5</span>', 'main')}<label for="f-text">${tx('log_text')}</label><textarea id="f-text" data-f="text" rows="4" maxlength="2000">${esc(f.text)}</textarea>${!db || assets ? `<span class="lab">${db ? 'Photos and clips' : 'Photos'}</span><div class="mini" id="mini">${mini(f)}</div><label class="btn" style="margin-top:12px"><input type="file" class="vh" id="f-pics" multiple accept="${db ? 'image/*,video/*' : 'image/*'}">${ic('cam')}Add ${db ? 'photos or clips' : 'photos'}</label>` : ''}<div id="acts">${actRows(f, s)}</div><label for="f-act">${s.fest ? 'Who did you see?' : 'Someone else on the bill?'}</label>${dayPick(s, f)}<div style="margin-top:10px"><div class="row"><input type="text" id="f-act" maxlength="60" autocomplete="off" placeholder="${s.fest ? 'Band or artist' : 'Add an opener'}"><button type="button" class="btn" data-a="addact">Add</button></div></div>${R('snd', 'Sound')}${R('crd', 'Crowd')}${s.fest ? '' : `<span class="lab">Where were you?</span><div class="sp" style="margin-top:12px">${['Pit', 'Floor', 'Balcony', 'Seated', 'Bar', 'Lawn'].map((p) => `<button type="button" id="s-${p}" data-a="spot" data-v="${p}" aria-pressed="${f.spot === p}">${p}</button>`).join('')}</div><label for="f-best">Best song</label><div class="sugw"><input type="text" id="f-best" data-f="best" maxlength="80" data-sug="songs" autocomplete="off" value="${esc(f.best)}"></div>`}<div class="save"><p class="err" id="err" role="alert"></p><div><button class="go">${mine(id) ? 'Save changes' : tx('log_save')}</button>${mine(id) && !mine(id).later ? '<button type="button" class="btn" data-a="cancel">Cancel</button>' : '<button type="button" class="btn" data-a="later">Finish later</button>'}</div></div></form></div>`;
    },
  };
  const actRow = (a, i) =>
    `<div class="rt"><label for="f-a${i}">${esc(a.n)}</label><output id="o-a${i}">${a.r ? (+a.r).toFixed(1) : ''}</output><input type="range" id="f-a${i}" data-act="${i}" min="0" max="5" step=".5" value="${+a.r}" style="--p:${a.r * 20}%">${a.x ? `<button type="button" class="btn" style="width:fit-content;min-height:44px" data-a="unact" data-v="${i}" aria-label="Remove ${esc(a.n)}">Remove</button>` : ''}</div>`;
  const actRows = (f, s) => {
    const I = new Map(f.acts.map((a, i) => [a, i]));
    return (s.fest ? byDay(s, f.acts) : [['', f.acts]])
      .map(
        ([n, a]) =>
          (n ? `<h3 style="margin-top:34px">${n}</h3>` : '') + a.map((x) => actRow(x, I.get(x))).join(''),
      )
      .join('');
  };
  const dayPick = (s, f) =>
    days(s).length
      ? `<div class="sp" id="dp" style="margin-top:10px">${days(s)
          .map(
            (n, i) =>
              `<button type="button" data-a="fday" data-v="${i}" aria-pressed="${(f.day || 0) === i}">${n}</button>`,
          )
          .join('')}</div>`
      : '';
  const mini = (f) =>
    f.pics
      .map(
        (p, i) =>
          `<div>${p.k === 'v' ? `<video src="${psrc(p)}" muted playsinline preload="metadata"></video>` : `<img src="${psrc(p)}" alt="Photo ${i + 1}">`}<button type="button" class="ib" data-a="unpic" data-v="${i}" aria-label="Remove photo ${i + 1}">${ic('x')}</button></div>`,
      )
      .join('');
  const pct = (v) => Math.min(100, Math.max(0, v * 20));
  const versus = (u) => {
    const B = both(u);
    if (!B.length) return '';
    const n = esc(nm(u)),
      d = B.reduce((t, x) => t + Math.abs(x.a - x.b), 0) / B.length,
      o = [...B].sort((x, y) => x.s.date.localeCompare(y.s.date))[0].s;
    return `<div><p class="empty">${B.length === 1 ? `One show so far: ${esc(o.artist)}, ${day(o.date)}.` : `${B.length} shows, starting with ${esc(o.artist)} on ${day(o.date)}. Your ratings are ${d.toFixed(1)} apart on average.`}</p><ul class="vs">${B.sort(
      (x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b),
    )
      .map(({ s, a, b }) => {
        const L = a <= b ? [a, 'You', b, n] : [b, n, a, 'You'];
        return `<li><a href="#show-${s.id}" style="--ar:${ar(s)}">${poster(s)}</a><div><h3><a href="#show-${s.id}">${esc(s.artist)}</a></h3><div class="gap"><i style="left:${pct(L[0])}%;width:${pct(L[2]) - pct(L[0])}%"></i><b style="left:${pct(L[0])}%"></b><b style="left:${pct(L[2])}%"></b></div><p class="sm two">${a === b ? `<span>You both gave it ${a.toFixed(1)}</span>` : `<span>${L[1]} ${L[0].toFixed(1)}</span><span>${L[3]} ${L[2].toFixed(1)}</span>`}</p></div></li>`;
      })
      .join('')}</ul></div>`;
  };
  const artist = (n) => {
    const all = shows().filter((s) => bill(s).some((x) => same(x, n))),
      L = logs()
        .filter((l) => acts(l).some((x) => same(x, n)))
        .sort((a, b) => -lastFirst(a, b)),
      my = L.filter((l) => l.u === me),
      o = L.filter((l) => l.u !== me),
      u = all.find((s) => same(bill(s)[0], n) && s.listen)?.listen,
      rest = all.filter((s) => !my.some((l) => l.s === s.id)).sort((a, b) => b.date.localeCompare(a.date));
    const c = my.at(-1) ? show(my.at(-1).s) : all[0];
    if (c) paint(rgb(hex(c)));
    return `<section class="sec" style="padding-top:36px"><h1>${esc(n)}</h1><p style="margin:14px 0 8px;font-size:19px">${my.length ? `You’ve seen them ${my.length === 1 ? 'once' : my.length === 2 ? 'twice' : my.length + ' times'}.` : 'You haven’t logged them yet.'}</p><div class="do" style="margin:22px 0 44px">${my.length ? '' : `<button class="go" id="want" data-a="want" data-v="${esc(n)}">${wants(me).some((w) => same(w.n, n)) ? ic('yes') + 'On your bucket list' : ic('add') + 'Bucket list'}</button>`}${listen(n, u)}</div>
${
  my.length
    ? `<ul class="seen">${my
        .map((l) => {
          const s = show(l.s),
            x = actR(l, n);
          return `<li style="--ar:${ar(s)};--up:${my.length > 1 && x ? x * 22 : 0}px"><a href="#show-${s.id}">${poster(s)}<span class="num">${x ? x.toFixed(1) : 'No rating'}</span><p class="sm q">${esc(s.fest ? s.artist : s.venue)}<br>${when(s)}</p></a></li>`;
        })
        .join('')}</ul>`
    : ''
}
${
  o.length
    ? `<h2 style="margin-top:60px">Friends who saw them</h2><ul class="names" style="max-width:680px">${o
        .map((l) => {
          const x = actR(l, n),
            s = show(l.s);
          return `<li><a href="#show-${s.id}">${poster(s)}</a><a class="by" href="#${uh(l.u)}">${ava(l.u, 36)}<span>${esc(nm(l.u))}<small>${esc(s.fest ? s.artist : s.venue)}, ${when(s)}</small></span></a><span class="num" style="font-size:24px;text-align:right">${x ? x.toFixed(1) : ''}</span></li>`;
        })
        .join('')}</ul>`
    : ''
}
${rest.length ? `<h2 style="margin-top:60px">${my.length ? 'Other shows' : 'Shows'}</h2><ul class="gal">${gal(rest)}</ul>` : ''}</section>`;
  };
  /* Artists someone wants to see. An entry moves to the second list once they log a show with that artist in it. */
  const wants = (u) =>
    Object.values(people[u]?.want || {})
      .filter((w) => w && typeof w.n === 'string')
      .sort((a, b) => b.at - a.at);
  const sawIt = (u, n) =>
    logs()
      .filter((l) => l.u === u && acts(l).some((x) => same(x, n)))
      .sort(lastFirst)
      .at(-1);
  const wanted = (s) => {
    const n = bill(s).filter((x) => wants(me).some((w) => same(w.n, x)) && !sawIt(me, x));
    return n.length ? `${list(n.map(esc))} ${n.length > 1 ? 'are' : 'is'} on your bucket list.` : '';
  };
  const wantLine = (u, n) => {
    const a = [],
      pl = (x) => esc(x.fest ? x.artist : x.venue);
    for (const s of shows()
      .filter((s) => up(s) && bill(s).some((x) => same(x, n)))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 2))
      a.push(`<a class="lk" href="#show-${s.id}">Playing ${place(s)}, ${when(s)}</a>`);
    for (const p of Object.keys(people)) {
      if (p === u) continue;
      const l = sawIt(p, n);
      if (l) {
        const x = actR(l, n);
        a.push(
          `${esc(nm(p))} saw them at <a class="ln" href="#show-${l.s}">${pl(show(l.s))}</a>${x ? ` and gave them ${x.toFixed(1)}` : ''}`,
        );
      } else if (wants(p).some((w) => same(w.n, n)))
        a.push(`${esc(nm(p))} want${p === me ? '' : 's'} to see them too`);
    }
    return a.join('<br>');
  };
  const bucket = (u) => {
    const W = wants(u),
      A = W.filter((w) => !sawIt(u, w.n)),
      B = W.filter((w) => sawIt(u, w.n));
    const face = (n) =>
      shows()
        .filter((s) => bill(s).some((x) => same(x, n)))
        .sort((a, b) => up(b) - up(a) || b.date.localeCompare(a.date))[0];
    return shell(
      u,
      'bucket',
      `${u === me ? `<form class="f" data-w="1" style="margin-bottom:26px;max-width:680px"><div class="row"><label class="fld sugw" style="flex:1">${ic('add')}<input type="text" id="w-n" data-sug="known" maxlength="60" autocomplete="off" aria-label="Who do you need to see?" placeholder="Band or artist" value="${esc(drafts.want)}"></label><button class="btn">Add</button></div></form>` : ''}
${
  A.length
    ? `<ul class="names" style="max-width:760px">${A.map((w) => {
        const s = face(w.n);
        return `<li>${s ? `<a href="#${ah(w.n)}" tabindex="-1" aria-hidden="true">${poster(s)}</a>` : `<span class="no">${ic('tune')}</span>`}<div><h2><a href="#${ah(w.n)}">${esc(w.n)}</a></h2>${wantLine(u, w.n) ? `<p>${wantLine(u, w.n)}</p>` : ''}</div>${u === me ? `<button class="ib" data-a="want" data-v="${esc(w.n)}" aria-label="Remove ${esc(w.n)}">${ic('x')}</button>` : ''}</li>`;
      }).join('')}</ul>`
    : `<p class="empty">${u === me ? 'Nobody on it yet. When someone on your list has a show coming up, or a friend has seen them, it says so here.' : 'Nobody on it right now.'}</p>`
}
${B.length ? `<h2 style="margin-top:56px">Finally saw them</h2><ul class="gal">${gal([...new Set(B.map((w) => sawIt(u, w.n).s))].map(show))}</ul>` : ''}`,
    );
  };
  const years = (u) =>
    [
      ...new Set(
        logs()
          .filter((l) => l.u === u)
          .map((l) => show(l.s).date.slice(0, 4)),
      ),
    ]
      .sort()
      .reverse();
  const MK = 'M13 10L31 6L29 37L62 33L87 52L83 80L58 94L11 90zM30 52L31 76L55 77L68 69L69 57L57 49z';
  let shape = 'post',
    made = null,
    job = 0;
  const yearView = (y) => {
    const L = logs().filter((l) => l.u === me && show(l.s).date.startsWith(y));
    if (!L.length)
      return shell(
        me,
        'year',
        `<p class="empty">Nothing logged from ${y} yet.</p><a class="btn" href="#log">${ic('add')}Log a show</a>`,
      );
    const t = show([...L].sort((a, b) => b.r - a.r || lastFirst(a, b))[0].s),
      Y = years(me);
    setTimeout(() => sheet(y, L, hex(t)));
    return shell(
      me,
      'year',
      `<div class="yr"><div id="sheet" style="aspect-ratio:${shape === 'post' ? '4/5' : '9/16'}"></div><div style="align-self:start">${Y.length > 1 ? `<div class="sp" style="margin-bottom:26px">${Y.map((k) => `<button data-a="to" data-v="year-${k}" aria-pressed="${k === y}">${k}</button>`).join('')}</div>` : ''}<h2 style="margin-bottom:12px">${y} in posters</h2><p style="margin-bottom:26px;max-width:38ch">${L.length} show${L.length > 1 ? 's' : ''}, in the order you saw them. The background comes from the one you rated highest.</p><div class="sp" style="margin-bottom:14px"><button data-a="shape" data-v="post" aria-pressed="${shape === 'post'}">Post, 4:5</button><button data-a="shape" data-v="story" aria-pressed="${shape === 'story'}">Story, 9:16</button></div>${downloads || !db ? '<button class="go" data-a="keep">Save image</button>' : '<p>Press and hold the image, or right-click it, to save.</p>'}</div></div>`,
    );
  };
  /* Draws the year image: rows of posters that share one width, sized to fill the sheet. */
  const grab = async (s) => {
    const u = src(s);
    if (!u) return null;
    try {
      return await createImageBitmap(await (await fetch(u)).blob());
    } catch {
      return new Promise((k) => {
        const i = new Image();
        i.onload = () => k(i);
        i.onerror = () => k(null);
        i.src = u;
      });
    }
  };
  const sheet = async (y, L, bg) => {
    const n = ++job,
      W = 1080,
      H = shape === 'post' ? 1350 : 1920,
      m = 64,
      g = 16,
      foot = 104,
      S = L.sort((a, b) => -lastFirst(a, b)).map((l) => show(l.s));
    const I = await Promise.all(S.map(grab));
    await document.fonts?.ready;
    if (n !== job || !$('#sheet')) return;
    const A = S.map((s, i) => (I[i] ? I[i].width / I[i].height : 0.8)),
      w = W - 2 * m,
      h = H - m - foot;
    let best;
    for (let k = 1; k <= S.length; k++) {
      const tot = A.reduce((a, b) => a + b),
        R = [[]];
      let sum = 0;
      A.forEach((a, i) => {
        if (R.length < k && R.at(-1).length && sum + a / 2 > (tot * R.length) / k) R.push([]);
        R.at(-1).push(i);
        sum += a;
      });
      const hs = R.map((r) => (w - g * (r.length - 1)) / r.reduce((t, i) => t + A[i], 0)),
        T = hs.reduce((a, b) => a + b) + g * (R.length - 1),
        z = Math.min(1, h / T),
        fill = z * z * T;
      if (!best || fill > best.fill) best = { R, hs, T, z, fill };
    }
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d'),
      dark = lum(rgb(bg)) < 0.19,
      ink = dark ? '#fff' : '#111';
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    const z = best.z,
      ox = (W - w * z) / 2;
    let Y = m + (h - best.T * z) / 2;
    best.R.forEach((r, j) => {
      let X = ox;
      const q = best.hs[j] * z;
      r.forEach((i) => {
        const v = A[i] * q;
        if (I[i]) x.drawImage(I[i], X, Y, v, q);
        else {
          x.fillStyle = '#f4f4f2';
          x.fillRect(X, Y, v, q);
          x.fillStyle = '#111';
          const f = v * 0.14;
          x.font = `500 ${f}px "Host Grotesk",sans-serif`;
          S[i].artist
            .split(/\s+/)
            .slice(0, 6)
            .forEach((t, k) => x.fillText(t, X + v * 0.07, Y + f * (1.3 + k), v * 0.86));
        }
        X += v + g * z;
      });
      Y += q + g * z;
    });
    x.fillStyle = ink;
    x.font = '500 40px "Host Grotesk",sans-serif';
    x.fillText(y, m, H - 44);
    x.textAlign = 'center';
    x.fillText(`${S.length} show${S.length > 1 ? 's' : ''}`, W / 2, H - 44);
    const bz = 0.62;
    x.save();
    x.translate(W - m - 86 * bz, H - 44 - 92 * bz);
    x.scale(bz, bz);
    x.fill(new Path2D(MK), 'evenodd');
    x.restore();
    try {
      c.toBlob(
        (b) => {
          if (n !== job || !$('#sheet') || !b) return;
          if (made) URL.revokeObjectURL(made.url);
          made = { b, url: URL.createObjectURL(b), name: `${y}-in-posters.jpg` };
          $('#sheet').innerHTML =
            `<img src="${made.url}" width="${W}" height="${H}" alt="${S.length} posters from ${y}">`;
        },
        'image/jpeg',
        0.93,
      );
    } catch {
      $('#sheet').textContent = 'This browser couldn’t draw the image.';
    }
  };
  const lost = () =>
    tried[location.hash.replace(/^#(show|log)-/, '')] === 'busy'
      ? '<section class="sec" style="padding-top:36px"><p role="status">Looking up that show…</p></section>'
      : `<section class="sec" style="padding-top:36px"><h1>That show isn’t here</h1><p style="margin-top:16px"><a class="btn" href="#home">See all shows</a></p></section>`;
  const lostWho = () =>
    `<section class="sec" style="padding-top:36px"><h1>Nobody here</h1><p style="margin-top:16px"><a class="btn" href="#home">See all shows</a></p></section>`;
  const todo = (L) => {
    const D = (s) =>
        day(
          s.date,
          new Date(s.date) - Date.now() < 300 * 864e5 ? { month: 'long', day: 'numeric' } : undefined,
        ),
      G = Object.keys(people[me]?.going || {})
        .filter((k) => people[me].going[k] && show(k) && !mine(k))
        .map(show)
        .sort((a, b) => a.date.localeCompare(b.date)),
      o = [];
    for (const l of L.filter((l) => l.later)) o.push([show(l.s), 'log-', 'Finish writing']);
    for (const s of G.filter(up)) o.push([s, 'show-', 'Going, ' + D(s)]);
    return o.length
      ? `<div class="next todo">${o.map(([s, h, m]) => `<a href="#${h}${s.id}">${poster(s)}<span><b>${esc(s.artist)}</b><span class="sm q">${esc(m)}</span></span>${ic('r')}</a>`).join('')}</div>`
      : '';
  };
  const dlist = (u) => {
    const k = dq.trim().toLowerCase(),
      L = logs()
        .filter(
          (l) =>
            l.u === u &&
            (!k ||
              [show(l.s).artist, show(l.s).venue, show(l.s).city, l.text, ...acts(l)]
                .join(' ')
                .toLowerCase()
                .includes(k)),
        )
        .sort((a, b) => (sort === 'top' && b.r - a.r) || lastFirst(a, b));
    return L.length ? diary(L) : '<p class="empty">No entries match that.</p>';
  };
  const tools = (u, n) =>
    n < 3
      ? ''
      : `<div class="tools"><div class="sp">${[
          ['new', 'Newest first'],
          ['top', 'Highest rated'],
        ]
          .map(
            ([v, t]) =>
              `<button id="so-${v}" data-a="sort" data-v="${v}" aria-pressed="${sort === v}">${t}</button>`,
          )
          .join(
            '',
          )}</div>${n > 5 ? `<label class="fld">${ic('find')}<input type="search" id="d-q" data-u="${esc(u)}" aria-label="Search this diary" placeholder="Search this diary" value="${esc(dq)}"></label>` : ''}</div>`;
  const shell = (u, tab, body) => {
    const F = prof(u),
      L = logs()
        .filter((l) => l.u === u)
        .sort(lastFirst),
      pc = colOf(F.col),
      w = F.link && web(F.link),
      n = u === me ? 0 : both(u).length,
      W = wants(u).filter((w) => !sawIt(u, w.n)).length;
    if (pc || L[0]) paint(rgb(pc || hex(show(L[0].s))));
    const m = [
      F.city && `<span>${ic('pin')}${esc(F.city)}</span>`,
      F.venue && `<span>${ic('house')}${esc(F.venue)}</span>`,
      w &&
        `<a class="lk" href="${esc(w.href)}" target="_blank" rel="noopener nofollow">${ic('link')}${esc((w.host + w.pathname).replace(/^www\.|\/$/g, ''))}</a>`,
    ]
      .filter(Boolean)
      .join('');
    const T = [
      ['diary', u === me ? 'diary' : uh(u), 'Diary', L.length],
      n && ['common', 'c' + uh(u), 'In common', n],
      ['bucket', u === me ? 'bucket' : 'b' + uh(u), tx('tab_bucket'), W],
      u === me && L.length && ['year', 'year-' + years(me)[0], tx('tab_year')],
    ].filter(Boolean);
    return `${F.top ? `<div class="cover"><img src="${psrc(F.top)}" alt=""></div>` : ''}<section class="ph">${ava(u, 120).replace(' style="--s:120px"', '')}<div><h1>${esc(u === me ? F.name || names[me] || site.text?.diary_title || 'Your diary' : nm(u))}</h1>${m ? `<div class="meta">${m}</div>` : ''}${F.about ? `<p class="bio">${esc(F.about)}</p>` : ''}</div>${u === me && ready && canWrite ? '<a class="btn" href="#profile">Edit profile</a>' : ''}</section>
<div class="tabs" role="navigation" aria-label="Sections">${T.map(([k, h, t, c]) => `<a href="#${h}" ${k === tab ? 'aria-current="page"' : ''}>${t}${c ? `<span>${c}</span>` : ''}</a>`).join('')}</div><section class="pane">${body}</section>`;
  };
  const pins = (u) =>
    Object.entries(people[u]?.pins || {})
      .filter(([k, v]) => v && show(k) && people[u].logs?.[k])
      .sort((a, b) => a[1] - b[1])
      .map(([k]) => show(k));
  const favs = (u, n) => {
    const P = pins(u);
    if (!P.length)
      return u === me && n && canWrite
        ? `<div class="favs"><a class="btn" href="#favorites">${ic('star')}Pin your favorite shows</a></div>`
        : '';
    return `<div class="favs"><div class="bar"><h2>${tx('favorites_title')}</h2>${u === me && canWrite ? '<a class="btn" href="#favorites">Edit</a>' : ''}</div><div class="row1">${P.map((s) => `<a href="#show-${s.id}" style="--ar:${ar(s)}">${poster(s)}</a>`).join('')}</div></div>`;
  };
  const favorites = () => {
    if (!ready) return '<section class="sec"><p>Opening your diary…</p></section>';
    const L = [
        ...new Set(
          logs()
            .filter((l) => l.u === me)
            .sort(lastFirst)
            .map((l) => l.s),
        ),
      ].map(show),
      P = pins(me);
    return `<section class="sec" style="padding-top:36px"><h1>${tx('favorites_title')}</h1><p class="q" style="margin:12px 0 28px">${L.length ? 'Tap the shows you want at the top of your profile. You can pin up to eight, and they show in the order you tap them.' : 'Log a show first, then you can pin it here.'}</p><div class="pick">${L.map(
      (s) => {
        const on = P.includes(s);
        return `<button id="fv-${s.id}" data-a="pin" data-v="${s.id}" style="--ar:${ar(s)}" aria-pressed="${on}" aria-label="${esc(s.artist)}, ${when(s)}">${poster(s)}<span>${ic('yes')}</span></button>`;
      },
    ).join('')}</div><div class="save"><div><a class="go" href="#diary">Done</a></div></div></section>`;
  };
  const common = (u) => shell(u, 'common', versus(u) || '<p class="empty">No shows in common yet.</p>');
  const book = (u) => {
    const L = logs()
        .filter((l) => l.u === u)
        .sort(lastFirst),
      old = u === me && db && ready ? Object.keys(legacy()).filter((k) => !mine(k)).length : 0;
    if (u === me && !ready)
      return `<section class="sec" style="padding-top:36px"><h1>${tx('diary_title')}</h1><p style="margin-top:16px">Opening your diary…</p></section>`;
    return shell(
      u,
      'diary',
      `${favs(u, L.length)}${u === me ? todo(L) : ''}${old ? `<p style="margin-bottom:34px">This browser has ${old} saved show${old > 1 ? 's' : ''} from before. &nbsp;<button class="btn" data-a="bring">Add ${old > 1 ? 'them' : 'it'} to your diary</button></p>` : ''}${
        L.length
          ? `${tools(u, L.length)}<div id="dl">${dlist(u)}</div>`
          : u === me
            ? `<p class="empty">Nothing here yet. Pick a show you were at.</p><ul class="gal">${gal(
                shows()
                  .filter((s) => !up(s))
                  .slice(0, 10),
              )}</ul><a class="btn" style="margin-top:34px" href="#log">${ic('add')}Log a different show</a>`
            : '<p class="empty">Nothing logged yet.</p>'
      }`,
    );
  };
  const own = () => {
    const k = (drafts.new?.q || '').trim();
    return `<button type="button" class="btn" data-a="fresh">${ic('add')}${k ? `Add “${esc(k)}”` : 'Add a show that isn’t listed'}</button>`;
  };
  const picks = () => {
    const k = (drafts.new?.q || '').trim(),
      r = shows()
        .filter((s) => !up(s) && (s.artist + ' ' + s.venue).toLowerCase().includes(k.toLowerCase()))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6);
    return r
      .map(
        (s) =>
          `<button type="button" data-a="to" data-v="log-${s.id}">${poster(s)}<span><h3>${esc(s.artist)}</h3><span class="sm q">${esc(s.venue)}, ${when(s)}</span></span></button>`,
      )
      .join('');
  };

  /* Entries people typed into earlier versions of this page */
  const legacy = () => {
    const out = {};
    try {
      for (const key of ['barricade-demo-2', 'barricade-demo-1']) {
        const o = JSON.parse(localStorage.getItem(key));
        for (const l of o?.logs || []) {
          if (l.u !== 'me' || !/^m\d/.test(l.id) || out[l.s]) continue;
          const c = (o.custom || []).find((c) => c.id === l.s);
          if (!c && !base.some((b) => b.id === l.s)) continue;
          out[l.s] = {
            r: l.r,
            snd: l.snd || 0,
            crd: l.crd || 0,
            spot: l.spot || '',
            best: typeof l.best === 'string' ? l.best : '',
            text: l.text || '',
            ...(c
              ? {
                  show: {
                    id: c.id,
                    artist: c.artist,
                    venue: c.venue,
                    date: c.date,
                    img: db ? '' : c.img || '',
                    w: c.w || 0,
                    h: c.h || 0,
                    c: '#d9d9d6',
                  },
                }
              : {}),
          };
        }
      }
      if (db) {
        const d = JSON.parse(localStorage.getItem(LK));
        for (const [k, l] of Object.entries(d?.logs || {}))
          if (l && !out[k]) out[k] = l.show ? { ...l, show: { ...l.show, img: '' } } : l;
      }
    } catch {}
    return out;
  };

  const draw = () => {
    const h = location.hash.slice(1) || 'home',
      f = document.activeElement?.id,
      [, k, id] = h.match(/^(show|log)-([\w-]+)$/) || [],
      pl = Object.keys(people).find((u) => uh(u) === h),
      yr = h.match(/^year-(\d{4})$/)?.[1],
      bu = Object.keys(people).find((u) => 'b' + uh(u) === h),
      co = Object.keys(people).find((u) => u !== me && 'c' + uh(u) === h),
      an = h.startsWith('a-')
        ? [
            ...shows().flatMap(bill),
            ...logs().flatMap(acts),
            ...Object.keys(people).flatMap((u) => wants(u).map((w) => w.n)),
          ].find((n) => ah(n) === h)
        : '';
    if (h !== 'home') paint(null);
    for (const k in drafts)
      if (
        !['new', 'made', 'want', 'city'].includes(k) &&
        h !== (k === 'prof' ? 'profile' : 'log-' + k) &&
        !touched(k)
      )
        delete drafts[k];
    stowSoon();
    if (k && /^sf-/.test(id) && !(k === 'log' && show(id))) fetchFar(id);
    if (h === 'alerts') markAll();
    $('#app').innerHTML = k
      ? view[k](id)
      : pl
        ? book(pl)
        : yr
          ? yearView(yr)
          : h === 'bucket'
            ? bucket(me)
            : bu
              ? bucket(bu)
              : co
                ? common(co)
                : an
                  ? artist(an)
                  : h.startsWith('a-') || /^[bc]?u-/.test(h)
                    ? ready
                      ? lostWho()
                      : '<section class="sec"><p>Opening diaries…</p></section>'
                    : h === 'alerts'
                      ? alerts()
                      : h === 'favorites'
                        ? favorites()
                        : h === 'log'
                          ? view.pick()
                          : h === 'add'
                            ? view.fresh()
                            : h.startsWith('p-') && window.design
                              ? design.page(h.slice(2), { gal, up, shows })
                              : ['diary', 'friends', 'profile'].includes(h)
                                ? view[h]()
                                : view.home();
    document.body.classList.toggle('form', /^(log-.*|add|profile|favorites)$/.test(h));
    document.querySelectorAll('nav a').forEach((a) =>
      a.hash ===
      '#' +
        h
          .replace(/^(log-.*|add)$/, 'log')
          .replace(/^(bucket|profile|favorites|year-.*)$/, 'diary')
          .replace(/^[bc]?u-.*$/, 'friends')
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
    if ($('#rail')) stage();
    fillFar();
    badge();
    if (h === 'alerts') $('.bell').setAttribute('aria-current', 'page');
    else {
      $('.bell').removeAttribute('aria-current');
      lit.clear();
    }
    if (k === 'show' && show(id)) seen(id);
    if (f) document.getElementById(f)?.focus({ preventScroll: true });
  };
  if (window.design) {
    design.redraw = draw;
    design.tools = { gal, up, shows };
    design.extra();
  }
  /* Poster rail: the centred poster sets scale, page colour and caption. */
  const stage = () => {
    const R = $('#rail'),
      A = [...R.children],
      S = shows();
    let shown = at,
      tick = 0;
    const mids = () => A.map((a) => a.offsetLeft - R.offsetLeft + a.offsetWidth / 2);
    let M = mids();
    const move = () => {
      tick = 0;
      if (!R.isConnected) return;
      const x = R.scrollLeft + R.clientWidth / 2;
      let i = 0;
      M.forEach((m, j) => {
        if (Math.abs(m - x) < Math.abs(M[i] - x)) i = j;
      });
      A.forEach((a, j) => {
        const d = Math.min(1, Math.abs(M[j] - x) / (a.offsetWidth || 1));
        a.style.transform = `scale(${1 - 0.2 * d})`;
        a.style.zIndex = j === i ? 1 : 0;
      });
      const j = Math.min(A.length - 1, Math.max(0, x > M[i] ? i + 1 : i - 1)),
        g = Math.abs(M[j] - M[i]) || 1,
        t = Math.min(1, Math.max(0, (Math.abs(x - M[i]) / g - 0.25) * 2)),
        a = rgb(hex(S[i])),
        b = rgb(hex(S[j]));
      paint(a.map((v, n) => v + ((b[n] - v) * t) / 2));
      if (i !== shown) {
        shown = at = i;
        const f = document.activeElement?.id;
        $('#cap').innerHTML = caption(S[i]);
        if (f) document.getElementById(f)?.focus({ preventScroll: true });
      }
    };
    R.style.scrollBehavior = 'auto';
    R.scrollLeft = M[at] - R.clientWidth / 2;
    move();
    document.documentElement.classList.add('live');
    R.onscroll = () => {
      tick ||= requestAnimationFrame(move);
    };
    R.onkeydown = (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (d) {
        e.preventDefault();
        step(d);
      } else if (e.key === 'Enter') location.hash = 'show-' + S[at].id;
    };
    ro.disconnect();
    let w = R.clientWidth;
    const fit = () => {
      if (!R.isConnected || R.clientWidth === w) return;
      w = R.clientWidth;
      M = mids();
      R.scrollLeft = M[at] - w / 2;
      move();
    };
    fitNow = fit;
    ro.observe(R);
  };
  let fitNow = () => {};
  const ro = new ResizeObserver(() => fitNow());
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const step = (d) => {
    const R = $('#rail'),
      a = R?.children[Math.min(R.children.length - 1, Math.max(0, at + d))];
    if (a)
      R.scrollTo({
        left: a.offsetLeft - R.offsetLeft + a.offsetWidth / 2 - R.clientWidth / 2,
        behavior: calm.matches ? 'auto' : 'smooth',
      });
  };

  let tm, back;
  const toast = (m, undo) => {
    back = undo;
    $('#t').innerHTML =
      `<span>${esc(m)}</span>${undo ? '<button class="ln" data-a="undo">Undo</button>' : ''}`;
    $('#t').hidden = false;
    clearTimeout(tm);
    tm = setTimeout(() => ($('#t').hidden = true), 6500);
  };
  const change = (p, m, undo) =>
    put(p).then(
      () => {
        draw();
        if (m) toast(m, undo);
      },
      (e) => {
        draw();
        toast(e.message);
      },
    );
  const cur = () => drafts[location.hash.slice(5)],
    theShow = () => show(location.hash.slice(5)) || drafts.made;
  const act = {
    addact() {
      const f = cur(),
        i = $('#f-act'),
        n = i.value.trim();
      if (!n) return i.focus();
      const s = theShow();
      if (!f.acts.some((a) => same(a.n, n)))
        f.acts.push({ n, r: 0, x: 1, ...(days(s).length ? { d: f.day || 0 } : {}) });
      i.value = '';
      $('#acts').innerHTML = actRows(f, s);
      $('#f-a' + f.acts.findIndex((a) => same(a.n, n))).focus();
    },
    unact(v) {
      const f = cur();
      f.acts.splice(+v, 1);
      $('#acts').innerHTML = actRows(f, theShow());
      $('#f-act').focus();
    },
    fday(v) {
      cur().day = +v;
      document
        .querySelectorAll('#dp button')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
    },
    kind(v) {
      drafts.new.fest = !!v;
      draw();
    },
    later() {
      const F = $('form[data-s]');
      F.dataset.later = '1';
      F.requestSubmit();
    },
    want(v) {
      const n = v.trim(),
        k = ah(n);
      if (!n) return;
      const on = people[me]?.want?.[k];
      change(
        { want: { [k]: on ? null : { n, at: Date.now() } } },
        on ? `${on.n} is off your list` : `${n} is on your list`,
        on ? () => change({ want: { [k]: on } }) : undefined,
      );
    },
    unpic(v) {
      cur().pics.splice(+v, 1);
      $('#mini').innerHTML = mini(cur());
    },
    zoom(v) {
      const d = $('#big');
      d.innerHTML = `<img src="${esc(v)}" alt=""><button class="ib" data-a="shut" aria-label="Close">${ic('x')}</button>`;
      d.showModal();
    },
    shut() {
      $('#big').close();
    },
    shape(v) {
      shape = v;
      draw();
    },
    uncity(k) {
      const c = cities().find((c) => c.k === k),
        o = people[me]?.cities?.[k];
      if (c)
        change({ cities: { [k]: null } }, `You won’t hear about ${c.n} anymore`, () =>
          change({ cities: { [k]: o || { n: c.n, at: Date.now() } } }),
        );
    },
    pin(v) {
      const on = people[me]?.pins?.[v];
      if (!on && pins(me).length >= 8) return toast('Eight is the most you can pin. Take one off first.');
      const f = location.hash === '#favorites';
      change(
        { pins: { [v]: on ? null : Date.now() } },
        f
          ? ''
          : on
            ? `${show(v).artist} is off your favorites`
            : `${show(v).artist} is pinned to your profile`,
        on ? () => change({ pins: { [v]: on } }) : undefined,
      );
    },
    async recrop(k) {
      const f = drafts.prof,
        p = f[k],
        o = p.src && src({ img: p.src }) ? p.src : p.id,
        i = await grab({ img: o });
      if (!i) return toast('That picture didn’t load. Try again.');
      const c = document.createElement('canvas');
      c.width = i.width;
      c.height = i.height;
      c.getContext('2d').drawImage(i, 0, 0);
      const r = await cropper(c, k, o === p.src ? p.crop : null);
      if (r) await keepPic(f, k, r, o);
    },
    tint(v) {
      drafts.prof.col = v;
      draw();
    },
    unface(v) {
      drafts.prof[v] = null;
      draw();
    },
    async keep() {
      if (!made) return;
      if (downloads) {
        try {
          await downloads.save({ filename: made.name, data: made.b });
        } catch (x) {
          toast('The image wasn’t saved. You can also press and hold it, or right-click it.');
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(made.b);
        a.download = made.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    },
    step(v) {
      step(+v);
    },
    farMore() {
      lookFar(far.q, true);
    },
    farAgain() {
      lookFar(far.q);
    },
    to(v) {
      location.hash = v;
    },
    fresh() {
      const n = drafts.new;
      n.artist = n.artist || n.q.trim();
      location.hash = 'add';
    },
    spot(v) {
      const f = drafts[location.hash.slice(5)];
      f.spot = f.spot === v ? '' : v;
      document
        .querySelectorAll('.sp button')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === f.spot));
    },
    going(v) {
      const g = people[me]?.going?.[v],
        s = show(v),
        val = listed(v) ? true : { show: pack(s) };
      change(
        { going: { [v]: g ? null : val } },
        g ? `You’re not going to ${s.artist} anymore` : `${s.artist} is in your diary under Going`,
        g ? () => change({ going: { [v]: val } }) : undefined,
      ).then(() => {
        if (!show(v) && location.hash === '#show-' + v) location.replace('#diary');
      });
    },
    fix(v) {
      const s = show(v);
      drafts.new = {
        edit: v,
        q: '',
        artist: s.artist,
        venue: s.venue,
        city: s.city || '',
        date: s.date,
        end: s.end || '',
        fest: !!s.fest,
        sup: s.sup || '',
        img: s.img || '',
        w: s.w,
        h: s.h,
        c: s.c,
      };
      location.hash = 'add';
    },
    cancel() {
      const h = location.hash.slice(1);
      if (h === 'add') {
        const e = drafts.new?.edit;
        delete drafts.new;
        location.replace(e ? '#show-' + e : '#log');
        return;
      }
      if (h === 'profile') {
        const o = drafts.prof,
          t = touched('prof');
        delete drafts.prof;
        location.replace('#diary');
        if (t)
          toast('Changes dropped', () => {
            drafts.prof = o;
            location.hash = h;
          });
        return;
      }
      const id = h.slice(4),
        o = drafts[id],
        t = touched(id);
      delete drafts[id];
      location.replace(show(id) ? '#show-' + id : '#log');
      if (t)
        toast(mine(id) ? 'Changes dropped' : 'Entry dropped', () => {
          drafts[id] = o;
          location.hash = h;
        });
    },
    sort(v) {
      sort = v;
      draw();
    },
    del(v) {
      const o = clone(mine(v));
      delete drafts[v];
      change({ logs: { [v]: null } }, 'Entry deleted', () => change({ logs: { [v]: o } })).then(() => {
        if (!show(v) && location.hash === '#show-' + v) location.replace('#diary');
      });
    },
    unsay(v) {
      const o = clone(people[me].said[v]);
      change({ said: { [v]: null } }, 'Reply removed', () => change({ said: { [v]: o } }));
    },
    bring() {
      const l = legacy(),
        n = {};
      for (const k in l) if (!mine(k)) n[k] = l[k];
      change({ logs: n }, 'Added to your diary');
    },
    undo() {
      $('#t').hidden = true;
      back?.();
    },
  };
  addEventListener('keydown', (e) => {
    const m = e.key === 'Escape' && $('.menu[open]');
    if (m) {
      m.open = false;
      m.querySelector('summary').focus();
    }
  });
  let from = null,
    lastY = 0;
  addEventListener('scroll', () => (lastY = scrollY), { passive: true });
  addEventListener('click', (e) => {
    const mn = e.target.closest('.menu');
    document.querySelectorAll('.menu[open]').forEach((m) => {
      if (m !== mn || e.target.closest('.menu>div')) m.open = false;
    });
    const b = e.target.closest('[data-a]');
    if (b) {
      stowSoon();
      return act[b.dataset.a](b.dataset.v);
    }
    const r = e.target.closest('.rail a');
    if (r && +r.dataset.i !== at) {
      e.preventDefault();
      return step(+r.dataset.i - at);
    }
    from = e.target.closest('a')?.querySelector('[data-p]') || null;
  });
  addEventListener('input', (e) => {
    const t = e.target,
      D = t.dataset;
    stowSoon();
    if (D.sug) sugOn(t);
    if (D.z) return;
    if (t.id === 'd-q') {
      dq = t.value;
      $('#dl').innerHTML = dlist(t.dataset.u);
      return;
    }
    if (t.id === 'q') {
      q = t.value;
      $('#res').innerHTML = found();
      lookFar(q);
    } else if (D.c) said[D.c] = t.value;
    else if (D.pf) {
      drafts.prof[D.pf] = t.value;
      if (!busy) $('#err').textContent = '';
    } else if (t.id === 'p-col') {
      drafts.prof.col = t.value;
      t.dataset.on = '';
      paint(rgb(t.value));
      t.parentNode.style.setProperty('--c', t.value);
      $('#cn').textContent = 'Your own color';
      document
        .querySelectorAll('[data-a=tint]')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === t.value));
    } else if (t.id === 'w-n') drafts.want = t.value;
    else if (t.id === 'ct') drafts.city = t.value;
    else if (D.n && t.tagName === 'INPUT') {
      drafts.new[D.n] = t.value;
      if (D.n === 'q') {
        $('#picks').innerHTML = picks();
        $('#own').innerHTML = own();
        lookFar(t.value);
      }
    } else if (D.act) {
      const a = cur().acts[+D.act];
      a.r = +t.value;
      t.style.setProperty('--p', t.value * 20 + '%');
      $('#o-a' + D.act).textContent = a.r ? a.r.toFixed(1) : '';
    } else if (D.f) {
      const f = drafts[t.form.dataset.s];
      if (t.type === 'range') {
        f[D.f] = +t.value;
        t.style.setProperty('--p', t.value * 20 + '%');
        $('#o-' + D.f).textContent = +t.value ? (+t.value).toFixed(1) : '';
      } else f[D.f] = t.value;
    }
  });
  /* Suggestions: drawn by the page, because phones float their own list over everything. */
  const CITY =
    'Albuquerque,Amsterdam,Asheville,Athens,Atlanta,Austin,Baltimore,Berlin,Birmingham,Boise,Boston,Bristol,Brooklyn,Buffalo,Calgary,Charlotte,Chicago,Cincinnati,Cleveland,Columbus,Dallas,Denver,Des Moines,Detroit,Dublin,Edinburgh,El Paso,Glasgow,Grand Rapids,Honolulu,Houston,Indianapolis,Jacksonville,Kansas City,Las Vegas,Leeds,London,Los Angeles,Louisville,Madison,Manchester,Melbourne,Memphis,Mexico City,Miami,Milwaukee,Minneapolis,Montreal,Nashville,New Orleans,New York,Oakland,Oklahoma City,Omaha,Orlando,Paris,Philadelphia,Phoenix,Pittsburgh,Portland,Providence,Raleigh,Richmond,Sacramento,Salt Lake City,San Antonio,San Diego,San Francisco,San Jose,Seattle,St. Louis,St. Paul,Sydney,Tacoma,Tampa,Tokyo,Toronto,Tucson,Vancouver,Washington'.split(
      ',',
    );
  const pool = {
    towns: () => [...shows().map((s) => s.city), ...CITY],
    rooms: () =>
      shows()
        .filter((s) => !s.fest)
        .map((s) => s.venue),
    known: () => shows().flatMap(bill),
    songs: () => [
      ...played(theShow()?.id).flatMap((x) => x.songs.map((t) => t.name)),
      ...(theShow()?.set || []),
    ],
  };
  const sugOff = () => document.querySelectorAll('.sug').forEach((x) => x.remove());
  const sugOn = (t) => {
    sugOff();
    const v = t.value.trim().toLowerCase();
    if (!v) return;
    const A = [...new Set(pool[t.dataset.sug]().filter(Boolean))]
      .filter((x) => x.toLowerCase() !== v && (' ' + x.toLowerCase()).includes(' ' + v))
      .sort((a, b) => b.toLowerCase().startsWith(v) - a.toLowerCase().startsWith(v) || a.localeCompare(b))
      .slice(0, 4);
    if (!A.length) return;
    if (!t.closest('.sugw')) {
      const w = document.createElement('div');
      w.className = 'sugw';
      t.replaceWith(w);
      w.append(t);
      t.focus();
    }
    const d = document.createElement('div');
    d.className = 'sug';
    d.innerHTML = A.map((x) => `<button type="button" tabindex="-1">${esc(x)}</button>`).join('');
    t.closest('.sugw').append(d);
  };
  const take = (b) => {
    const t = b.closest('.sugw').querySelector('input');
    t.value = b.textContent;
    sugOff();
    t.dispatchEvent(new Event('input', { bubbles: true }));
    sugOff();
  };
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('.sug')) e.preventDefault();
  });
  addEventListener('mousedown', (e) => {
    if (e.target.closest('.sug')) e.preventDefault();
  });
  addEventListener('click', (e) => {
    const b = e.target.closest('.sug button');
    if (b) take(b);
  });
  addEventListener('focusout', (e) => {
    if (e.target.dataset?.sug)
      setTimeout(() => {
        if (document.activeElement !== e.target) e.target.closest('.sugw')?.querySelector('.sug')?.remove();
      }, 150);
  });
  addEventListener('keydown', (e) => {
    const B = [...document.querySelectorAll('.sug button')];
    if (!B.length) return;
    const i = B.findIndex((b) => b.className);
    if (e.key === 'Escape') sugOff();
    else if (e.key === 'Enter' && i >= 0) {
      e.preventDefault();
      take(B[i]);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      B[i]?.removeAttribute('class');
      B[(i + (e.key === 'ArrowDown' ? 1 : B.length - (i < 0 ? 0 : 1))) % B.length].className = 'on';
    }
  });
  let drag = null;
  const slide = (t, x) => {
    const b = t.getBoundingClientRect(),
      v = String(Math.round(Math.min(1, Math.max(0, (x - b.left) / b.width)) * 10) / 2);
    if (t.value !== v) {
      t.value = v;
    }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  };
  addEventListener(
    'pointerdown',
    (e) => {
      drag =
        e.pointerType === 'touch' && e.target.type === 'range' && !e.target.dataset.z
          ? { t: e.target, x: e.clientX, v: e.target.value, on: false }
          : null;
    },
    true,
  );
  addEventListener('pointermove', (e) => {
    if (drag && (drag.on ||= Math.abs(e.clientX - drag.x) > 6)) slide(drag.t, e.clientX);
  });
  addEventListener('pointerup', (e) => {
    if (drag) slide(drag.t, e.clientX);
    drag = null;
  });
  addEventListener('pointercancel', () => {
    if (drag) {
      drag.t.value = drag.v;
      drag.t.dispatchEvent(new Event('input', { bubbles: true }));
    }
    drag = null;
  });
  /* Photos upload as you pick them, so saving stays quick. */
  const shrink = (f, m) =>
    new Promise((k, no) => {
      const u = URL.createObjectURL(f),
        i = new Image();
      i.onload = () => {
        const z = Math.min(1, m / Math.max(i.width, i.height)),
          c = document.createElement('canvas');
        c.width = Math.round(i.width * z);
        c.height = Math.round(i.height * z);
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        k(c);
      };
      i.onerror = () => no(Error('That file didn’t open as an image. Try a JPG or PNG.'));
      i.src = u;
    });
  const clip = (f) =>
    new Promise((k) => {
      const u = URL.createObjectURL(f),
        v = document.createElement('video');
      const done = () => {
        k({ w: v.videoWidth || 9, h: v.videoHeight || 16 });
        URL.revokeObjectURL(u);
      };
      v.onloadedmetadata = done;
      v.onerror = done;
      v.preload = 'metadata';
      v.src = u;
    });
  addEventListener('change', async (e) => {
    if (e.target.id !== 'f-pics') return;
    const t = e.target,
      id = location.hash.slice(5),
      f = cur(),
      F = [...t.files],
      b = t.form.querySelector('.go'),
      say = (m) => {
        const p = $('#err');
        if (p) p.textContent = m;
      };
    let bad = '';
    b.disabled = true;
    for (const [i, x] of F.entries()) {
      say(`Adding ${i + 1} of ${F.length}…`);
      try {
        const v = x.type.startsWith('video/');
        if (f.pics.length >= 12) throw Error('Twelve photos and clips is the most one entry can hold.');
        if (v && x.size > 32 * 1048576) throw Error('That clip is over 32 MB. Trim it and try again.');
        let p;
        if (v) {
          const z = await clip(x);
          p = { id: (await assets.upload(x)).id, k: 'v', ...z };
        } else {
          const c = await shrink(x, db ? 1800 : 800);
          p = {
            id: db
              ? (await assets.upload(await new Promise((k) => c.toBlob(k, 'image/jpeg', 0.86)))).id
              : c.toDataURL('image/jpeg', 0.72),
            k: 'i',
            w: c.width,
            h: c.height,
          };
        }
        f.pics.push(p);
      } catch (x) {
        bad = x?.message || 'That one didn’t upload. Try again.';
      }
      if (location.hash.slice(5) === id && $('#mini')) $('#mini').innerHTML = mini(f);
    }
    b.disabled = false;
    t.value = '';
    say(bad);
  });
  /* Cropping: drag to move, pinch, scroll or slide to zoom. crop is the centre (0 to 1) and the zoom. */
  const cropper = (c, k, at0) =>
    new Promise((done) => {
      const d = $('#crop'),
        A = k === 'top' ? 8 / 3 : 1;
      d.innerHTML = `<div class="cv" tabindex="0" role="application" aria-label="Drag to move the picture, arrow keys work too"><i></i></div><div class="cb"><label>Zoom<input type="range" id="cz" data-z="1" min="0" max="100" step="1" value="0"></label><div><button type="button" class="go">Use this</button><button type="button" class="btn">Cancel</button></div></div>`;
      d.showModal();
      const V = d.querySelector('.cv'),
        F = V.querySelector('i'),
        R = $('#cz');
      V.prepend(c);
      let [cx, cy, z] = Array.isArray(at0) && at0.every(Number.isFinite) ? at0 : [0.5, 0.5, 1],
        fw,
        fh,
        W,
        H,
        b;
      const fit = () => {
        W = V.clientWidth;
        H = V.clientHeight;
        fw = Math.min(W - 40, (H - 40) * A, k === 'pic' ? 420 : 1000);
        fh = fw / A;
        b = Math.max(fw / c.width, fh / c.height);
        Object.assign(F.style, {
          width: fw + 'px',
          height: fh + 'px',
          left: (W - fw) / 2 + 'px',
          top: (H - fh) / 2 + 'px',
        });
        go();
      };
      const go = () => {
        z = Math.min(5, Math.max(1, z));
        const s = b * z,
          hx = fw / 2 / s / c.width,
          hy = fh / 2 / s / c.height;
        cx = Math.min(1 - hx, Math.max(hx, cx));
        cy = Math.min(1 - hy, Math.max(hy, cy));
        c.style.transform = `translate(${W / 2 - cx * c.width * s}px,${H / 2 - cy * c.height * s}px) scale(${s})`;
        R.value = (Math.log(z) / Math.log(5)) * 100;
        R.style.setProperty('--p', R.value + '%');
      };
      /* zoom about a point so what's under your fingers stays there */
      const zoom = (n, px = W / 2, py = H / 2) => {
        n = Math.min(5, Math.max(1, n));
        const s = b * z,
          q = b * n;
        cx += ((px - W / 2) * (1 / s - 1 / q)) / c.width;
        cy += ((py - H / 2) * (1 / s - 1 / q)) / c.height;
        z = n;
        go();
      };
      const P = new Map(),
        mid = () => {
          const a = [...P.values()];
          return {
            x: a.reduce((t, p) => t + p.x, 0) / a.length,
            y: a.reduce((t, p) => t + p.y, 0) / a.length,
            d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0,
          };
        },
        pt = (e) => {
          const r = V.getBoundingClientRect();
          return { x: e.clientX - r.left, y: e.clientY - r.top };
        };
      V.onpointerdown = (e) => {
        P.set(e.pointerId, pt(e));
        try {
          V.setPointerCapture(e.pointerId);
        } catch {}
      };
      V.onpointermove = (e) => {
        if (!P.has(e.pointerId)) return;
        const m = mid();
        P.set(e.pointerId, pt(e));
        const n = mid();
        cx -= (n.x - m.x) / (b * z * c.width);
        cy -= (n.y - m.y) / (b * z * c.height);
        m.d && n.d ? zoom((z * n.d) / m.d, n.x, n.y) : go();
      };
      V.onpointerup = V.onpointercancel = (e) => P.delete(e.pointerId);
      V.onwheel = (e) => {
        e.preventDefault();
        const p = pt(e);
        zoom(z * Math.exp(-e.deltaY * 0.0016), p.x, p.y);
      };
      V.onkeydown = (e) => {
        const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (m) {
          e.preventDefault();
          cx += (m[0] * 12) / (b * z * c.width);
          cy += (m[1] * 12) / (b * z * c.height);
          go();
        }
      };
      R.oninput = () => zoom(5 ** (R.value / 100));
      const ro = new ResizeObserver(fit);
      ro.observe(V);
      fit();
      const end = (v) => {
        ro.disconnect();
        d.onclose = null;
        d.close();
        d.innerHTML = '';
        done(v);
      };
      d.onclose = () => end(null);
      d.querySelector('.btn').onclick = () => end(null);
      d.querySelector('.go').onclick = () => {
        const s = b * z,
          w = fw / s,
          h = fh / s,
          o = document.createElement('canvas');
        o.width = Math.round(Math.min(k === 'top' ? 1800 : 480, Math.max(w, k === 'top' ? 800 : 240)));
        o.height = Math.round(o.width / A);
        o.getContext('2d').drawImage(
          c,
          cx * c.width - w / 2,
          cy * c.height - h / 2,
          w,
          h,
          0,
          0,
          o.width,
          o.height,
        );
        end({ c: o, crop: [cx, cy, z] });
      };
    });
  /* The full picture is kept next to the cropped one, so it can be cropped again later. */
  const keepPic = async (f, k, r, o) => {
    busy++;
    const g = $('.save .go');
    if (g && location.hash === '#profile') {
      g.disabled = true;
      $('#err').textContent = 'Adding your picture…';
    }
    let bad = '';
    try {
      const save = async (c, q) =>
        db
          ? (await assets.upload(await new Promise((k) => c.toBlob(k, 'image/jpeg', q)))).id
          : c.toDataURL('image/jpeg', 0.74);
      f[k] = {
        src: typeof o === 'string' ? o : await save(o, 0.86),
        crop: r.crop,
        id: await save(r.c, 0.88),
        w: r.c.width,
        h: r.c.height,
      };
    } catch (x) {
      bad = x?.message || 'That picture didn’t upload. Try again.';
    }
    busy--;
    stowSoon();
    if (location.hash === '#profile') {
      draw();
      $('#err').textContent = bad;
    } else if (bad) toast(bad);
  };
  addEventListener('change', async (e) => {
    const k = e.target.dataset.pic,
      x = k && e.target.files[0];
    if (!x) return;
    const f = drafts.prof;
    let c;
    try {
      c = await shrink(x, db ? 1800 : 900);
    } catch (x) {
      $('#err').textContent = x.message;
      return;
    }
    e.target.value = '';
    const r = await cropper(c, k);
    if (r) await keepPic(f, k, r, c);
  });
  addEventListener('change', (e) => {
    const f = e.target.id === 'n-img' && e.target.files[0];
    if (!f) return;
    const u = URL.createObjectURL(f),
      i = new Image();
    i.onload = () => {
      const k = Math.min(1, 800 / i.width, 1100 / i.height),
        c = document.createElement('canvas');
      c.width = Math.round(i.width * k);
      c.height = Math.round(i.height * k);
      const x = c.getContext('2d');
      x.drawImage(i, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      const s = document.createElement('canvas');
      s.width = s.height = 12;
      const y = s.getContext('2d');
      y.drawImage(c, 0, 0, 12, 12);
      const d = y.getImageData(0, 0, 12, 12).data;
      let best = [217, 217, 214],
        b = -1;
      for (let n = 0; n < d.length; n += 4) {
        const p = [d[n], d[n + 1], d[n + 2]],
          v = Math.max(...p) - Math.min(...p);
        if (v > b) {
          b = v;
          best = p;
        }
      }
      Object.assign(drafts.new, {
        img: c.toDataURL('image/jpeg', 0.82),
        w: c.width,
        h: c.height,
        c: '#' + best.map((v) => v.toString(16).padStart(2, '0')).join(''),
      });
      if (location.hash === '#add') draw();
    };
    i.onerror = () => {
      const p = $('#err');
      if (p) p.textContent = 'That file didn’t open as an image. Try a JPG or PNG.';
    };
    i.src = u;
  });
  addEventListener('submit', async (e) => {
    e.preventDefault();
    const F = e.target,
      D = F.dataset,
      er = (m) => ($('#err').textContent = m);
    if (D.k) {
      const [u, s] = D.k.split('|'),
        t = (said[D.k] || '').trim();
      if (!t) return;
      try {
        await put({ said: { ['r' + Date.now()]: { to: u, s, t, at: Date.now() } } });
        delete said[D.k];
        document.activeElement?.blur();
        draw();
      } catch (x) {
        toast(x.message);
      }
      return;
    }
    if (D.city) {
      const i = $('#ct'),
        n = i.value.trim();
      if (!n) return i.focus();
      if (cities().some((c) => near(c.n, n))) return toast(`You already follow ${n}`);
      try {
        await put({ cities: { [ck(n)]: { n, at: Date.now() } } });
        delete drafts.city;
        i.value = '';
        i.blur();
        draw();
        toast(`Following ${n}`);
      } catch (x) {
        toast(x.message);
      }
      return;
    }
    if (D.w) {
      const i = $('#w-n'),
        n = i.value.trim();
      if (!n) return;
      if (wants(me).some((w) => same(w.n, n))) return toast(`${n} is already on your list`);
      try {
        await put({ want: { [ah(n)]: { n, at: Date.now() } } });
        delete drafts.want;
        i.value = '';
        draw();
        $('#w-n')?.focus();
      } catch (x) {
        toast(x.message);
      }
      return;
    }
    if (D.pf) {
      const f = drafts.prof,
        b = F.querySelector('.go');
      if (!f || b.disabled) return;
      if (f.link.trim() && !web(f.link.trim())) {
        er('That link doesn’t look right. Try something like bandcamp.com/you.');
        return $('#p-link').focus();
      }
      b.disabled = true;
      const v = { ...f };
      for (const k in PF) v[k] = v[k].trim();
      try {
        await put({ prof: v });
        delete drafts.prof;
        stow();
        location.replace('#diary');
        toast('Profile saved');
      } catch (x) {
        b.disabled = false;
        er(x.message);
      }
      return;
    }
    if (D.n) {
      if (location.hash !== '#add') return;
      const n = drafts.new;
      if (!n.artist.trim() || !n.venue.trim() || !n.date)
        return er(
          n.fest
            ? 'Add the festival, where it was and the first day.'
            : 'Add the band, the venue and the date.',
        );
      if (n.fest && n.end && (n.end < n.date || new Date(n.end) - new Date(n.date) > 13 * 864e5))
        return er('The last day should be within two weeks after the first.');
      const m = {
        ...(n.fest ? { fest: true, end: n.end || n.date } : {}),
        id: n.edit || 'c' + Date.now(),
        artist: n.artist.trim(),
        venue: n.venue.trim(),
        date: n.date,
        img: n.img || '',
        w: n.w || 0,
        h: n.h || 0,
        c: n.c || '#d9d9d6',
        city: (n.city || '').trim(),
        sup: n.fest ? '' : (n.sup || '').trim(),
        note: '',
        set: [],
      };
      if (n.edit && mine(n.edit) && up(m))
        return er('You’ve already logged this one, so the date can’t be in the future.');
      const twin =
        !n.edit &&
        shows().find(
          (x) =>
            x.date === m.date &&
            bill(x)
              .concat(x.artist)
              .some((a) => same(a, m.artist)) &&
            !!x.fest === !!m.fest,
        );
      if (twin) {
        delete drafts.new;
        location.replace(up(twin) ? '#show-' + twin.id : '#log-' + twin.id);
        return toast('That show was already here, so you’re on the same page as everyone else.');
      }
      if (!n.edit && !up(m)) {
        drafts.made = m;
        location.hash = 'log-' + m.id;
        return;
      }
      const b = F.querySelector('.go');
      b.disabled = true;
      try {
        await upImg(m);
        n.img = m.img;
        m.v = Date.now();
        const p = { show: pack(m) };
        await put(
          n.edit
            ? {
                ...(mine(m.id) ? { logs: { [m.id]: p } } : {}),
                ...(people[me].going?.[m.id] ? { going: { [m.id]: p } } : {}),
              }
            : { going: { [m.id]: p } },
        );
        delete drafts.new;
        stow();
        location.replace('#show-' + m.id);
        toast(n.edit ? 'Show details fixed' : 'It’s in your diary under Going');
      } catch (x) {
        b.disabled = false;
        er(x.message);
      }
      return;
    }
    const id = D.s,
      f = drafts[id];
    if (!f.r)
      return (
        (F.dataset.later = ''),
        (scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }),
        $('#f-r').focus({ preventScroll: true }),
        er('Give it a rating first.'))
      );
    const b = F.querySelector('.go');
    if (b.disabled) return;
    b.disabled = true;
    const was = mine(id);
    try {
      const l = {
        r: f.r,
        snd: f.snd,
        crd: f.crd,
        spot: f.spot,
        best: f.best.trim(),
        text: f.text.trim(),
        acts: f.acts
          .filter((a) => a.r || a.x)
          .map(({ n, r, x, d }) => ({ n, r, ...(x ? { x } : {}), ...(d >= 0 ? { d } : {}) })),
        pics: f.pics,
        later: F.dataset.later === '1',
      };
      F.dataset.later = '';
      let s = show(id);
      if (!s) {
        s = clone(drafts.made);
        await upImg(s);
        drafts.made.img = s.img;
      }
      if (!listed(id)) l.show = pack(s);
      await put({ logs: { [id]: l } });
      delete drafts[id];
      if (drafts.made?.id === id) {
        delete drafts.made;
        delete drafts.new;
      }
      stow();
      location.replace('#show-' + id);
      toast(
        l.later
          ? 'Saved. It’s waiting in your diary when you want to write it.'
          : was
            ? 'Changes saved'
            : 'Added to your diary',
      );
    } catch (x) {
      b.disabled = false;
      er(x.message);
    }
  });
  /* The poster you tapped travels to its place on the next page. */
  const trail = [[location.hash, 0]];
  let tapped = 0;
  for (const n of ['click', 'submit']) addEventListener(n, () => (tapped = Date.now()), true);
  addEventListener('hashchange', () => {
    const el = from;
    from = null;
    dq = '';
    const h = location.hash,
      b = Date.now() - tapped > 600 && trail.at(-2)?.[0] === h;
    trail.at(-1)[1] = lastY;
    let y = 0;
    if (b) {
      trail.pop();
      y = trail.at(-1)[1];
    } else {
      trail.push([h, 0]);
      const o = (x) => (/^#(diary|bucket|year-.*)$/.test(x) ? 'me' : x.match(/^#[bc]?(u-.*)$/)?.[1]);
      if (o(h) && o(h) === o(trail.at(-2)[0])) y = lastY;
    }
    const go = () => {
      document.documentElement.classList.remove('live');
      draw();
      scrollTo(0, y);
    };
    if (!document.startViewTransition || calm.matches) return go();
    if (el?.isConnected && !document.querySelector('.pic [data-p]')) el.style.viewTransitionName = 'pic';
    document.startViewTransition(go);
  });

  /* Redraw for other people's changes, but never while someone is typing or dragging. */
  let stale = false;
  const refresh = () => {
    const a = document.activeElement;
    if (
      (a && $('#app').contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) ||
      ($('#f-r') && drafts[location.hash.slice(5)])
    ) {
      stale = true;
      return;
    }
    stale = false;
    const y = scrollY;
    draw();
    scrollTo(0, y);
  };
  addEventListener('focusout', () => setTimeout(() => stale && refresh(), 200));
  const mode = (t) => ($('#mode').textContent = t);
  const local = () => {
    try {
      const d = JSON.parse(localStorage.getItem(LK));
      people = { me: d && typeof d === 'object' ? d : { logs: legacy() } };
    } catch {
      people = { me: {} };
    }
    ready = true;
    unstow();
    mode('What you add is saved in this browser only.');
    refresh();
  };
  const connect = async () => {
    const use = (n) => (window.backend?.use ? window.backend.use(n).catch(() => null) : null);
    const [d, user, as, dl] = await Promise.all([use('db'), use('user'), use('assets'), use('downloads')]);
    const id = d && (await user?.id?.());
    if (!d || !id) return local();
    db = d;
    assets = as;
    downloads = dl;
    me = id;
    people = { [me]: {} };
    canWrite = (await user.can?.('data.write')) !== false;
    const slow = setTimeout(() => mode('Can’t reach saved diaries yet. Still trying.'), 10000);
    db.collection('diaries').onSnapshot(
      async (s) => {
        const n = {};
        s.docs.forEach((x) => (n[x.id] = clone(x.data())));
        if (!s.metadata.fromCache) {
          clearTimeout(slow);
          saved = !!n[me];
          if (!ready) {
            ready = true;
            unstow();
          }
          mode('Diaries are shared with everyone who can open this page.');
        }
        n[me] ??= {};
        people = n;
        try {
          const ps = await user.profiles(Object.keys(n));
          for (const u in n) names[u] = ps?.[u]?.name || '';
        } catch {}
        refresh();
      },
      () => {
        clearTimeout(slow);
        ready = false;
        mode('Lost the connection to saved diaries. Reopen the page to carry on.');
      },
    );
  };
  const start = (d) => {
    history.scrollRestoration = 'manual';
    if (d?.drafts) {
      drafts = d.drafts;
      said = d.said || {};
      q = d.q || '';
      at = d.at ?? 2;
    }
    draw();
    connect().catch(local);
  };
  start();
  document.fonts?.ready.then(() => fitNow());
})();
/* The logo gets recut a few times when the page opens or you point at it, then settles. */
{
  const cuts = [
      [
        'M12.1 10.2L30.6 6.4L29.4 35.5L60.3 34.1L86.2 51.1L84.7 79.9L59.1 93.9L11.5 88.8zM30.5 53.3L31.1 76.8L55.6 75.5L68.9 69.3L68.3 55.4L58.2 48.9zM97.7 51.3L117.7 35.4L154.6 39L152.8 92.5L136.3 92.6L132.8 86L118.6 94.8L95.4 82.3zM115 56.6L135.5 52.3L135.3 74.4L122.6 79.5L114.2 73.7zM163.6 36.9L182.2 35.6L183.4 44.2L196.7 32L209.1 37.3L204.3 53.5L194.2 53.7L180.6 62L183.7 89.8L164.3 94.9zM215.3 32.5L232.4 35.5L231.7 45.4L246.3 37.6L259 35.7L257.4 51.6L245.3 52.4L232 63.7L230.4 92.8L210.4 92.3zM265.4 39.6L285.3 34.6L281.9 91.1L264.5 94.3zM263.2 12.4L283.5 8L284.8 27.7L265.1 29.3zM316.6 34.1L343.2 36.3L339.7 56.3L318.4 52.4L310.4 60.5L312.4 73.9L322.6 77.5L341.7 73.8L342.4 88.5L315.6 96.6L294.2 81.9L291.3 52.4zM350.5 52.4L368.6 36.3L408.3 33.6L411.9 91.4L393.2 91.8L390.4 85.1L376 93.1L352.9 86.8zM369.7 57.6L389.4 52.4L393.1 71.8L380.2 75.9L370.4 74.5zM463.3 8.8L479.1 3.7L478.1 90.9L461 95.2L457.9 86.2L440 94.5L420 81.5L420.7 49.3L441 34.2L460.5 37.7zM438.7 55.7L461.4 51.8L457.3 74.5L447.3 79.7L436.8 72.5zM510.5 34.1L533.8 34.1L547.6 52.1L542.3 70.5L506.1 68.5L515.3 78.3L541.1 73.5L540.4 91.7L510.4 96.3L490.4 81.3L485.3 52.8zM505.9 58.3L512.6 50.1L524.7 49.5L529.4 56.5z',
        'M12.1 8.7L30.6 4.8L27.5 36.7L63.4 34L87.9 51.1L83.1 79.2L56.9 92.7L10 91.5zM31.1 53L32 75L54.4 77.4L68.8 70.2L70.3 55.6L57.4 49.6zM97 48.9L116.9 32.6L156.5 39.2L153.2 90.3L136.4 94.2L135.3 88.2L117 94.7L95.3 82.8zM113.8 56.3L137.1 50.4L133.5 73.4L121.3 78.1L112.9 71.5zM164.7 37L180.7 33L182.5 43.2L195.5 33.8L207.4 37.2L206.4 53.6L191.5 51.1L182.9 61.4L183.1 90.4L163.9 93.9zM212.4 34.7L233.3 38.5L231.8 47.6L243.4 35.3L260.6 34.9L257.7 54.5L245.4 55.1L232.3 63L229.8 92.8L211.6 92.6zM265.4 36.3L282.5 33.9L283 90.5L263.3 92.6zM264.6 11.7L281 6.5L283.5 25.9L266.6 28.8zM313.4 34L342.1 39.7L338.7 56.1L320.9 51.7L311.7 61.9L311.1 73.7L320.4 77.7L340.1 74.3L345.1 90L313.4 94.2L294.1 81L290.1 54.3zM349.8 51.5L370.5 36.2L410.7 33.7L412.4 93.5L394 91.8L391 84.6L374 95.3L355.4 88.4zM368.4 59.5L391 53.5L393.1 72.1L379.5 77.6L370.2 75.4zM463.6 7.6L481.6 6.6L478.6 90.5L461.4 92.7L460.6 87.6L437.5 92.9L419.5 82.2L422.8 51.5L439 33.3L462.4 36.3zM440.3 54.7L461.1 54L460.3 73.2L447.3 77L437.6 70.4zM510.3 35.9L532.9 33.1L545.4 50.4L543.3 71L508.2 70.4L513.8 78.5L540.9 75.1L537.3 92.1L510.1 93.6L489.1 80.6L488 51.4zM506.1 59L513.6 48.6L523.7 48.4L530.3 57z',
        'M13.4 10.8L32 7.5L29.8 38.4L60.4 32.9L88.5 52.5L84.4 78.7L57.9 93.1L11.1 90.3zM28.3 51L30.3 77.4L55.9 75.8L69 67.8L69.4 55.7L55.3 50.3zM96 49L118.6 35.3L154.3 39.6L153.1 91.6L134 95.5L134.6 88.6L118.3 94.3L94.5 81.9zM113.8 55.5L135.3 52.4L133.3 73.6L121.4 77.4L114.1 71.9zM162.4 37.9L181.7 32.5L183.6 42.4L196.8 34.2L206.4 38L204.5 55.3L191.3 50.5L180.9 62.5L183 91.9L166.5 95.5zM213.5 33.5L232.1 37.9L229.7 46.8L246 37.2L257.4 35.5L256.6 52.5L245.4 55.4L232.5 65.4L230.2 93.4L211.4 89.9zM264.6 36.8L284.6 36.7L280.8 89.5L265.7 94.1zM262.7 11.1L282.3 9.1L284.8 26.7L264.5 31.4zM313.4 34L344.2 36.7L340.8 57.5L320.4 53L308.7 61.8L310.8 75.2L321.3 77.8L342.7 74.2L345.6 89.8L315 95.8L294.9 81.3L290.7 51.8zM350.6 54.7L370.6 36.4L409 33.5L409.6 92.2L394 92.2L390.5 87L375.9 94.7L354.6 87.9zM368.5 59.7L389.3 53L392.9 72.6L378.3 78.5L371.5 74.3zM460.3 9.2L479.2 5.6L477.9 93.1L460.5 95L458.5 87.5L439.8 95.1L418.5 83.2L423.3 50.6L441.6 36.6L461.1 38.1zM437.9 57.1L461.5 52.9L459.7 73.7L446.8 76.9L438 71.3zM509.6 34.7L533.4 33.9L547.5 52.7L541.4 69.8L506.8 70.5L514 79.6L540.4 73.4L538.9 90.1L507.5 93.8L488.4 79.9L486 50.4zM506.9 58.6L512.4 50.3L524.1 49.4L527.3 56.7z',
      ],
      [
        'M12.1 10.2L30.6 6.4L29.4 35.5L60.3 34.1L86.2 51.1L84.7 79.9L59.1 93.9L11.5 88.8zM30.5 53.3L31.1 76.8L55.6 75.5L68.9 69.3L68.3 55.4L58.2 48.9z',
        'M12.1 8.7L30.6 4.8L27.5 36.7L63.4 34L87.9 51.1L83.1 79.2L56.9 92.7L10 91.5zM31.1 53L32 75L54.4 77.4L68.8 70.2L70.3 55.6L57.4 49.6z',
        'M13.4 10.8L32 7.5L29.8 38.4L60.4 32.9L88.5 52.5L84.4 78.7L57.9 93.1L11.1 90.3zM28.3 51L30.3 77.4L55.9 75.8L69 67.8L69.4 55.7L55.3 50.3z',
      ],
    ],
    logo = document.querySelector('header>a'),
    P = [...logo.querySelectorAll('path')],
    rest = P.map((p) => p.getAttribute('d'));
  let run = 0;
  const recut = () => {
    if (run || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    run = setInterval(() => {
      const end = ++n > 7;
      P.forEach((p, i) => p.setAttribute('d', end ? rest[i] : cuts[i][n % 3]));
      if (end) {
        clearInterval(run);
        run = 0;
      }
    }, 130);
  };
  logo.addEventListener('pointerenter', recut);
  logo.addEventListener('focus', recut);
  recut();
}
