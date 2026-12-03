/* ZenTest — сайт: роль, фильтр функций, чат-превью, липкая кнопка. Без зависимостей. */
(function () {
  'use strict'
  var root = document.documentElement
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  var KEY = 'zt-role'

  function store(v) { try { localStorage.setItem(KEY, v) } catch (e) { /* приватный режим */ } }

  // ---------- Роль ----------
  var live = document.getElementById('role-live')
  function setRole(role, opts) {
    if (role !== 'dev' && role !== 'player') return
    var changed = root.getAttribute('data-role') !== role
    root.setAttribute('data-role', role)
    document.querySelectorAll('[data-set-role]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-role') === role))
    })
    if (opts && opts.save) store(role)
    // ссылка на другой язык сохраняет роль
    document.querySelectorAll('[data-lang-link]').forEach(function (a) {
      var base = a.getAttribute('data-base') || a.getAttribute('href').split('?')[0]
      a.setAttribute('data-base', base)
      a.setAttribute('href', base + (/^file:/.test(location.protocol) ? 'index.html' : '') + '?role=' + role)
    })
    if (changed && opts && opts.user) {
      if (live) live.textContent = live.getAttribute('data-' + role) || ''
      if (!reduce.matches) {
        root.classList.remove('role-swap'); void root.offsetWidth; root.classList.add('role-swap')
      }
      playChat()
      applyFilter()
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-set-role]')
    if (!b) return
    e.preventDefault()
    setRole(b.getAttribute('data-set-role'), { save: true, user: true })
    if (b.hasAttribute('data-scroll-top')) {
      document.getElementById('top').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' })
    }
  })
  setRole(root.getAttribute('data-role') || 'player', {})

  // ---------- Фильтр функций ----------
  var filterBox = document.querySelector('.filter')
  var current = 'all'
  function applyFilter() {
    var role = root.getAttribute('data-role')
    document.querySelectorAll('.fgroup').forEach(function (g) {
      var any = false
      g.querySelectorAll('.flist li').forEach(function (li) {
        var ok = current === 'all' || li.getAttribute('data-tier') === current
        li.hidden = !ok
        if (ok) any = true
      })
      g.hidden = !any
    })
    var count = document.getElementById('filter-count')
    if (count) {
      var n = 0
      document.querySelectorAll('.fgroup[data-only="' + role + '"] .flist li:not([hidden])').forEach(function () { n++ })
      count.textContent = String(n)
    }
  }
  if (filterBox) {
    filterBox.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-filter]')
      if (!b) return
      current = b.getAttribute('data-filter')
      filterBox.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)) })
      applyFilter()
    })
    applyFilter()
  }

  // ---------- Чат-превью: сообщения приходят по очереди ----------
  var timers = []
  function clearTimers() { timers.forEach(clearTimeout); timers = [] }
  function playChat() {
    clearTimers()
    var role = root.getAttribute('data-role')
    var chat = document.querySelector('.chat[data-only="' + role + '"]')
    if (!chat) return
    var items = chat.querySelectorAll('.msg, .kb')
    var typing = chat.querySelector('.typing')
    if (reduce.matches || /[?&]still=1/.test(location.search)) {
      chat.classList.remove('is-playing')
      return
    }
    chat.classList.add('is-playing')
    items.forEach(function (m) { m.classList.remove('shown') })
    var t = 350
    items.forEach(function (m, i) {
      var fromBot = !m.classList.contains('msg--me')
      var wait = fromBot && !m.classList.contains('kb') ? 650 : 380
      if (fromBot && typing && !m.classList.contains('kb')) {
        // Индикатор набора лежит поверх места будущего сообщения и не меняет высоту чата,
        // иначе соседний текст героя дёргается при каждом сообщении.
        timers.push(setTimeout(function () { typing.style.top = m.offsetTop + 'px'; typing.classList.add('on') }, t))
      }
      t += wait
      timers.push(setTimeout(function () {
        if (typing) typing.classList.remove('on')
        m.classList.add('shown')
      }, t))
      t += 120
    })
  }
  document.querySelectorAll('.replay').forEach(function (b) { b.addEventListener('click', playChat) })
  playChat()

  // ---------- Шапка и липкая кнопка ----------
  var header = document.querySelector('.site-header')
  var dock = document.querySelector('.dock')
  var hero = document.querySelector('.hero')
  var final = document.querySelector('.final')
  var heroOut = false, finalIn = false
  function dockState() { if (dock) dock.classList.toggle('on', heroOut && !finalIn) }
  if ('IntersectionObserver' in window) {
    if (hero) new IntersectionObserver(function (en) { heroOut = !en[0].isIntersecting; if (header) header.classList.toggle('is-scrolled', heroOut || window.scrollY > 8); dockState() }, { rootMargin: '-120px 0px 0px 0px' }).observe(hero)
    if (final) new IntersectionObserver(function (en) { finalIn = en[0].isIntersecting; dockState() }).observe(final)
  }
  window.addEventListener('scroll', function () { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8) }, { passive: true })
})()

// Копирование адресов для доната; если буфер недоступен, адрес выделяется для ручного копирования
document.addEventListener('click', function (e) {
  var b = e.target.closest('.copy[data-copy]')
  if (!b) return
  var text = b.getAttribute('data-copy')
  var label = b.textContent
  function done() { b.textContent = b.getAttribute('data-done') || label; setTimeout(function () { b.textContent = label }, 1600) }
  function select() {
    var code = b.parentNode.querySelector('code')
    if (!code) return
    var r = document.createRange(); r.selectNodeContents(code)
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r)
  }
  try {
    navigator.clipboard.writeText(text).then(done, select)
  } catch (err) { select() }
})
