/* Contact section: one-click copy email + hardened Cloudflare Worker form (with mailto fallback) */
(() => {
  const EMAIL = 'me@sebiglesias.com.ar';
  const PAGE_LOADED_AT = Date.now();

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

  // 2. Contact form with :user-invalid ARIA sync + Worker submission + mailto fallback
  const form = document.getElementById('contact-form');
  if (!form) return;

  const statusEl = document.getElementById('contact-form-status');
  const submitBtn = form.querySelector('button[type="submit"]');
  const fields = Array.from(form.querySelectorAll('input:not([name="company_website"]), textarea'));

  // Lazy-load Cloudflare Turnstile widget only when a sitekey is configured
  const turnstileKey = (form.dataset.turnstileSitekey || '').trim();
  const turnstileSlot = document.getElementById('contact-turnstile');
  if (turnstileKey && turnstileSlot) {
    turnstileSlot.classList.add('cf-turnstile');
    turnstileSlot.dataset.sitekey = turnstileKey;
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }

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
    if (!e.target.matches?.('input:not([name="company_website"]), textarea')) return;
    if (e.target.value.trim()) dirty.add(e.target);
    syncField(e.target, true);
  }, true);

  form.addEventListener('input', (e) => {
    if (!e.target.matches?.('input:not([name="company_website"]), textarea')) return;
    if (e.target.getAttribute('aria-invalid') === 'true') {
      syncField(e.target, false);
    }
  });

  form.addEventListener('invalid', (e) => {
    dirty.add(e.target);
    syncField(e.target, false);
  }, true);

  function showStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = false;
    announce(text);
  }

  function openMailtoFallback(name, senderEmail, subject, message) {
    const body = `${message}\n\n— ${name}${senderEmail ? ` (${senderEmail})` : ''}`;
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    showStatus(form.dataset.fallbackMsg || 'Opening your email client with the draft ready.');
  }

  form.addEventListener('submit', async (e) => {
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
    const email = (data.get('email') || '').toString().trim();
    const subject = (data.get('subject') || '').toString().trim();
    const message = (data.get('message') || '').toString().trim();
    const honeypot = (data.get('company_website') || '').toString();
    const endpoint = (form.dataset.endpoint || '').trim();

    // Until the Cloudflare Worker URL is configured, degrade cleanly to mailto:
    if (!endpoint) {
      openMailtoFallback(name, email, subject, message);
      return;
    }

    const turnstileToken = (data.get('cf-turnstile-response') || '').toString();
    const origBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = form.dataset.sendingMsg || 'Sending...';
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          company_website: honeypot,
          _ts: PAGE_LOADED_AT,
          turnstileToken,
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.ok) {
        form.reset();
        fields.forEach((el) => {
          el.classList.remove('user-invalid-fallback');
          el.setAttribute('aria-invalid', 'false');
          linkError(el, false);
        });
        showStatus(form.dataset.sentMsg || 'Message sent! Thanks for reaching out.');
      } else {
        showStatus(json.error || form.dataset.errorMsg || 'Could not send message. Please use Email me above.', true);
      }
    } catch {
      openMailtoFallback(name, email, subject, message);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origBtnText;
      }
    }
  });
})();
