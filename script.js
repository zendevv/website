(() => {
  const EN = document.documentElement.lang === "en";
  const T = EN
    ? { copied: "Copied", addrCopied: "Address copied", linkCopied: "Link copied", bioOpen: "Read the full story", bioClose: "Hide the story" }
    : { copied: "Скопировано", addrCopied: "Адрес скопирован", linkCopied: "Ссылка скопирована", bioOpen: "Читать полную историю", bioClose: "Свернуть историю" };

  // переключатель языка запоминает выбор, чтобы автоопределение больше не мешало
  document.querySelectorAll("a[data-lang]").forEach((a) => a.addEventListener("click", () => {
    try { localStorage.setItem("lang", a.dataset.lang); } catch {}
  }));

  /* ---------- Ссылка с якорем (#support и т.п.) ----------
     Браузер прокручивает к якорю сразу, а потом выше дорисовываются свежие посты
     и грузятся картинки: блок уезжает вниз, и на телефонах страница не долистывает.
     Пока человек сам не тронул страницу, держим якорь у верхнего края. */
  const hashTarget = (() => {
    try { return location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return null; }
  })();
  if (hashTarget) {
    let done = false;
    const align = () => { if (!done) hashTarget.scrollIntoView({ block: 'start', behavior: 'instant' }); };
    const stop = () => {
      if (done) return;
      done = true;
      ro.disconnect();
      ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((t) => removeEventListener(t, stop, true));
    };
    const ro = new ResizeObserver(align);
    ro.observe(document.body);
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((t) => addEventListener(t, stop, { capture: true, passive: true }));
    addEventListener('load', () => { align(); setTimeout(stop, 3000); });
    align();
  }

  const toast = document.getElementById('toast');
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  };

  const copyText = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      return ok;
    }
  };

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await copyText(btn.dataset.copy);
      const label = btn.textContent;
      btn.textContent = T.copied;
      btn.classList.add('done');
      showToast(T.addrCopied);
      setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
    });
  });

  /* ---------- Полная история ---------- */
  const bioToggle = document.getElementById('bioToggle');
  const bioContent = document.getElementById('bioContent');
  const bioLabel = bioToggle.querySelector('.bio-toggle-label');
  bioToggle.addEventListener('click', () => {
    const open = bioToggle.getAttribute('aria-expanded') === 'true';
    bioToggle.setAttribute('aria-expanded', String(!open));
    bioContent.hidden = open;
    bioContent.classList.toggle('enter', !open);
    bioLabel.textContent = open ? T.bioOpen : T.bioClose;
  });

  /* ---------- Liquid Glass: преломление ----------
     Для каждого размера стекла рисуется карта смещений (canvas). Кромка — выпуклый
     «сквиркл» h(x) = (1 − (1 − x)⁴)^¼: по закону Снеллиуса (n = 1.5) луч у самого края
     отклоняется сильнее всего, а к середине кромки быстро затухает, поэтому фон
     заметно «стекает» в стекло тонкой полосой, а центр остаётся чистым и читаемым.
     У линзы-переключателя фон ещё и увеличивается к центру. Карта подаётся в SVG-фильтр: feDisplacementMap
     трижды, с разной силой для каналов R, G и B, — отсюда цветная дисперсия
     на кромке. SVG-фильтры в backdrop-filter умеет только Chromium; остальные
     браузеры получают обычное размытое стекло из style.css. */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SPRING = (window.CSS && CSS.supports('transition-timing-function', 'linear(0, 1)'))
    ? getComputedStyle(document.documentElement).getPropertyValue('--spring').trim()
    : 'cubic-bezier(.34,1.3,.5,1)';
  document.documentElement.classList.add('lg-js');

  const LG = (() => {
    // SVG-фильтр внутри backdrop-filter есть только в Chromium. Safari и Firefox
    // отдают url() молча, без ошибки, поэтому проверяем движок, а не CSS.supports.
    const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
    const conn = navigator.connection || {};
    const ok = brands.some((b) => /Chromium/i.test(b.brand))
      && !matchMedia('(prefers-reduced-transparency: reduce)').matches
      && !matchMedia('(prefers-contrast: more)').matches
      && !matchMedia('(forced-colors: active)').matches
      && !conn.saveData
      && 'ResizeObserver' in window;
    if (!ok) return { attach() {} };
    // слабое железо: шапка перерисовывает фильтр на каждом кадре прокрутки, поэтому на
    // ней преломление выключаем, а у окна и тоста (они не двигаются) оставляем
    const weak = (navigator.deviceMemory && navigator.deviceMemory < 4)
      || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4);
    document.documentElement.classList.add('lg-refract');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    const defs = document.createElementNS(NS, 'defs');
    svg.append(defs);
    document.body.append(svg);
    const made = new Map();
    let n = 0;

    // mode 'edge' — загиб у кромки (здесь же расслаивается цвет), 'zoom' — увеличение линзы
    // к центру (одинаково для всех каналов, поэтому в центре цвета не расходятся)
    // профиль кромки: смещение луча для точки на расстоянии x ∈ [0..1] от края до конца кромки
    const PROFILE = (() => {
      const N = 96, n = 1.5, out = new Float32Array(N + 1);
      const hgt = (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);
      let max = 0;
      for (let i = 0; i <= N; i++) {
        const x = Math.min(0.999, Math.max(0.001, i / N));
        const slope = (hgt(Math.min(1, x + 0.001)) - hgt(x - 0.001)) / 0.002;
        const a = Math.atan(slope), b = Math.asin(Math.sin(a) / n);
        out[i] = Math.tan(a - b);
        if (out[i] > max) max = out[i];
      }
      for (let i = 0; i <= N; i++) out[i] /= max;
      return (x) => { const f = Math.max(0, Math.min(1, x)) * N, i = Math.floor(f), k = f - i; return i >= N ? out[N] : out[i] * (1 - k) + out[i + 1] * k; };
    })();

    const drawMap = (w, h, o, mode) => {
      // маленькое стекло считаем в полном разрешении (кромка там всего пара десятков
      // пикселей), большое — в уменьшенном: карту всё равно растягивает фильтр
      const s = Math.min(1, Math.sqrt(90000 / (w * h))), W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(W, H), d = img.data;
      const hw = w / 2, hh = h / 2, R = Math.min(o.r, hw, hh), bez = o.bezel, z = o.zoom || 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const px = (x + 0.5) / s - hw, py = (y + 0.5) / s - hh;
          const qx = Math.abs(px) - (hw - R), qy = Math.abs(py) - (hh - R);
          let dist, nx, ny;
          if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; dist = R - l; nx = qx / l; ny = qy / l; }
          else if (qx > qy) { dist = R - qx; nx = 1; ny = 0; }
          else { dist = R - qy; nx = 0; ny = 1; }
          if (px < 0) nx = -nx;
          if (py < 0) ny = -ny;
          let dx = 0, dy = 0;
          if (mode === 'edge' && dist < bez) { const m = PROFILE(Math.max(dist, 0) / bez); dx -= nx * m; dy -= ny * m; }
          if (mode === 'zoom') { dx -= (px / hw) * z; dy -= (py / hh) * z; }
          dx = Math.max(-1, Math.min(1, dx)); dy = Math.max(-1, Math.min(1, dy));
          const i = (y * W + x) * 4;
          d[i] = 128 + dx * 127; d[i + 1] = 128 + dy * 127; d[i + 2] = 128; d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c.toDataURL();
    };

    const filterFor = (w, h, o) => {
      const key = [w, h, o.r, o.bezel, o.max, o.zoom || 0].join('x');
      if (made.has(key)) return made.get(key);
      const id = 'lg' + (++n);
      const S = o.max * 2;
      const src = o.zoom ? 'z' : 'SourceGraphic';
      const chan = (sc, row, res) =>
        `<feDisplacementMap in="${src}" in2="m" scale="${sc}" xChannelSelector="R" yChannelSelector="G" result="d${res}"/>` +
        `<feColorMatrix in="d${res}" type="matrix" values="${row}" result="${res}"/>`;
      const img = (mode, res) =>
        `<feImage href="${drawMap(w, h, o, mode)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="${res}0"/>` +
        `<feComposite in="${res}0" in2="n" operator="over" result="${res}"/>`;
      defs.insertAdjacentHTML('beforeend',
        `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feFlood flood-color="rgb(128,128,128)" result="n"/>` +
        (o.zoom ? img('zoom', 'zm') + `<feDisplacementMap in="SourceGraphic" in2="zm" scale="${S}" xChannelSelector="R" yChannelSelector="G" result="z"/>` : '') +
        img('edge', 'm') +
        chan(S, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', 'r') +
        chan(S * 0.94, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', 'g') +
        chan(S * 0.88, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0', 'b') +
        `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/></filter>`);
      made.set(key, id);
      return id;
    };

    // el получает --lg-bf: лёгкое размытие → преломление → насыщенность
    const attach = (el, o) => {
      if (!el) return;
      let t, last = '';
      const update = () => {
        const w = Math.round(el.offsetWidth / 2) * 2, h = Math.round(el.offsetHeight / 2) * 2;
        if (w < 8 || h < 8) return;
        const r = o.pill ? h / 2 : o.r;
        const opts = { r, bezel: o.bezel || Math.min(h * 0.42, 24), max: o.max, zoom: o.zoom };
        const key = w + 'x' + h;
        if (key === last) return;
        last = key;
        el.style.setProperty('--lg-bf', `blur(${o.blur}px) url(#${filterFor(w, h, opts)}) saturate(${o.sat || 1.7}) brightness(1.06)`);
      };
      new ResizeObserver(() => { clearTimeout(t); t = setTimeout(update, last ? 140 : 0); }).observe(el);
    };
    return { attach, weak };
  })();

  if (!LG.weak) LG.attach(document.querySelector('.header-row'), { pill: true, max: 24, blur: 2.5 });
  LG.attach(document.getElementById('toast'), { pill: true, max: 12, blur: 3 });
  LG.attach(document.getElementById('tgSheet'), { r: 32, bezel: 28, max: 26, blur: 6, sat: 1.5 });

  /* ---------- Liquid Glass: отклик на касание ----------
     Под курсором по стеклу ходит свет. При нажатии кнопка вспухает, светлеет
     и тянется за пальцем с резиновым сопротивлением; отпустил — пружинит обратно. */
  const GLASS = '.btn, .log-btn, .log-now, .copy-btn, .sheet-close, .row-link, .way a, .wishlist, .header-cta, .nav a, .lang, .brand';
  const light = (el, e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
  };
  const LIT = GLASS + ', .timeline li > div';
  if (matchMedia('(hover: hover)').matches) {
    let pending = null;
    // при входе свет сразу ставится под курсор (в том же кадре, что и :hover)
    // и плавно разгорается, а не выпрыгивает из угла с опозданием
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest && e.target.closest(LIT);
      if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) light(el, e);
    });
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest && e.target.closest(LIT);
      if (!el) return;
      if (!pending) requestAnimationFrame(() => { light(pending.el, pending.e); pending = null; });
      pending = { el, e };
    }, { passive: true });
  }
  const rubber = (v, c) => (c * v) / (Math.abs(v) + c);
  let held = null;
  const onMove = (e) => {
    if (!held || e.pointerId !== held.id) return;
    held.e = e;
    if (held.raf) return;
    held.raf = requestAnimationFrame(() => {
      if (!held) return;
      const { el, x, y, w, h, s } = held, ev = held.e;
      held.raf = 0;
      light(el, ev);
      const tx = rubber((ev.clientX - x) * 0.6, 9), ty = rubber((ev.clientY - y) * 0.6, 7);
      const kx = Math.abs(tx) / w, ky = Math.abs(ty) / h;
      el.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
      el.style.scale = `${(s * (1 + kx * 1.4 - ky * 0.5)).toFixed(4)} ${(s * (1 + ky * 1.1 - kx * 0.7)).toFixed(4)}`;
    });
  };
  const release = (e) => {
    if (!held || (e && e.pointerId !== held.id)) return;
    const { el, raf } = held;
    if (raf) cancelAnimationFrame(raf);
    held = null;
    el.classList.remove('lg-held');
    el.style.translate = '';
    el.style.scale = '';
    removeEventListener('pointermove', onMove);
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || held) return;
    const el = e.target.closest && e.target.closest(GLASS);
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    light(el, e);
    el.classList.add('lg-held');
    if (calm.matches) { held = { el, id: e.pointerId }; return; }
    // маленькие кнопки вспухают заметнее, крупные плиты — едва-едва
    const s = Math.min(1.12, Math.max(1.015, (r.width + 14) / r.width));
    held = { el, id: e.pointerId, x: e.clientX, y: e.clientY, w: r.width, h: r.height, s };
    el.style.scale = `${s} ${Math.min(1.14, s + 4 / r.height)}`;
    addEventListener('pointermove', onMove, { passive: true });
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('blur', () => release());

  /* ---------- Кто ты: зритель / игрок / разработчик ---------- */
  const tabs = [...document.querySelectorAll('.who-btn')];
  const panels = document.querySelector('.ch-panels');
  let resizeEnd, lensEnd;

  /* Стеклянная капля под выбранной вкладкой. При переключении она становится
     линзой: всплывает над надписями, преломляет их и тянется в движении.
     Её можно перетащить пальцем — отпустил, и она прилипает к ближайшей вкладке.
     Без JS работает обычная подсветка выбранной кнопки. */
  const who = document.querySelector('.who');
  const thumb = document.createElement('span');
  thumb.className = 'who-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  who.prepend(thumb);
  let thumbX = 0, thumbW = 0;
  const current = () => tabs.find((x) => x.getAttribute('aria-selected') === 'true') || tabs[0];
  const placeThumb = () => {
    const t = current();
    thumbX = t.offsetLeft; thumbW = t.offsetWidth;
    who.style.setProperty('--tx', thumbX + 'px');
    who.style.setProperty('--tw', thumbW + 'px');
  };
  who.classList.add('has-thumb');
  placeThumb();
  requestAnimationFrame(() => requestAnimationFrame(() => who.classList.add('ready')));
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (!who.classList.contains('dragging')) placeThumb(); }).observe(who);
  LG.attach(thumb, { pill: true, max: 10, zoom: 0.2, blur: 0.4, sat: 1.4 });

  const lensOff = (ms) => { clearTimeout(lensEnd); lensEnd = setTimeout(() => who.classList.remove('lens'), ms); };
  const morphThumb = (dir) => {
    if (calm.matches) return;
    who.classList.add('lens');
    // капля вытягивается в сторону движения и сжимается по высоте, потом собирается
    if (thumb.animate) {
      thumb.animate([
        { scale: '1.05 1.12' },
        { scale: '1.28 1.02', offset: 0.32 },
        { scale: '0.99 1.16', offset: 0.62 },
        { scale: '1.05 1.12' }
      ], { duration: 360, easing: 'cubic-bezier(.3,.7,.4,1)' });
    }
    lensOff(300);
  };

  const selectTab = (tab, focus, fromDrag) => {
    if (tab.getAttribute('aria-selected') === 'true') { if (focus) tab.focus(); return; }
    const dir = tabs.indexOf(tab) - tabs.indexOf(current());
    const from = panels.getBoundingClientRect().height;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (on && panel.hidden) {
        panel.hidden = false;
        panel.classList.remove('enter');
        void panel.offsetWidth;
        panel.classList.add('enter');
      } else if (!on) {
        panel.hidden = true;
      }
    });
    placeThumb();
    if (fromDrag) lensOff(0); else morphThumb(dir);
    // высота блока плавно перетекает от старой вкладки к новой, а не прыгает
    clearTimeout(resizeEnd);
    panels.classList.remove('resizing');
    panels.style.height = '';
    const to = panels.getBoundingClientRect().height;
    if (!calm.matches && Math.abs(to - from) > 1) {
      panels.style.height = from + 'px';
      void panels.offsetHeight;
      panels.classList.add('resizing');
      panels.style.height = to + 'px';
      resizeEnd = setTimeout(() => { panels.classList.remove('resizing'); panels.style.height = ''; }, 420);
    }
    if (focus) tab.focus();
  };

  let drag = null, noClickUntil = 0;
  who.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || calm.matches) return;
    const t = e.target.closest('.who-btn');
    if (!t || t.getAttribute('aria-selected') !== 'true') return;
    drag = { id: e.pointerId, x0: e.clientX, x: thumbX, lx: e.clientX, lt: e.timeStamp, moved: false, cx: 0 };
    // прикосновение к выбранной вкладке уже превращает каплю в линзу
    clearTimeout(lensEnd);
    who.classList.add('lens');
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      drag.moved = true;
      who.classList.add('dragging');
    }
    const min = 4, max = who.clientWidth - 4 - thumbW;
    let nx = drag.x + dx;
    if (nx < min) nx = min - rubber(min - nx, 14);
    if (nx > max) nx = max + rubber(nx - max, 14);
    who.style.setProperty('--tx', nx + 'px');
    const v = (e.clientX - drag.lx) / Math.max(8, e.timeStamp - drag.lt);
    drag.lx = e.clientX; drag.lt = e.timeStamp;
    const st = Math.min(0.24, Math.abs(v) * 0.12);
    thumb.style.scale = `${(1.05 + st).toFixed(3)} ${(1.12 - st * 0.4).toFixed(3)}`;
    drag.cx = nx + thumbW / 2;
  }, { passive: true });
  const dragEnd = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    thumb.style.scale = '';
    if (!d.moved) { lensOff(0); return; }
    noClickUntil = performance.now() + 400;
    who.classList.remove('dragging');
    let best = tabs[0], bd = Infinity;
    tabs.forEach((t) => {
      const dd = Math.abs(t.offsetLeft + t.offsetWidth / 2 - d.cx);
      if (dd < bd) { bd = dd; best = t; }
    });
    if (best === current()) { placeThumb(); lensOff(0); } else selectTab(best, false, true);
  };
  addEventListener('pointerup', dragEnd);
  addEventListener('pointercancel', dragEnd);
  who.addEventListener('click', (e) => {
    if (performance.now() < noClickUntil) { e.preventDefault(); e.stopPropagation(); noClickUntil = 0; }
  }, true);

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      selectTab(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  });

  /* ---------- Хроника: горизонтальная лента ---------- */
  const track = document.getElementById('timeline');
  if (track) {
    const items = [...track.children];
    const nowItem = track.querySelector('.now');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prev = document.getElementById('logPrev');
    const next = document.getElementById('logNext');
    const toNow = document.getElementById('logNow');
    const pad = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const stepSize = () => (items[0]?.offsetWidth || 280) * 2;
    const scrollToItem = (el, smooth = true) =>
      track.scrollTo({ left: el.offsetLeft - pad(), behavior: smooth && !reduce ? 'smooth' : 'auto' });

    const syncButtons = () => {
      prev.disabled = track.scrollLeft < 4;
      next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
    };
    prev.addEventListener('click', () => track.scrollBy({ left: -stepSize(), behavior: reduce ? 'auto' : 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: stepSize(), behavior: reduce ? 'auto' : 'smooth' }));
    toNow.addEventListener('click', () => scrollToItem(nowItem));
    track.addEventListener('scroll', syncButtons, { passive: true });
    syncButtons();

    // перетаскивание мышью
    let dragX = 0, startLeft = 0, moved = false;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragX = e.clientX; startLeft = track.scrollLeft; moved = false;
      track.setPointerCapture(e.pointerId);
      track.classList.add('dragging');
    });
    track.addEventListener('pointermove', (e) => {
      if (!track.classList.contains('dragging')) return;
      const dx = e.clientX - dragX;
      if (Math.abs(dx) > 4) moved = true;
      track.scrollLeft = startLeft - dx;
    });
    const endDrag = () => track.classList.remove('dragging');
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);

    // появление: рельс прорисовывается слева направо, затем лента доезжает до «Вы тут»
    if (!reduce && 'IntersectionObserver' in window) {
      items.forEach((li, i) => li.style.setProperty('--i', Math.min(i, 8)));
      track.classList.add('armed');
      const io = new IntersectionObserver((entries) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        io.disconnect();
        track.classList.add('in');
        setTimeout(() => { track.classList.add('settled'); scrollToItem(nowItem); }, 1100);
      }, { threshold: 0.35 });
      io.observe(track);
    }
  }

  /* ---------- Цифры и свежие посты из data/telegram.json ----------
     Файл раз в час обновляет GitHub Action (.github/workflows/telegram.yml).
     В HTML уже стоят запасные значения, так что без файла страница тоже выглядит целой. */
  const nf = new Intl.NumberFormat(EN ? 'en-US' : 'ru-RU');
  const plural = (n) => {
    if (EN) return n === 1 ? 'subscriber' : 'subscribers';
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'подписчик';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'подписчика';
    return 'подписчиков';
  };

  document.querySelectorAll('[data-days-since]').forEach((el) => {
    const days = Math.floor((Date.now() - new Date(el.dataset.daysSince + 'T00:00:00Z')) / 864e5);
    if (days > 0) el.textContent = nf.format(days);
  });

  /* Всё из telegram.json считается недоверенными данными:
     текст попадает на страницу только через textContent, а ссылки и картинки
     проходят белый список (только https, только t.me и CDN Telegram). */
  const CH_ORDER = ['zen_gd', 'dreadshot_game', 'zen_gmdv'];
  const POST_URL = /^https:\/\/t\.me\/(zen_gd|dreadshot_game|zen_gmdv)\/(\d{1,9})$/;
  const IMG_URL = /^https:\/\/cdn\d{0,2}\.(telesco\.pe|telegram-cdn\.org)\/file\/[A-Za-z0-9_\-./]+$/;
  const count = (v) => (Number.isInteger(v) && v >= 0 && v < 1e9 ? v : 0);
  const validDate = (s) => { const d = new Date(s); return typeof s === 'string' && !isNaN(d) ? d : null; };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  fetch((EN ? '../' : '') + 'data/telegram.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      const chans = (data && typeof data.channels === 'object' && data.channels) || {};
      let total = 0;
      CH_ORDER.forEach((u) => { total += count(chans[u] && chans[u].subscribers); });
      document.querySelectorAll('[data-subs]').forEach((node) => {
        const n = count(chans[node.dataset.subs] && chans[node.dataset.subs].subscribers);
        if (n) node.textContent = node.dataset.fmt.replace('{n}', nf.format(n) + ' ' + plural(n));
      });
      if (total) document.querySelectorAll('[data-total-subs]').forEach((node) => { node.textContent = nf.format(total); });

      const grid = document.getElementById('freshGrid');
      const section = document.getElementById('fresh');
      if (!grid || !section) return;
      const dateFmt = new Intl.DateTimeFormat(EN ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'long' });
      const cards = [];
      CH_ORDER.forEach((u) => {
        const ch = chans[u];
        const post = ch && Array.isArray(ch.posts) ? ch.posts[0] : null;
        const m = post && typeof post.url === 'string' && post.url.match(POST_URL);
        if (!m || m[1] !== u) return; // ссылка не на свой канал: пропускаем карточку
        const title = typeof ch.title === 'string' && ch.title.trim() ? ch.title.trim().slice(0, 60) : '@' + u;

        const a = el('a', 'post');
        a.href = post.url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.dataset.tg = `tg://resolve?domain=${u}&post=${m[2]}`;
        a.dataset.name = title;
        a.setAttribute('data-umami-event', 'Свежий пост');
        a.setAttribute('data-umami-event-channel', u);

        if (typeof post.image === 'string' && IMG_URL.test(post.image)) {
          const wrap = el('span', 'post-img');
          const img = el('img');
          img.src = post.image;
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.addEventListener('error', () => wrap.remove());
          wrap.append(img);
          a.append(wrap);
        }
        const body = el('span', 'post-body');
        const head = el('span', 'post-ch');
        const d = validDate(post.date);
        head.append(el('b', null, title), el('span', null, d ? dateFmt.format(d) : ''));
        body.append(head, el('span', 'post-text', typeof post.text === 'string' ? post.text.slice(0, 300) : ''), el('span', 'post-go', EN ? 'Read on Telegram →' : 'Читать в Telegram →'));
        a.append(body);
        cards.push(a);
      });
      if (!cards.length) return;
      grid.replaceChildren(...cards);
      section.hidden = false;
      const cue = document.querySelector('.scroll-cue');
      if (cue) cue.setAttribute('href', '#fresh');
      const upd = document.querySelector('[data-updated]');
      const ud = validDate(data.updated);
      if (upd && ud) {
        const t = new Intl.DateTimeFormat(EN ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(ud);
        upd.textContent = (EN ? 'updated ' : 'обновлено ') + t;
      }
    })
    .catch(() => {});

  /* ---------- Umami: всё, что кликается, отправляет событие ----------
     Важные кнопки размечены вручную в HTML. Всё, что забыли разметить,
     получает событие «Клик» с текстом элемента и разделом страницы. */
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('a, button');
    if (!el || el.hasAttribute('data-umami-event')) return;
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('href') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const place = (el.closest('section, header, footer, dialog') || {}).id || '';
    if (window.umami && typeof window.umami.track === 'function') window.umami.track('Клик', { label, place });
  }, true);

  /* ---------- Браузер TikTok не открывает t.me ----------
     Внутри TikTok ссылки на Telegram не срабатывают, поэтому вместо перехода
     показываем окно с тремя способами: открыть сайт в обычном браузере,
     попробовать открыть приложение Telegram напрямую, скопировать ссылку.
     Проверить без TikTok: добавьте ?tiktok=1 к адресу страницы. */
  const ua = navigator.userAgent || '';
  const params = new URLSearchParams(location.search);
  const inTikTok = params.has('tiktok') || /musical_ly|BytedanceWebview|Bytedance|TikTok|trill_/i.test(ua);
  if (!inTikTok) return;

  const isAndroid = /Android/i.test(ua);
  document.documentElement.classList.add('in-tiktok');
  // Umami грузится с defer, поэтому события отправляем, когда он появится
  const trackEvent = (name, data) => {
    let tries = 0;
    const send = () => {
      if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, data);
      else if (tries++ < 20) setTimeout(send, 250);
    };
    send();
  };
  trackEvent('TikTok: зашёл из приложения', { os: isAndroid ? 'android' : 'ios/другое' });

  // Android: intent-ссылка просит систему открыть страницу во внешнем браузере.
  const cleanUrl = location.href.replace(/([?&])tiktok=1&?/, '$1').replace(/[?&]$/, '');
  const browserHref = isAndroid && location.protocol.startsWith('http')
    ? `intent://${cleanUrl.replace(/^https?:\/\//, '')}#Intent;scheme=${location.protocol.replace(':', '')};action=android.intent.action.VIEW;end`
    : '';

  const note = document.getElementById('ttNote');
  const ttOpen = document.getElementById('ttOpen');
  note.hidden = false;
  if (browserHref) { ttOpen.href = browserHref; ttOpen.hidden = false; }

  const sheet = document.getElementById('tgSheet');
  const sheetName = document.getElementById('sheetName');
  const sheetBrowser = document.getElementById('sheetBrowser');
  const sheetApp = document.getElementById('sheetApp');
  const sheetCopy = document.getElementById('sheetCopy');
  if (browserHref) { sheetBrowser.href = browserHref; sheetBrowser.hidden = false; }

  let currentLink = '';
  sheetCopy.addEventListener('click', async () => {
    const ok = await copyText(currentLink);
    showToast(ok ? T.linkCopied : currentLink);
  });

  /* Окно вырастает из нажатой кнопки и в неё же схлопывается, как стекло в iOS. */
  let fromRect = null, closing = false;
  const morph = (back) => {
    if (calm.matches || !fromRect || !sheet.animate) return null;
    const to = sheet.getBoundingClientRect();
    if (!to.width) return null;
    const dx = fromRect.left + fromRect.width / 2 - (to.left + to.width / 2);
    const dy = fromRect.top + fromRect.height / 2 - (to.top + to.height / 2);
    const small = { translate: `${dx}px ${dy}px`, scale: `${Math.max(0.12, fromRect.width / to.width)} ${Math.max(0.06, fromRect.height / to.height)}`, opacity: 0 };
    const big = { translate: '0px 0px', scale: '1 1', opacity: 1 };
    return back
      ? sheet.animate([big, { opacity: 1, offset: 0.55 }, small], { duration: 340, easing: 'cubic-bezier(.5,0,.75,0)' })
      : sheet.animate([small, { opacity: 1, offset: 0.3 }, big], { duration: 640, easing: SPRING });
  };
  const closeSheet = () => {
    if (!sheet.open || closing) return;
    const a = morph(true);
    if (!a) { sheet.close(); return; }
    closing = true;
    a.onfinish = a.oncancel = () => { closing = false; sheet.close(); };
  };
  sheet.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
  sheet.querySelector('.sheet-close-form').addEventListener('submit', (e) => { e.preventDefault(); closeSheet(); });

  // делегирование: работает и для карточек постов, которые дорисовываются из data/telegram.json
  document.addEventListener('click', (e) => {
    const link = e.target.closest && e.target.closest('a[data-tg]');
    if (!link) return;
    {
      if (typeof sheet.showModal !== 'function') return;
      e.preventDefault();
      currentLink = link.href;
      sheetName.textContent = link.dataset.name || 'Telegram';
      sheetApp.href = link.dataset.tg;
      [sheetBrowser, sheetApp, sheetCopy].forEach((b) => b.setAttribute('data-umami-event-target', link.dataset.name || ''));
      trackEvent('TikTok: окно открыто', { target: link.dataset.name || '' });
      fromRect = link.getBoundingClientRect();
      sheet.showModal();
      morph(false);
    }
  });

  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
})();
