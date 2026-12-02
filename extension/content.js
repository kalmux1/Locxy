chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action !== 'autofill') return;

  const isVisible = (el) => {
    if (!el || el.offsetParent === null || el.disabled || el.readOnly) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  };

  const isSearchLike = (el) => {
    const type = (el.getAttribute('type') || '').toLowerCase();
    const role = (el.getAttribute('role') || '').toLowerCase();
    const hint = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''}`.toLowerCase();
    return type === 'search' || role === 'searchbox' || hint.includes('search');
  };

  const setNativeValue = (el, val) => {
    const proto = Object.getPrototypeOf(el);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) descriptor.set.call(el, val);
    else el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const explicitUserSelectors = [
    'input[autocomplete="username"]',
    'input[autocomplete="email"]',
    'input[type="email"]',
    'input[name*="user" i]',
    'input[name*="email" i]',
    'input[name*="login" i]',
    'input[id*="user" i]',
    'input[id*="email" i]',
    'input[id*="login" i]'
  ];

  const pwField = Array.from(
    document.querySelectorAll('input[type="password"]')
  ).find(isVisible);

  let filled = false;

  if (request.username) {
    let userCandidate = null;

    // 1. Prefer explicit username/email fields (scoped to password's form first, then document)
    const searchRoots = pwField?.form ? [pwField.form, document] : [document];
    for (const root of searchRoots) {
      for (const sel of explicitUserSelectors) {
        const found = Array.from(root.querySelectorAll(sel)).find(
          (el) => isVisible(el) && !isSearchLike(el)
        );
        if (found) {
          userCandidate = found;
          break;
        }
      }
      if (userCandidate) break;
    }

    // 2. Only fall back to generic input[type="text"] inside the same <form> as a visible password input
    if (!userCandidate && pwField?.form) {
      userCandidate =
        Array.from(pwField.form.querySelectorAll('input[type="text"]')).find(
          (el) => isVisible(el) && !isSearchLike(el)
        ) || null;
    }

    if (userCandidate) {
      setNativeValue(userCandidate, request.username);
      filled = true;
    }
  }

  if (request.password && pwField) {
    setNativeValue(pwField, request.password);
    filled = true;
  }

  sendResponse({ success: filled });
});