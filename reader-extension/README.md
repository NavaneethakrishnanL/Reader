# 🎙️ VoiceRead – Chrome Extension

Read any webpage aloud with beautiful UI, voice selection, speed control, and word-by-word highlighting.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🔊 Text-to-Speech | Reads full page or selected text |
| 🎤 Voice Selection | All browser-available voices (male, female, accents) |
| ⚡ Speed Control | 0.5× to 2.5× speed |
| 🎵 Pitch Control | Fine-tune voice pitch |
| 🟣 Word Highlight | Purple highlight box follows each spoken word |
| ⏪ Rewind | Jump back 10 words |
| ⏸ Pause / Resume | Full playback control |
| 💾 Settings saved | Preferences persist across sessions |

---

## 🚀 Installation (Chrome / Edge / Brave)

1. Open your browser and go to: `chrome://extensions/`
2. Enable **Developer Mode** (top-right toggle)
3. Click **"Load unpacked"**
4. Select the `reader-extension` folder
5. Pin the extension → click the 🟣 icon in your toolbar

---

## 📖 How to Use

1. Navigate to any webpage
2. *(Optional)* Select specific text you want read
3. Click the **VoiceRead** extension icon
4. Choose your **voice**, **speed**, and **pitch**
5. Press ▶ **Play** — the extension reads aloud and highlights each word!
6. Use **⏸ Pause**, **⏹ Stop**, or **⏪ Rewind** as needed

---

## 🗂 File Structure

```
reader-extension/
├── manifest.json       # Extension config (Manifest V3)
├── popup.html          # Extension UI
├── popup.js            # UI logic & Web Speech API
├── content.js          # Page text extraction & highlight overlay
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🔧 Notes

- Uses the browser's built-in **Web Speech API** — no API keys needed
- Voice availability depends on your OS and browser
- Best on Chrome 90+ / Edge 90+ / Brave
