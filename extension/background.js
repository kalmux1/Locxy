const AUTO_LOCK_ALARM = 'locxy_ext_autolock';

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
});

function scheduleAutoLock(minutes = 15) {
  const safeMinutes = Math.max(1, Math.min(60, Number(minutes) || 15));
  chrome.alarms.clear(AUTO_LOCK_ALARM, () => {
    chrome.alarms.create(AUTO_LOCK_ALARM, { delayInMinutes: safeMinutes });
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_LOCK_ALARM) {
    chrome.storage.session.clear();
  }
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'resetAutoLock') {
    scheduleAutoLock(request.minutes ?? 15);
    sendResponse({ ok: true });
    return;
  }

  if (request.action === 'clearAutoLock') {
    chrome.alarms.clear(AUTO_LOCK_ALARM, () => sendResponse({ ok: true }));
    return true;
  }

  if (request.action === 'triggerAutofill') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (!tabId) {
        sendResponse({ success: false });
        return;
      }
      chrome.scripting.executeScript(
        { target: { tabId }, files: ['content.js'] },
        () => {
          if (chrome.runtime.lastError) {
            sendResponse({ success: false });
            return;
          }
          chrome.tabs.sendMessage(
            tabId,
            {
              action: 'autofill',
              username: request.username,
              password: request.password
            },
            (res) => sendResponse(res || { success: false })
          );
        }
      );
    });
    return true;
  }
});