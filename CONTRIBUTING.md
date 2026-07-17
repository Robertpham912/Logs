<div align="center">

<img src="assets/icon.png" alt="Logs" width="96" height="96" />

# Contributing to Logs

**Help us build the browser where AI lives in every tab.** 🚀

</div>

Logs is young, ambitious, and open — and that's exactly why **your contribution
matters**. Whether you fix a typo, polish a pixel, or ship a whole new AI
feature, you're shaping what an AI-native browser can be. Every PR, big or small,
moves us forward. **Come build with us. ✦**

---

## 💜 Why contribute?

- **Real impact** — this is a small codebase; one good PR is genuinely visible.
- **Fun stack** — Electron + vanilla JS, no heavy framework to fight.
- **Learn** — desktop apps, browser internals, and practical AI integration.
- **Recognition** — contributors are credited in every release. 🏆

## 🌱 Good first contributions

New here? Pick one of these and dive in:

- 🐛 Reproduce and fix an open [issue](https://github.com/Robertpham912/Logs/issues).
- 🎨 UI polish — animations, spacing, dark-mode tweaks.
- ⌨️ Add a keyboard shortcut or a right-click menu action.
- 🌍 Improve translations / add localized strings.
- 📚 Improve the docs (yes, even this file!).
- 🤖 Extend the AI features — new agent actions, better summaries, smarter UI profiles.

> No idea too small. Opening an issue to *discuss* an idea is a great first step.

## 🛠️ Getting started

```bash
# 1. Fork, then clone your fork
git clone https://github.com/<you>/Logs.git
cd Logs

# 2. Install & run
npm install
npm start        # or: npm run dev  (opens with DevTools)

# 3. Create a branch
git checkout -b feat/my-awesome-thing
```

Then open **Settings (⚙)** in the app and add an AI provider key to try the AI
features (see the [README](README.md#-getting-started-from-source) for provider
configs).

## ✅ Before you open a PR

- **Lint passes:** `npm run lint` (no errors).
- **App launches:** `npm start` and click through your change.
- **Focused diff:** keep each PR to one logical change; avoid unrelated churn.
- **Security stays intact:** don't disable `contextIsolation`, enable
  `nodeIntegration`, or move AI calls out of the main process. Treat AI output as
  untrusted; never run arbitrary AI-generated code or CSS.
- **Match the style:** follow the conventions already in the surrounding code.

## 🔀 Opening a pull request

1. Push your branch and open a PR against `main`.
2. Describe **what** changed and **why** — screenshots or a short clip for UI
   changes are hugely appreciated. 📸
3. Link any related issue (`Fixes #123`).
4. Be ready for a friendly review round — we iterate together. 🤝

## 🐞 Reporting bugs & ideas

Open an [issue](https://github.com/Robertpham912/Logs/issues/new) with:

- What you expected vs. what happened.
- Steps to reproduce, your OS, and the Logs version.
- For feature ideas: the problem you're trying to solve, not just the solution.

## 📜 Code of conduct

Be kind, be constructive, assume good intent. We want Logs to be a welcoming
place for everyone — first-timers especially.

---

<div align="center">

**Thank you for making Logs better. Now go build something awesome. 💜**

</div>
