/* beşeri: the whole hang on one wall. Step closer to any frame, choose a size and order. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const T = window.beseriText;
  const tf = window.beseriFormat;
  // The hidden room hangs here too, but only for those who found its door in the museum.
  try {
    if (localStorage.getItem('beseri.occulta') === '1') document.getElementById('wall-occulta')?.removeAttribute('hidden');
  } catch { /* storage blocked: the room stays hidden */ }

  const dialog = document.getElementById('peer');
  const img = dialog.querySelector('.peer__img');
  const title = dialog.querySelector('.peer__title');
  const maker = dialog.querySelector('.peer__maker');
  const from = dialog.querySelector('.peer__from');
  const story = dialog.querySelector('.peer__story');
  const order = window.beseriOrder(dialog);
  let opener = null;

  const open = (btn) => {
    const d = btn.dataset;
    opener = btn;
    dialog.dataset.wing = d.wing;
    const wallImg = btn.querySelector('img');
    img.width = wallImg.width; img.height = wallImg.height;
    img.src = wallImg.currentSrc || wallImg.src;
    const hi = new Image();
    hi.onload = () => { if (opener === btn) img.src = d.near; };
    hi.src = d.near;
    img.alt = `${d.title}, ${d.maker}, ${d.year}`;
    title.textContent = d.title;
    maker.textContent = `${d.maker}, ${d.year}`;
    from.textContent = d.from ? tf(T.from, { src: d.from }) : '';
    from.hidden = !d.from;
    story.textContent = d.story || '';
    order.show(d);
    dialog.showModal();
    dialog.querySelector('.peer__text').scrollTop = 0;
    requestAnimationFrame(() => dialog.classList.add('is-in'));
  };
  const close = () => {
    dialog.classList.remove('is-in');
    setTimeout(() => { dialog.close(); opener?.focus({ preventScroll: true }); }, reduce.matches ? 0 : 320);
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.salon__frame');
    if (btn) open(btn);
  });
  dialog.querySelector('.peer__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.classList.contains('peer__inner')) close(); });
})();
