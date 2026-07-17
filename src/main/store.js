const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  homepage: 'https://www.google.com',
  searchEngine: 'https://www.google.com/search?q=',
  theme: 'light',
  bookmarks: [],
  downloadHistory: [],
  installedApps: [],
  autoSummary: false,
  adaptiveUi: false,
  safeScan: true,
  virusTotalKey: '',
  ai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini'
  }
};

const MAX_DOWNLOAD_HISTORY = 200;

class Store {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'logs-settings.json');
    this.data = this._load();
  }

  _load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf-8');
      return this._merge(structuredClone(DEFAULTS), JSON.parse(raw));
    } catch {
      return structuredClone(DEFAULTS);
    }
  }

  _merge(base, override) {
    for (const key of Object.keys(override || {})) {
      const val = override[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        base[key] = this._merge(base[key] || {}, val);
      } else {
        base[key] = val;
      }
    }
    return base;
  }

  get() {
    return structuredClone(this.data);
  }

  update(patch) {
    this.data = this._merge(this.data, patch || {});
    this._save();
    return this.get();
  }

  _save() {
    try {
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist settings:', err);
    }
  }

  addDownload(entry) {
    const list = [entry, ...(this.data.downloadHistory || [])].slice(0, MAX_DOWNLOAD_HISTORY);
    this.data.downloadHistory = list;
    this._save();
    return list;
  }

  clearDownloads() {
    this.data.downloadHistory = [];
    this._save();
    return [];
  }

  setDownloadVerdict(filePath, verdict, reason) {
    const entry = (this.data.downloadHistory || []).find((d) => d.path === filePath);
    if (entry) {
      entry.verdict = verdict;
      entry.verdictReason = reason;
      this._save();
    }
    return this.data.downloadHistory;
  }
}

module.exports = { Store, DEFAULTS };
