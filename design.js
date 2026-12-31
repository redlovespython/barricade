/* Applies the changes made in the visual editor (content/design.json). Add ?edit to the address to open the editor. */
(() => {
  if (new URLSearchParams(location.search).has('edit'))
    return location.replace('editor.html' + location.hash);
  const PROPS =
    'color,background-color,background-image,font-family,font-size,font-weight,text-align,padding,margin-top,margin-bottom,gap,width,max-width,height,border-radius,clip-path,opacity,display,flex-direction,order,translate,position,z-index,--pg,--fg'.split(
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
  const page = () => (document.body.dataset.page = (location.hash.slice(1) || 'home').split('-')[0]);
  page();
  addEventListener('hashchange', page);

  /* Wording changes: rules.words maps the original text to the new text, wherever it appears. */
  const seen = new WeakMap();
  const original = (n) => {
    const s = seen.get(n);
    return s && s.out === n.data ? s.src : n.data;
  };
  const word = (n) => {
    if (/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement?.tagName)) return;
    const src = original(n),
      key = src.trim().replace(/\s+/g, ' '),
      w = D.rules.words,
      to = key && w && Object.hasOwn(w, key) && typeof w[key] === 'string' ? w[key] : null,
      out = to == null ? src : src.match(/^\s*/)[0] + to + src.match(/\s*$/)[0];
    if (out !== n.data) n.data = out;
    out === src ? seen.delete(n) : seen.set(n, { src, out });
  };
  const words = (root) => {
    if (root.nodeType === 3) return word(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) word(w.currentNode);
  };
  const D = (window.design = {
    rules: {},
    FONTS,
    original,
    apply() {
      st.textContent = css(D.rules);
      const used = FONTS.filter((f) => st.textContent.includes(`"${f}"`)).map(
        (f) => 'family=' + f.replace(/ /g, '+'),
      );
      const href = used.length ? `https://fonts.googleapis.com/css2?${used.join('&')}&display=swap` : '';
      if (href && fonts.getAttribute('href') !== href) fonts.href = href;
      words(document.body);
    },
  });
  new MutationObserver((M) => {
    if (D.rules.words)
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
