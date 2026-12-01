(() => {
  const EN = document.documentElement.lang === "en";
  const T = EN
    ? { copied: "Copied", addrCopied: "Address copied", linkCopied: "Link copied", bioOpen: "Read the full story", bioClose: "Hide the story" }
    : { copied: "Скопировано", addrCopied: "Адрес скопирован", linkCopied: "Ссылка скопирована", bioOpen: "Читать полную историю", bioClose: "Свернуть историю" };

  // переключатель языка запоминает выбор, чтобы автоопределение больше не мешало
  document.querySelectorAll("a[data-lang]").forEach((a) => a.addEventListener("click", () => {
    try { localStorage.setItem("lang", a.dataset.lang); } catch {}
  }));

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

  /* ---------- Кто ты: зритель / игрок / разработчик ---------- */
  const tabs = [...document.querySelectorAll('.who-btn')];
  const panels = document.querySelector('.ch-panels');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let resizeEnd;
  const selectTab = (tab, focus) => {
    if (tab.getAttribute('aria-selected') === 'true') { if (focus) tab.focus(); return; }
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
      sheet.showModal();
    }
  });

  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
})();
