/* The visual editor. The site runs in a frame; everything here reads from it and writes to its design rules. */
(() => {
  const KEY = 'barricade-design-2',
    CMS = 'https://app.pagescms.org/github/redlovespython/barricade/main/file/',
    $ = (s) => document.querySelector(s),
    frame = $('#site'),
    stage = $('#stage'),
    panel = $('#panel'),
    box = $('#box'),
    hov = $('#hov'),
    pub = $('#pub'),
    copy = (o) => JSON.parse(JSON.stringify(o)),
    small = matchMedia('(max-width:720px)'),
    esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
  let win,
    doc,
    D,
    live = {},
    rules = {},
    past = [],
    next = [],
    last = '',
    scale = 1,
    view = small.matches ? 'phone' : 'computer',
    el = null,
    sels = null,
    like = true,
    here = false,
    size = 'all',
    trying = false,
    drag = null,
    tap = null,
    tab = 'text',
    shows = [];

  /* ---------- the frame ---------- */
  const fit = () => {
    const W = stage.clientWidth,
      H = stage.clientHeight,
      pad = small.matches ? 0 : 24;
    const w = view === 'phone' ? (small.matches ? W : 390) : Math.max(1100, W - pad * 2);
    scale = Math.min(1, (W - pad * 2) / w);
    const h = Math.min((H - pad * 2) / scale, view === 'phone' && !small.matches ? 844 : 1e5);
    Object.assign(frame.style, {
      width: w + 'px',
      height: h + 'px',
      transform: `scale(${scale})`,
      left: (W - w * scale) / 2 + 'px',
      top: (H - h * scale) / 2 + 'px',
    });
    document
      .querySelectorAll('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    requestAnimationFrame(outline);
  };
  const PAGES = [
    ['home', 'Home'],
    ['friends', 'Friends'],
    ['diary', 'Diary'],
    ['log', 'Log a show'],
    ['alerts', 'Notifications'],
    ['bucket', 'Bucket list'],
    ['favorites', 'Favorites'],
    ['profile', 'Edit profile'],
    ['add', 'Add a show'],
  ];
  const pages = () => {
    const h = win?.location.hash.slice(1) || 'home',
      id = shows[2]?.id || shows[0]?.id;
    const L = [...PAGES, ...(id ? [['show-' + id, 'A show page']] : [])];
    if (!L.some(([k]) => k === h))
      L.push([
        h,
        h.startsWith('show-') ? 'This show' : h.startsWith('log-') ? 'Logging a show' : 'This page',
      ]);
    const O = Object.entries(rules.pages || {}).map(([k, p]) => ['p-' + k, p.title || 'Untitled']);
    const opt = ([k, x]) => `<option value="${esc(k)}" ${k === h ? 'selected' : ''}>${esc(x)}</option>`;
    $('#page').innerHTML =
      L.filter(([k]) => !k.startsWith('p-'))
        .map(opt)
        .join('') +
      (O.length ? `<optgroup label="Added pages">${O.map(opt).join('')}</optgroup>` : '') +
      '<option value="+">Add a page…</option>';
  };

  /* ---------- added pages ---------- */
  const slug = () => (win.location.hash.startsWith('#p-') ? win.location.hash.slice(3) : '');
  const mine = () => rules.pages?.[slug()];
  const blockOf = (e) => e?.closest?.('[data-b]')?.dataset.b || '';
  /* The lists of added blocks on this page. The site's own pages have one above their content and one below. */
  const spot = () => doc.body.dataset.page;
  const lists = () =>
    mine() ? [mine().blocks] : slug() ? [] : ['top', 'bottom'].map((k) => rules.extra?.[spot()]?.[k] || []);
  const listOf = () => lists().find((L) => L.some((b) => b.id === blockOf(el)));
  const blk = () => listOf()?.find((b) => b.id === blockOf(el));
  const room = () => {
    if (mine()) return;
    const x = ((rules.extra ??= {})[spot()] ??= {});
    x.top ??= [];
    x.bottom ??= [];
  };
  const forget = (part) => {
    for (const z of ['all', 'phone', 'computer'])
      for (const s in rules[z] || {}) if (s.split(/[\s>.:[\]=()]+/).includes(part)) delete rules[z][s];
  };
  const inMenu = () => Object.values(rules.pages || {}).filter((p) => p.menu).length;
  const addPage = () => {
    pub.innerHTML = `<form method="dialog"><h2 id="pubh">Add a page</h2><label class="lab" for="pn">Name</label><input type="text" id="pn" maxlength="40" autocomplete="off" style="margin:8px 0 14px"><label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="checkbox" id="pm" ${inMenu() < 2 ? 'checked' : 'disabled'}> ${inMenu() < 2 ? 'Show it in the site’s menu' : 'The menu already has two added pages'}</label><div class="act"><button class="main">Add page</button><button type="button" id="no">Cancel</button></div></form>`;
    pub.showModal();
    $('#no').onclick = () => pub.close();
    pub.querySelector('form').onsubmit = (e) => {
      const title = $('#pn').value.trim().replace(/\s+/g, ' ');
      if (!title) return (e.preventDefault(), $('#pn').focus());
      const base =
        title
          .toLowerCase()
          .normalize('NFKD')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32) || 'page';
      let k = base;
      for (let n = 2; rules.pages?.[k]; n++) k = base + '-' + n;
      mark();
      (rules.pages ??= {})[k] = { title, menu: $('#pm').checked, blocks: [] };
      apply();
      win.location.hash = 'p-' + k;
    };
  };
  const KINDS = {
    heading: ['Heading', 'New heading'],
    text: ['Text', 'Write something here.'],
    picture: ['Picture', ''],
    button: ['Button', 'See the shows'],
    shows: ['Show posters', 'all'],
  };
  const addBlock = (t) => {
    const id = Math.random().toString(36).slice(2, 8);
    mark();
    room();
    const L = listOf() || lists().at(-1),
      at = L.indexOf(blk());
    L.splice(at >= 0 ? at + 1 : blockOf(el) === 'title' ? 0 : L.length, 0, {
      id,
      t,
      v: t === 'picture' ? shows[0]?.poster || '' : KINDS[t][1],
      ...(t === 'button' ? { to: '#home' } : {}),
    });
    apply();
    tab = 'text';
    const e = doc.querySelector(`[data-b="${id}"]`);
    if (e) {
      e.scrollIntoView({ block: 'center' });
      pick(e);
      if (!small.matches) panel.querySelector('[data-word]')?.select();
    }
  };
  const addRow = () =>
    `<div class="act">${Object.entries(KINDS)
      .map(([k, [n]]) => `<button data-add="${k}">${n}</button>`)
      .join('')}</div>`;
  const pageTools = () => {
    const p = mine();
    return `<h2>${esc(p.title || 'Untitled')}</h2><section class="now"><span class="lab">Add to this page</span>${addRow()}</section><section class="now"><label class="lab" for="pt">Page name</label><input type="text" id="pt" data-title maxlength="40" value="${esc(p.title)}"><button data-a="menu" aria-pressed="${!!p.menu}">${p.menu ? 'In the menu' : 'Not in the menu'}</button><button data-a="page">Page colors and font</button><button data-a="delpage">Delete this page</button></section>`;
  };
  /* The fields for what a block shows, on top of the usual styling. */
  const blockFields = (b) => {
    if (b.t === 'heading' || b.t === 'text' || b.t === 'button') {
      const L = [
          ...PAGES.map(([k, n]) => ['#' + k, n]),
          ...Object.entries(rules.pages || {}).map(([k, p]) => ['#p-' + k, p.title]),
        ],
        web = b.t === 'button' && !L.some(([k]) => k === b.to);
      return `<textarea data-word aria-label="Wording" rows="${b.t === 'text' ? 5 : 2}">${esc(b.v)}</textarea>${b.t === 'button' ? `<select data-to aria-label="Goes to">${L.map(([k, n]) => `<option value="${esc(k)}" ${k === b.to ? 'selected' : ''}>Goes to ${esc(n)}</option>`).join('')}<option value="web" ${web ? 'selected' : ''}>Goes to another website</option></select>${web ? `<input type="text" data-web inputmode="url" placeholder="https://" aria-label="Web address" value="${esc(b.to === 'https://' ? '' : b.to)}">` : ''}` : ''}`;
    }
    if (b.t === 'picture') {
      const L = [...new Map(shows.filter((s) => s.poster).map((s) => [s.poster, s.artist])).entries()],
        other = !L.some(([k]) => k === b.v);
      return `<select data-pic aria-label="Picture">${L.map(([k, n]) => `<option value="${esc(k)}" ${k === b.v ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="other" ${other ? 'selected' : ''}>Your own picture</option></select>${other ? `<p style="margin:0">Upload it under <a href="${CMS.replace('file/', 'media/default')}" target="_blank" rel="noopener">Media in Pages CMS</a>, then type its file name.</p><input type="text" data-file placeholder="my-photo.jpg" aria-label="File name" value="${esc((b.v || '').replace('posters/', ''))}">` : ''}<input type="text" data-alt placeholder="Describe it for people who can’t see it" aria-label="Description" value="${esc(b.alt)}">`;
    }
    return `<select data-which aria-label="Which shows">${[
      ['all', 'All shows'],
      ['up', 'Coming up'],
      ['past', 'Past shows'],
    ]
      .map(([k, n]) => `<option value="${k}" ${k === b.v ? 'selected' : ''}>${n}</option>`)
      .join('')}</select>`;
  };

  /* ---------- naming and finding things ---------- */
  const whole = () => el === doc.documentElement;
  const cls = (e) =>
    [...e.classList]
      .filter((c) => /^[a-z][\w-]*$/i.test(c))
      .map((c) => '.' + c)
      .join('');
  const nth = (e) => `:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`;
  const path = (e, one) => {
    const o = [];
    for (let x = e; x && x !== doc.body && x !== doc.documentElement; x = x.parentElement) {
      if (x.dataset?.b && x.dataset.b !== 'title') {
        o.unshift('.b-' + x.dataset.b);
        break;
      }
      if (x.id === 'app' || x.tagName === 'HEADER' || x.tagName === 'FOOTER') {
        o.unshift(x.id ? '#app' : x.tagName.toLowerCase());
        break;
      }
      const twin =
        [...x.parentElement.children].filter((s) => s.tagName === x.tagName && cls(s) === cls(x)).length > 1;
      o.unshift(x.tagName.toLowerCase() + cls(x) + (twin && one ? nth(x) : ''));
    }
    return o.join('>');
  };
  const sel = (e = el, one = !like) =>
    e === doc.documentElement
      ? here
        ? `html:has(body[data-page=${doc.body.dataset.page}])`
        : 'html:root'
      : `body${here ? `[data-page=${doc.body.dataset.page}]` : ''} ${path(e, one)}`;
  const find = (s) => {
    try {
      return [...doc.querySelectorAll(s)];
    } catch {
      return [];
    }
  };
  const NAMES = {
    H1: 'Title',
    H2: 'Heading',
    H3: 'Heading',
    P: 'Text',
    IMG: 'Picture',
    SVG: 'Icon',
    NAV: 'Menu',
    HEADER: 'Top bar',
    FOOTER: 'Bottom text',
    INPUT: 'Text box',
    TEXTAREA: 'Text box',
    FORM: 'Form',
    UL: 'List',
    OL: 'List',
    LI: 'List item',
    SPAN: 'Text',
    B: 'Text',
    LABEL: 'Label',
    SECTION: 'Section',
  };
  const name = (e) => {
    if (e === doc.documentElement) return 'Whole page';
    if (e.matches('.pg')) return 'Page';
    if (e.matches('.pg > .gal')) return 'Show posters';
    if (e.tagName === 'BUTTON' || e.matches('.go,.btn')) return 'Button';
    if (e.tagName === 'A') return e.querySelector('img') ? 'Poster' : 'Link';
    if (e.tagName === 'IMG' && e.dataset.p) return 'Poster';
    return NAMES[e.tagName.toUpperCase()] || (e.children.length ? 'Group' : 'Text');
  };
  const up = (e) =>
    !e.parentElement || e.parentElement.id === 'app' || e.parentElement === doc.body
      ? doc.documentElement
      : e.parentElement;
  /* The one piece of text inside something, if there is exactly one. */
  const textIn = (e) => {
    if (!e || e === doc.documentElement || /^(INPUT|TEXTAREA|SVG|SELECT)$/i.test(e.tagName)) return null;
    const w = doc.createTreeWalker(e, 4),
      T = [];
    while (w.nextNode()) if (w.currentNode.data.trim()) T.push(w.currentNode);
    return T.length === 1 ? T[0] : null;
  };
  const fromShow = (t) =>
    shows.some((s) => [s.artist, s.venue, s.city, s.note, s.support].some((v) => v && v === t));

  /* ---------- changing things ---------- */
  const mark = (tag = '') => {
    if (tag && tag === last) return;
    last = tag;
    past.push(copy(rules));
    if (past.length > 100) past.shift();
    next = [];
  };
  const clean = () => {
    for (const z of ['all', 'phone', 'computer', 'words', 'hints', 'pages'])
      if (rules[z] && !Object.keys(rules[z]).length) delete rules[z];
    for (const k in rules.extra) {
      const x = rules.extra[k];
      for (const at in x) if (!x[at].length) delete x[at];
      if (!Object.keys(x).length) delete rules.extra[k];
    }
    if (rules.extra && !Object.keys(rules.extra).length) delete rules.extra;
  };
  let named = '';
  const apply = () => {
    clean();
    D.rules = rules;
    D.apply();
    relink();
    const n = Object.entries(rules.pages || {})
      .map(([k, p]) => k + p.title)
      .join();
    if (n !== named) {
      named = n;
      pages();
    }
    try {
      localStorage.setItem(KEY, JSON.stringify({ base: live, rules }));
    } catch {}
    status();
    requestAnimationFrame(outline);
  };
  const set = (o, s = sel()) => {
    const t = ((rules[size] ??= {})[s] ??= {});
    for (const k in o) o[k] == null ? delete t[k] : (t[k] = o[k]);
    if (!Object.keys(t).length) delete rules[size][s];
  };
  const get = (k) => rules[size]?.[sel()]?.[k];
  const same = () => {
    const f = (o) =>
      JSON.stringify(o, (k, v) =>
        v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
          : v,
      );
    return f(rules) === f(live);
  };
  const status = () => {
    $('#undo').disabled = !past.length;
    $('#redo').disabled = !next.length;
    $('#publish').disabled = same();
    $('#publish').textContent = same() ? 'Published' : 'Publish';
  };
  const step = (a, b) => {
    if (!a.length) return;
    b.push(copy(rules));
    rules = a.pop();
    last = '';
    apply();
    if (slug() && !mine()) win.location.hash = 'home';
    draw();
  };
  const undo = () => step(past, next),
    redo = () => step(next, past);
  let tt;
  const toast = (m) => {
    const t = $('#toast');
    t.textContent = m;
    t.hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => (t.hidden = true), 3200);
  };

  /* ---------- the selection box ---------- */
  const rect = (e) => {
    const r = e.getBoundingClientRect(),
      x = parseFloat(frame.style.left),
      y = parseFloat(frame.style.top);
    return {
      left: x + r.left * scale,
      top: y + r.top * scale,
      width: r.width * scale,
      height: r.height * scale,
    };
  };
  const place = (n, r) => {
    for (const k in r) n.style[k] = r[k] + 'px';
  };
  const relink = () => {
    if (!el || el.isConnected) return;
    const c = sels && find(sels.s)[sels.i];
    if (c) el = c;
    else pick(null);
  };
  function outline() {
    if (!doc) return;
    /* The site redraws itself now and then, so pick the same thing up again. */
    relink();
    box.hidden = !el || whole() || trying;
    if (box.hidden) return;
    const r = rect(el);
    place(box, r);
    box.classList.toggle('top', r.top < 26);
    box.classList.toggle('tiny', r.height < 60 || r.width < 60);
  }
  const pick = (e) => {
    if (e?.matches?.('.pg')) e = null;
    el = e;
    last = '';
    hov.hidden = true;
    sels = null;
    if (e && e !== doc.documentElement) {
      const s = `body ${path(e, false)}`;
      sels = { s, i: find(s).indexOf(e) };
      if (e.dataset?.b) sels = { s: `[data-b="${e.dataset.b}"]`, i: 0 };
      $('#tag').textContent = name(e);
    }
    draw();
    outline();
  };

  /* ---------- the panel ---------- */
  const hex = (c) => {
    const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    x.fillStyle = c;
    x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data;
    return d[3] < 8 ? '' : '#' + [0, 1, 2].map((i) => d[i].toString(16).padStart(2, '0')).join('');
  };
  const swatches = () => {
    const c = win.getComputedStyle(doc.documentElement),
      used = JSON.stringify(rules).match(/#[0-9a-f]{6}\b/gi) || [];
    return [
      ...new Set(
        [
          '#ffffff',
          '#111111',
          hex(c.color),
          hex(c.backgroundColor),
          '#5a1522',
          ...used.map((x) => x.toLowerCase()),
        ].filter(Boolean),
      ),
    ].slice(0, 9);
  };
  const colorRow = (k, t, none) => {
    const g = win.getComputedStyle(el),
      v = hex(
        k === 'border-color' ? g.borderTopColor : k === 'color' || k === '--fg' ? g.color : g.backgroundColor,
      );
    return `<div><div class="top"><span class="lab">${t}</span>${get(k) != null ? `<button class="crumb" data-reset="${k}">Reset</button>` : ''}</div><div class="sw">${none ? `<button class="none" data-color="${k}" data-v="transparent" aria-label="No background" aria-pressed="${!v}"></button>` : ''}${swatches()
      .map(
        (c) =>
          `<button data-color="${k}" data-v="${c}" style="background:${c}" aria-label="${c}" aria-pressed="${c === v}"></button>`,
      )
      .join(
        '',
      )}<label>Custom<input type="color" data-color="${k}" value="${v || '#ffffff'}" aria-label="${t}, custom"></label></div></div>`;
  };
  const ROWS = {
    'font-size': ['Size', 10, 140],
    width: ['Width', 5, 100],
    height: ['Height', 10, 900],
    padding: ['Inside', 0, 100],
    'margin-top': ['Above', -80, 200],
    'margin-bottom': ['Below', -80, 200],
    gap: ['Between', 0, 100],
    'border-radius': ['Rounding', 0, 80],
    opacity: ['Visible', 0, 100],
    'line-height': ['Line gap', 80, 260],
    'letter-spacing': ['Letter gap', -5, 30],
    'border-width': ['Border', 0, 24],
  };
  const unit = (k) => (k === 'width' ? '%' : ['opacity', 'line-height'].includes(k) ? '' : 'px');
  const now = (k) => {
    const g = win.getComputedStyle(el),
      r = el.getBoundingClientRect();
    if (k === 'opacity') return Math.round((get(k) ?? g.opacity) * 100);
    if (k === 'line-height')
      return Math.round((get(k) ?? (parseFloat(g.lineHeight) / parseFloat(g.fontSize) || 1.2)) * 100);
    if (get(k) != null) return Math.round(parseFloat(get(k)));
    if (k === 'width')
      return Math.min(100, Math.round((r.width / (el.parentElement?.clientWidth || r.width)) * 100));
    if (k === 'height') return Math.round(r.height);
    return Math.round(parseFloat(g.getPropertyValue(k))) || 0;
  };
  const row = (k) => {
    const [t, a, b] = ROWS[k],
      v = now(k),
      u = { width: '%', opacity: '%', 'line-height': '%' }[k] || 'px';
    return `<div class="row"><span>${t}${get(k) != null ? `<button class="rs" data-reset="${k}" aria-label="Reset ${t.toLowerCase()}">Reset</button>` : ''}</span><input type="range" data-k="${k}" min="${a}" max="${b}" value="${v}" aria-label="${t}"><input type="number" data-k="${k}" value="${v}" aria-label="${t} in ${u === '%' ? 'percent' : 'pixels'}"></div>`;
  };
  const seg = (k, O) =>
    `<div class="seg full" role="group">${O.map(([v, t]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${(k === 'box-shadow' ? get(k) || 'none' : k === 'font-weight' ? (win.getComputedStyle(el).fontWeight >= 600 ? '700' : '400') : win.getComputedStyle(el).getPropertyValue(k).replace('start', 'left')) === v}">${t}</button>`).join('')}</div>`;
  const SHADOWS = [
    ['none', 'No shadow'],
    ['0 8px 24px rgb(0 0 0 / .22)', 'Soft'],
    ['0 14px 40px rgb(0 0 0 / .5)', 'Strong'],
  ];
  const TOGS = [
    ['font-style', 'italic', 'Italic'],
    ['text-decoration', 'underline', 'Underline'],
    ['text-transform', 'uppercase', 'Caps'],
  ];
  const fontRow = () => {
    const f =
      ((whole() ? rules[size]?.[sel() + ' body']?.['font-family'] : get('font-family')) || '').split(
        '"',
      )[1] || '';
    return `<select data-font aria-label="Font"><option value="">Host Grotesk</option>${D.FONTS.map((x) => `<option ${x === f ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  };
  const isBox = () => !!el?.matches?.(D.BOX) && !!D.hintKey(el);
  const hintField = () =>
    isBox()
      ? `<label class="lab" for="ph">Placeholder</label><input type="text" id="ph" data-hint maxlength="80" value="${esc(el.placeholder)}"><p style="margin:0">It shows while the box is empty and goes away when someone clicks in.</p>`
      : '';
  function draw() {
    if (!doc) return;
    status();
    panel.classList.toggle('idle', !el || trying);
    if (trying)
      return void (panel.innerHTML =
        '<h2>Preview</h2><p>The site works as normal here. Go back to editing when you’re ready.</p>');
    const hidden = ['all', 'phone', 'computer'].flatMap((z) =>
      Object.entries(rules[z] || {})
        .filter(([, o]) => o.display === 'none')
        .map(([s]) => [z, s]),
    );
    if (!el) {
      panel.innerHTML =
        (mine()
          ? pageTools()
          : `<h2>${small.matches ? 'Tap' : 'Click'} anything to change it</h2><p>Then drag it to move it, or pull a corner to resize it.</p><div class="act" style="margin-top:14px"><button data-a="page">Page colors and font</button><button data-a="addpage">Add a page</button></div>${slug() ? '' : `<section class="now"><span class="lab">Add to this page</span>${addRow()}${spot() === 'show' ? '<p style="margin:0">It shows up on every show’s page.</p>' : ''}</section>`}`) +
        (hidden.length
          ? `<section class="now" style="display:grid"><span class="lab">Hidden</span><div class="act">${hidden.map(([z, s], i) => `<button data-show="${i}">Show ${esc((find(s)[0] ? name(find(s)[0]) : 'item').toLowerCase())}${find(s)[0]?.textContent.trim() ? ' “' + esc(find(s)[0].textContent.trim().slice(0, 18)) + '”' : ''}</button>`).join('')}</div></section>`
          : '');
      if (!same())
        panel.insertAdjacentHTML(
          'beforeend',
          '<section class="now"><button data-a="discard">Discard unpublished changes</button></section>',
        );
      panel.querySelectorAll('[data-show]').forEach(
        (b) =>
          (b.onclick = () => {
            const [z, s] = hidden[b.dataset.show];
            mark();
            delete rules[z][s].display;
            if (!Object.keys(rules[z][s]).length) delete rules[z][s];
            apply();
            draw();
          }),
      );
      return;
    }
    const all = whole() ? 0 : find(`body ${path(el, false)}`).length,
      T = textIn(el),
      bid = blockOf(el),
      B = blk(),
      src = T ? D.original(T).trim().replace(/\s+/g, ' ') : '',
      g = win.getComputedStyle(el),
      group = el.children.length > 1 && !/^svg$/i.test(el.tagName);
    const media = /^(IMG|SVG|VIDEO)$/i.test(el.tagName),
      S = [];
    if (media && B?.t === 'picture') S.push(['text', 'Picture', blockFields(B)]);
    if (!media)
      S.push([
        'text',
        'Text',
        `${hintField()}${B ? blockFields(B) : T ? (bid !== 'title' && fromShow(src) ? `<p style="margin:0">This comes from the show list. <a href="${CMS}shows" target="_blank" rel="noopener">Edit the show</a></p>` : `<textarea data-word aria-label="Wording" rows="2">${esc(T.data.trim().replace(/\s+/g, ' '))}</textarea>`) : ''}${fontRow()}${
          whole()
            ? ''
            : row('font-size') +
              seg('font-weight', [
                ['400', 'Regular'],
                ['700', 'Bold'],
              ]) +
              seg('text-align', [
                ['left', 'Left'],
                ['center', 'Center'],
                ['right', 'Right'],
              ]) +
              `<div class="seg full" role="group">${TOGS.map(([k, v, n]) => `<button data-tog="${k}" aria-pressed="${g.getPropertyValue(k).includes(v)}">${n}</button>`).join('')}</div>` +
              row('line-height') +
              row('letter-spacing')
        }`,
      ]);
    S.push([
      'color',
      'Color',
      whole()
        ? colorRow('--pg', 'Page') +
          colorRow('--fg', 'Text') +
          `<p style="margin:0">Pages normally take their color from the poster. Picking one here replaces that.</p><button data-a="pattern" aria-pressed="${get('background-image') !== 'none'}">Small b pattern</button>`
        : (media ? '' : colorRow('color', 'Text')) +
          colorRow('background-color', 'Background', 1) +
          row('opacity'),
    ]);
    if (!whole()) {
      S.push([
        'size',
        'Size',
        row('width') +
          row('height') +
          row('border-radius') +
          row('border-width') +
          (now('border-width') ? colorRow('border-color', 'Border color') : '') +
          seg('box-shadow', SHADOWS) +
          (g.clipPath !== 'none' || get('clip-path')
            ? `<button data-a="cut" aria-pressed="${g.clipPath !== 'none'}">Angled edges</button>`
            : ''),
      ]);
      S.push([
        'space',
        'Spacing',
        row('margin-top') + row('margin-bottom') + row('padding') + (group ? row('gap') : ''),
      ]);
      S.push([
        'arrange',
        'Arrange',
        `<div class="two"><button data-a="earlier">Move earlier</button><button data-a="later">Move later</button></div>${B && el.dataset.b ? `<div class="two"><button data-a="copy">Duplicate</button><button data-a="beside" aria-pressed="${!!B.side}" ${listOf().indexOf(B) ? '' : 'disabled'}>Side by side</button></div>` : ''}${mine() || B ? `<span class="lab">Add below this</span>${addRow()}` : ''}${group ? `<div class="seg full"><button data-a="stack">Stack</button><button data-a="side">Side by side</button></div>` : ''}${get('translate') ? '<button data-reset="translate">Put back where it was</button>' : ''}<div class="two"><button data-a="hide">${B && el.dataset.b ? 'Delete' : 'Hide'}</button><button data-a="reset">Reset all of it</button></div>`,
      ]);
    }
    if (tab !== 'where' && !S.some(([k]) => k === tab)) tab = S[0][0];
    const p = whole() ? null : up(el),
      keep = panel.scrollTop;
    panel.innerHTML = `<div class="top"><div><h2>${name(el)}</h2>${p ? `<button class="crumb" data-a="up">Select the ${name(p).toLowerCase()} around it</button>` : ''}</div><button class="icon" data-a="close" aria-label="Done with this"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
<div id="tabs">${S.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}<button data-tab="where" aria-pressed="${tab === 'where'}">Where</button></div>
${S.map(([k, t, h]) => `<section class="${k === tab ? 'now' : ''}"><h3>${t}</h3>${h}</section>`).join('')}
<section class="${tab === 'where' ? 'now' : ''}"><h3>Where this applies</h3>${all > 1 ? `<select data-w="like" aria-label="Which ones"><option value="1">All ${all} like this</option><option value="0" ${like ? '' : 'selected'}>Just this one</option></select>` : ''}<select data-w="here" aria-label="Which pages"><option value="0">Every page</option><option value="1" ${here ? 'selected' : ''}>Only this page</option></select><select data-w="size" aria-label="Which screens">${[
      ['all', 'Phones and computers'],
      ['phone', 'Only phones'],
      ['computer', 'Only computers'],
    ]
      .map(([k, t]) => `<option value="${k}" ${k === size ? 'selected' : ''}>${t}</option>`)
      .join('')}</select></section>`;
    panel.scrollTop = keep;
  }

  const reorder = (by) => {
    const p = el.parentElement,
      K = [...p.children],
      c = win.getComputedStyle(p);
    const S = K.map((k, i) => [k, +win.getComputedStyle(k).order || 0, i])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2])
      .map((x) => x[0]);
    const i = S.indexOf(el),
      j = i + by;
    if (j < 0 || j >= S.length) return toast(by < 0 ? 'It’s already first.' : 'It’s already last.');
    S.splice(j, 0, S.splice(i, 1)[0]);
    mark();
    if (!/flex|grid/.test(c.display)) set({ display: 'flex', 'flex-direction': 'column' }, sel(p));
    S.forEach((k, n) => set({ order: String(n + 1) }, sel(p) + '>' + k.tagName.toLowerCase() + nth(k)));
  };
  const shuffle = (by) => {
    const L0 = listOf().indexOf(blk());
    mark();
    room();
    const A = lists(),
      L = listOf(),
      b = blk(),
      j = L0 + by;
    let to = L,
      at = j;
    if (j < 0 || j >= L.length) {
      to = A[A.indexOf(L) + by];
      if (!to) return toast(by < 0 ? 'It’s already first.' : 'It’s already last.');
      at = by < 0 ? to.length : 0;
    }
    L.splice(L0, 1);
    to.splice(at, 0, b);
  };
  const act = {
    up: () => pick(up(el)),
    close: () => pick(null),
    page: () => {
      pick(doc.documentElement);
    },
    earlier: () => (blk() && el.dataset.b ? shuffle(-1) : reorder(-1)),
    later: () => (blk() && el.dataset.b ? shuffle(1) : reorder(1)),
    addpage: () => addPage(),
    copy: () => {
      const b = blk(),
        L = listOf(),
        id = Math.random().toString(36).slice(2, 8);
      mark();
      L.splice(L.indexOf(b) + 1, 0, { ...copy(b), id });
      for (const z of ['all', 'phone', 'computer'])
        for (const [s, o] of Object.entries(rules[z] || {}))
          if (s.split(/[\s>.:[\]=()]+/).includes('b-' + b.id))
            rules[z][s.replace('b-' + b.id, 'b-' + id)] = copy(o);
      apply();
      const e = doc.querySelector(`[data-b="${id}"]`);
      if (e) pick(e);
    },
    beside: () => {
      mark();
      if (blk().side) delete blk().side;
      else blk().side = true;
    },
    discard: () => {
      mark();
      rules = copy(live);
      toast('Back to the published version. Undo brings your changes back.');
    },
    menu: () => {
      if (!mine().menu && inMenu() > 1) return toast('The menu fits two added pages. Take one out first.');
      mark();
      mine().menu = !mine().menu;
    },
    delpage: () => {
      const k = slug(),
        name = mine().title;
      mark();
      delete rules.pages[k];
      forget('pg-' + k);
      forget('p-' + k);
      for (const p of Object.values(rules.pages))
        for (const b of p.blocks) if (b.to === '#p-' + k) b.to = '#home';
      for (const x of Object.values(rules.extra || {}))
        for (const L of Object.values(x)) for (const b of L) if (b.to === '#p-' + k) b.to = '#home';
      win.location.hash = 'home';
      toast(`Deleted ${name}. Undo brings it back.`);
    },
    stack: () => (mark(), set({ display: 'flex', 'flex-direction': 'column' })),
    side: () => (mark(), set({ display: 'flex', 'flex-direction': 'row' })),
    cut: () => (mark(), set({ 'clip-path': get('clip-path') ? null : 'none' })),
    pattern: () => (mark(), set({ 'background-image': get('background-image') ? null : 'none' })),
    hide: () => {
      mark();
      const b = blk();
      if (b && el.dataset.b) {
        const L = listOf();
        L.splice(L.indexOf(b), 1);
        forget('b-' + b.id);
        pick(null);
        return toast('Deleted. Undo brings it back.');
      }
      set({ display: 'none' });
      pick(null);
      toast('Hidden. Undo brings it back.');
    },
    reset: () => {
      mark();
      for (const z of ['all', 'phone', 'computer']) if (rules[z]) delete rules[z][sel()];
      if (isBox() && rules.hints) delete rules.hints[D.hintKey(el)];
      const T = textIn(el);
      if (T && rules.words && !blockOf(el)) delete rules.words[D.original(T).trim().replace(/\s+/g, ' ')];
    },
  };
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.add) return addBlock(d.add);
    if (d.tab) tab = d.tab;
    else if (d.a) act[d.a]();
    else if (d.reset) {
      mark();
      set({
        [d.reset]: null,
        ...(d.reset === 'width'
          ? { 'max-width': null }
          : d.reset === 'translate'
            ? { position: null, 'z-index': null }
            : d.reset === 'border-width'
              ? { 'border-style': null, 'border-color': null }
              : {}),
      });
    } else if (d.tog) {
      const v = TOGS.find(([k]) => k === d.tog)[1],
        off = win.getComputedStyle(el).getPropertyValue(d.tog).includes(v);
      mark();
      set({ [d.tog]: off ? (d.tog === 'font-style' ? 'normal' : 'none') : v });
    } else if (d.color) {
      mark();
      set({ [d.color]: d.v });
    } else if (d.set) {
      mark();
      set({ [d.set]: d.v });
    } else return;
    apply();
    draw();
    /* Redrawing the panel must not lose the keyboard's place. */
    const q = d.a
      ? `[data-a="${d.a}"]`
      : d.tab
        ? `[data-tab="${d.tab}"]`
        : d.color
          ? `[data-color="${d.color}"][data-v="${d.v}"]`
          : d.set
            ? `[data-set="${d.set}"][data-v="${d.v}"]`
            : d.tog
              ? `[data-tog="${d.tog}"]`
              : '';
    if (q) panel.querySelector(q)?.focus({ preventScroll: true });
  });
  const setK = (k, v) =>
    set({
      [k]: k === 'opacity' || k === 'line-height' ? String(v / 100) : v + unit(k),
      ...(k === 'border-width' ? { 'border-style': 'solid' } : {}),
      ...(k === 'width' ? { 'max-width': 'none' } : {}),
    });
  panel.addEventListener('input', (e) => {
    const t = e.target,
      d = t.dataset;
    if ('title' in d || ('word' in d && blockOf(el) === 'title')) {
      mark('title' + slug());
      mine().title = t.value.trim().replace(/\s+/g, ' ') || 'Untitled';
    } else if ('word' in d && blk()) {
      mark('block' + blk().id);
      blk().v = t.value;
    } else if ('hint' in d) {
      const k = D.hintKey(el);
      mark('hint' + k);
      (rules.hints ??= {})[k] = t.value;
      if (t.value === (k[0] === '#' ? '' : k)) delete rules.hints[k];
    } else if ('alt' in d) {
      mark('alt' + blk().id);
      blk().alt = t.value;
    } else if ('word' in d) {
      const n = textIn(el);
      if (!n) return;
      const s = D.original(n).trim().replace(/\s+/g, ' '),
        v = t.value.replace(/\s+/g, ' ').trim();
      mark('word' + s);
      rules.words ??= {};
      !v || v === s ? delete rules.words[s] : (rules.words[s] = v);
    } else if (d.k) {
      if (t.value === '' || t.value === '-') return;
      mark(sel() + size + d.k);
      setK(d.k, +t.value);
      panel.querySelectorAll(`[data-k="${d.k}"]`).forEach((x) => x !== t && (x.value = t.value));
    } else if (d.color) {
      mark(sel() + size + d.color);
      set({ [d.color]: t.value });
    } else return;
    apply();
  });
  /* Leaving a field must not rebuild the panel under a click that is still happening, or lose the keyboard's place. */
  let pressed = false,
    waiting = false;
  const redraw = () => {
    waiting = true;
    if (!pressed) setTimeout(flush);
  };
  const flush = () => {
    if (!waiting) return;
    waiting = false;
    const a = panel.contains(document.activeElement) ? document.activeElement : null,
      q =
        a &&
        [...a.attributes]
          .filter((x) => /^data-|^type$/.test(x.name))
          .map((x) => `[${x.name}="${CSS.escape(x.value)}"]`)
          .join('');
    draw();
    const n = q && panel.querySelector(q);
    if (!n) return;
    n.focus({ preventScroll: true });
    if (/^(number|text)$/.test(n.type)) n.select();
  };
  panel.addEventListener('pointerdown', () => (pressed = true));
  for (const k of ['pointerup', 'pointercancel'])
    addEventListener(k, () => setTimeout(() => ((pressed = false), flush())));
  panel.addEventListener('change', (e) => {
    const t = e.target,
      d = t.dataset;
    const b = blk();
    if (b && ['to', 'web', 'pic', 'file', 'which'].some((k) => k in d)) {
      const v = t.value.trim();
      mark();
      if ('to' in d) b.to = v === 'web' ? 'https://' : v;
      else if ('web' in d) b.to = !v ? 'https://' : /^(https?:\/\/|mailto:)/i.test(v) ? v : 'https://' + v;
      else if ('pic' in d) b.v = v === 'other' ? '' : v;
      else if ('file' in d) b.v = v ? 'posters/' + v.replace(/^.*\//, '') : '';
      else b.v = v;
      apply();
    } else if ('font' in d) {
      mark();
      set({ 'font-family': t.value ? `"${t.value}",sans-serif` : null }, whole() ? sel() + ' body' : sel());
      if (whole()) toast('Font changed everywhere.');
      apply();
    } else if (d.w) {
      d.w === 'size'
        ? (size = t.value)
        : d.w === 'like'
          ? (like = t.value === '1')
          : (here = t.value === '1');
      if (d.w === 'size' && size !== 'all' && size !== view && !small.matches) {
        view = size;
        fit();
      }
    }
    last = '';
    if (!['word', 'title', 'alt', 'hint'].some((k) => k in d)) redraw();
  });

  /* ---------- working on the page ---------- */
  const target = (e) => {
    const t = e.target.closest?.('svg') || e.target;
    return !t?.tagName || [doc.body, doc.documentElement].includes(t) || t.id === 'app'
      ? doc.documentElement
      : t;
  };
  const stop = (e) => {
    if (!trying) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  const held = (e) => el && !whole() && el.contains(e.target);
  const shift = () => (get('translate') || '0 0').split(' ').map((n) => parseFloat(n) || 0);
  /* Moved things go on top of what they land on. */
  const moveTo = (x, y) => {
    const o = { translate: x || y ? `${x}px ${y}px` : null };
    if (!o.translate) o.position = o['z-index'] = null;
    else if (win.getComputedStyle(el).position === 'static')
      Object.assign(o, { position: 'relative', 'z-index': '1' });
    set(o);
  };
  const lines = () => {
    const X = [win.innerWidth / 2],
      Y = [];
    for (const s of el.parentElement.children) {
      if (s === el) continue;
      const r = s.getBoundingClientRect();
      if (r.width && r.height)
        (X.push(r.left, r.right, r.left + r.width / 2), Y.push(r.top, r.bottom, r.top + r.height / 2));
    }
    const p = el.parentElement.getBoundingClientRect();
    X.push(p.left, p.right);
    return [X, Y];
  };
  const snap = (a, L) => {
    let best = null;
    for (const p of a)
      for (const l of L)
        if (Math.abs(l - p) < 6 && (!best || Math.abs(l - p) < Math.abs(best.d))) best = { d: l - p, l };
    return best;
  };
  const guide = (n, l, k) => {
    n.hidden = !l;
    if (l) n.style[k] = parseFloat(frame.style[k]) + l.l * scale + 'px';
  };
  const startMove = (e) => {
    const [x, y = 0] = shift();
    drag = { x: e.clientX, y: e.clientY, ox: x, oy: y, r: el.getBoundingClientRect(), go: false };
  };
  const wire = () => {
    const on = (t, f, o = true) => win.addEventListener(t, f, o);
    for (const t of ['click', 'mousedown', 'mouseup', 'dragstart', 'submit']) on(t, stop);
    on('dblclick', (e) => {
      stop(e);
      if (trying) return;
      tab = 'text';
      draw();
      const a = panel.querySelector('[data-word],[data-hint]');
      a
        ? (a.focus(), a.select())
        : el &&
          fromShow(textIn(el)?.data.trim()) &&
          toast('This comes from the show list. Use “Edit the show”.');
    });
    on('touchstart', (e) => !trying && held(e) && e.preventDefault(), { capture: true, passive: false });
    on('pointerdown', (e) => {
      if (trying) return;
      stop(e);
      document.activeElement?.blur?.();
      if (e.pointerType === 'touch' && !held(e)) return void (tap = { x: e.clientX, y: e.clientY });
      if (e.button) return;
      const t = target(e);
      /* Pressing inside a selected group drags the group. A plain click there picks the smaller thing. */
      if (held(e)) {
        startMove(e);
        drag.inner = t;
      } else {
        pick(t === doc.documentElement && mine() ? null : t);
        if (el && !whole()) startMove(e);
      }
    });
    on('pointermove', (e) => {
      if (trying) return;
      stop(e);
      if (drag && el) {
        let dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!drag.go && Math.hypot(dx, dy) < 5) return;
        if (!drag.go) {
          drag.go = true;
          mark();
          drag.L = lines();
        }
        const r = drag.r,
          sx = e.altKey ? null : snap([r.left + dx, r.right + dx, r.left + r.width / 2 + dx], drag.L[0]),
          sy = e.altKey ? null : snap([r.top + dy, r.bottom + dy, r.top + r.height / 2 + dy], drag.L[1]);
        if (sx) dx += sx.d;
        if (sy) dy += sy.d;
        guide($('#gx'), sx, 'left');
        guide($('#gy'), sy, 'top');
        const X = Math.round(drag.ox + dx),
          Y = Math.round(drag.oy + dy);
        moveTo(X, Y);
        return apply();
      }
      const t = target(e);
      hov.hidden = e.pointerType === 'touch' || t === doc.documentElement || t === el;
      if (!hov.hidden) place(hov, rect(t));
    });
    on('pointerup', (e) => {
      if (trying) return;
      stop(e);
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) pick(target(e));
      else if (drag && !drag.go && drag.inner && drag.inner !== el) pick(drag.inner);
      else if (drag?.go) draw();
      end();
    });
    on('pointercancel', () => end());
    doc.documentElement.addEventListener('mouseleave', () => (hov.hidden = true));
    on('scroll', () => {
      hov.hidden = true;
      outline();
    });
    on('hashchange', () => {
      pages();
      if (!trying) pick(null);
    });
    on('keydown', keys);
    const st = doc.createElement('style');
    st.textContent =
      'html:not(.trying) *{cursor:default!important;user-select:none!important;-webkit-user-select:none!important}';
    doc.head.append(st);
  };
  const end = () => {
    drag = tap = null;
    $('#gx').hidden = $('#gy').hidden = true;
  };
  const grips = $('#box');
  let pull = null;
  grips.addEventListener('pointerdown', (e) => {
    const g = e.target.dataset.grip;
    if (!g) return;
    e.preventDefault();
    e.target.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    pull = {
      g,
      x: e.clientX,
      y: e.clientY,
      w: r.width,
      h: r.height,
      p: el.parentElement.clientWidth || r.width,
      go: false,
    };
  });
  grips.addEventListener('pointermove', (e) => {
    if (!pull) return;
    if (!pull.go) {
      pull.go = true;
      mark();
    }
    const { g } = pull;
    if (g.includes('e'))
      setK(
        'width',
        Math.min(100, Math.max(3, +(((pull.w + (e.clientX - pull.x) / scale) / pull.p) * 100).toFixed(1))),
      );
    if (g.includes('s')) setK('height', Math.max(8, Math.round(pull.h + (e.clientY - pull.y) / scale)));
    apply();
  });
  for (const t of ['pointerup', 'pointercancel'])
    grips.addEventListener(t, () => {
      if (pull?.go) draw();
      pull = null;
    });

  function keys(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range',
      mod = e.metaKey || e.ctrlKey,
      k = e.key.toLowerCase();
    if (pub.open || (trying && e.key !== 'Escape')) return;
    if (
      mod &&
      (k === 'z' || k === 'y') &&
      !(typing && e.target.type !== 'number' && !('word' in e.target.dataset || 'hint' in e.target.dataset))
    ) {
      e.preventDefault();
      return k === 'y' || e.shiftKey ? redo() : undo();
    }
    if (e.key === 'Escape') return trying ? preview() : typing ? e.target.blur() : pick(null);
    if (typing || !el || whole() || e.target.type === 'range') return;
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (m) {
      e.preventDefault();
      const [x, y = 0] = shift(),
        n = e.shiftKey ? 10 : 1;
      mark('nudge' + sel());
      moveTo(x + m[0] * n, y + m[1] * n);
      apply();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      act.hide();
      apply();
      draw();
    }
  }
  addEventListener('keydown', keys);

  /* ---------- top bar ---------- */
  const preview = () => {
    trying = !trying;
    doc.documentElement.classList.toggle('trying', trying);
    document.body.classList.toggle('try', trying);
    $('#try').setAttribute('aria-pressed', trying);
    $('#try').textContent = trying ? 'Edit' : 'Preview';
    draw();
    fit();
  };
  $('#try').onclick = preview;
  $('#undo').onclick = undo;
  $('#redo').onclick = redo;
  $('#view').onclick = (e) => {
    const v = e.target.dataset.view;
    if (v) {
      view = v;
      if (size !== 'all') size = v;
      fit();
      draw();
    }
  };
  $('#page').onchange = (e) => {
    if (e.target.value === '+') return (pages(), addPage());
    pick(null);
    win.location.hash = e.target.value;
  };

  /* ---------- publishing ---------- */
  let poll;
  const fetchLive = () =>
    fetch('content/design.json?' + Date.now(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => JSON.parse(d.design || '{}') || {});
  const isLive = () => {
    pub.innerHTML =
      '<h2 id="pubh">It’s live</h2><p>Everyone who opens the site sees your changes now.</p><div class="act"><button class="main" id="ok">Done</button></div>';
    $('#ok').onclick = () => pub.close();
  };
  $('#publish').onclick = () => {
    const text = JSON.stringify(rules);
    pub.innerHTML = `<h2 id="pubh">Publish your changes</h2><p>The button copies your design and opens Pages CMS in a new tab.</p><ol><li>Click in the Design box and select everything in it</li><li>Paste</li><li>Hit Save</li></ol><p id="wait" hidden role="status">Waiting for your save. This takes a minute or two after you hit it, and you can close this window.</p><textarea id="raw" readonly hidden aria-label="Your design"></textarea><div class="act"><button class="main" id="go">Copy and open Pages CMS</button><button id="no">Not yet</button></div>`;
    pub.showModal();
    $('#no').onclick = () => pub.close();
    $('#go').onclick = async () => {
      let ok = true;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        ok = false;
      }
      if (!ok) {
        const r = $('#raw');
        r.hidden = false;
        r.value = text;
        r.select();
        ok = document.execCommand('copy');
      }
      if (ok) open(CMS + 'design', '_blank', 'noopener');
      else return toast('Copy the text in the box yourself, then open Pages CMS.');
      $('#wait').hidden = false;
      $('#go').textContent = 'Copy again';
      clearInterval(poll);
      let n = 0;
      poll = setInterval(async () => {
        if (++n > 60) return clearInterval(poll);
        try {
          const l = await fetchLive(),
            mine = rules;
          live = l;
          if (JSON.stringify(l) === text) {
            clearInterval(poll);
            rules = mine;
            apply();
            pub.open ? isLive() : toast('Your changes are live.');
          }
        } catch {}
      }, 8000);
    };
  };

  /* ---------- start ---------- */
  frame.addEventListener(
    'load',
    async () => {
      win = frame.contentWindow;
      doc = win.document;
      D = win.design;
      if (!D) return;
      await D.ready;
      live = copy(D.rules);
      rules = copy(live);
      try {
        const s = JSON.parse(localStorage.getItem(KEY));
        if (s?.rules) {
          rules = s.rules;
          /* Added blocks used to be found by their place on the page, now by their own name. */
          for (const z of ['all', 'phone', 'computer'])
            for (const k of Object.keys(rules[z] || {})) {
              const n = k.replace(/^(body\S*) \S*?\.b-([a-z0-9]+)/, '$1 .b-$2');
              if (n !== k) {
                rules[z][n] = { ...rules[z][k], ...rules[z][n] };
                delete rules[z][k];
              }
            }
          const f = JSON.stringify;
          if (f(s.base) !== f(live) && f(s.rules) !== f(live)) {
            if (f(s.rules) === f(s.base)) rules = copy(live);
            else {
              pub.innerHTML =
                '<h2 id="pubh">Someone published a newer design</h2><p>You also have changes here that you haven’t published. Which do you want to work on? Publishing yours replaces theirs.</p><div class="act"><button class="main" id="theirs">The newer one</button><button id="mine">Mine</button></div>';
              pub.showModal();
              $('#mine').onclick = () => pub.close();
              $('#theirs').onclick = () => {
                mark();
                rules = copy(live);
                apply();
                draw();
                pub.close();
              };
            }
          }
        }
      } catch {}
      try {
        shows = await fetch('content/shows.json').then((r) => r.json());
      } catch {}
      wire();
      pages();
      apply();
      draw();
      fit();
      setInterval(outline, 300);
    },
    { once: true },
  );
  new ResizeObserver(fit).observe(stage);
  small.addEventListener('change', () => {
    view = small.matches ? 'phone' : 'computer';
    fit();
    draw();
  });
  fit();
  frame.src = 'index.html' + (location.hash || '#home');
})();
