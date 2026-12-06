/* beşeri: walking the rooms in 3D, stepping closer, finding the hidden door. */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const wide = matchMedia('(min-width: 60.01rem)');
  const P = 1100; // matches --perspective
  const SECRET_KEY = 'beseri.occulta';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeIn = (t) => t * t * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const offsetIn = (el, ancestor) => {
    let x = 0; let y = 0;
    for (let n = el; n && n !== ancestor; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y };
  };

  // Phones and small touch screens get the plain building: rooms one under another, scrolled
  // the way the device scrolls. The 3D walk (vertical scroll turned sideways) is for desk screens.
  const native = matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1180px)').matches;
  root.classList.add(native ? 'native' : 'walking');

  /* ---------- measuring the building ---------- */
  let foyer = null;
  let wings = [];

  const measure = () => {
    if (native) { foyer = null; wings = []; return; }
    const moving = !reduce.matches;
    const f = document.querySelector('.foyer');
    const fpin = f.querySelector('.foyer__pin');
    const fvh = fpin.offsetHeight;
    foyer = {
      section: f, pin: fpin, scene: f.querySelector('.scene'), floor: f.querySelector('.floor'),
      veil: f.querySelector('.pass-veil'), vh: fvh, pass: moving ? fvh * 1.3 : 0,
    };
    f.style.height = `${fvh + foyer.pass}px`;
    // The camera pushes into the arcade drawing's vanishing point.
    const fimg = f.querySelector('.foyer__work img');
    const fo = offsetIn(fimg, f.querySelector('.foyer__wall'));
    fpin.style.perspectiveOrigin = `${fo.x + fimg.offsetWidth / 2}px ${fo.y + fimg.offsetHeight * 0.52}px`;

    wings = [...document.querySelectorAll('.wing:not([hidden])')].map((section) => {
      const pin = section.querySelector('.wing__pin');
      const track = section.querySelector('.corridor__track');
      const veil = section.querySelector('.pass-veil');
      const view = pin.clientWidth;
      const vh = pin.offsetHeight;
      const walk = Math.max(0, track.offsetWidth - view);
      const last = track.lastElementChild;
      const arch = last && last.classList.contains('doorway') ? last.querySelector('.doorway__open') : null;
      const pass = moving && arch && veil.dataset.to ? vh * 1.25 : 0;
      let doorDx = 0; let doorY = vh * 0.45;
      if (arch) {
        const o = offsetIn(arch, track);
        doorDx = o.x + arch.offsetWidth / 2 - (walk + view / 2);
        doorY = o.y + arch.offsetHeight * 0.55;
      }
      section.style.height = `${vh + walk + pass}px`;
      const imgs = [...track.querySelectorAll('img[loading="lazy"]')].map((el) => ({ el, left: offsetIn(el, track).x }));
      const items = [...track.querySelectorAll('.work')].map((el) => {
        const hung = el.querySelector('.hung');
        return { el, c: offsetIn(hung, track).x + hung.offsetWidth / 2, near: -1 };
      });
      const sdoor = track.querySelector('.secret-door');
      let sx = 0; let sy = 0;
      if (sdoor) {
        const o = offsetIn(sdoor, track);
        sx = o.x + sdoor.offsetWidth / 2; sy = o.y + sdoor.offsetHeight * 0.62;
      }
      return {
        section, pin, track, veil, view, vh, walk, pass, doorDx, doorY, imgs, items,
        scene: section.querySelector('.scene'), floor: section.querySelector('.floor'),
        gloom: section.querySelector('.gloom'), sdoor, sx, sy, top: 0,
      };
    });
    foyer.top = f.offsetTop;
    for (const w of wings) w.top = w.section.offsetTop;
    render();
  };

  /* ---------- the walk: eased, with momentum ---------- */
  let smoothY = scrollY;
  let velS = 0;
  let lastT = 0;
  let running = false;

  const render = () => {
    const still = reduce.matches;

    if (foyer) {
      const p = foyer.pass ? clamp((smoothY - foyer.top) / foyer.pass) : 0;
      foyer.scene.style.transform = p ? `translateZ(${(easeIn(p) * 0.9 * P).toFixed(1)}px)` : '';
      foyer.floor.style.opacity = p ? (1 - smooth(0.25, 0.55, p)).toFixed(3) : '';
      foyer.veil.style.opacity = smooth(0.62, 0.97, p).toFixed(3);
    }

    for (const w of wings) {
      const local = smoothY - w.top;
      if (local < -w.vh * 1.02 || local > w.walk + w.pass + w.vh * 0.02) continue;
      const arrive = clamp(1 + local / w.vh);
      const x = w.walk ? clamp(local / w.walk) * w.walk : 0;
      const pp = w.pass ? clamp((local - w.walk) / w.pass) : 0;
      const push = easeIn(smooth(0.12, 1, pp));

      const turn = still ? 0 : clamp(velS * 0.12, -3.5, 3.5) * (1 - pp) * arrive;
      const zWalk = still ? 0 : -Math.min(Math.abs(velS) * 2.2, 70) * (1 - pp);
      const zIn = still ? 0 : -(1 - easeOut(arrive)) * 380;
      w.scene.style.transform = `translateZ(${(zIn + zWalk + push * 0.9 * P).toFixed(1)}px) rotateY(${turn.toFixed(2)}deg)`;

      const shift = x + w.doorDx * smooth(0, 0.35, pp);
      w.track.style.transform = `translate3d(${(-shift).toFixed(1)}px, 0, 0)`;
      w.floor.style.backgroundPosition = `0 0, ${(-shift).toFixed(1)}px 0`;
      if (w.pass) {
        w.floor.style.opacity = pp ? (1 - smooth(0.25, 0.55, pp)).toFixed(3) : '';
        const oy = w.vh * 0.45 + (w.doorY - w.vh * 0.45) * smooth(0, 0.3, pp);
        w.pin.style.perspectiveOrigin = `50% ${oy.toFixed(1)}px`;
        w.veil.style.opacity = smooth(0.6, 0.97, pp).toFixed(3);
      }

      // Each picture lamp warms as you come to stand before it.
      const mid = shift + w.view / 2;
      for (const it of w.items) {
        const d = Math.abs(it.c - mid);
        if (d > w.view * 1.3) continue;
        const n = clamp(1 - d / (w.view * 0.55));
        if (Math.abs(n - it.near) > 0.02) { it.near = n; it.el.style.setProperty('--near', n.toFixed(2)); }
      }

      // Load the works just ahead of the visitor.
      w.imgs = w.imgs.filter(({ el, left }) => {
        if (left > shift + w.view * 3) return true;
        el.loading = 'eager';
        return false;
      });

      // The hidden door: the room darkens round it as you reach the end.
      if (w.sdoor) {
        const g = smooth(w.walk - w.view * 1.3, w.walk - w.view * 0.15, x);
        w.gloom.style.setProperty('--gloom', g.toFixed(3));
        w.pin.classList.toggle('door-near', g > 0);
        if (g > 0) {
          w.gloom.style.setProperty('--gx', `${(w.sx - shift).toFixed(1)}px`);
          w.gloom.style.setProperty('--gy', `${w.sy.toFixed(1)}px`);
        }
      }
    }
    plan();
  };

  const loop = (t) => {
    const dt = lastT ? Math.min(64, t - lastT) : 16.7;
    lastT = t;
    const target = scrollY;
    const prev = smoothY;
    if (reduce.matches) {
      smoothY = target;
    } else {
      // A long jump (a link to another room) glides only its last stretch.
      const span = innerHeight * 2.5;
      if (Math.abs(target - smoothY) > span) smoothY = target - Math.sign(target - smoothY) * innerHeight * 0.6;
      const k = 1 - Math.pow(1 - (coarse.matches ? 0.16 : 0.085), dt / 16.7);
      smoothY += (target - smoothY) * k;
      if (Math.abs(target - smoothY) < 0.3) smoothY = target;
    }
    const v = (smoothY - prev) * (16.7 / dt);
    velS += (v - velS) * 0.06;
    if (Math.abs(velS) < 0.01 && smoothY === target) velS = 0;
    render();
    if (smoothY !== target || velS !== 0) requestAnimationFrame(loop);
    else { running = false; lastT = 0; idleSoon(); }
  };
  // The floor plan steps back while you stand still, and returns when you move.
  const planEl = document.querySelector('.plan');
  let idleTimer;
  const idleSoon = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => planEl?.classList.add('is-idle'), 1600); };
  const kick = () => {
    clearTimeout(idleTimer);
    planEl?.classList.remove('is-idle');
    if (!running) { running = true; requestAnimationFrame(loop); }
  };
  const snap = (y) => { smoothY = y; velS = 0; render(); };

  addEventListener('scroll', kick, { passive: true });
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(measure, 120); });
  addEventListener('load', measure);
  document.fonts?.ready.then(measure);
  reduce.addEventListener?.('change', measure);

  // Where to stand to see an element on a wall.
  const standFor = (el) => {
    const w = wings.find((x) => x.track.contains(el));
    if (!w) return null;
    const t = el.closest('.work, .lintel, .doorway, .secret-door') || el;
    const o = offsetIn(t, w.track);
    return w.top + clamp(o.x + t.offsetWidth / 2 - w.view / 2, 0, w.walk);
  };

  // Keyboard visitors: walk to the focused work.
  document.addEventListener('focusin', (e) => {
    const w = wings.find((x) => x.track.contains(e.target));
    if (!w) return;
    w.pin.scrollLeft = 0;
    const y = standFor(e.target);
    if (y != null && Math.abs(y - scrollY) > 2) scrollTo({ top: y, behavior: 'instant' });
  });

  /* ---------- the floor plan ---------- */
  const you = document.querySelector('.plan__you');
  const rooms = [...document.querySelectorAll('.plan__room')];
  const plan = () => {
    const mid = innerHeight / 2;
    let current = 'foyer';
    let progress = 0.5;
    for (const id of ['foyer', 'cosmos', 'natura', 'humanitas', 'occulta', 'prints']) {
      const el = document.getElementById(id);
      if (!el || el.hidden) continue;
      const r = el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        current = id;
        const w = wings.find((x) => x.section === el);
        progress = w && w.walk ? clamp((smoothY - w.top) / w.walk) : 0.5;
      }
    }
    if (current === 'prints') { current = 'humanitas'; progress = 1; }
    for (const a of rooms) a.classList.toggle('is-here', a.dataset.room === current);
    const rect = rooms.find((a) => a.dataset.room === current)?.querySelector('rect');
    if (rect && you) {
      const x = +rect.getAttribute('x') + 4 + progress * (+rect.getAttribute('width') - 14);
      const y = +rect.getAttribute('y') + +rect.getAttribute('height') / 2 - 3;
      you.setAttribute('x', x.toFixed(1));
      you.setAttribute('y', y.toFixed(1));
    }
  };

  /* ---------- the hidden room ---------- */
  const reveal = (go) => {
    const room = document.getElementById('occulta');
    if (!room) return;
    room.hidden = false;
    document.querySelectorAll('.plan__room--secret, .foot__secret').forEach((el) => { el.hidden = false; });
    store.set(SECRET_KEY, '1');
    measure();
    if (!go) return;
    const veil = document.querySelector('.veil');
    const through = () => {
      const y = room.getBoundingClientRect().top + scrollY;
      scrollTo({ top: y, behavior: 'instant' });
      snap(y);
      const head = room.querySelector('.lintel__name');
      head.setAttribute('tabindex', '-1');
      head.focus({ preventScroll: true });
      veil.classList.remove('is-down');
    };
    if (reduce.matches || !veil) { through(); return; }
    veil.classList.add('is-down');
    setTimeout(through, 900);
  };
  if (store.get(SECRET_KEY) === '1') reveal(false);
  document.querySelector('.secret-door')?.addEventListener('click', () => reveal(true));

  /* ---------- stepping closer ---------- */
  const dialog = document.getElementById('near');
  const img = dialog.querySelector('.near__img');
  const zoom = dialog.querySelector('.near__zoom');
  const title = dialog.querySelector('.near__title');
  const maker = dialog.querySelector('.near__maker');
  const from = dialog.querySelector('.near__from');
  const count = dialog.querySelector('.near__count');
  const prev = dialog.querySelector('.near__prev');
  const next = dialog.querySelector('.near__next');
  const story = dialog.querySelector('.near__story');
  const T = window.beseriText;
  const tf = window.beseriFormat;
  const order = window.beseriOrder(dialog);
  let list = [];
  let index = 0;
  let opener = null;
  let closing = false;

  const wallFrames = (wing) => [...document.querySelectorAll(`.wing[data-wing="${wing}"] .work__frame`)];

  const setZoom = (on) => {
    zoom.setAttribute('aria-pressed', String(on));
    zoom.setAttribute('aria-label', on ? T.step_back : T.look);
    if (!on) img.style.transformOrigin = '';
  };

  const fill = (btn) => {
    const d = btn.dataset;
    dialog.dataset.wing = d.wing;
    img.width = +d.w; img.height = +d.h;
    const wallImg = btn.querySelector('img');
    img.src = wallImg.currentSrc || wallImg.src;
    img.alt = `${d.title}, ${d.maker}, ${d.year}`;
    img.dataset.id = d.id;
    const hi = new Image();
    hi.onload = () => { if (img.dataset.id === d.id) img.src = d.near; };
    hi.src = d.near;
    title.textContent = d.title;
    maker.textContent = `${d.maker}, ${d.year}`;
    from.textContent = d.from ? tf(T.from, { src: d.from }) : '';
    from.hidden = !d.from;
    story.textContent = d.story || '';
    story.hidden = !d.story;
    order.show(d);
    count.textContent = tf(T.count, { i: index + 1, n: list.length });
    prev.disabled = index <= 0;
    next.disabled = index >= list.length - 1;
    setZoom(false);
    history.replaceState(null, '', `#w/${d.id}`);
    fitFrame();
  };

  // The close-view frame is sized from the picture, like the frames on the wall.
  const fitFrame = () => {
    for (let i = 0; i < 2; i++) zoom.style.setProperty('--img-h', `${img.getBoundingClientRect().height || 400}px`);
  };
  addEventListener('resize', () => { if (dialog.open) fitFrame(); });

  // The real close-view frame flies between the wall and the middle of the room
  // (FLIP), so nothing is swapped at either end of the flight.
  const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
  const map = (a, b) => `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`;
  const nearOf = (btn) => (getComputedStyle(btn.closest('.work') || btn).getPropertyValue('--near').trim() || '0.6');
  const resetZoom = () => {
    zoom.style.transition = 'none';
    zoom.style.transform = '';
    zoom.style.transformOrigin = '';
    zoom.style.removeProperty('--lit');
    zoom.getBoundingClientRect();
    zoom.style.transition = '';
  };

  const open = (btn) => {
    if (dialog.open) return;
    opener = btn;
    list = wallFrames(btn.dataset.wing);
    index = Math.max(0, list.findIndex((b) => b.dataset.id === btn.dataset.id));
    const wall = btn.getBoundingClientRect();
    fill(btn);
    dialog.showModal();
    fitFrame();
    zoom.focus({ preventScroll: true });
    btn.style.visibility = 'hidden';
    requestAnimationFrame(() => dialog.classList.add('is-in'));
    if (reduce.matches || !wall.width) return;
    const end = zoom.getBoundingClientRect();
    // Start exactly where the work hangs, still under its picture lamp.
    zoom.classList.add('no-ease');
    zoom.style.setProperty('--near', nearOf(btn));
    zoom.style.setProperty('--lit', '1');
    zoom.style.transition = 'none';
    zoom.style.transformOrigin = '0 0';
    zoom.style.transform = map(end, wall);
    zoom.getBoundingClientRect();
    zoom.classList.remove('no-ease');
    zoom.style.transition = `transform 680ms ${EASE}`;
    zoom.style.transform = 'none';
    zoom.style.setProperty('--lit', '0');
    setTimeout(resetZoom, 700);
  };

  const closeNear = () => {
    if (!dialog.open || closing) return;
    closing = true;
    setZoom(false);
    // Back to the work you were last looking at; the foyer piece goes back to the foyer.
    const current = list[index];
    const back = opener && current && current.dataset.id === opener.dataset.id ? opener : (current || opener);
    if (back && back.closest('.wing')) {
      const y = standFor(back);
      if (y != null) { scrollTo({ top: y, behavior: 'instant' }); snap(y); }
    }
    if (opener && opener !== back) opener.style.visibility = '';
    if (back) back.style.visibility = 'hidden';
    const done = () => {
      dialog.close();
      dialog.classList.remove('is-in');
      if (back) back.style.visibility = '';
      resetZoom();
      closing = false;
      history.replaceState(null, '', location.pathname + location.search);
      back?.focus({ preventScroll: true });
    };
    const from = zoom.getBoundingClientRect();
    dialog.classList.remove('is-in');
    const to = back?.getBoundingClientRect();
    if (reduce.matches || !to || !to.width) { setTimeout(done, reduce.matches ? 0 : 300); return; }
    zoom.style.setProperty('--near', nearOf(back));
    zoom.style.transformOrigin = '0 0';
    zoom.style.transition = `transform 620ms ${EASE}`;
    zoom.style.transform = map(from, to);
    zoom.style.setProperty('--lit', '1');
    setTimeout(done, 640);
  };

  const step = (by) => {
    const to = index + by;
    if (to < 0 || to >= list.length) return;
    index = to;
    fill(list[index]);
    if (!reduce.matches) img.animate([{ opacity: 0.15, transform: `translateX(${by * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.work__frame');
    if (btn) open(btn);
  });
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  dialog.querySelector('.near__back').addEventListener('click', closeNear);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeNear(); });
  // Clicking the bare wall around the work steps back too.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.classList.contains('near__inner') || e.target.classList.contains('near__art')) closeNear();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.target.matches('input')) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  // Scrolling in the close view means you want to keep walking.
  let wheelAcc = 0; let wheelTimer; let sideCool = 0;
  dialog.addEventListener('wheel', (e) => {
    if (!wide.matches || e.target.closest('.near__side')) return;
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      if (Date.now() > sideCool && Math.abs(e.deltaX) > 18) { step(e.deltaX > 0 ? 1 : -1); sideCool = Date.now() + 450; }
      return;
    }
    wheelAcc += e.deltaY;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelAcc = 0; }, 200);
    if (Math.abs(wheelAcc) > 40) { wheelAcc = 0; closeNear(); }
  }, { passive: false });
  // Touch: swipe sideways for the next work, pull down to go back.
  let touch = null; let swiped = false;
  zoom.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') touch = { x: e.clientX, y: e.clientY }; swiped = false; });
  zoom.addEventListener('pointerup', (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x; const dy = e.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { swiped = true; step(dx < 0 ? 1 : -1); }
    else if (dy > 90 && dialog.scrollTop <= 0) { swiped = true; closeNear(); }
  });

  zoom.addEventListener('click', (e) => {
    if (swiped) { swiped = false; return; }
    const on = zoom.getAttribute('aria-pressed') !== 'true';
    if (on) aim(e);
    setZoom(on);
  });
  const aim = (e) => {
    const r = img.getBoundingClientRect();
    if (!r.width || (e.clientX === 0 && e.clientY === 0)) return;
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    img.style.transformOrigin = `${clamp(x, 0, 100)}% ${clamp(y, 0, 100)}%`;
  };
  zoom.addEventListener('pointermove', (e) => { if (zoom.getAttribute('aria-pressed') === 'true') aim(e); });

  /* ---------- the next hang: one note when it opens ---------- */
  const signup = document.querySelector('.signup');
  signup?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = signup.querySelector('.signup__status');
    const email = signup.elements.email;
    if (!email.checkValidity()) { out.textContent = T.email_bad; email.focus(); return; }
    if (!signup.dataset.endpoint) { out.textContent = T.signup_not_connected; return; }
    const send = signup.querySelector('[type="submit"]');
    send.disabled = true;
    out.textContent = T.sending;
    try {
      const res = await fetch(signup.dataset.endpoint, { method: 'POST', body: new FormData(signup), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      out.textContent = T.signup_thanks;
      signup.reset();
    } catch {
      out.textContent = T.signup_failed;
    } finally {
      send.disabled = false;
    }
  });

  /* ---------- deep links: #w/<id> opens a work (and a shared link to a hidden work opens its room) ---------- */
  addEventListener('load', () => {
    const m = location.hash.match(/^#w\/(.+)$/);
    if (!m) return;
    const btn = document.querySelector(`.work__frame[data-id="${CSS.escape(m[1])}"]`);
    if (!btn) return;
    if (btn.closest('.wing[hidden]')) reveal(false);
    open(btn);
  });

  measure();
})();
