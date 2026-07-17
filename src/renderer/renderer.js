/* global logs */
'use strict';

// ---------- State ----------
const tabs = new Map();       // id -> tab object
let activeId = null;
let tabSeq = 0;
let settings = null;
const chat = [];              // {role, content} conversation history
let aiBusy = false;
let currentAiId = null;

const NEW_TAB_URL = new URL('newtab.html', location.href).href;
const downloads = new Map();  // id -> DOM node

// ---------- Elements ----------
const $ = (sel) => document.querySelector(sel);
const el = {
  tabs: $('#tabs'),
  newTab: $('#newTab'),
  views: $('#views'),
  back: $('#back'),
  forward: $('#forward'),
  reload: $('#reload'),
  address: $('#address'),
  addrLock: $('#addrLock'),
  addrHint: $('#addrHint'),
  aiToggle: $('#aiToggle'),
  aiPanel: $('#aiPanel'),
  aiClose: $('#aiClose'),
  aiMessages: $('#aiMessages'),
  aiInput: $('#aiInput'),
  aiSend: $('#aiSend'),
  settingsBtn: $('#settingsBtn'),
  settingsModal: $('#settingsModal'),
  settingsClose: $('#settingsClose'),
  settingsSave: $('#settingsSave'),
  setBaseUrl: $('#setBaseUrl'),
  setApiKey: $('#setApiKey'),
  setModel: $('#setModel'),
  setHomepage: $('#setHomepage'),
  home: $('#home'),
  star: $('#star'),
  themeToggle: $('#themeToggle'),
  bookmarksBar: $('#bookmarksBar'),
  findbar: $('#findbar'),
  findInput: $('#findInput'),
  findCount: $('#findCount'),
  findPrev: $('#findPrev'),
  findNext: $('#findNext'),
  findClose: $('#findClose'),
  downloadsBtn: $('#downloadsBtn'),
  downloadsBar: $('#downloadsBar'),
  downloadsList: $('#downloadsList'),
  downloadsClose: $('#downloadsClose')
};

function isNewTab(url) {
  return !url || url === 'about:blank' || url.startsWith(NEW_TAB_URL);
}

function newTabUrl() {
  return `${NEW_TAB_URL}?theme=${settings?.theme || 'light'}`;
}

// ---------- Helpers ----------
function normalizeInput(raw) {
  const text = raw.trim();
  if (!text) return null;
  // Looks like a URL?
  const hasScheme = /^https?:\/\//i.test(text);
  const looksLikeDomain = /^[^\s]+\.[^\s]{2,}(\/.*)?$/.test(text) && !text.includes(' ');
  if (hasScheme) return text;
  if (text.startsWith('about:') || text.startsWith('file:')) return text;
  if (looksLikeDomain) return 'https://' + text;
  const engine = settings?.searchEngine || 'https://www.google.com/search?q=';
  return engine + encodeURIComponent(text);
}

function faviconFor(url) {
  try {
    const u = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=32`;
  } catch {
    return '';
  }
}

// ---------- Tabs ----------
function createTab(url) {
  const id = `t${++tabSeq}`;
  const target = url || newTabUrl();

  const webview = document.createElement('webview');
  webview.setAttribute('src', target);
  webview.setAttribute('allowpopups', 'true');
  webview.setAttribute('partition', 'persist:logs');
  el.views.appendChild(webview);

  const tab = {
    id, webview,
    title: 'Trang mới',
    url: target,
    favicon: '',
    loading: true,
    canGoBack: false,
    canGoForward: false
  };
  tabs.set(id, tab);

  wireWebview(tab);
  renderTabs();
  activateTab(id);
  return tab;
}

function wireWebview(tab) {
  const wv = tab.webview;

  wv.addEventListener('did-start-loading', () => {
    tab.loading = true;
    renderTabs();
    if (tab.id === activeId) updateToolbar();
  });
  wv.addEventListener('did-stop-loading', () => {
    tab.loading = false;
    tab.canGoBack = wv.canGoBack();
    tab.canGoForward = wv.canGoForward();
    renderTabs();
    if (tab.id === activeId) updateToolbar();
  });
  wv.addEventListener('page-title-updated', (e) => {
    tab.title = e.title || tab.url;
    renderTabs();
  });
  wv.addEventListener('page-favicon-updated', (e) => {
    tab.favicon = (e.favicons && e.favicons[0]) || tab.favicon;
    renderTabs();
  });
  const onNav = (e) => {
    if (typeof e.url === 'string') tab.url = e.url;
    tab.canGoBack = wv.canGoBack();
    tab.canGoForward = wv.canGoForward();
    if (!tab.favicon) tab.favicon = faviconFor(tab.url);
    if (tab.id === activeId) { syncAddress(); updateToolbar(); }
    renderTabs();
  };
  wv.addEventListener('did-navigate', onNav);
  wv.addEventListener('did-navigate-in-page', onNav);

  wv.addEventListener('found-in-page', (e) => {
    if (tab.id !== activeId || !e.result) return;
    const { activeMatchOrdinal, matches } = e.result;
    el.findCount.textContent = matches ? `${activeMatchOrdinal}/${matches}` : 'Không thấy';
  });
}

function activateTab(id) {
  activeId = id;
  for (const [tid, tab] of tabs) {
    tab.webview.classList.toggle('active', tid === id);
  }
  renderTabs();
  syncAddress();
  updateToolbar();
}

function closeTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  tab.webview.remove();
  tabs.delete(id);

  if (activeId === id) {
    const remaining = [...tabs.keys()];
    if (remaining.length) {
      activateTab(remaining[remaining.length - 1]);
    } else {
      createTab();
    }
  }
  renderTabs();
}

function renderTabs() {
  el.tabs.innerHTML = '';
  for (const [id, tab] of tabs) {
    const node = document.createElement('div');
    node.className = 'tab' + (id === activeId ? ' active' : '');
    node.onclick = (e) => {
      if (e.target.closest('.close')) return;
      activateTab(id);
    };

    const fav = document.createElement('div');
    fav.className = 'favicon' + (tab.loading ? ' spin' : '');
    if (!tab.loading && tab.favicon) fav.style.backgroundImage = `url("${tab.favicon}")`;

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = tabTitle(tab);
    title.title = tabTitle(tab);

    const close = document.createElement('div');
    close.className = 'close';
    close.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    close.onclick = () => closeTab(id);

    node.append(fav, title, close);
    el.tabs.appendChild(node);
  }
}

// ---------- Toolbar / address ----------
function activeTab() { return tabs.get(activeId); }

function syncAddress() {
  const tab = activeTab();
  if (!tab) return;
  if (document.activeElement !== el.address) {
    el.address.value = isNewTab(tab.url) ? '' : tab.url;
  }
  const secure = /^https:\/\//i.test(tab.url);
  el.addrLock.classList.toggle('insecure', !secure && /^http:\/\//i.test(tab.url));
  updateStar();
}

function tabTitle(tab) {
  if (isNewTab(tab.url)) return 'Tab mới';
  return tab.title || tab.url;
}

function updateToolbar() {
  const tab = activeTab();
  el.back.disabled = !tab || !tab.canGoBack;
  el.forward.disabled = !tab || !tab.canGoForward;
}

function navigate(raw) {
  const url = normalizeInput(raw);
  if (!url) return;
  const tab = activeTab();
  if (tab) tab.webview.loadURL(url);
}

el.newTab.onclick = () => createTab();
el.back.onclick = () => activeTab()?.webview.goBack();
el.forward.onclick = () => activeTab()?.webview.goForward();
el.reload.onclick = () => activeTab()?.webview.reload();
el.home.onclick = () => {
  const tab = activeTab();
  if (tab) tab.webview.loadURL(settings?.homepage || 'https://www.google.com');
};

el.address.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    navigate(el.address.value);
    el.address.blur();
  }
});
el.address.addEventListener('focus', () => el.address.select());

// ---------- AI panel ----------
function toggleAi(force) {
  const open = force !== undefined ? force : !el.aiPanel.classList.contains('open');
  el.aiPanel.classList.toggle('open', open);
  el.aiToggle.classList.toggle('on', open);
  if (open) setTimeout(() => el.aiInput.focus(), 120);
}
el.aiToggle.onclick = () => toggleAi();
el.aiClose.onclick = () => toggleAi(false);

function clearEmpty() {
  const empty = el.aiMessages.querySelector('.ai-empty');
  if (empty) empty.remove();
}

function addMessage(role, text) {
  clearEmpty();
  const msg = document.createElement('div');
  msg.className = `msg ${role}`;
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = role === 'user' ? 'Bạn' : '✦';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  msg.append(avatar, bubble);
  el.aiMessages.appendChild(msg);
  el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
  return bubble;
}

function addTyping() {
  clearEmpty();
  const msg = document.createElement('div');
  msg.className = 'msg assistant';
  msg.innerHTML = '<div class="avatar">✦</div><div class="bubble"><div class="typing"><span></span><span></span><span></span></div></div>';
  el.aiMessages.appendChild(msg);
  el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
  return msg.querySelector('.bubble');
}

async function getPageContext() {
  const tab = activeTab();
  if (!tab) return null;
  try {
    const data = await tab.webview.executeJavaScript(
      `(() => ({
        title: document.title,
        url: location.href,
        text: (document.body ? document.body.innerText : '').slice(0, 8000)
      }))()`,
      true
    );
    return data;
  } catch {
    return null;
  }
}

function setSendMode(stop) {
  el.aiSend.classList.toggle('stop', stop);
  el.aiSend.title = stop ? 'Dừng' : 'Gửi';
  el.aiSend.innerHTML = stop
    ? '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';
}

async function sendToAi(userText, { withContext = true } = {}) {
  if (aiBusy) return;
  const text = userText.trim();
  if (!text) return;

  addMessage('user', text);
  el.aiInput.value = '';
  autoGrow();

  aiBusy = true;
  setSendMode(true);
  const bubble = addTyping();

  // Build message payload
  const messages = [];
  let systemPrompt = 'Bạn là trợ lý AI tích hợp trong trình duyệt web tên "Logs". Trả lời ngắn gọn, hữu ích, bằng ngôn ngữ của người dùng (mặc định tiếng Việt).';

  if (withContext) {
    const ctx = await getPageContext();
    if (ctx && ctx.text) {
      systemPrompt += `\n\nNgười dùng đang xem trang:\nTiêu đề: ${ctx.title}\nURL: ${ctx.url}\nNội dung:\n"""${ctx.text}"""`;
    }
  }
  messages.push({ role: 'system', content: systemPrompt });
  chat.push({ role: 'user', content: text });
  // keep last ~10 turns for context
  messages.push(...chat.slice(-10));

  const id = `ai${Date.now()}`;
  currentAiId = id;
  let acc = '';
  let first = true;

  const off = logs.ai.onDelta(({ id: rid, chunk }) => {
    if (rid !== id) return;
    if (first) { bubble.textContent = ''; first = false; }
    acc += chunk;
    bubble.textContent = acc;
    el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
  });

  try {
    const res = await logs.ai.chat(id, messages);
    off();
    if (res.ok) {
      chat.push({ role: 'assistant', content: res.content });
      if (!res.content) bubble.textContent = '(Không có phản hồi)';
    } else if (res.aborted) {
      bubble.textContent = acc || '(Đã dừng)';
    } else {
      bubble.classList.add('error');
      bubble.textContent = res.error || 'Đã xảy ra lỗi.';
    }
  } catch (err) {
    off();
    bubble.classList.add('error');
    bubble.textContent = String(err);
  } finally {
    aiBusy = false;
    currentAiId = null;
    setSendMode(false);
    el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
  }
}

function autoGrow() {
  el.aiInput.style.height = 'auto';
  el.aiInput.style.height = Math.min(el.aiInput.scrollHeight, 140) + 'px';
}

el.aiInput.addEventListener('input', autoGrow);
el.aiInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendToAi(el.aiInput.value);
  }
});
el.aiSend.onclick = () => {
  if (aiBusy && currentAiId) {
    logs.ai.abort(currentAiId);
  } else {
    sendToAi(el.aiInput.value);
  }
};

const QUICK = {
  summary: 'Tóm tắt ngắn gọn nội dung trang này.',
  keypoints: 'Liệt kê các ý chính quan trọng nhất của trang này dưới dạng gạch đầu dòng.',
  translate: 'Dịch nội dung chính của trang này sang tiếng Việt.'
};
document.querySelectorAll('.chip').forEach((chip) => {
  chip.onclick = () => {
    toggleAi(true);
    sendToAi(QUICK[chip.dataset.quick], { withContext: true });
  };
});

// ---------- Settings ----------
function openSettings() {
  el.setBaseUrl.value = settings.ai.baseUrl || '';
  el.setApiKey.value = settings.ai.apiKey || '';
  el.setModel.value = settings.ai.model || '';
  el.setHomepage.value = settings.homepage || '';
  el.settingsModal.hidden = false;
}
function closeSettings() { el.settingsModal.hidden = true; }

el.settingsBtn.onclick = openSettings;
el.settingsClose.onclick = closeSettings;
el.settingsModal.addEventListener('click', (e) => {
  if (e.target === el.settingsModal) closeSettings();
});
el.settingsSave.onclick = async () => {
  settings = await logs.settings.update({
    homepage: el.setHomepage.value.trim() || settings.homepage,
    ai: {
      baseUrl: el.setBaseUrl.value.trim(),
      apiKey: el.setApiKey.value.trim(),
      model: el.setModel.value.trim() || 'gpt-4o-mini'
    }
  });
  closeSettings();
};

// ---------- Bookmarks ----------
function isBookmarked(url) {
  return (settings.bookmarks || []).some((b) => b.url === url);
}

function updateStar() {
  const tab = activeTab();
  const on = tab && !isNewTab(tab.url) && isBookmarked(tab.url);
  el.star.classList.toggle('active', !!on);
}

async function toggleBookmark() {
  const tab = activeTab();
  if (!tab || isNewTab(tab.url)) return;
  const list = [...(settings.bookmarks || [])];
  const idx = list.findIndex((b) => b.url === tab.url);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push({
      url: tab.url,
      title: tabTitle(tab),
      favicon: tab.favicon || faviconFor(tab.url)
    });
  }
  settings = await logs.settings.update({ bookmarks: list });
  renderBookmarks();
  updateStar();
}

function renderBookmarks() {
  el.bookmarksBar.innerHTML = '';
  for (const bm of settings.bookmarks || []) {
    const node = document.createElement('div');
    node.className = 'bookmark';
    node.title = bm.url;
    node.onclick = (e) => {
      if (e.target.closest('.bm-remove')) return;
      const tab = activeTab();
      if (tab) tab.webview.loadURL(bm.url);
    };

    if (bm.favicon) {
      const img = document.createElement('img');
      img.src = bm.favicon;
      img.onerror = () => img.remove();
      node.appendChild(img);
    }
    const label = document.createElement('span');
    label.textContent = bm.title || bm.url;
    node.appendChild(label);

    const remove = document.createElement('div');
    remove.className = 'bm-remove';
    remove.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    remove.onclick = async () => {
      settings = await logs.settings.update({
        bookmarks: (settings.bookmarks || []).filter((b) => b.url !== bm.url)
      });
      renderBookmarks();
      updateStar();
    };
    node.appendChild(remove);
    el.bookmarksBar.appendChild(node);
  }
}

el.star.onclick = toggleBookmark;

// ---------- Theme ----------
function applyTheme(theme) {
  const dark = theme === 'dark';
  document.body.classList.toggle('dark', dark);
  el.themeToggle.innerHTML = dark
    ? '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>'
    : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>';
}

el.themeToggle.onclick = async () => {
  const next = document.body.classList.contains('dark') ? 'light' : 'dark';
  applyTheme(next);
  settings = await logs.settings.update({ theme: next });
  // Refresh any open New Tab pages so they match the new theme.
  for (const tab of tabs.values()) {
    if (isNewTab(tab.url)) {
      tab.url = newTabUrl();
      tab.webview.loadURL(tab.url);
    }
  }
};

// ---------- Find in page ----------
let findActive = false;

function openFind() {
  el.findbar.hidden = false;
  findActive = true;
  el.findInput.focus();
  el.findInput.select();
}
function closeFind() {
  el.findbar.hidden = true;
  findActive = false;
  el.findCount.textContent = '';
  activeTab()?.webview.stopFindInPage('clearSelection');
}
function doFind(forward = true) {
  const q = el.findInput.value;
  const tab = activeTab();
  if (!tab) return;
  if (!q) { tab.webview.stopFindInPage('clearSelection'); el.findCount.textContent = ''; return; }
  tab.webview.findInPage(q, { forward, findNext: false });
}

el.findInput.addEventListener('input', () => doFind(true));
el.findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); doFind(!e.shiftKey); }
  else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
});
el.findNext.onclick = () => doFind(true);
el.findPrev.onclick = () => doFind(false);
el.findClose.onclick = closeFind;

// ---------- Downloads ----------
function humanSize(bytes) {
  if (!bytes || bytes < 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes, i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function showDownloadsBar() { el.downloadsBar.hidden = false; }

logs.downloads.onStarted(({ id, filename, total }) => {
  showDownloadsBar();
  const node = document.createElement('div');
  node.className = 'download-item';
  node.innerHTML =
    `<div class="dl-name"></div>
     <div class="dl-meta">Đang tải… ${total ? '· ' + humanSize(total) : ''}</div>
     <div class="dl-progress"><div></div></div>`;
  node.querySelector('.dl-name').textContent = filename;
  el.downloadsList.appendChild(node);
  downloads.set(id, node);
});

logs.downloads.onProgress(({ id, received, total }) => {
  const node = downloads.get(id);
  if (!node) return;
  const bar = node.querySelector('.dl-progress > div');
  if (total > 0) bar.style.width = `${Math.round((received / total) * 100)}%`;
  node.querySelector('.dl-meta').textContent =
    `${humanSize(received)}${total ? ' / ' + humanSize(total) : ''}`;
});

logs.downloads.onDone(({ id, state }) => {
  const node = downloads.get(id);
  if (!node) return;
  if (state === 'completed') {
    node.classList.add('done');
    node.querySelector('.dl-meta').textContent = 'Hoàn tất — bấm để mở';
    const name = node.querySelector('.dl-name');
    name.classList.add('done');
    name.onclick = () => logs.downloads.open(id);
  } else {
    node.classList.add('failed');
    node.querySelector('.dl-meta').textContent = 'Thất bại';
  }
});

el.downloadsBtn.onclick = () => { el.downloadsBar.hidden = !el.downloadsBar.hidden; };
el.downloadsClose.onclick = () => { el.downloadsBar.hidden = true; };

// ---------- Global shortcuts ----------
function runShortcut(name) {
  switch (name) {
    case 'new-tab': createTab(); break;
    case 'close-tab': if (activeId) closeTab(activeId); break;
    case 'focus-address': el.address.focus(); break;
    case 'reload': activeTab()?.webview.reload(); break;
    case 'toggle-ai': toggleAi(); break;
    case 'bookmark': toggleBookmark(); break;
    case 'find': openFind(); break;
    case 'escape':
      if (!el.settingsModal.hidden) closeSettings();
      else if (findActive) closeFind();
      break;
  }
}

const SHORTCUTS = {
  t: 'new-tab', w: 'close-tab', l: 'focus-address',
  r: 'reload', j: 'toggle-ai', d: 'bookmark', f: 'find'
};

// Fires when the app chrome (not a webview) has focus.
window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && SHORTCUTS[key]) { e.preventDefault(); runShortcut(SHORTCUTS[key]); }
  else if (e.key === 'Escape') runShortcut('escape');
});

// Fires (from main) when a webview has focus.
logs.onShortcut(runShortcut);

// ---------- Bootstrap ----------
logs.onOpenTab((url) => createTab(url));

(async function init() {
  settings = await logs.settings.get();
  applyTheme(settings.theme || 'light');
  renderBookmarks();
  createTab();
})();
