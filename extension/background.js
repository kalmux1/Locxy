/**
 * Locxy MV3 Background Service Worker
 *
 * Security invariants:
 *   - Decrypted vault items are kept strictly in `chrome.storage.session`
 *     (in-memory session storage that automatically clears on browser exit)
 *     and never written to `chrome.storage.local`.
 *   - Autofill only injects into the active tab when explicitly triggered by
 *     the user clicking an item in the popup (never automatically on page load).
 */

const AUTO_LOCK_ALARM = 'locxy-session-autolock';
const AUTO_LOCK_MINUTES = 15;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_LOCK_ALARM) {
    chrome.storage.session.clear();
  }
});

function resetAutoLockAlarm() {
  chrome.alarms.clear(AUTO_LOCK_ALARM, () => {
    chrome.alarms.create(AUTO_LOCK_ALARM, { delayInMinutes: AUTO_LOCK_MINUTES });
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === 'LOCXY_TOUCH_SESSION') {
    resetAutoLockAlarm();
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'LOCXY_LOCK_SESSION') {
    chrome.alarms.clear(AUTO_LOCK_ALARM);
    chrome.storage.session.clear(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'LOCXY_AUTOFILL_ACTIVE_TAB') {
    resetAutoLockAlarm();
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const tab = tabs[0];
      if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
        sendResponse({ ok: false, error: 'Autofill is only available on http/https pages' });
        return;
      }

      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });

        chrome.tabs.sendMessage(
          tab.id,
          {
            type: 'LOCXY_FILL_CREDENTIALS',
            username: String(message.username ?? ''),
            password: String(message.password ?? '')
          },
          (res) => {
            if (chrome.runtime.lastError) {
              sendResponse({ ok: false, error: chrome.runtime.lastError.message });
            } else {
              sendResponse(res ?? { ok: true });
            }
          }
        );
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Could not inject autofill script'
        });
      }
    });
    return true;
  }

  return false;
});