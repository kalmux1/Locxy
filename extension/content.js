/**
 * Locxy Content Script — User-triggered credential autofill.
 * Runs only when the user clicks "Autofill" inside the Locxy extension popup.
 */
(() => {
  if (window.__locxyContentInjected) return;
  window.__locxyContentInjected = true;

  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function setNativeValue(input, value) {
    const proto = Object.getPrototypeOf(input);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findCredentialFields() {
    const allInputs = Array.from(document.querySelectorAll('input')).filter(isVisible);
    const passwordInput =
      allInputs.find((i) => i.type === 'password') ?? null;

    let usernameInput = null;
    const scope = passwordInput?.form
      ? Array.from(passwordInput.form.querySelectorAll('input')).filter(isVisible)
      : allInputs;

    usernameInput =
      scope.find((i) =>
        ['email', 'text', 'tel'].includes(i.type) &&
        /user|email|login|account|id/i.test(`${i.name} ${i.id} ${i.autocomplete} ${i.placeholder}`)
      ) ??
      (passwordInput
        ? scope
            .slice(0, Math.max(0, scope.indexOf(passwordInput)))
            .reverse()
            .find((i) => ['email', 'text', 'tel'].includes(i.type)) ?? null
        : null);

    return { usernameInput, passwordInput };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== 'LOCXY_FILL_CREDENTIALS') return false;

    const { usernameInput, passwordInput } = findCredentialFields();
    if (!usernameInput && !passwordInput) {
      sendResponse({ ok: false, error: 'No visible login form detected on this page' });
      return false;
    }

    if (usernameInput && msg.username) {
      setNativeValue(usernameInput, msg.username);
    }
    if (passwordInput && msg.password) {
      setNativeValue(passwordInput, msg.password);
    }

    sendResponse({ ok: true });
    return false;
  });
})();