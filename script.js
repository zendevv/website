(() => {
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
      btn.textContent = 'Скопировано';
      btn.classList.add('done');
      showToast('Адрес скопирован');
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
    bioLabel.textContent = open ? 'Читать полную историю' : 'Свернуть историю';
  });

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
    showToast(ok ? 'Ссылка скопирована' : currentLink);
  });

  document.querySelectorAll('a[data-tg]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (typeof sheet.showModal !== 'function') return;
      e.preventDefault();
      currentLink = link.href;
      sheetName.textContent = link.dataset.name || 'Telegram';
      sheetApp.href = link.dataset.tg;
      sheet.showModal();
    });
  });

  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
})();
