/* Applies the changes made in the visual editor (content/design.json). Add ?edit to the address to open the editor. */
(() => {
  if (new URLSearchParams(location.search).has('edit'))
    return location.replace('editor.html' + location.hash);
  const PROPS =
    'color,background-color,background-image,font-family,font-size,font-weight,text-align,padding,margin-top,margin-bottom,gap,width,max-width,height,border-radius,clip-path,opacity,display,flex-direction,order,translate,position,z-index,font-style,text-decoration,text-transform,line-height,letter-spacing,border-width,border-style,border-color,box-shadow,--pg,--fg'.split(
      ',',
    );
  const FONTS = ['Space Grotesk', 'Archivo', 'Instrument Serif', 'Courier Prime', 'Anton'];
  const SIZES = { all: '', phone: '@media(max-width:720px)', computer: '@media(min-width:721px)' };
  const safe = (v) => typeof v === 'string' && v.length < 80 && !/[;{}<>\\]|url|expression/i.test(v);
  const css = (rules) =>
    Object.entries(SIZES)
      .map(([size, media]) => {
        const body = Object.entries(rules?.[size] || {})
          .filter(([sel]) => !/[{}<\\;@]/.test(sel))
          .map(([sel, o]) => {
            const d = Object.entries(o || {}).filter(([k, v]) => PROPS.includes(k) && safe(v));
            return d.length ? `${sel}{${d.map(([k, v]) => `${k}:${v}!important`).join(';')}}` : '';
          })
          .join('\n');
        return media ? `${media}{${body}}` : body;
      })
      .join('\n');
  const st = document.createElement('style'),
    fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  document.head.append(fonts, st);
  const page = () =>
    (document.body.dataset.page = (location.hash.slice(1) || 'home')
      .replace(/^(?!p-)([a-z]+)-.*/, '$1')
      .replace(/[^\w-]/g, ''));
  page();
  addEventListener('hashchange', () => {
    page();
    extra();
  });

  /* Wording changes: rules.words maps the original text to the new text, wherever it appears. */
  const seen = new WeakMap();
  const original = (n) => {
    const s = seen.get(n);
    return s && s.out === n.data ? s.src : n.data;
  };
  const word = (n) => {
    if (
      /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement?.tagName) ||
      n.parentElement?.closest('[data-b],[data-own]')
    )
      return;
    const src = original(n),
      key = src.trim().replace(/\s+/g, ' '),
      w = D.rules.words,
      to = key && w && Object.hasOwn(w, key) && typeof w[key] === 'string' ? w[key] : null,
      out = to == null ? src : src.match(/^\s*/)[0] + to + src.match(/\s*$/)[0];
    if (out !== n.data) n.data = out;
    out === src ? seen.delete(n) : seen.set(n, { src, out });
  };
  /* Placeholders: rules.hints maps the original placeholder, or #id for a box without one, to the new one. */
  const BOX =
    'textarea,input:not([type=range],[type=checkbox],[type=radio],[type=color],[type=file],[type=date],[type=hidden])';
  const boxes = new WeakMap();
  const hintKey = (e) => {
    if (!boxes.has(e)) boxes.set(e, e.placeholder);
    return boxes.get(e) || (e.id ? '#' + e.id : '');
  };
  const hint = (e) => {
    const h = D.rules.hints,
      k = hintKey(e),
      to = k && h && Object.hasOwn(h, k) && typeof h[k] === 'string' ? h[k] : boxes.get(e);
    if (e.placeholder !== to) e.placeholder = to;
  };
  const words = (root) => {
    if (root.nodeType === 3) return word(root);
    if (root.matches?.(BOX)) hint(root);
    root.querySelectorAll?.(BOX).forEach(hint);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) word(w.currentNode);
  };
  /* Added pages: rules.pages maps an address to { title, menu, blocks }. */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
  const own = () =>
    Object.entries(D.rules.pages || {}).filter(
      ([k, p]) => /^[a-z0-9-]{1,40}$/.test(k) && p && typeof p === 'object',
    );
  const link = (to) => (/^(https?:\/\/|mailto:|#)/i.test(to || '') ? to : '#home');
  const block = (b, tools) => {
    const a = `class="b-${esc(b.id)}" data-b="${esc(b.id)}"`,
      v = esc(b.v);
    if (b.t === 'heading') return `<h2 ${a}>${v}</h2>`;
    if (b.t === 'text') return `<p ${a}>${v}</p>`;
    if (b.t === 'picture')
      return /^posters\/[\w. ()-]+\.(jpe?g|png|webp|gif|avif)$/i.test(b.v || '')
        ? `<img ${a} src="${v}" alt="${esc(b.alt)}">`
        : parent !== window
          ? `<div ${a} style="width:min(100%,560px);padding:60px 20px;background:var(--soft)"></div>`
          : '';
    if (b.t === 'button') {
      const to = link(b.to);
      return `<a class="go b-${esc(b.id)}" data-b="${esc(b.id)}" href="${esc(to)}" ${to[0] === '#' ? '' : 'target="_blank" rel="noopener"'}>${v}</a>`;
    }
    if (b.t === 'shows') {
      const L = tools
        .shows()
        .filter((s) => (b.v === 'up' ? tools.up(s) : b.v === 'past' ? !tools.up(s) : true));
      L.sort((x, y) => (b.v === 'up' ? x.date.localeCompare(y.date) : y.date.localeCompare(x.date)));
      return `<ul class="gal b-${esc(b.id)}" data-b="${esc(b.id)}">${tools.gal(L)}</ul>`;
    }
    return '';
  };
  /* A block marked side sits next to the one before it. */
  const stackUp = (list, tools) => {
    const rows = [];
    for (const b of Array.isArray(list) ? list : []) {
      const h = block(b || {}, tools);
      if (!h) continue;
      if (b.side && rows.length) rows.at(-1).push(h);
      else rows.push([h]);
    }
    return rows.map((x) => (x.length > 1 ? `<div class="pgrow">${x.join('')}</div>` : x[0])).join('');
  };
  /* Blocks added to the site's own pages: rules.extra maps a page to { top, bottom }. */
  const extra = () => {
    const app = document.querySelector('#app'),
      x = D.rules.extra,
      k = document.body.dataset.page,
      e = x && Object.hasOwn(x, k) ? x[k] : null;
    for (const at of ['top', 'bottom']) {
      const old = document.querySelector('.xt-' + at),
        h = e && D.tools ? stackUp(e[at], D.tools) : '';
      if (!h) {
        old?.remove();
        continue;
      }
      const s = old || document.createElement('section');
      s.className = 'sec pg xt-' + at;
      if (s.innerHTML !== h) s.innerHTML = h;
      if (!old) at === 'top' ? app.before(s) : app.after(s);
    }
  };
  const menu = () => {
    const nav = document.querySelector('nav');
    nav.querySelectorAll('[data-own]').forEach((a) => a.remove());
    for (const [k, p] of own()
      .filter(([, p]) => p.menu)
      .slice(0, 2)) {
      const a = document.createElement('a');
      a.href = '#p-' + k;
      a.dataset.own = k;
      a.style.flexShrink = String(p.title).length > 10 ? 1000 : 1;
      a.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 3.500L15 3l4 4.500V21l-13.500-.5zM9 11h6M9 15.500h6"/></svg><span>${esc(p.title)}</span>`;
      if (location.hash === a.hash) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }
  };
  let drawn = '';
  const D = (window.design = {
    page(k, tools) {
      const p = own().find(([x]) => x === k)?.[1];
      return p
        ? `<section class="sec pg pg-${k}"><h1 data-b="title">${esc(p.title)}</h1>${stackUp(p.blocks, tools)}</section>`
        : '<section class="sec" style="padding-top:36px"><h1>That page isn’t here</h1><p style="margin-top:16px"><a class="btn" href="#home">See all shows</a></p></section>';
    },
    rules: {},
    FONTS,
    original,
    BOX,
    hintKey,
    extra,
    apply() {
      st.textContent = css(D.rules);
      const used = FONTS.filter((f) => st.textContent.includes(`"${f}"`)).map(
        (f) => 'family=' + f.replace(/ /g, '+'),
      );
      const href = used.length ? `https://fonts.googleapis.com/css2?${used.join('&')}&display=swap` : '';
      if (href && fonts.getAttribute('href') !== href) fonts.href = href;
      const now = JSON.stringify([D.rules.pages, D.rules.extra]);
      if (now !== drawn) {
        drawn = now;
        menu();
        extra();
        if (location.hash.startsWith('#p-')) D.redraw?.();
      }
      words(document.body);
    },
  });
  new MutationObserver((M) => {
    if (D.rules.words || D.rules.hints)
      for (const m of M)
        m.type === 'characterData' ? word(m.target) : m.addedNodes.forEach((n) => n.isConnected && words(n));
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
  D.ready = fetch('content/design.json', { cache: 'no-cache' })
    .then((r) => r.json())
    .then((d) => {
      const o = JSON.parse(d.design || '{}');
      if (o && typeof o === 'object') D.rules = o;
    })
    .catch(() => {})
    .then(D.apply);
})();
