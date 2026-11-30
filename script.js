(() => {
  const toast = document.getElementById('toast');
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  };

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const label = btn.textContent;
      btn.textContent = 'Скопировано';
      btn.classList.add('done');
      showToast('Адрес скопирован');
      setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
    });
  });

  const bioToggle = document.getElementById('bioToggle');
  const bioContent = document.getElementById('bioContent');
  const bioLabel = bioToggle.querySelector('.bio-toggle-label');
  bioToggle.addEventListener('click', () => {
    const open = bioToggle.getAttribute('aria-expanded') === 'true';
    bioToggle.setAttribute('aria-expanded', String(!open));
    bioContent.hidden = open;
    bioLabel.textContent = open ? 'Читать полную историю' : 'Свернуть историю';
  });
})();
