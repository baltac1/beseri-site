/* beşeri: the order panel (finish, size, add to bag, share) and the bag itself,
   shared by the museum, the one-wall page and the bag page. */
window.beseriText = (() => {
  try { return JSON.parse(document.getElementById('i18n').textContent); } catch { return {}; }
})();
window.beseriFormat = (s, vars) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

// The bag lives in this browser: a list of {key, id, size, finish}. Storage may be blocked; the bag then lasts the visit.
window.beseriBag = (() => {
  const KEY = 'beseri.bag';
  let memory = [];
  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return memory; }
  };
  const write = (items) => {
    memory = items;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* kept in memory */ }
    paint();
  };
  const paint = () => {
    const n = read().length;
    document.querySelectorAll('.nav__count').forEach((el) => { el.textContent = n; el.hidden = !n; });
  };
  document.addEventListener('DOMContentLoaded', paint);
  window.addEventListener('storage', (e) => { if (e.key === KEY) paint(); });
  return {
    items: read,
    add(id, size, finish) {
      const items = read();
      const key = `${id}|${size}|${finish}`;
      if (!items.some((i) => i.key === key)) items.push({ key, id, size, finish });
      write(items);
    },
    remove(key) { write(read().filter((i) => i.key !== key)); },
    // change an item's size or frame in place (merging with an identical item if there is one)
    update(oldKey, size, finish) {
      const items = read();
      const at = items.findIndex((i) => i.key === oldKey);
      if (at < 0) return oldKey;
      const id = items[at].id;
      const key = `${id}|${size}|${finish}`;
      if (key !== oldKey && items.some((i) => i.key === key)) items.splice(at, 1);
      else items[at] = { key, id, size, finish };
      write(items);
      return key;
    },
    replace(items) { write(items); },
    paint,
  };
})();

window.beseriOrder = (root) => {
  const T = window.beseriText;
  const f = window.beseriFormat;
  const form = root.querySelector('.near__order');
  const status = root.querySelector('.near__status');
  const sizeNote = root.querySelector('.sizes-note');
  const addBtn = root.querySelector('.near__add');
  const shareBtn = root.querySelector('.near__share');
  const prices = (() => { try { return JSON.parse(document.getElementById('prices').textContent); } catch { return {}; } })();
  const bagHref = document.querySelector('.nav__bag')?.getAttribute('href') || 'bag.html';
  let current = null;

  const priceOf = (size, finish) => {
    const k = size === 'A4 border' ? 'A4' : size;
    return (prices[k] && prices[k][finish]) || T.on_request;
  };
  const showPrices = () => {
    const finish = form.elements.finish.value;
    root.querySelectorAll('.size').forEach((l) => { l.querySelector('.size__price').textContent = priceOf(l.dataset.size, finish); });
  };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'finish') showPrices();
    status.textContent = '';
  });

  // Only the sizes this work's scan can print sharply are offered; the one that prints best is chosen and marked.
  const offerSizes = (list, borderCm, ideal) => {
    const labels = [...root.querySelectorAll('.size')];
    const pick = list.includes(ideal) ? ideal : list[list.length - 1];
    labels.forEach((l) => {
      l.hidden = !list.includes(l.dataset.size);
      const isIdeal = l.dataset.size === pick;
      l.classList.toggle('size--ideal', isIdeal);
      l.querySelector('input').checked = isIdeal;
    });
    const largest = list[list.length - 1];
    const dec = (n) => (document.documentElement.lang === 'tr' ? String(n).replace('.', ',') : n);
    if (list.includes('A4 border')) sizeNote.textContent = f(T.border_note, { cm: dec(borderCm) });
    else if (!list.length) sizeNote.textContent = T.soon_note;
    else if (largest !== '70 × 100') sizeNote.textContent = f(T.up_to_note, { size: largest });
    else sizeNote.textContent = '';
    sizeNote.hidden = !sizeNote.textContent;
    addBtn.disabled = !list.length;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!current) return;
    const size = form.elements.size.value;
    if (!size) return;
    window.beseriBag.add(current.id, size, form.elements.finish.value);
    status.innerHTML = '';
    status.append(`${T.added} `);
    const a = document.createElement('a');
    a.href = bagHref;
    a.textContent = T.see_wall;
    status.append(a);
  });

  shareBtn.addEventListener('click', async () => {
    if (!current) return;
    const url = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}w/${current.id}.html`;
    try {
      if (navigator.share) { await navigator.share({ title: `${current.title}, ${current.maker}`, url }); return; }
      await navigator.clipboard.writeText(url);
      status.textContent = T.copied;
    } catch { /* sharing was dismissed */ }
  });

  return {
    show(d) {
      current = d;
      offerSizes((d.sizes || '').split('|').filter(Boolean), d.border_cm, d.ideal);
      showPrices();
      form.elements.work.value = `${d.title} (${d.maker}, ${d.year})`;
      status.textContent = '';
    },
  };
};
