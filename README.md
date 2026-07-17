<div align="center">

<img src="assets/icon.png" alt="Logs" width="128" height="128" />

# Logs

### The AI-native web browser

*A sleek, premium desktop browser built with Electron — where an AI assistant, an autonomous agent, and smart safety tooling live right inside your tabs.*

[![Download](https://img.shields.io/badge/Download-Windows%20.exe-6d5efc?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Robertpham912/Logs/releases)
[![Release](https://img.shields.io/github/v/release/Robertpham912/Logs?style=for-the-badge&color=c04be6)](https://github.com/Robertpham912/Logs/releases)
[![License](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](#license)

![Electron](https://img.shields.io/badge/Electron-2C2E3B?style=flat-square&logo=electron&logoColor=9FEAF9)
![Made with JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Platform](https://img.shields.io/badge/Windows%20%C2%B7%20Linux-informational?style=flat-square)

</div>

---

## ✨ Why Logs?

Most browsers bolt AI on as an afterthought. **Logs** is built around it. Ask questions about the page you're reading, let an **AI agent drive the browser for you**, get **safety verdicts on every download**, and watch the interface **retint itself to match what you're doing** — all wrapped in a smooth, glassy, rounded UI.

> **Bring your own key.** Logs works with any OpenAI-compatible API — OpenAI, Groq, OpenRouter, Anthropic (compat), or a local Ollama. Your key is stored locally and never bundled or logged.

---

## 🤖 AI superpowers

| | Feature | What it does |
|---|---|---|
| 🧠 | **AI assistant panel** | Streaming chat that automatically sees the current page — *Summarize*, *Key points*, *Translate*, or free chat. |
| 📝 | **Auto page summary** | Turn it on and every page you open is summarized in 2–3 sentences, right in the panel. |
| 🎨 | **Adaptive UI** | Logs detects the kind of site (video · dev · shopping · social · reading) and retints the accent to match. |
| 🛰️ | **AI Agent (autonomous)** | Give it a goal — it plans and *performs* the steps for you (navigate, search, click, type, scroll, read) with a live step log and a **Stop** button. |
| 🛡️ | **AI download safety scan** | Every finished download gets a **Safe / Warning / Danger** verdict from heuristics + AI, with optional VirusTotal lookup. Verdicts are saved to your download history. |
| 🔎 | **AI Lens** | Right-click any image → *Ask AI about this image* (needs a vision-capable model). |

<div align="center">

`🎯 Goal → 💭 Plan → ▶ Act → ↳ Observe → ✅ Done`

*The agent loop, visualized in the step log.*

</div>

---

## 🌐 A great browser, first

- **Tabbed browsing** — live favicons, loading spinners, a smooth animated tab strip.
- **Smart omnibox** — pill-shaped address bar that tells URLs from search queries, with a secure-connection indicator.
- **Bookmarks** — star a page (☆), manage saved sites from the bookmarks bar & manager.
- **Downloads** — progress bar, history log, open file / open folder.
- **Install web apps** — turn any site into a standalone windowed app (PWA-style).
- **Logs Store** — a curated grid of popular web apps to install in one click.
- **Find in page** — `Ctrl+F` with next/previous and a match counter.
- **Developer Tools** — `F12` / `Ctrl+Shift+I` on the current page.
- **Light / dark theme** — remembered across launches.
- **Rich right-click menu** — open link/image in new tab, copy link, translate selection, ask AI, inspect element.

### ⌨️ Keyboard shortcuts

| Shortcut | Action | Shortcut | Action |
|---|---|---|---|
| `Ctrl+T` | New tab | `Ctrl+J` | Toggle AI panel |
| `Ctrl+W` | Close tab | `Ctrl+D` | Bookmark page |
| `Ctrl+L` | Focus omnibox | `Ctrl+F` | Find in page |
| `Ctrl+R` | Reload | `F12` | Developer Tools |

---

## 📥 Download (Windows)

Grab the latest `.exe` from the [**Releases**](https://github.com/Robertpham912/Logs/releases) page — no build tools required:

- **`Logs-<version>-x64.exe`** — NSIS installer (Start Menu + desktop shortcuts).
- **`Logs-<version>-portable.exe`** — single portable file, run it directly.

### ⚠️ "Windows protected your PC" (SmartScreen)

Because the `.exe` isn't code-signed yet, Windows SmartScreen may show a blue
warning the first time you run it. This is expected for new, unsigned apps — it's
about reputation, not a virus. To run Logs:

1. Click **More info**.
2. Click **Run anyway**.

The warning fades as more people download the release. (Want it gone immediately?
A code-signing certificate — ideally EV — removes it; the build can sign
automatically once a cert is configured.)

---

## 🚀 Getting started (from source)

```bash
npm install
npm start
```

Then open **Settings (⚙)** and add your AI provider **Base URL**, **API key**, and **model**.

<details>
<summary><b>Provider quick-config</b></summary>

| Provider | Base URL | Example model |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| OpenRouter | `https://openrouter.ai/api/v1` | `anthropic/claude-3.5-sonnet` |
| Anthropic (compat) | `https://api.anthropic.com/v1` | `claude-3-5-sonnet-20241022` |
| Ollama (local) | `http://localhost:11434/v1` | `llama3.1` |

> Tip: the AI Agent, auto-summary and safety scan use a fair amount of tokens. On free tiers with low per-minute limits, prefer a higher-throughput model, or use a paid tier for heavier agent runs.

</details>

## 🛠️ Development

```bash
npm run dev        # launch with DevTools open
npm run lint       # run ESLint
npm run dist:win   # build Windows installer + portable .exe (needs Windows/wine)
npm run dist:linux # build a Linux AppImage
npm run dist       # build for the current platform
```

### Releasing

Pushing a tag that starts with `v` triggers the GitHub Actions workflow
(`.github/workflows/release.yml`): it builds the Windows installer and portable
`.exe` on a Windows runner and publishes them to a GitHub Release automatically.

```bash
npm version patch      # bump version + create the git tag
git push --follow-tags
```

---

## 🏗️ Architecture

```
src/
  main/
    main.js      Electron main process — window, IPC, downloads, webview routing
    preload.js   contextBridge API exposed to the renderer (window.logs)
    store.js     local JSON settings store (userData)
    ai.js        OpenAI-compatible chat client (streaming + one-shot)
  renderer/
    index.html   browser chrome markup
    newtab.html  New Tab start page
    styles.css   light/dark animated glass UI
    renderer.js  tabs, navigation, AI panel, agent, safety scan, store, …
assets/
  icon.png / icon.ico   app icons
```

**Security model:** web content renders in sandboxed `<webview>` tags; the renderer
runs with `contextIsolation` **on** and `nodeIntegration` **off**. All AI network
calls happen in the main process so your API key never touches page content, and
model output is always treated as untrusted data. The AI agent is limited to a
fixed, auditable set of actions — never arbitrary code execution.

> **Note on the safety scan:** it's an *AI-assisted risk assessment* (file type,
> source, optional VirusTotal hash lookup), **not** a full antivirus engine that
> scans binary contents.

---

## 🤝 Contributing

Contributions are welcome and appreciated! See **[CONTRIBUTING.md](CONTRIBUTING.md)**
for how to get started, good first issues, and the PR workflow.

## 📄 License

[MIT](LICENSE) © [Robertpham912](https://github.com/Robertpham912)

<div align="center">

**Logs** — browse smarter. ✦

</div>
