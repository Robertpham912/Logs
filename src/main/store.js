const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  homepage: 'https://www.google.com',
  searchEngine: 'https://www.google.com/search?q=',
  theme: 'light',
  bookmarks: [],
  ai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini'
  }
};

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
    try {
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist settings:', err);
    }
    return this.get();
  }
}

module.exports = { Store, DEFAULTS };
