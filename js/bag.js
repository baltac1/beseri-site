/* beşeri: design your wall. The prints in the bag hang at their real sizes on the visitor's own wall,
   above their own furniture. Five composition families (anchor, centreline, baseline, block, symmetry)
   each generate several candidates; hard constraints (inside the wall, no overlap, clear of the
   furniture) are pass/fail, the rest is scored on a 100-point rubric, only to order the suggestions:
   no score is ever shown. Any frame can be dragged, or tapped to change its size and frame in place.
   Below: hanging measurements, works that would sit well too, and ready-made sets. Units are cm. */
(() => {
  const T = window.beseriText;
  const tf = window.beseriFormat;
  const bag = window.beseriBag;
  const json = (id) => { try { return JSON.parse(document.getElementById(id).textContent); } catch { return null; } };
  const catalogue = json('catalogue') || [];
  const paper = json('paper') || {};
  const prices = json('prices') || {};
  const sets = json('sets') || [];
  const ikas = json('ikas') || {};
  const byId = Object.fromEntries(catalogue.map((w) => [w.id, w]));
  const tr = document.documentElement.lang === 'tr';
  const root = document.getElementById('bag');
  const $ = (s) => root.querySelector(s);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* kept for the visit */ } },
  };

  const wallEl = $('.bag__stage .bag__wall');
  const stageEl = $('.bag__stage');
  const cardsEl = $('.bag__cards');
  const moreBtn = $('.bag__more');
  const toolEl = $('.bag__tool');
  const roomForm = $('.bag__room');

  root.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T[el.dataset.t] || ''; });
  const occultaOpen = (() => { try { return localStorage.getItem('beseri.occulta') === '1'; } catch { return false; } })();

  // ---------- money ----------
  const sample = Object.values(prices)[0]?.print || '';
  const lead = sample.match(/^[^\d]*/)[0];
  const tail = sample.match(/[^\d]*$/)[0];
  const amount = (p) => Number(String(p || '').replace(/[^\d]/g, '')) || 0;
  const money = (n) => lead + n.toLocaleString(tr ? 'tr-TR' : 'en-GB') + tail;
  const priceOf = (size, finish) => (prices[size === 'A4 border' ? 'A4' : size] || {})[finish] || T.on_request;
  const dec = (n) => (tr ? String(n).replace('.', ',') : String(n));
  const sizeLabel = (s) => (s === 'A4 border' ? `A4, ${T.with_border}` : s);

  // ---------- the room: wall and furniture (remembered) ----------
  const FURN = { sofa: { w: 210, h: 82 }, tv: { w: 160, h: 50 }, none: { w: 0, h: 0 } };
  const room = Object.assign({ wallW: 320, wallH: 260, furn: 'sofa', furnW: 210 }, store.get('beseri.room') || {});
  const paintRoomForm = () => {
    const f = roomForm.elements;
    if (document.activeElement?.form !== roomForm) {
      f.wallW.value = room.wallW; f.wallH.value = room.wallH; f.furnW.value = room.furnW;
    }
    [...f.furn].forEach((r) => { r.checked = r.value === room.furn; });
    $('.bag__furn-w').hidden = room.furn === 'none';
  };
  roomForm.addEventListener('input', (e) => {
    const f = roomForm.elements;
    if (e.target.name === 'furn') { room.furn = f.furn.value; if (FURN[room.furn].w) { room.furnW = FURN[room.furn].w; f.furnW.value = room.furnW; } }
    const n = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : d; };
    room.wallW = n(f.wallW.value, 80, 1200, room.wallW);
    room.wallH = n(f.wallH.value, 180, 600, room.wallH);
    room.furnW = n(f.furnW.value, 40, 600, room.furnW);
    store.set('beseri.room', room);
    custom = null;
    plan();
  });
  roomForm.addEventListener('submit', (e) => e.preventDefault());
  const furniture = () => (room.furn === 'none' ? null : { w: Math.min(room.furnW, room.wallW), h: FURN[room.furn].h });

  // ---------- frames: outer size in cm and visual weight ----------
  const FRAME_CM = 2.5;
  const frameOf = (item) => {
    const w = byId[item.id];
    const [short, long] = paper[item.size] || [21, 29.7];
    const landscape = w.w > w.h;
    const f = item.finish === 'framed' ? FRAME_CM : 0;
    const fw = (landscape ? long : short) + 2 * f;
    const fh = (landscape ? short : long) + 2 * f;
    // A dark, contrasty work carries more weight than a pale one of the same size; a frame adds a little.
    const weight = fw * fh * (0.45 + 0.75 * (w.tone ?? 0.4) + 0.35 * (w.contrast ?? 0.4) + (f ? 0.15 : 0));
    return { key: item.key, item, work: w, w: fw, h: fh, f, weight, wing: w.wing };
  };

  // ---------- composition families: frame centres around (0, 0), y downwards ----------
  const byWeight = (fs) => [...fs].sort((a, b) => b.weight - a.weight);
  const outward = (fs, startLeft) => {
    const s = byWeight(fs);
    const out = [s[0]];
    s.slice(1).forEach((f, i) => { if ((i % 2 === 0) === startLeft) out.unshift(f); else out.push(f); });
    return out;
  };
  const rowAt = (fs, g, yOf) => {
    const width = fs.reduce((t, f) => t + f.w, 0) + g * (fs.length - 1);
    let x = -width / 2;
    return fs.map((f) => { const p = { key: f.key, x: x + f.w / 2, y: yOf(f) }; x += f.w + g; return p; });
  };
  const splitRows = (fs, maxW, g) => {
    const total = fs.reduce((t, f) => t + f.w, 0) + g * (fs.length - 1);
    const n = Math.max(1, Math.ceil(total / maxW));
    const target = total / n;
    const rows = [[]];
    let w = 0;
    fs.forEach((f) => {
      if (rows[rows.length - 1].length && w + f.w > target * 1.12 && rows.length < n) { rows.push([]); w = 0; }
      rows[rows.length - 1].push(f);
      w += f.w + g;
    });
    return rows;
  };
  const stackRows = (rows, g, placeRow) => {
    const hs = rows.map((r) => Math.max(...r.map((f) => f.h)));
    const total = hs.reduce((t, h) => t + h, 0) + g * (rows.length - 1);
    let top = -total / 2;
    const out = [];
    rows.forEach((r, i) => { out.push(...placeRow(r, top, hs[i])); top += hs[i] + g; });
    return out;
  };

  const FAMILIES = {
    // one dominant work, satellites in columns on either side
    anchor(fs, g, v) {
      const s = byWeight(fs);
      const a = s.shift();
      const limit = Math.max(a.h * [1.15, 1.5, 1.9, 1.5][v], 45);   // how tall a column of satellites may grow
      const cols = { L: [], R: [] };
      const colH = (c) => c.reduce((t, f) => t + f.h, 0) + g * (c.length - 1);
      const sideW = (side) => cols[side].reduce((t, c) => t + Math.max(...c.map((f) => f.w)) + g, 0);
      s.forEach((f, i) => {
        const side = v % 2 ? (sideW('R') <= sideW('L') ? 'R' : 'L') : (sideW('L') <= sideW('R') ? 'L' : 'R');
        const last = cols[side][cols[side].length - 1];
        if (last && colH(last) + g + f.h <= limit && (v !== 3 || i % 3)) last.push(f); else cols[side].push([f]);
      });
      const out = [{ key: a.key, x: 0, y: 0 }];
      for (const side of ['L', 'R']) {
        let x = a.w / 2 + g;
        cols[side].forEach((c) => {
          const cw = Math.max(...c.map((f) => f.w));
          let y = -colH(c) / 2;
          c.forEach((f) => { out.push({ key: f.key, x: (side === 'R' ? 1 : -1) * (x + cw / 2), y: y + f.h / 2 }); y += f.h + g; });
          x += cw + g;
        });
      }
      return out;
    },
    // centres on one horizontal axis (a second row if the first would be too wide)
    centerline(fs, g, v, maxW) {
      const rows = splitRows(outward(fs, v % 2 === 0), maxW, g);
      return stackRows(rows, g * 1.4, (r, top, h) => rowAt(r, g, () => top + h / 2));
    },
    // bottom edges aligned, tops free: the classic line above a sofa or sideboard
    baseline(fs, g, v, maxW) {
      const rows = splitRows(outward(fs, v % 2 === 0), maxW, g);
      return stackRows(rows, g * 1.4, (r, top, h) => rowAt(r, g, (f) => top + h - f.h / 2));
    },
    // rows meeting at an inner horizontal axis: the upper row hangs on it, the lower rows stand under it
    block(fs, g, v, maxW) {
      const s = [...fs].sort((a, b) => (v % 2 ? b.h - a.h : b.w * b.h - a.w * a.h));
      const n = s.length;
      const per = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * 1.6)) + (v > 1 ? 1 : 0)));
      let rows = [];
      for (let i = 0; i < n; i += per) rows.push(s.slice(i, i + per));
      rows = rows.flatMap((r) => splitRows(r, maxW, g));
      if (rows.length === 1) return rowAt(rows[0], g, () => 0);
      const out = [...rowAt(rows[0], g, (f) => -g / 2 - f.h / 2)];
      let edge = g / 2;
      rows.slice(1).forEach((r) => {
        const h = Math.max(...r.map((f) => f.h));
        out.push(...rowAt(r, g, (f) => edge + f.h / 2));
        edge += h + g;
      });
      return out;
    },
    // the heaviest on the axis, the rest paired by size and mirrored
    symmetry(fs, g, v) {
      const s = byWeight(fs);
      const a = s.shift();
      const rest = s.sort((p, q) => q.w * q.h - p.w * p.h);
      const pairs = [];
      while (rest.length > 1) pairs.push([rest.shift(), rest.shift()]);
      const single = rest[0];
      const out = [];
      if (single) {
        const above = v % 2 === 1;
        const total = a.h + g + single.h;
        const aY = above ? total / 2 - a.h / 2 : -total / 2 + a.h / 2;
        const sY = above ? -total / 2 + single.h / 2 : total / 2 - single.h / 2;
        out.push({ key: a.key, x: 0, y: aY }, { key: single.key, x: 0, y: sY });
      } else out.push({ key: a.key, x: 0, y: 0 });
      const axisW = Math.max(a.w, single ? single.w : 0);
      let x = axisW / 2 + g;
      const step = v > 1 ? 2 : 1;
      for (let i = 0; i < pairs.length; i += step) {
        const col = pairs.slice(i, i + step);
        const cw = Math.max(...col.flat().map((f) => f.w));
        const ch = col.reduce((t, p) => t + Math.max(p[0].h, p[1].h), 0) + g * (col.length - 1);
        let y = -ch / 2;
        col.forEach(([l, r]) => {
          const h = Math.max(l.h, r.h);
          out.push({ key: l.key, x: -(x + cw / 2), y: y + h / 2 }, { key: r.key, x: x + cw / 2, y: y + h / 2 });
          y += h + g;
        });
        x += cw + g;
      }
      return out;
    },
  };
  const ORDER = ['anchor', 'baseline', 'centerline', 'block', 'symmetry'];

  // ---------- placing a group on the wall ----------
  // Rects in wall coordinates: x from the wall's left edge, y from the floor to the frame's bottom edge.
  const place = (fs, pos) => {
    const fz = furniture();
    const P = Object.fromEntries(pos.map((p) => [p.key, p]));
    const raw = fs.map((f) => ({ f, cx: P[f.key].x, cy: -P[f.key].y }));
    const left = Math.min(...raw.map((r) => r.cx - r.f.w / 2));
    const right = Math.max(...raw.map((r) => r.cx + r.f.w / 2));
    const bottom = Math.min(...raw.map((r) => r.cy - r.f.h / 2));
    const top = Math.max(...raw.map((r) => r.cy + r.f.h / 2));
    const gw = right - left; const gh = top - bottom;
    // above furniture: the group's bottom 20 cm over it; on a bare wall: its centre at 150 cm
    let floorY = fz ? fz.h + 20 : 150 - gh / 2;
    if (floorY + gh > room.wallH - 12) floorY = Math.max(fz ? fz.h + 15 : 20, room.wallH - 12 - gh);
    return raw.map((r) => ({
      f: r.f, w: r.f.w, h: r.f.h,
      x: room.wallW / 2 + (r.cx - r.f.w / 2) - (left + gw / 2),
      y: floorY + (r.cy - r.f.h / 2) - bottom,
    }));
  };
  const box = (rs) => {
    const l = Math.min(...rs.map((r) => r.x)); const b = Math.min(...rs.map((r) => r.y));
    const rt = Math.max(...rs.map((r) => r.x + r.w)); const t = Math.max(...rs.map((r) => r.y + r.h));
    return { l, b, r: rt, t, w: rt - l, h: t - b, cx: (l + rt) / 2, cy: (b + t) / 2 };
  };
  const gapBetween = (a, b) => {
    const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
    const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    if (dx < 0 && dy < 0) return -Math.min(-dx, -dy);   // overlap, by how much
    if (dx < 0) return dy;
    if (dy < 0) return dx;
    return Math.hypot(dx, dy);
  };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const band = (v, lo, hi, soft) => (v >= lo && v <= hi ? 1 : clamp01(1 - (v < lo ? lo - v : v - hi) / soft));
  const MAX = { balance: 25, spacing: 20, fit: 20, relation: 15, space: 10, practical: 10 };

  // ---------- judging: constraints pass/fail, then the rubric ----------
  const judge = (rs) => {
    const fz = furniture();
    const B = box(rs);
    const warn = [];
    const inside = B.l >= -0.5 && B.r <= room.wallW + 0.5 && B.b >= -0.5 && B.t <= room.wallH + 0.5;
    if (!inside) warn.push(B.t > room.wallH ? T.w_high : T.w_wide);
    let overlap = false;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (gapBetween(rs[i], rs[j]) < -0.3) overlap = true;
    if (overlap) warn.push(T.w_overlap);
    let low = false;
    if (fz) {
      const fl = room.wallW / 2 - fz.w / 2; const fr = fl + fz.w;
      low = rs.some((r) => r.x < fr && r.x + r.w > fl && r.y < fz.h + 14.5);
      if (low) warn.push(T.w_low);
    }
    const feasible = inside && !overlap && !low;

    const gaps = rs.map((a, i) => Math.min(999, ...rs.filter((_, j) => j !== i).map((b) => gapBetween(a, b))));
    const real = gaps.filter((g) => g < 999);
    const minGap = real.length ? Math.min(...real) : 0;
    const mean = real.length ? real.reduce((t, g) => t + g, 0) / real.length : 6;

    // balance and hierarchy (25): centre of visual weight on the group's axis; the heaviest work central
    const W = rs.reduce((t, r) => t + r.f.weight, 0);
    const wx = rs.reduce((t, r) => t + r.f.weight * (r.x + r.w / 2), 0) / W;
    const wy = rs.reduce((t, r) => t + r.f.weight * (r.y + r.h / 2), 0) / W;
    const heavy = rs.reduce((m, r) => (r.f.weight > m.f.weight ? r : m), rs[0]);
    const hx = Math.abs(heavy.x + heavy.w / 2 - B.cx) / Math.max(B.w, 1);
    const balance = 25 * (0.45 * clamp01(1 - (Math.abs(wx - B.cx) / Math.max(B.w, 1)) * 7)
      + 0.2 * clamp01(1 - (Math.abs(wy - B.cy) / Math.max(B.h, 1)) * 4)
      + 0.35 * clamp01(1 - hx * 2.2));

    // spacing, alignment and rhythm (20): gaps of 3-12 cm, even, no near-misses in alignment
    let near = 0; let exact = 0;
    const edges = (r) => [r.x, r.x + r.w, r.x + r.w / 2, r.y, r.y + r.h, r.y + r.h / 2];
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = edges(rs[i]); const b = edges(rs[j]);
      for (let k = 0; k < 6; k++) { const d = Math.abs(a[k] - b[k]); if (d < 0.6) exact++; else if (d < 3) near++; }
    }
    const sd = real.length ? Math.sqrt(real.reduce((t, g) => t + (g - mean) ** 2, 0) / real.length) : 0;
    const spacing = rs.length < 2 ? MAX.spacing : 20 * (0.4 * (real.filter((g) => g >= 3 && g <= 12).length / real.length)
      + 0.35 * clamp01(1 - sd / Math.max(mean, 1))
      + 0.25 * clamp01(1 - near * 0.12 + exact * 0.02));

    // fit to wall and furniture (20): 60-80% of the furniture's width, 15-25 cm above it; else centre near 150 cm
    const fit = fz
      ? 20 * (0.55 * band(B.w / fz.w, 0.6, 0.8, 0.45) + 0.45 * band(B.b - fz.h, 15, 25, 25))
      : 20 * (0.6 * band(B.cy, 145, 155, 35) + 0.4 * band(Math.min(B.l, room.wallW - B.r), 25, 1e4, 25));

    // how the works relate (15): close neighbours from the same room; the heaviest work given room
    const pairs = [];
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (gapBetween(rs[i], rs[j]) < 15) pairs.push([rs[i], rs[j]]);
    const same = pairs.length ? pairs.filter(([a, b]) => a.f.wing === b.f.wing).length / pairs.length : 1;
    const relation = 15 * (0.5 * same + 0.5 * (rs.length < 2 ? 1 : clamp01(gaps[rs.indexOf(heavy)] / Math.max(mean, 1))));

    // breathing room and silhouette (10)
    const fill = rs.reduce((t, r) => t + r.w * r.h, 0) / Math.max(B.w * B.h, 1);
    const aspect = B.w / Math.max(B.h, 1);
    const space = 10 * (0.6 * band(fill, 0.55, 0.82, 0.3) + 0.4 * (fz ? band(aspect, 1.4, 3, 1.2) : band(aspect, 0.9, 2.5, 1)));

    // ease of hanging (10): fewer different heights to measure, room under the ceiling
    const bottoms = new Set(rs.map((r) => Math.round(r.y))).size;
    const practical = 10 * (0.6 * clamp01(1 - ((bottoms - 1) / Math.max(rs.length, 1)) * 0.6) + 0.4 * band(room.wallH - B.t, 15, 1e4, 15));

    const parts = { balance, spacing, fit, relation, space, practical };
    const total = Math.round(Object.values(parts).reduce((t, v) => t + v, 0));
    return { feasible, total, parts, warn, minGap, box: B };
  };

  // ---------- candidates: every family, a few gaps and variants each; best per family ----------
  const candidates = (fs) => {
    if (fs.length === 1) {
      const rs = place(fs, [{ key: fs[0].key, x: 0, y: 0 }]);
      return [{ fam: 'anchor', rs, j: judge(rs) }];
    }
    const fz = furniture();
    const maxW = Math.max(60, Math.min(room.wallW - 40, fz ? fz.w * 0.9 : room.wallW * 0.7));
    const big = fs.reduce((t, f) => t + Math.max(f.w, f.h), 0) / fs.length > 60;
    const gaps = big ? [7, 9, 11] : [5, 6.5, 8];
    const best = {};
    for (const fam of ORDER) {
      for (const g of gaps) for (let v = 0; v < 4; v++) {
        let rs;
        try { rs = place(fs, FAMILIES[fam](fs, g, v, maxW)); } catch { continue; }
        const j = judge(rs);
        const score = j.total + (j.feasible ? 1000 : 0);
        if (!best[fam] || score > best[fam].score) best[fam] = { fam, rs, j, score };
      }
    }
    return Object.values(best).sort((a, b) => b.score - a.score);
  };

  // ---------- drawing a wall (the big one, the cards and the sets share this) ----------
  const draw = (el, rs, opts = {}) => {
    const fz = opts.furn === false ? null : furniture();
    const B = box(rs);
    const view = opts.fit === 'group'
      ? { l: B.l - 16, r: B.r + 16, b: fz ? Math.max(0, fz.h - 26) : B.b - 16, t: B.t + 16 }
      : { l: 0, r: room.wallW, b: 0, t: room.wallH };
    const vw = view.r - view.l; const vh = view.t - view.b;
    let s; let ox = 0; let oy = 0;
    if (opts.box) {
      // a fixed frame (previews): the group fits inside it, centred, so every preview is the same size
      s = Math.min(opts.box.w / vw, opts.box.h / vh);
      ox = (opts.box.w - vw * s) / 2; oy = (opts.box.h - vh * s) / 2;
      el.style.width = `${opts.box.w}px`;
      el.style.height = `${opts.box.h}px`;
    } else {
      const width = opts.width || el.parentElement.clientWidth;
      s = width / vw;
      el.style.width = `${width}px`;
      el.style.height = `${vh * s}px`;
    }
    el.style.setProperty('--cm', `${s}px`);
    const framesEl = el.querySelector('.bag__frames');
    const furnEl = el.querySelector('.bag__furn');
    framesEl.textContent = '';
    if (furnEl) {
      furnEl.hidden = !fz;
      furnEl.dataset.kind = room.furn;
      if (fz) {
        furnEl.style.width = `${fz.w * s}px`;
        furnEl.style.height = `${fz.h * s}px`;
        furnEl.style.left = `${ox + (room.wallW / 2 - fz.w / 2 - view.l) * s}px`;
        furnEl.style.bottom = `${oy - view.b * s}px`;
      }
    }
    rs.forEach((r) => {
      const w = r.f.work;
      const d = document.createElement('span');
      d.className = `bag__frame${r.f.f ? ' is-framed' : ''}${opts.onDrag && r.f.key === selected ? ' is-selected' : ''}`;
      d.dataset.key = r.f.key;
      d.style.width = `${r.w * s}px`;
      d.style.height = `${r.h * s}px`;
      d.style.left = `${ox + (r.x - view.l) * s}px`;
      d.style.top = `${oy + (view.t - r.y - r.h) * s}px`;
      d.style.setProperty('--f', `${r.f.f * s}px`);
      d.setAttribute('role', 'img');
      d.setAttribute('aria-label', `${w.title}, ${sizeLabel(r.f.item.size)}`);
      const sheet = document.createElement('span');
      sheet.className = 'bag__sheet';
      const img = document.createElement('img');
      img.src = w.wall; img.alt = ''; img.draggable = false; img.loading = 'lazy';
      if (r.f.item.size === 'A4 border' && w.border_cm) {
        const longPx = Math.max(w.w, w.h);
        img.style.maxWidth = `${(w.w / longPx) * w.border_cm * s}px`;
        img.style.maxHeight = `${(w.h / longPx) * w.border_cm * s}px`;
      }
      sheet.append(img);
      d.append(sheet);
      if (opts.onDrag) d.addEventListener('pointerdown', (e) => opts.onDrag(e, d, r, s));
      framesEl.append(d);
    });
  };

  // every preview box: the full width of its slot (padding excluded), at one aspect ratio
  const previewBox = (slot) => {
    const cs = getComputedStyle(slot);
    const w = Math.max(48, slot.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    return { w, h: Math.round(w * 0.58) };
  };

  // ---------- state ----------
  let cands = [];
  let chosenFam = null;       // the family picked, kept when the bag changes
  let custom = null;          // rects after a drag
  let showAll = false;
  let selected = null;        // key of the frame being edited
  const famName = (f) => T[`fam_${f}`];
  const items = () => bag.items().filter((i) => byId[i.id]);
  const chosenIndex = () => Math.max(0, cands.findIndex((c) => c.fam === chosenFam));
  const current = () => custom || cands[chosenIndex()]?.rs || [];

  const plan = () => {
    const its = items();
    const empty = !its.length;
    $('.bag__empty').hidden = !empty;
    $('.bag__design').hidden = empty;
    $('.bag__below').hidden = empty;
    $('.bag__hang').hidden = empty;
    cands = empty ? [] : candidates(its.map(frameOf));
    if (!cands.some((c) => c.fam === chosenFam)) chosenFam = cands[0]?.fam || null;
    paintRoomForm();
    render();
    list(its);
    suggest(its);
    paintSets();
  };

  const render = () => {
    if (!cands.length) { toolEl.hidden = true; return; }
    paintCards();
    draw(wallEl, current(), { fit: stageEl.clientWidth < 700 ? 'group' : 'wall', onDrag: startDrag });
    paintTool();
    paintHang();
  };

  const paintCards = () => {
    cardsEl.textContent = '';
    const shown = showAll ? cands : cands.slice(0, 3);
    moreBtn.hidden = cands.length <= 3;
    moreBtn.setAttribute('aria-expanded', String(showAll));
    shown.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bag__card';
      b.setAttribute('role', 'radio');
      const on = !custom && c.fam === chosenFam;
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('is-on', on);
      b.innerHTML = '<span class="bag__mini"><span class="bag__wall bag__wall--mini"><span class="bag__frames"></span><span class="bag__furn"></span></span></span><span class="bag__card-name"></span>';
      b.querySelector('.bag__card-name').textContent = famName(c.fam);
      cardsEl.append(b);
      draw(b.querySelector('.bag__wall--mini'), c.rs, { fit: 'group', box: previewBox(b.querySelector('.bag__mini')) });
      b.addEventListener('click', () => { chosenFam = c.fam; custom = null; render(); });
    });
  };
  moreBtn.addEventListener('click', () => { showAll = !showAll; paintCards(); });

  const paintHang = () => {
    const rs = [...current()].sort((a, b) => a.x - b.x);
    const j = judge(rs);
    const body = $('.bag__hang-body');
    body.textContent = '';
    const table = document.createElement('table');
    table.className = 'bag__table';
    const head = table.createTHead().insertRow();
    [['col_work', ''], ['col_left', 'num'], ['col_floor', 'num'], ['col_w', 'num'], ['col_h', 'num']].forEach(([k, c]) => {
      const th = document.createElement('th'); th.scope = 'col'; th.className = c; th.textContent = T[k]; head.append(th);
    });
    const tb = table.createTBody();
    rs.forEach((r) => {
      const row = tb.insertRow();
      const th = document.createElement('th'); th.scope = 'row'; th.textContent = `${r.f.work.title} (${sizeLabel(r.f.item.size)})`; row.append(th);
      [[r.x, 'col_left'], [r.y, 'col_floor'], [r.w, 'col_w'], [r.h, 'col_h']].forEach(([n, k]) => {
        const td = row.insertCell(); td.className = 'num'; td.dataset.label = T[k]; td.textContent = dec(n.toFixed(1));
      });
    });
    const n1 = document.createElement('p'); n1.className = 'bag__note';
    n1.textContent = tf(T.hang_note, { c: dec(j.box.cy.toFixed(0)), g: dec(Math.max(0, j.minGap).toFixed(1)) });
    const n2 = document.createElement('p'); n2.className = 'bag__note'; n2.textContent = T.tape;
    body.append(table, n1, n2);
  };

  // ---------- drag ----------
  const startDrag = (e, el, r, s) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    el.classList.add('is-dragging');
    const keepCustom = !!custom;
    if (!custom) custom = current().map((x) => ({ ...x }));
    const start0 = custom.map((x) => ({ x: x.x, y: x.y }));
    const mine = custom.find((x) => x.f.key === r.f.key);
    const start = { x: e.clientX, y: e.clientY, rx: mine.x, ry: mine.y, left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
    let moved = false;
    const move = (ev) => {
      const dx = (ev.clientX - start.x) / s; const dy = (ev.clientY - start.y) / s;
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 4) moved = true;
      mine.x = start.rx + dx; mine.y = start.ry - dy;
      el.style.left = `${start.left + dx * s}px`;
      el.style.top = `${start.top + dy * s}px`;
      if (moved) toolEl.hidden = true;
    };
    const up = () => {
      el.classList.remove('is-dragging');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      // a tap (no movement) picks the frame for editing; a drag just moves it
      selected = moved ? null : (selected === r.f.key ? null : r.f.key);
      if (!moved && !custom.some((x, i) => x.x !== start0[i].x || x.y !== start0[i].y)) custom = keepCustom ? custom : null;
      render();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  // ---------- changing a print's size or frame where it hangs ----------
  const change = (key, size, finish) => {
    const newKey = bag.update(key, size, finish);
    if (custom) {
      // keep the arrangement: the changed frame grows or shrinks about its own centre
      const it = items().find((i) => i.key === newKey);
      const r = custom.find((x) => x.f.key === key);
      if (it && r && !custom.some((x) => x !== r && x.f.key === newKey)) {
        const f = frameOf(it);
        const cx = r.x + r.w / 2; const cy = r.y + r.h / 2;
        Object.assign(r, { f, w: f.w, h: f.h, x: cx - f.w / 2, y: cy - f.h / 2 });
      } else custom = custom.filter((x) => x.f.key !== key);
    }
    if (selected === key) selected = newKey;
    const keep = custom;
    plan();
    custom = keep;
    render();
  };
  const paintTool = () => {
    const r = current().find((x) => x.f.key === selected);
    if (!r) { toolEl.hidden = true; return; }
    const it = r.f.item; const w = r.f.work;
    const at = w.sizes.indexOf(it.size);
    toolEl.querySelector('.bag__tool-name').textContent = w.title;
    toolEl.querySelector('.bag__tool-label').textContent = sizeLabel(it.size);
    const [down, up] = toolEl.querySelectorAll('.bag__step');
    down.textContent = '−'; up.textContent = '+';
    down.setAttribute('aria-label', T.smaller); up.setAttribute('aria-label', T.larger);
    down.disabled = at <= 0; up.disabled = at < 0 || at >= w.sizes.length - 1;
    down.onclick = () => change(it.key, w.sizes[at - 1], it.finish);
    up.onclick = () => change(it.key, w.sizes[at + 1], it.finish);
    toolEl.querySelectorAll('[data-finish]').forEach((b) => {
      b.textContent = b.dataset.finish === 'framed' ? T.framed : T.print;
      b.classList.toggle('is-on', b.dataset.finish === it.finish);
      b.setAttribute('aria-pressed', String(b.dataset.finish === it.finish));
      b.onclick = () => { if (b.dataset.finish !== it.finish) change(it.key, it.size, b.dataset.finish); };
    });
    toolEl.querySelector('.bag__tool-price').textContent = priceOf(it.size, it.finish);
    toolEl.hidden = false;
    // place it under the frame (above it if there is no room), inside the stage
    const el = wallEl.querySelector(`.bag__frame[data-key="${CSS.escape(r.f.key)}"]`);
    if (!el || getComputedStyle(toolEl).position === 'static') return;   // phones: it sits under the wall
    const fr = el.getBoundingClientRect(); const st = stageEl.getBoundingClientRect();
    const tw = toolEl.offsetWidth; const th = toolEl.offsetHeight;
    let left = fr.left - st.left + fr.width / 2 - tw / 2;
    left = Math.max(4, Math.min(st.width - tw - 4, left));
    let top = fr.bottom - st.top + 8;
    if (top + th > st.height - 4) top = Math.max(4, fr.top - st.top - th - 8);
    toolEl.style.left = `${left}px`;
    toolEl.style.top = `${top}px`;
  };
  document.addEventListener('pointerdown', (e) => {
    if (selected && !e.target.closest('.bag__tool, .bag__stage .bag__frame')) { selected = null; toolEl.hidden = true; render(); }
  });

  // ---------- list and total ----------
  const list = (its) => {
    const listEl = $('.bag__list');
    listEl.textContent = '';
    let total = 0;
    its.forEach((i) => {
      const w = byId[i.id];
      const p = priceOf(i.size, i.finish);
      total += amount(p);
      const li = document.createElement('li');
      li.className = 'bag__item';
      li.innerHTML = '<img alt=""><div class="bag__item-text"><p class="bag__item-title"></p><p class="bag__item-pick"><select class="bag__select" data-k="size"></select><select class="bag__select" data-k="finish"></select></p></div><p class="bag__item-price"></p><button type="button" class="text-button bag__remove"></button>';
      li.querySelector('img').src = w.wall;
      li.querySelector('.bag__item-title').textContent = w.title;
      const sizeSel = li.querySelector('[data-k="size"]');
      const finSel = li.querySelector('[data-k="finish"]');
      sizeSel.setAttribute('aria-label', `${T.size}: ${w.title}`);
      finSel.setAttribute('aria-label', `${T.frame}: ${w.title}`);
      w.sizes.forEach((sz) => sizeSel.add(new Option(sizeLabel(sz), sz, false, sz === i.size)));
      [['print', T.print], ['framed', T.framed]].forEach(([v, l]) => finSel.add(new Option(l, v, false, v === i.finish)));
      sizeSel.addEventListener('change', () => change(i.key, sizeSel.value, i.finish));
      finSel.addEventListener('change', () => change(i.key, i.size, finSel.value));
      li.querySelector('.bag__item-price').textContent = p;
      const rm = li.querySelector('.bag__remove');
      rm.textContent = T.remove;
      rm.addEventListener('click', () => { custom = null; bag.remove(i.key); plan(); });
      listEl.append(li);
    });
    $('.bag__total').textContent = `${T.total}: ${money(total)} · ${tf(T.items, { n: its.length })}`;
  };

  // ---------- works that would sit well too ----------
  const SIZES = ['A5', 'A4 border', 'A4', 'A3', 'A2', '50 × 70', 'A1', '70 × 100'];
  const suggest = (its) => {
    const sec = $('.bag__suggest');
    const ul = $('.bag__suggest-list');
    ul.textContent = '';
    const inBag = new Set(its.map((i) => i.id));
    const wings = new Set(its.map((i) => byId[i.id]?.wing));
    const smallest = its.length ? Math.min(...its.map((i) => SIZES.indexOf(i.size))) : SIZES.indexOf('A3');
    const finish = its.filter((i) => i.finish === 'framed').length * 2 > its.length ? 'framed' : 'print';
    const pool = catalogue.filter((w) => !inBag.has(w.id) && (!w.secret || occultaOpen) && w.sizes.length);
    const picks = pool.sort((a, b) => (wings.has(a.wing) ? 0 : 1) - (wings.has(b.wing) ? 0 : 1) || a.id.localeCompare(b.id)).slice(0, 3);
    sec.hidden = !its.length || !picks.length;
    picks.forEach((w) => {
      const fits = w.sizes.filter((s) => SIZES.indexOf(s) <= Math.max(smallest, SIZES.indexOf('A4')));
      const size = fits.length ? fits[fits.length - 1] : w.sizes[0];
      const li = document.createElement('li');
      li.className = 'bag__offer';
      li.innerHTML = '<span class="bag__offer-pic"><img alt="" loading="lazy"></span><p class="bag__item-title"></p><p class="bag__item-meta"></p><button type="button" class="button button--quiet bag__offer-add"></button>';
      li.querySelector('img').src = w.wall;
      li.querySelector('.bag__item-title').textContent = w.title;
      li.querySelector('.bag__item-meta').textContent = `${sizeLabel(size)}, ${priceOf(size, finish)}`;
      const add = li.querySelector('.bag__offer-add');
      add.textContent = T.suggest_add;
      add.addEventListener('click', () => { custom = null; bag.add(w.id, size, finish); plan(); });
      ul.append(li);
    });
  };

  // ---------- ready-made sets (each can be had framed or unframed) ----------
  const setFinish = {};
  const paintSets = () => {
    const ul = $('.bag__sets-list');
    ul.textContent = '';
    sets.filter((st) => !st.secret || occultaOpen).forEach((st) => {
      let finish = setFinish[st.id] || 'print';
      const li = document.createElement('li');
      li.className = 'bag__set';
      li.innerHTML = '<span class="bag__mini"><span class="bag__wall bag__wall--mini"><span class="bag__frames"></span></span></span><h3 class="bag__set-name"></h3><p class="bag__set-text"></p><p class="bag__set-finish"><button type="button" class="choice" data-finish="print"></button><button type="button" class="choice" data-finish="framed"></button></p><p class="bag__item-meta"></p><button type="button" class="button button--quiet bag__set-add"></button>';
      li.querySelector('.bag__set-name').textContent = st.name;
      li.querySelector('.bag__set-text').textContent = st.text;
      const paint = () => {
        const its = st.items.filter((i) => byId[i.id]).map((i) => ({ ...i, finish, key: `${i.id}|${i.size}|${finish}` }));
        const total = its.reduce((t, i) => t + amount(priceOf(i.size, i.finish)), 0);
        li.querySelector('.bag__item-meta').textContent = tf(T.set_meta, { n: its.length, price: money(total) });
        li.querySelectorAll('[data-finish]').forEach((b) => {
          b.textContent = b.dataset.finish === 'framed' ? T.framed : T.print;
          b.classList.toggle('is-on', b.dataset.finish === finish);
          b.setAttribute('aria-pressed', String(b.dataset.finish === finish));
        });
        const best = candidates(its.map(frameOf))[0];
        draw(li.querySelector('.bag__wall--mini'), best.rs, { fit: 'group', furn: false, box: previewBox(li.querySelector('.bag__mini')) });
        return its;
      };
      li.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => { finish = b.dataset.finish; setFinish[st.id] = finish; paint(); }));
      const btn = li.querySelector('.bag__set-add');
      btn.textContent = T.set_add;
      btn.addEventListener('click', () => {
        paint().forEach((i) => bag.add(i.id, i.size, i.finish));
        custom = null;
        plan();
        $('.bag__design').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      ul.append(li);
      paint();
    });
  };

  // ---------- checkout: the ikas store takes ?lines=<variant id>:<quantity>,... ----------
  $('.bag__checkout').addEventListener('click', () => {
    const its = items();
    const lines = its.map((i) => ikas.lines?.[i.key]).filter(Boolean);
    if (!ikas.store || !lines.length || lines.length !== its.length) { $('.bag__status').textContent = T.checkout_off; return; }
    location.href = `${ikas.store}/checkout?lines=${encodeURIComponent(lines.map((v) => `${v}:1`).join(','))}&utm_source=beseri&utm_medium=bag`;
  });

  let raf = 0;
  let lastW = 0;
  new ResizeObserver(() => {
    if (Math.abs(stageEl.clientWidth - lastW) < 2) return;
    lastW = stageEl.clientWidth;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { render(); paintSets(); });
  }).observe(stageEl);
  window.addEventListener('storage', (e) => { if (e.key === 'beseri.bag') { custom = null; plan(); } });
  plan();
})();
