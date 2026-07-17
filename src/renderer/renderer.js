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
  setAutoSummary: $('#setAutoSummary'),
  setAdaptiveUi: $('#setAdaptiveUi'),
  setSafeScan: $('#setSafeScan'),
  setVtKey: $('#setVtKey'),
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
  downloadsClose: $('#downloadsClose'),
  translateBtn: $('#translateBtn'),
  storeBtn: $('#storeBtn'),
  installApp: $('#installApp'),
  bookmarksBtn: $('#bookmarksBtn'),
  devtoolsBtn: $('#devtoolsBtn'),
  downloadsModal: $('#downloadsModal'),
  downloadsModalClose: $('#downloadsModalClose'),
  downloadsClearBtn: $('#downloadsClearBtn'),
  downloadsHistory: $('#downloadsHistory'),
  bookmarksModal: $('#bookmarksModal'),
  bookmarksModalClose: $('#bookmarksModalClose'),
  bookmarksList: $('#bookmarksList'),
  storeModal: $('#storeModal'),
  storeModalClose: $('#storeModalClose'),
  storeGrid: $('#storeGrid'),
  installedApps: $('#installedApps'),
  agentBtn: $('#agentBtn'),
  agentModal: $('#agentModal'),
  agentModalClose: $('#agentModalClose'),
  agentGoal: $('#agentGoal'),
  agentRun: $('#agentRun'),
  agentStop: $('#agentStop'),
  agentLog: $('#agentLog')
};

function isNewTab(url) {
  return !url || url === 'about:blank' || url.startsWith(NEW_TAB_URL);
}

// Extract a JSON object from a model reply (tolerates ```json fences / prose).
function parseJson(text) {
  if (!text) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}

// Transient bottom toast.
function toast(msg, ms = 2600) {
  let host = document.getElementById('toastHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toastHost';
    document.body.appendChild(host);
  }
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  host.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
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
    onPageLoaded(tab);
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

const SYSTEM_BASE = 'Bạn là trợ lý AI tích hợp trong trình duyệt web tên "Logs". Trả lời ngắn gọn, hữu ích, bằng ngôn ngữ của người dùng (mặc định tiếng Việt).';

async function streamInto(bubble, messages) {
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
      if (!res.content) bubble.textContent = '(Không có phản hồi)';
      return res.content;
    }
    if (res.aborted) bubble.textContent = acc || '(Đã dừng)';
    else { bubble.classList.add('error'); bubble.textContent = res.error || 'Đã xảy ra lỗi.'; }
  } catch (err) {
    off();
    bubble.classList.add('error');
    bubble.textContent = String(err);
  }
  return null;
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

  let systemPrompt = SYSTEM_BASE;
  if (withContext) {
    const ctx = await getPageContext();
    if (ctx && ctx.text) {
      systemPrompt += `\n\nNgười dùng đang xem trang:\nTiêu đề: ${ctx.title}\nURL: ${ctx.url}\nNội dung:\n"""${ctx.text}"""`;
    }
  }
  chat.push({ role: 'user', content: text });
  const messages = [{ role: 'system', content: systemPrompt }, ...chat.slice(-10)];

  const content = await streamInto(bubble, messages);
  if (content) chat.push({ role: 'assistant', content });

  aiBusy = false;
  currentAiId = null;
  setSendMode(false);
  el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
}

// AI Lens: ask the model about an image (needs a vision-capable model).
async function askAboutImage(src) {
  if (aiBusy || !src) return;
  toggleAi(true);
  addMessage('user', '✦ Hỏi AI về ảnh này');
  const img = document.createElement('img');
  img.src = src;
  img.style.cssText = 'max-width:100%;border-radius:12px;margin-top:8px';
  el.aiMessages.lastChild.querySelector('.bubble').appendChild(img);

  aiBusy = true;
  setSendMode(true);
  const bubble = addTyping();
  const messages = [
    { role: 'system', content: SYSTEM_BASE },
    { role: 'user', content: [
      { type: 'text', text: 'Ảnh này là gì? Mô tả và cho tớ thông tin liên quan nếu nhận ra.' },
      { type: 'image_url', image_url: { url: src } }
    ] }
  ];
  await streamInto(bubble, messages);
  aiBusy = false;
  currentAiId = null;
  setSendMode(false);
}

// ---------- Auto summary + adaptive UI (run on page load) ----------
function friendlyAiError(msg) {
  const s = String(msg || '');
  if (/429|rate limit/i.test(s)) return 'Đã đạt giới hạn tốc độ của model AI — thử lại sau vài giây.';
  return s || 'Lỗi AI';
}

function onPageLoaded(tab) {
  if (tab.id !== activeId || isNewTab(tab.url)) return;
  if (tab._processedUrl === tab.url) return;
  tab._processedUrl = tab.url;
  // Don't run auto features while the agent is driving — it saturates the AI
  // rate limit and interferes with the agent's own context.
  if (agentRunning) return;
  if (settings.adaptiveUi) applyAdaptiveUi(tab);
  if (settings.autoSummary) autoSummarize();
}

async function autoSummarize() {
  const ctx = await getPageContext();
  if (!ctx || !ctx.text || ctx.text.length < 200) return;
  toggleAi(true);
  const bubble = addMessage('assistant', '');
  bubble.innerHTML = '<span class="auto-tag">Tóm tắt tự động</span>';
  const body = document.createElement('div');
  body.textContent = '…';
  bubble.appendChild(body);
  try {
    const res = await logs.ai.complete([
      { role: 'system', content: 'Tóm tắt trang web trong 2-3 câu tiếng Việt, nêu trang nói về gì và điểm chính.' },
      { role: 'user', content: `Tiêu đề: ${ctx.title}\nURL: ${ctx.url}\nNội dung:\n"""${ctx.text.slice(0, 3500)}"""` }
    ]);
    body.textContent = res.ok ? (res.content || '(Không có tóm tắt)') : friendlyAiError(res.error);
  } catch (err) {
    body.textContent = friendlyAiError(err);
  }
  el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
}

const UI_PROFILES = {
  video: { label: 'Xem video', accent: '#f43f5e', accent2: '#f59e0b' },
  dev: { label: 'Lập trình', accent: '#10b981', accent2: '#06b6d4' },
  shopping: { label: 'Mua sắm', accent: '#f97316', accent2: '#f59e0b' },
  social: { label: 'Mạng xã hội', accent: '#3b82f6', accent2: '#8b5cf6' },
  reading: { label: 'Đọc bài', accent: '#a16207', accent2: '#ca8a04' },
  default: { label: '', accent: '', accent2: '' }
};

const HOST_CATEGORY = [
  [/youtube|netflix|vimeo|twitch|tiktok|dailymotion/, 'video'],
  [/github|gitlab|bitbucket|stackoverflow|npmjs|developer\.|dev\.to|mdn|readthedocs/, 'dev'],
  [/amazon|shopee|lazada|tiki|ebay|aliexpress|sendo|etsy/, 'shopping'],
  [/twitter|x\.com|facebook|instagram|reddit|linkedin|threads|pinterest/, 'social'],
  [/wikipedia|medium|substack|nytimes|bbc|vnexpress|tuoitre|news|blog/, 'reading']
];

function categoryFromHost(url) {
  let host = '';
  try { host = new URL(url).hostname; } catch { return null; }
  for (const [re, cat] of HOST_CATEGORY) if (re.test(host)) return cat;
  return null;
}

let currentUiProfile = 'default';
function setUiProfile(cat) {
  const profile = UI_PROFILES[cat] || UI_PROFILES.default;
  if (currentUiProfile === cat) return;
  currentUiProfile = cat;
  let style = document.getElementById('adaptiveVars');
  if (!style) {
    style = document.createElement('style');
    style.id = 'adaptiveVars';
    document.head.appendChild(style);
  }
  if (profile.accent) {
    style.textContent =
      `:root, body { --accent: ${profile.accent}; --accent-2: ${profile.accent2};` +
      ` --accent-grad: linear-gradient(120deg, ${profile.accent}, ${profile.accent2}); }`;
    toast(`Giao diện: ${profile.label}`);
  } else {
    style.textContent = '';
  }
}

async function applyAdaptiveUi(tab) {
  let cat = categoryFromHost(tab.url);
  if (!cat && settings.ai && settings.ai.apiKey) {
    try {
      const ctx = await getPageContext();
      const res = await logs.ai.complete([
        { role: 'system', content: 'Phân loại trang web vào ĐÚNG MỘT nhóm. CHỈ trả JSON: {"category":"video|dev|shopping|social|reading|default"}.' },
        { role: 'user', content: `URL: ${tab.url}\nTiêu đề: ${ctx?.title || ''}\nTrích: ${(ctx?.text || '').slice(0, 800)}` }
      ]);
      const parsed = res.ok ? parseJson(res.content) : null;
      if (parsed && UI_PROFILES[parsed.category]) cat = parsed.category;
    } catch { /* ignore */ }
  }
  setUiProfile(cat || 'default');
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
  el.setAutoSummary.checked = !!settings.autoSummary;
  el.setAdaptiveUi.checked = !!settings.adaptiveUi;
  el.setSafeScan.checked = settings.safeScan !== false;
  el.setVtKey.value = settings.virusTotalKey || '';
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
    autoSummary: el.setAutoSummary.checked,
    adaptiveUi: el.setAdaptiveUi.checked,
    safeScan: el.setSafeScan.checked,
    virusTotalKey: el.setVtKey.value.trim(),
    ai: {
      baseUrl: el.setBaseUrl.value.trim(),
      apiKey: el.setApiKey.value.trim(),
      model: el.setModel.value.trim() || 'gpt-4o-mini'
    }
  });
  if (!settings.adaptiveUi) setUiProfile('default');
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

logs.downloads.onDone((info) => {
  const { id, state } = info;
  const node = downloads.get(id);
  if (!node) return;
  if (state === 'completed') {
    node.classList.add('done');
    node.querySelector('.dl-meta').textContent = 'Hoàn tất — bấm để mở';
    const name = node.querySelector('.dl-name');
    name.classList.add('done');
    name.onclick = () => logs.downloads.open(id);
    if (settings.safeScan) scanDownload(info, node);
  } else {
    node.classList.add('failed');
    node.querySelector('.dl-meta').textContent = 'Thất bại';
  }
});

// ---------- AI download safety scan ----------
const RISKY_EXT = new Set([
  'exe', 'scr', 'bat', 'cmd', 'com', 'msi', 'msix', 'pif', 'vbs', 'vbe',
  'js', 'jse', 'wsf', 'wsh', 'ps1', 'jar', 'apk', 'dll', 'reg', 'hta'
]);
const ARCHIVE_EXT = new Set(['zip', 'rar', '7z', 'gz', 'tar', 'iso', 'img']);

function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

function localRisk(filename, url) {
  const ext = extOf(filename);
  const httpUrl = /^https:/i.test(url || '');
  if (RISKY_EXT.has(ext)) {
    return { verdict: 'danger', reason: `File thực thi .${ext} — chỉ mở nếu cậu hoàn toàn tin nguồn.` };
  }
  if (ARCHIVE_EXT.has(ext)) {
    return { verdict: 'warn', reason: `File nén .${ext} — quét lại sau khi giải nén.` };
  }
  if (!httpUrl && url) {
    return { verdict: 'warn', reason: 'Tải qua kết nối không phải HTTPS.' };
  }
  return { verdict: 'safe', reason: `Định dạng .${ext || '?'} thường an toàn.` };
}

function verdictBadge(verdict) {
  const map = {
    safe: ['safe', '✓ An toàn'],
    warn: ['warn', '⚠ Cảnh báo'],
    danger: ['danger', '⛔ Nguy hiểm'],
    scanning: ['scanning', '⟳ Đang quét…']
  };
  const [cls, label] = map[verdict] || map.warn;
  const b = document.createElement('span');
  b.className = `dl-verdict ${cls}`;
  b.textContent = label;
  return b;
}

function setNodeVerdict(node, verdict, reason) {
  if (!node) return;
  const old = node.querySelector('.dl-verdict');
  if (old) old.remove();
  const badge = verdictBadge(verdict);
  if (reason) badge.title = reason;
  node.appendChild(badge);
}

async function scanDownload(info, node) {
  const { filename, url, path, size } = info;
  setNodeVerdict(node, 'scanning');
  let result = localRisk(filename, url);

  // Refine with AI if a key is configured.
  try {
    const res = await logs.ai.complete([
      { role: 'system', content: 'Bạn là công cụ đánh giá an toàn file tải về. CHỈ trả về JSON: {"verdict":"safe|warn|danger","reason":"lý do ngắn bằng tiếng Việt"}. Dựa trên tên file, đuôi, nguồn tải, kích thước để ước lượng rủi ro mã độc/lừa đảo.' },
      { role: 'user', content: `Tên file: ${filename}\nNguồn: ${url}\nKích thước: ${size} bytes\nĐánh giá local sơ bộ: ${result.verdict} (${result.reason})` }
    ]);
    if (res.ok && res.content) {
      const parsed = parseJson(res.content);
      if (parsed && ['safe', 'warn', 'danger'].includes(parsed.verdict)) {
        result = { verdict: parsed.verdict, reason: parsed.reason || result.reason };
      }
    }
  } catch { /* keep local verdict */ }

  // Optional VirusTotal lookup (only if a VT key is set).
  try {
    const vt = await logs.downloads.vtScan(path);
    if (vt && vt.stats) {
      const mal = (vt.stats.malicious || 0) + (vt.stats.suspicious || 0);
      if (mal > 0) result = { verdict: 'danger', reason: `VirusTotal: ${mal} máy quét báo độc hại.` };
      else result = { verdict: 'safe', reason: 'VirusTotal: không máy quét nào báo độc hại.' };
    }
  } catch { /* VT optional */ }

  setNodeVerdict(node, result.verdict, result.reason);
  logs.downloads.setVerdict({ path, verdict: result.verdict, reason: result.reason });
}

el.downloadsClose.onclick = () => { el.downloadsBar.hidden = true; };

// ---------- Modals: helpers ----------
function bindBackdrop(modal) {
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
}
[el.downloadsModal, el.bookmarksModal, el.storeModal].forEach(bindBackdrop);
el.downloadsModalClose.onclick = () => { el.downloadsModal.hidden = true; };
el.bookmarksModalClose.onclick = () => { el.bookmarksModal.hidden = true; };
el.storeModalClose.onclick = () => { el.storeModal.hidden = true; };

function timeAgo(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ---------- Download history ----------
async function openDownloadsModal() {
  const history = await logs.downloads.history();
  el.downloadsHistory.innerHTML = '';
  if (!history.length) {
    el.downloadsHistory.innerHTML = '<div class="list-empty">Chưa có lượt tải nào.</div>';
  } else {
    for (const d of history) {
      const item = document.createElement('div');
      item.className = 'list-item';
      const ic = document.createElement('div');
      ic.className = 'li-ic';
      ic.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>';
      const main = document.createElement('div');
      main.className = 'li-main';
      main.innerHTML = `<div class="li-title"></div><div class="li-sub"></div>`;
      main.querySelector('.li-title').textContent = d.filename;
      main.querySelector('.li-sub').textContent = `${humanSize(d.size)} · ${timeAgo(d.time)}`;
      if (d.verdict) {
        const badge = verdictBadge(d.verdict);
        if (d.verdictReason) badge.title = d.verdictReason;
        main.querySelector('.li-sub').after(badge);
      }
      const actions = document.createElement('div');
      actions.className = 'li-actions';
      const openBtn = document.createElement('button');
      openBtn.className = 'icon-btn small';
      openBtn.title = 'Mở file';
      openBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>';
      openBtn.onclick = () => logs.downloads.openPath(d.path);
      const showBtn = document.createElement('button');
      showBtn.className = 'icon-btn small';
      showBtn.title = 'Mở thư mục chứa';
      showBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h4l2 3h8a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>';
      showBtn.onclick = () => logs.downloads.showPath(d.path);
      actions.append(openBtn, showBtn);
      item.append(ic, main, actions);
      el.downloadsHistory.appendChild(item);
    }
  }
  el.downloadsModal.hidden = false;
}
el.downloadsBtn.onclick = openDownloadsModal;
el.downloadsClearBtn.onclick = async () => { await logs.downloads.clear(); openDownloadsModal(); };

// ---------- Bookmarks manager ----------
function openBookmarksModal() {
  const list = settings.bookmarks || [];
  el.bookmarksList.innerHTML = '';
  if (!list.length) {
    el.bookmarksList.innerHTML = '<div class="list-empty">Chưa có bookmark nào. Bấm ⭐ để lưu trang.</div>';
  } else {
    for (const bm of list) {
      const item = document.createElement('div');
      item.className = 'list-item';
      if (bm.favicon) {
        const img = document.createElement('img');
        img.src = bm.favicon;
        img.onerror = () => { img.replaceWith(Object.assign(document.createElement('div'), { className: 'li-ic' })); };
        item.appendChild(img);
      } else {
        const ic = document.createElement('div');
        ic.className = 'li-ic';
        item.appendChild(ic);
      }
      const main = document.createElement('div');
      main.className = 'li-main';
      main.style.cursor = 'pointer';
      main.innerHTML = `<div class="li-title"></div><div class="li-sub"></div>`;
      main.querySelector('.li-title').textContent = bm.title || bm.url;
      main.querySelector('.li-sub').textContent = bm.url;
      main.onclick = () => { activeTab()?.webview.loadURL(bm.url); el.bookmarksModal.hidden = true; };
      const del = document.createElement('button');
      del.className = 'icon-btn small';
      del.title = 'Xóa';
      del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
      del.onclick = async () => {
        settings = await logs.settings.update({ bookmarks: (settings.bookmarks || []).filter((b) => b.url !== bm.url) });
        renderBookmarks();
        updateStar();
        openBookmarksModal();
      };
      item.append(main, del);
      el.bookmarksList.appendChild(item);
    }
  }
  el.bookmarksModal.hidden = false;
}
el.bookmarksBtn.onclick = openBookmarksModal;

// ---------- Logs Store (curated web apps) ----------
const STORE_APPS = [
  { name: 'YouTube', url: 'https://www.youtube.com', letter: '▶', color: '#ff0000' },
  { name: 'Gmail', url: 'https://mail.google.com', letter: 'M', color: '#ea4335' },
  { name: 'Maps', url: 'https://maps.google.com', letter: '◎', color: '#34a853' },
  { name: 'GitHub', url: 'https://github.com', letter: 'GH', color: '#24292e' },
  { name: 'X', url: 'https://x.com', letter: 'X', color: '#000000' },
  { name: 'Notion', url: 'https://www.notion.so', letter: 'N', color: '#111111' },
  { name: 'Figma', url: 'https://www.figma.com', letter: 'F', color: '#a259ff' },
  { name: 'Spotify', url: 'https://open.spotify.com', letter: '♫', color: '#1db954' },
  { name: 'WhatsApp', url: 'https://web.whatsapp.com', letter: 'W', color: '#25d366' },
  { name: 'ChatGPT', url: 'https://chat.openai.com', letter: 'AI', color: '#10a37f' },
  { name: 'Messenger', url: 'https://www.messenger.com', letter: '💬', color: '#0084ff' },
  { name: 'Drive', url: 'https://drive.google.com', letter: '△', color: '#1fa463' }
];

function renderInstalledApps() {
  const apps = settings.installedApps || [];
  el.installedApps.innerHTML = '';
  if (!apps.length) return;
  const h = document.createElement('h3');
  h.textContent = 'Đã cài';
  el.installedApps.appendChild(h);
  const wrap = document.createElement('div');
  wrap.className = 'list';
  for (const a of apps) {
    const item = document.createElement('div');
    item.className = 'list-item';
    let icon;
    if (a.favicon) {
      icon = document.createElement('img');
      icon.src = a.favicon;
    } else {
      icon = document.createElement('div');
      icon.className = 'li-ic';
    }
    const main = document.createElement('div');
    main.className = 'li-main';
    main.innerHTML = `<div class="li-title"></div><div class="li-sub"></div>`;
    main.querySelector('.li-title').textContent = a.title;
    main.querySelector('.li-sub').textContent = a.url;
    const openBtn = document.createElement('button');
    openBtn.className = 'btn-ghost';
    openBtn.textContent = 'Mở';
    openBtn.onclick = () => logs.apps.open({ url: a.url, title: a.title });
    const del = document.createElement('button');
    del.className = 'icon-btn small';
    del.title = 'Gỡ';
    del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
    del.onclick = async () => {
      const updated = await logs.apps.uninstall(a.url);
      settings = await logs.settings.update({ installedApps: updated });
      openStore();
    };
    const actions = document.createElement('div');
    actions.className = 'li-actions';
    actions.append(openBtn, del);
    item.append(icon, main, actions);
    wrap.appendChild(item);
  }
  el.installedApps.appendChild(wrap);
}

function openStore() {
  renderInstalledApps();
  el.storeGrid.innerHTML = '';
  const installed = new Set((settings.installedApps || []).map((a) => a.url));
  for (const app of STORE_APPS) {
    const card = document.createElement('div');
    card.className = 'store-card';
    const icon = document.createElement('div');
    icon.className = 'sc-icon';
    icon.style.background = app.color;
    icon.textContent = app.letter;
    const name = document.createElement('div');
    name.className = 'sc-name';
    name.textContent = app.name;
    const btn = document.createElement('button');
    const isIn = installed.has(app.url);
    btn.textContent = isIn ? 'Mở' : 'Cài';
    btn.onclick = async () => {
      if (isIn) { logs.apps.open({ url: app.url, title: app.name }); return; }
      const updated = await logs.apps.install({ url: app.url, title: app.name, favicon: faviconFor(app.url) });
      settings = await logs.settings.update({ installedApps: updated });
      openStore();
    };
    card.append(icon, name, btn);
    el.storeGrid.appendChild(card);
  }
  el.storeModal.hidden = false;
}
el.storeBtn.onclick = openStore;

// ---------- Install current site as an app ----------
el.installApp.onclick = async () => {
  const tab = activeTab();
  if (!tab || isNewTab(tab.url)) return;
  const updated = await logs.apps.install({
    url: tab.url,
    title: tabTitle(tab),
    favicon: tab.favicon || faviconFor(tab.url)
  });
  settings = await logs.settings.update({ installedApps: updated });
};

// ---------- Translate whole page ----------
el.translateBtn.onclick = () => {
  const tab = activeTab();
  if (!tab || isNewTab(tab.url)) return;
  toggleAi(true);
  sendToAi('Dịch nội dung chính của trang này sang tiếng Việt, giữ bố cục dễ đọc.', { withContext: true });
};

// ---------- Developer Tools ----------
function toggleDevtools() {
  const wv = activeTab()?.webview;
  if (!wv) return;
  if (wv.isDevToolsOpened()) wv.closeDevTools();
  else wv.openDevTools();
}
el.devtoolsBtn.onclick = toggleDevtools;

// ---------- Context-menu AI actions (from main) ----------
logs.onAiLens((src) => askAboutImage(src));
logs.onTranslateSelection((text) => {
  toggleAi(true);
  sendToAi(`Dịch đoạn sau sang tiếng Việt:\n\n"""${text}"""`, { withContext: false });
});
logs.onAskSelection((text) => {
  toggleAi(true);
  sendToAi(`Giải thích / trả lời về đoạn sau:\n\n"""${text}"""`, { withContext: false });
});

// ---------- AI Agent engine (AI tự thao tác) ----------
let agentRunning = false;
let agentStopFlag = false;

function agentLogAdd(kind, text) {
  const row = document.createElement('div');
  row.className = `agent-row ${kind}`;
  row.textContent = text;
  el.agentLog.appendChild(row);
  el.agentLog.scrollTop = el.agentLog.scrollHeight;
}

function waitForLoad(wv, timeout = 15000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      wv.removeEventListener('did-stop-loading', finish);
      resolve();
    };
    wv.addEventListener('did-stop-loading', finish);
    setTimeout(finish, timeout);
  });
}

async function agentReadPage() {
  const ctx = await getPageContext();
  return ctx ? `Tiêu đề: ${ctx.title} | URL: ${ctx.url} | Nội dung: ${ctx.text.slice(0, 1200)}` : '(không đọc được trang)';
}

async function agentClick(text) {
  const wv = activeTab()?.webview;
  if (!wv) return 'no-webview';
  const script = `(() => {
    const t = ${JSON.stringify(String(text).toLowerCase())};
    const els = [...document.querySelectorAll('a,button,[role="button"],input[type=submit],input[type=button]')];
    const hit = els.find((e) => ((e.innerText || e.value || '').trim().toLowerCase().includes(t)) && e.offsetParent !== null);
    if (hit) { hit.click(); return 'đã bấm: ' + (hit.innerText || hit.value || '').trim().slice(0, 60); }
    return 'không tìm thấy phần tử phù hợp';
  })()`;
  try {
    const r = await wv.executeJavaScript(script, true);
    await waitForLoad(wv, 8000);
    return r;
  } catch { return 'lỗi khi bấm'; }
}

async function agentType(text, selector) {
  const wv = activeTab()?.webview;
  if (!wv) return 'no-webview';
  const script = `(() => {
    const sel = ${JSON.stringify(selector || '')};
    let input = sel ? document.querySelector(sel) : null;
    if (!input && document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) input = document.activeElement;
    if (!input) input = [...document.querySelectorAll('input[type=text],input[type=search],input:not([type]),textarea')].find((e) => e.offsetParent !== null);
    if (!input) return 'không thấy ô nhập';
    input.focus();
    input.value = ${JSON.stringify(String(text))};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    if (input.form) { try { input.form.requestSubmit ? input.form.requestSubmit() : input.form.submit(); } catch (e) { /* ignore */ } }
    return 'đã nhập và gửi';
  })()`;
  try {
    const r = await wv.executeJavaScript(script, true);
    await waitForLoad(wv, 8000);
    return r;
  } catch { return 'lỗi khi nhập'; }
}

async function agentScroll(dir) {
  const wv = activeTab()?.webview;
  if (!wv) return 'no-webview';
  const map = {
    down: 'window.scrollBy(0, window.innerHeight*0.9)',
    up: 'window.scrollBy(0, -window.innerHeight*0.9)',
    top: 'window.scrollTo(0, 0)',
    bottom: 'window.scrollTo(0, document.body.scrollHeight)'
  };
  try { await wv.executeJavaScript(map[dir] || map.down, true); return 'đã cuộn ' + dir; } catch { return 'lỗi cuộn'; }
}

async function agentExecute(action, args) {
  const wv = activeTab()?.webview;
  switch (action) {
    case 'navigate': {
      const url = normalizeInput(args.url || '');
      if (wv) { wv.loadURL(url); await waitForLoad(wv); }
      return `đã mở ${url}`;
    }
    case 'search': {
      const url = (settings.searchEngine || 'https://www.google.com/search?q=') + encodeURIComponent(args.query || '');
      if (wv) { wv.loadURL(url); await waitForLoad(wv); }
      return `đã tìm "${args.query}"`;
    }
    case 'click': return agentClick(args.text || '');
    case 'type': return agentType(args.text || '', args.selector);
    case 'scroll': return agentScroll(args.direction || 'down');
    case 'read': return agentReadPage();
    default: return 'hành động không hỗ trợ';
  }
}

const AGENT_SYSTEM = `Bạn là AI Agent điều khiển trình duyệt Logs để hoàn thành mục tiêu của người dùng.
Ở MỖI lượt chỉ trả về MỘT hành động dưới dạng JSON thuần (không markdown):
{"thought":"suy nghĩ ngắn","action":"navigate|search|click|type|scroll|read|done","args":{...}}
- navigate: {"url":"..."}
- search: {"query":"..."}
- click: {"text":"chữ trên nút/liên kết"}
- type: {"text":"nội dung","selector":"(tùy chọn) CSS"}
- scroll: {"direction":"down|up|top|bottom"}
- read: {}
- done: {"message":"kết quả cho người dùng"}
Sau mỗi hành động bạn nhận được quan sát. Đạt mục tiêu thì dùng "done". Tối đa 8 bước.`;

async function runAgent(goal) {
  if (agentRunning) return;
  agentRunning = true;
  agentStopFlag = false;
  el.agentRun.hidden = true;
  el.agentStop.hidden = false;
  el.agentLog.innerHTML = '';
  agentLogAdd('goal', `🎯 ${goal}`);

  const messages = [
    { role: 'system', content: AGENT_SYSTEM },
    { role: 'user', content: `Mục tiêu: ${goal}\nTrang hiện tại: ${activeTab()?.url || 'tab mới'}` }
  ];

  for (let step = 0; step < 8 && !agentStopFlag; step++) {
    let res;
    try { res = await logs.ai.complete(messages); } catch (err) { agentLogAdd('err', String(err)); break; }
    // Auto-retry once on rate limit (429), waiting the suggested delay.
    if (!res.ok && /429|rate limit/i.test(res.error || '')) {
      const m = /try again in ([\d.]+)s/i.exec(res.error || '');
      const wait = Math.min(15, Math.ceil(m ? parseFloat(m[1]) + 1 : 8));
      agentLogAdd('obs', `⏳ Giới hạn tốc độ, chờ ${wait}s rồi thử lại…`);
      if (agentStopFlag) break;
      await new Promise((r) => setTimeout(r, wait * 1000));
      try { res = await logs.ai.complete(messages); } catch (err) { agentLogAdd('err', String(err)); break; }
    }
    if (!res.ok) { agentLogAdd('err', friendlyAiError(res.error)); break; }
    const plan = parseJson(res.content);
    if (!plan || !plan.action) { agentLogAdd('err', 'AI trả về không hợp lệ.'); break; }
    if (plan.thought) agentLogAdd('think', `💭 ${plan.thought}`);
    if (plan.action === 'done') { agentLogAdd('done', `✅ ${plan.args?.message || 'Hoàn thành.'}`); break; }
    agentLogAdd('act', `▶ ${plan.action} ${JSON.stringify(plan.args || {})}`);
    if (agentStopFlag) break;
    const obs = await agentExecute(plan.action, plan.args || {});
    agentLogAdd('obs', `↳ ${String(obs).slice(0, 400)}`);
    messages.push({ role: 'assistant', content: JSON.stringify(plan) });
    messages.push({ role: 'user', content: `Quan sát: ${String(obs).slice(0, 1000)}` });
    if (step === 7) agentLogAdd('done', '⏹ Đã đạt giới hạn 8 bước.');
  }
  if (agentStopFlag) agentLogAdd('done', '⏹ Đã dừng.');
  agentRunning = false;
  el.agentRun.hidden = false;
  el.agentStop.hidden = true;
}

el.agentBtn.onclick = () => { el.agentModal.hidden = false; setTimeout(() => el.agentGoal.focus(), 100); };
el.agentModalClose.onclick = () => { el.agentModal.hidden = true; };
el.agentModal.addEventListener('click', (e) => { if (e.target === el.agentModal) el.agentModal.hidden = true; });
el.agentRun.onclick = () => { const g = el.agentGoal.value.trim(); if (g) runAgent(g); };
el.agentGoal.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.agentRun.click(); });
el.agentStop.onclick = () => { agentStopFlag = true; };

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
    case 'devtools': toggleDevtools(); break;
    case 'escape':
      for (const m of [el.settingsModal, el.downloadsModal, el.bookmarksModal, el.storeModal, el.agentModal]) {
        if (!m.hidden) { m.hidden = true; return; }
      }
      if (findActive) closeFind();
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
  if (key === 'f12' || (ctrl && e.shiftKey && key === 'i')) { e.preventDefault(); runShortcut('devtools'); }
  else if (ctrl && SHORTCUTS[key]) { e.preventDefault(); runShortcut(SHORTCUTS[key]); }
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
