/* Contact section: one-click copy email + accessible mailto quick form */
(() => {
  const EMAIL = 'me@sebiglesias.com.ar';

  // One polite live region for dynamic status & validation announcements
  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.appendChild(announcer);

  function announce(msg) {
    announcer.textContent = '';
    setTimeout(() => { announcer.textContent = msg; }, 50);
  }

  // 1. Copy email button
  const copyBtn = document.getElementById('copy-email-btn');
  if (copyBtn) {
    const defaultLabel = copyBtn.dataset.label || copyBtn.textContent.trim();
    const copiedLabel = copyBtn.dataset.copied || '✓ Copied!';
    let resetTimer;

    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(EMAIL);
        copyBtn.textContent = copiedLabel;
        copyBtn.classList.add('is-copied');
        announce(copiedLabel);
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          copyBtn.textContent = defaultLabel;
          copyBtn.classList.remove('is-copied');
        }, 2400);
      } catch {
        window.prompt('Email:', EMAIL);
      }
    });
  }

  // 2. Quick message form with :user-invalid ARIA sync (modern-web-guidance)
  const form = document.getElementById('contact-form');
  if (!form) return;

  const statusEl = document.getElementById('contact-form-status');
  const fields = Array.from(form.querySelectorAll('input, textarea'));

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const dirty = new WeakSet();

  const syncField = (el, fromBlur = false) => {
    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : dirty.has(el) && !el.validity.valid;

    if (!supportsUserInvalid) {
      el.classList.toggle('user-invalid-fallback', invalid);
    }
    el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    linkError(el, invalid);

    if (invalid && fromBlur) {
      const err = document.getElementById(el.dataset.error);
      if (err) announce(err.textContent.trim());
    }
  };

  fields.forEach((el) => el.setAttribute('aria-invalid', 'false'));

  form.addEventListener('blur', (e) => {
    if (!e.target.matches?.('input, textarea')) return;
    if (e.target.value.trim()) dirty.add(e.target);
    syncField(e.target, true);
  }, true);

  form.addEventListener('input', (e) => {
    if (!e.target.matches?.('input, textarea')) return;
    if (e.target.getAttribute('aria-invalid') === 'true') {
      syncField(e.target, false);
    }
  });

  form.addEventListener('invalid', (e) => {
    dirty.add(e.target);
    syncField(e.target, false);
  }, true);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      fields.forEach((el) => {
        dirty.add(el);
        syncField(el, false);
      });
      const firstBad = fields.find((el) => !el.validity.valid);
      if (firstBad) firstBad.focus();
      return;
    }

    const data = new FormData(form);
    const name = (data.get('name') || '').toString().trim();
    const subject = (data.get('subject') || '').toString().trim();
    const message = (data.get('message') || '').toString().trim();

    const body = `${message}\n\n— ${name}`;
    const mailto = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    window.location.href = mailto;
    if (statusEl) {
      statusEl.textContent = form.dataset.sentMsg || 'Opening your email client with the draft ready...';
      statusEl.hidden = false;
      announce(statusEl.textContent);
    }
  });
})();
