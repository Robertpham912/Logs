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
- **Keyboard shortcuts** — `Ctrl+T` new tab, `Ctrl+W` close tab, `Ctrl+L`
  focus omnibox, `Ctrl+R` reload, `Ctrl+J` toggle AI panel.

## Getting started

```bash
npm install
npm start
```

Then open **Settings (⚙)** and add your AI provider Base URL, API key, and
model (defaults target `https://api.openai.com/v1` with `gpt-4o-mini`).

## Development

```bash
npm run dev     # launch with DevTools open
npm run lint    # run ESLint
npm run dist    # build a distributable (electron-builder)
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
    styles.css   dark, animated UI
    renderer.js  tabs, navigation, AI panel, settings
```

Web content is rendered in sandboxed `<webview>` tags; the renderer runs with
`contextIsolation` on and `nodeIntegration` off. AI network calls happen in the
main process so the API key never touches page content.

## License

MIT
