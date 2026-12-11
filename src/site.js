(function () {
  // ---------- Mobile menu ----------
  var toggle = document.querySelector('.nav-menu');
  var menu = document.getElementById('mobile-menu');
  if (toggle && menu) {
    var closeBtn = menu.querySelector('.mm-close');
    var isOpen = false;
    var setOpen = function (open, restoreFocus) {
      isOpen = open;
      menu.classList.toggle('open', open);
      menu.setAttribute('aria-hidden', String(!open));
      toggle.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('mm-lock', open);
      if (open) closeBtn.focus();
      else if (restoreFocus) toggle.focus();
    };
    toggle.addEventListener('click', function () { setOpen(true); });
    closeBtn.addEventListener('click', function () { setOpen(false, true); });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') { setOpen(false, true); return; }
      if (e.key === 'Tab') {
        var f = menu.querySelectorAll('a[href],button');
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.matchMedia('(min-width: 761px)').addEventListener('change', function (m) {
      if (m.matches && isOpen) setOpen(false);
    });
  }

  // ---------- Services dropdown: Esc closes it ----------
  var dd = document.querySelector('.nav-dd');
  if (dd) {
    dd.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { dd.classList.add('dd-off'); dd.querySelector('a').focus(); }
    });
    dd.addEventListener('mouseleave', function () { dd.classList.remove('dd-off'); });
    dd.addEventListener('focusout', function (e) { if (!dd.contains(e.relatedTarget)) dd.classList.remove('dd-off'); });
  }

  // ---------- Contact form ----------
  var form = document.getElementById('contact-form');
  if (!form) return;
  var status = document.getElementById('form-status');
  var submit = form.querySelector('button[type=submit]');
  var submitLabel = submit.textContent;
  var whatsapp = form.getAttribute('data-whatsapp'); // WhatsApp chat link
  var waLink = whatsapp ? '<a class="ph-link" href="' + whatsapp.replace(/"/g, '&quot;') + '">WhatsApp</a>' : '';

  var rules = [
    { id: 'f-name', test: function (v) { return v.trim().length > 0; }, msg: 'Please tell us your name.' },
    { id: 'f-email', test: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); }, msg: 'Please enter a valid email address.' },
    { id: 'f-phone', test: function (v) { return v.trim() === '' || v.trim() === '+234' || /^\+?[\d\s()-]{7,}$/.test(v.trim()); }, msg: 'Please enter a valid WhatsApp number.' }
  ];

  var setError = function (input, msg) {
    var errId = input.id + '-err';
    var err = document.getElementById(errId);
    if (msg) {
      if (!err) {
        err = document.createElement('p');
        err.id = errId;
        err.className = 'field-error';
        input.insertAdjacentElement('afterend', err);
      }
      err.textContent = msg;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', errId);
    } else {
      if (err) err.remove();
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  };

  var validate = function () {
    var firstBad = null;
    rules.forEach(function (r) {
      var input = document.getElementById(r.id);
      var ok = r.test(input.value);
      setError(input, ok ? null : r.msg);
      if (!ok && !firstBad) firstBad = input;
    });
    return firstBad;
  };

  rules.forEach(function (r) {
    var input = document.getElementById(r.id);
    input.addEventListener('blur', function () {
      if (input.getAttribute('aria-invalid') === 'true') setError(input, r.test(input.value) ? null : r.msg);
    });
  });

  var showError = function () {
    status.hidden = false;
    status.innerHTML = 'Something went wrong and your message wasn’t sent. Please try again' +
      (whatsapp ? ', or message us on ' + waLink + '.' : '.');
  };

  var showSuccess = function () {
    form.innerHTML =
      '<div role="status" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="eyebrow">Message sent</div>' +
      '<h2 class="h3" tabindex="-1">Thanks, we’ve got your message.</h2>' +
      '<p class="body">We reply within one working day to book a time that suits you.</p>' +
      (whatsapp ? '<p class="muted" style="margin:0">Prefer to chat? Message us on ' + waLink + '.</p>' : '') +
      '</div>';
    form.querySelector('h2').focus();
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    status.hidden = true;
    var bad = validate();
    if (bad) { bad.focus(); return; }

    var data = new FormData(form);
    if (data.get('_gotcha') || data.get('botcheck')) { showSuccess(); return; } // bot
    var needs = data.getAll('need');
    data.delete('need');
    data.set('need', needs.length ? needs.join(', ') : 'Not given');
    var endpoint = form.getAttribute('action');
    if (!endpoint) { showError(); return; }

    submit.disabled = true;
    submit.textContent = 'Sending…';
    fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
      .then(function (res) { if (!res.ok) throw new Error(res.status); showSuccess(); })
      .catch(function () {
        submit.disabled = false;
        submit.textContent = submitLabel;
        showError();
      });
  });
})();
