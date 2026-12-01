chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action !== 'autofill') return;

  const isVisible = (el) =>
    el &&
    el.offsetParent !== null &&
    !el.disabled &&
    !el.readOnly;

  const setNativeValue = (el, val) => {
    const proto = Object.getPrototypeOf(el);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) descriptor.set.call(el, val);
    else el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const userSelectors = [
    'input[autocomplete="username"]',
    'input[type="email"]',
    'input[name*="user" i]',
    'input[name*="email" i]',
    'input[name*="login" i]',
    'input[id*="user" i]',
    'input[id*="email" i]',
    'input[type="text"]'
  ];

  let filled = false;

  if (request.username) {
    for (const sel of userSelectors) {
      const candidate = Array.from(document.querySelectorAll(sel)).find(isVisible);
      if (candidate) {
        setNativeValue(candidate, request.username);
        filled = true;
        break;
      }
    }
  }

  if (request.password) {
    const pwField = Array.from(
      document.querySelectorAll('input[type="password"]')
    ).find(isVisible);
    if (pwField) {
      setNativeValue(pwField, request.password);
      filled = true;
    }
  }

  sendResponse({ success: filled });
});