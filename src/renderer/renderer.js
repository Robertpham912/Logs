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
  setHomepage: $('#setHomepage')
};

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
  const target = url || settings?.homepage || 'https://www.google.com';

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
    title.textContent = tab.title || 'Trang mới';
    title.title = tab.title || '';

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
    el.address.value = tab.url === 'about:blank' ? '' : tab.url;
  }
  const secure = /^https:\/\//i.test(tab.url);
  el.addrLock.classList.toggle('insecure', !secure && /^http:\/\//i.test(tab.url));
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

// ---------- Global shortcuts ----------
window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key === 't') { e.preventDefault(); createTab(); }
  else if (ctrl && e.key === 'w') { e.preventDefault(); if (activeId) closeTab(activeId); }
  else if (ctrl && e.key === 'l') { e.preventDefault(); el.address.focus(); }
  else if (ctrl && e.key === 'r') { e.preventDefault(); activeTab()?.webview.reload(); }
  else if (ctrl && e.key === 'j') { e.preventDefault(); toggleAi(); }
  else if (e.key === 'Escape' && !el.settingsModal.hidden) closeSettings();
});

// ---------- Bootstrap ----------
logs.onOpenTab((url) => createTab(url));

(async function init() {
  settings = await logs.settings.get();
  createTab();
})();
