const DEFAULT_WEB_URL = 'https://locxy.vercel.app';

const $ = (id) => document.getElementById(id);

let currentHost = '';
let allLogins = [];

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

async function copyWithAutoClear(text, label) {
  if (!text) return;
  await navigator.clipboard.writeText(text);
  showToast(`${label} copied — clears in 30 s`);
  setTimeout(() => {
    navigator.clipboard.writeText('').catch(() => {});
  }, 30_000);
}

function extractHost(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function matchesCurrentHost(item) {
  if (!currentHost) return false;
  return (item.uris || []).some((u) => {
    const h = extractHost(u);
    return h && (currentHost === h || currentHost.endsWith(`.${h}`));
  });
}

function renderList(query = '') {
  const list = $('items-list');
  const q = query.trim().toLowerCase();

  const filtered = allLogins.filter((it) => {
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      it.username.toLowerCase().includes(q) ||
      it.uris.some((u) => u.toLowerCase().includes(q))
    );
  });

  // Sort site matches first
  filtered.sort((a, b) => Number(matchesCurrentHost(b)) - Number(matchesCurrentHost(a)));

  $('match-banner').textContent = q
    ? `Search results (${filtered.length})`
    : currentHost
      ? `Logins for ${currentHost} & Vault (${filtered.length})`
      : `All Logins (${filtered.length})`;

  list.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'No matching logins found.';
    list.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const li = document.createElement('li');
    li.className = 'item-row';

    const meta = document.createElement('div');
    meta.className = 'item-meta';

    const title = document.createElement('div');
    title.className = 'item-name';
    title.textContent = item.name || '(No name)';

    const sub = document.createElement('div');
    sub.className = 'item-user';
    sub.textContent = item.username || item.uris[0] || '';

    meta.append(title, sub);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const fillBtn = document.createElement('button');
    fillBtn.type = 'button';
    fillBtn.className = 'mini-btn fill';
    fillBtn.textContent = 'Fill';
    fillBtn.onclick = () => {
      chrome.runtime.sendMessage(
        {
          type: 'LOCXY_AUTOFILL_ACTIVE_TAB',
          username: item.username,
          password: item.password
        },
        (res) => {
          if (res?.ok) {
            showToast('Credentials filled');
            setTimeout(() => window.close(), 500);
          } else {
            showToast(res?.error || 'Could not autofill');
          }
        }
      );
    };

    const userBtn = document.createElement('button');
    userBtn.type = 'button';
    userBtn.className = 'mini-btn';
    userBtn.textContent = 'User';
    userBtn.onclick = () => copyWithAutoClear(item.username, 'Username');

    const pwBtn = document.createElement('button');
    pwBtn.type = 'button';
    pwBtn.className = 'mini-btn';
    pwBtn.textContent = 'Pass';
    pwBtn.onclick = () => copyWithAutoClear(item.password, 'Password');

    actions.append(fillBtn, userBtn, pwBtn);
    li.append(meta, actions);
    list.appendChild(li);
  }
}

function generateSecurePassword() {
  const len = parseInt($('gen-len').value, 10) || 20;
  $('gen-len-val').textContent = String(len);

  let pool = '';
  if ($('gen-upper').checked) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if ($('gen-lower').checked) pool += 'abcdefghijkmnopqrstuvwxyz';
  if ($('gen-num').checked) pool += '23456789';
  if ($('gen-sym').checked) pool += '!@#$%^&*()-_=+[]{}';

  if (!pool) {
    $('gen-lower').checked = true;
    pool = 'abcdefghijkmnopqrstuvwxyz';
  }

  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += pool[buf[i] % pool.length];
  }
  $('gen-output').textContent = out;
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) currentHost = extractHost(tab.url);

  const { locxyWebUrl } = await chrome.storage.local.get('locxyWebUrl');
  $('web-url-input').value = locxyWebUrl || DEFAULT_WEB_URL;

  const { locxySessionLogins } = await chrome.storage.session.get('locxySessionLogins');
  if (Array.isArray(locxySessionLogins) && locxySessionLogins.length > 0) {
    allLogins = locxySessionLogins;
    $('locked-view').classList.add('hidden');
    $('unlocked-view').classList.remove('hidden');
    $('lock-btn').classList.remove('hidden');
    chrome.runtime.sendMessage({ type: 'LOCXY_TOUCH_SESSION' });
    renderList();
  }

  // Tab switching
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      $('tab-vault').classList.toggle('hidden', target !== 'vault');
      $('tab-generator').classList.toggle('hidden', target !== 'generator');
    });
  });

  $('open-web-btn').onclick = () => {
    const url = $('web-url-input').value.trim() || DEFAULT_WEB_URL;
    chrome.tabs.create({ url });
  };

  $('save-url-btn').onclick = async () => {
    const url = $('web-url-input').value.trim() || DEFAULT_WEB_URL;
    await chrome.storage.local.set({ locxyWebUrl: url });
    showToast('Web Vault URL saved');
  };

  $('snapshot-input').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.format === 'locxy-encrypted-backup') {
        showToast('Export a portable JSON from Locxy Settings to load into extension RAM');
        return;
      }
      if (!Array.isArray(parsed.items)) {
        showToast('Invalid Locxy JSON file');
        return;
      }
      allLogins = parsed.items
        .filter((it) => it.type === 1 && it.login)
        .map((it) => ({
          id: it.id || crypto.randomUUID(),
          name: it.name || 'Login',
          username: it.login.username || '',
          password: it.login.password || '',
          uris: (it.login.uris || []).map((u) => u.uri).filter(Boolean)
        }));

      await chrome.storage.session.set({ locxySessionLogins: allLogins });
      chrome.runtime.sendMessage({ type: 'LOCXY_TOUCH_SESSION' });

      $('locked-view').classList.add('hidden');
      $('unlocked-view').classList.remove('hidden');
      $('lock-btn').classList.remove('hidden');
      renderList();
      showToast(`Loaded ${allLogins.length} logins into session RAM`);
    } catch {
      showToast('Failed to parse JSON file');
    }
  };

  $('search-input').oninput = (e) => {
    chrome.runtime.sendMessage({ type: 'LOCXY_TOUCH_SESSION' });
    renderList(e.target.value);
  };

  $('lock-btn').onclick = () => {
    allLogins = [];
    chrome.storage.session.remove('locxySessionLogins');
    chrome.runtime.sendMessage({ type: 'LOCXY_LOCK_SESSION' });
    $('unlocked-view').classList.add('hidden');
    $('lock-btn').classList.add('hidden');
    $('locked-view').classList.remove('hidden');
    showToast('Extension session locked');
  };

  // Generator wiring
  $('gen-len').oninput = generateSecurePassword;
  $('gen-upper').onchange = generateSecurePassword;
  $('gen-lower').onchange = generateSecurePassword;
  $('gen-num').onchange = generateSecurePassword;
  $('gen-sym').onchange = generateSecurePassword;
  $('gen-refresh').onclick = generateSecurePassword;
  $('gen-copy').onclick = () =>
    copyWithAutoClear($('gen-output').textContent, 'Generated password');

  generateSecurePassword();
}

void init();