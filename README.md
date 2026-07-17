# Logs

A sleek, AI-powered desktop web browser built with **Electron**.

Logs pairs a smooth, modern browsing UI with a built-in AI assistant that
understands the page you're currently viewing — summarize, extract key points,
translate, or just chat.

## Features

- **Tabbed browsing** — multiple tabs with live favicons, loading spinners, and
  a smooth animated tab strip.
- **Modern toolbar** — back / forward / reload, a pill-shaped omnibox that
  detects URLs vs. search queries, and a secure-connection indicator.
- **AI assistant side panel** — streaming responses, one-click quick actions
  (*Summarize page*, *Key points*, *Translate*), and free-form chat. The
  assistant automatically receives the current page's title, URL, and text as
  context.
- **Bring your own key** — works with any OpenAI-compatible API (OpenAI,
  OpenRouter, Groq, local Ollama, …). Your key is stored locally on your
  machine, never bundled.
- **New Tab start page** — a clean, branded page with a search box and quick
  shortcuts.
- **Bookmarks** — star the current page (☆) and manage saved sites from the
  bookmarks bar; persisted locally.
- **Find in page** — `Ctrl+F` opens an in-page search with next/previous and a
  match counter.
- **Light / dark theme** — toggle from the toolbar; your choice is remembered.
- **Downloads** — a download bar shows progress and lets you open finished
  files.
- **Keyboard shortcuts** — `Ctrl+T` new tab, `Ctrl+W` close tab, `Ctrl+L`
  focus omnibox, `Ctrl+R` reload, `Ctrl+J` toggle AI panel, `Ctrl+D` bookmark,
  `Ctrl+F` find in page.

## Download (Windows)

Grab the latest `.exe` from the [**Releases**](https://github.com/Robertpham912/Logs/releases)
page — no build tools required:

- **`Logs-<version>-x64.exe`** — NSIS installer (installs Logs, adds Start Menu
  and desktop shortcuts).
- **`Logs-<version>-portable.exe`** — portable single file; run it directly with
  no installation.

## Getting started (from source)

```bash
npm install
npm start
```

Then open **Settings (⚙)** and add your AI provider Base URL, API key, and
model (defaults target `https://api.openai.com/v1` with `gpt-4o-mini`).

## Development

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

## Architecture

```
src/
  main/
    main.js      Electron main process — window, IPC, webview popup routing
    preload.js   contextBridge API exposed to the renderer (window.logs)
    store.js     local JSON settings store (userData)
    ai.js        OpenAI-compatible streaming chat client
  renderer/
    index.html   browser chrome markup
    newtab.html  New Tab start page
    styles.css   light/dark animated UI
    renderer.js  tabs, navigation, AI panel, bookmarks, find, downloads, settings
assets/
  icon.png       app icon (Linux)
  icon.ico       app icon (Windows)
```

Web content is rendered in sandboxed `<webview>` tags; the renderer runs with
`contextIsolation` on and `nodeIntegration` off. AI network calls happen in the
main process so the API key never touches page content.

## License

MIT
