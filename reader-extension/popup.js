// ── VoiceRead Popup v2 ─────────────────────────────────────────
'use strict';

// ── State ──────────────────────────────────────────────────────
let state = {
  status: 'idle',   // idle | reading | paused
  wordIndex: 0,
  words: [],
  clickModeOn: false,
};

// ── DOM ────────────────────────────────────────────────────────
const btnPlay       = document.getElementById('btnPlay');
const btnStop       = document.getElementById('btnStop');
const btnRewind     = document.getElementById('btnRewind');
const iconPlay      = document.getElementById('iconPlay');
const speedRange    = document.getElementById('speedRange');
const pitchRange    = document.getElementById('pitchRange');
const voiceSelect   = document.getElementById('voiceSelect');
const speedVal      = document.getElementById('speedVal');
const pitchVal      = document.getElementById('pitchVal');
const statusDot     = document.getElementById('statusDot');
const progressFill  = document.getElementById('progressFill');
const progressText  = document.getElementById('progressText');
const progressPct   = document.getElementById('progressPct');
const wordPreview   = document.getElementById('wordPreview');
const toggleHL      = document.getElementById('toggleHighlight');
const toggleClick   = document.getElementById('toggleClickMode');
const warnBanner    = document.getElementById('warnBanner');
const warnTitle     = document.getElementById('warnTitle');
const warnBody      = document.getElementById('warnBody');
const clickBadge    = document.getElementById('clickBadge');

// ── Icons ──────────────────────────────────────────────────────
const ICON_PLAY  = `<path d="M8 5v14l11-7L8 5z"/>`;
const ICON_PAUSE = `<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>`;

function setPlayIcon(showPlay) { iconPlay.innerHTML = showPlay ? ICON_PLAY : ICON_PAUSE; }

// ── Status ─────────────────────────────────────────────────────
function setStatus(s) {
  state.status = s;
  statusDot.className = 'status-dot' +
    (s === 'reading' ? ' reading' : s === 'paused' ? ' paused' : '');
  if (s === 'idle') {
    progressText.textContent = 'Ready';
    progressPct.textContent  = '0%';
    progressFill.style.width = '0%';
  }
}

// ── Warning banner ─────────────────────────────────────────────
function showWarn(title, body) {
  warnTitle.textContent = title;
  warnBody.textContent  = body;
  warnBanner.classList.add('show');
}
function hideWarn() { warnBanner.classList.remove('show'); }

// ── Voices ─────────────────────────────────────────────────────
function populateVoices() {
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return;
  voiceSelect.innerHTML = '';
  voices.forEach((v, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = `${v.name} (${v.lang})`;
    voiceSelect.appendChild(opt);
  });
  chrome.storage.sync.get(['voiceIndex'], r => {
    if (r.voiceIndex !== undefined) voiceSelect.value = r.voiceIndex;
  });
}
speechSynthesis.onvoiceschanged = populateVoices;
populateVoices();

// ── Restore settings ───────────────────────────────────────────
chrome.storage.sync.get(['speed','pitch','highlight','clickMode'], r => {
  if (r.speed  !== undefined) { speedRange.value = r.speed;  speedVal.textContent = parseFloat(r.speed).toFixed(1)+'×'; }
  if (r.pitch  !== undefined) { pitchRange.value = r.pitch;  pitchVal.textContent = parseFloat(r.pitch).toFixed(1); }
  if (r.highlight !== undefined) toggleHL.checked = r.highlight;
  if (r.clickMode) {
    toggleClick.checked   = true;
    state.clickModeOn     = true;
    clickBadge.classList.add('show');
    sendContent({ action: 'enableClickMode' });
  }
});

speedRange.addEventListener('input', () => {
  const v = parseFloat(speedRange.value).toFixed(1);
  speedVal.textContent = v+'×';
  chrome.storage.sync.set({ speed: v });
});
pitchRange.addEventListener('input', () => {
  const v = parseFloat(pitchRange.value).toFixed(1);
  pitchVal.textContent = v;
  chrome.storage.sync.set({ pitch: v });
});
voiceSelect.addEventListener('change', () => {
  chrome.storage.sync.set({ voiceIndex: voiceSelect.value });
});

// ── Toggle: Highlight ──────────────────────────────────────────
toggleHL.addEventListener('change', () => {
  chrome.storage.sync.set({ highlight: toggleHL.checked });
  if (!toggleHL.checked) sendContent({ action: 'clearHighlight' });
});

// ── Toggle: Click-to-seek ──────────────────────────────────────
toggleClick.addEventListener('change', () => {
  state.clickModeOn = toggleClick.checked;
  chrome.storage.sync.set({ clickMode: toggleClick.checked });
  if (toggleClick.checked) {
    clickBadge.classList.add('show');
    // Build spans first so words become clickable
    sendContent({ action: 'buildSpans' }, () => {
      sendContent({ action: 'enableClickMode' });
    });
  } else {
    clickBadge.classList.remove('show');
    sendContent({ action: 'disableClickMode' });
  }
});

// ── Listen for seekToWord from content script ──────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'seekToWord' && msg.wordIndex !== undefined) {
    if (state.words.length) {
      speakFromIndex(msg.wordIndex);
    } else {
      // Words not loaded yet — load then seek
      startReading(msg.wordIndex);
    }
  }
});

// ── Messaging ──────────────────────────────────────────────────
function sendContent(msg, cb) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, msg, cb || (() => {}));
  });
}

// ── Progress & word preview ────────────────────────────────────
function renderPreview(words, current) {
  if (!words || !words.length) {
    wordPreview.innerHTML = '<span class="placeholder-text">Press play to start reading…</span>';
    return;
  }
  const start = Math.max(0, current - 2);
  const end   = Math.min(words.length - 1, current + 4);
  wordPreview.innerHTML = '';
  for (let i = start; i <= end; i++) {
    const s = document.createElement('span');
    s.className = 'word-chip' + (i === current ? ' current' : '');
    s.textContent = words[i];
    wordPreview.appendChild(s);
  }
}

function updateProgress(index, total) {
  const pct = total > 0 ? Math.round((index / total) * 100) : 0;
  progressFill.style.width = pct + '%';
  progressPct.textContent  = pct + '%';
  progressText.textContent = total > 0 ? `Word ${index + 1} of ${total}` : 'Ready';
}

// ── Core read logic ────────────────────────────────────────────
function startReading(fromIndex = 0) {
  hideWarn();
  sendContent({ action: 'getText' }, response => {
    if (!response) {
      showWarn('Could not connect to page', 'Try refreshing the page and reopening the extension.');
      return;
    }

    if (response.error === 'not_enough_content') {
      const isLogin = response.isLoginWall;
      showWarn(
        isLogin ? 'Login required' : 'Not enough content',
        isLogin
          ? `"${response.hint}" is behind a sign-in wall. Please log in first, then try VoiceRead again.`
          : `This page doesn't have enough readable text. Try selecting specific text before pressing Play.`
      );
      return;
    }

    const raw = response.text.trim();
    state.words = raw.split(/\s+/).filter(Boolean);
    if (!state.words.length) return;

    // Build word spans for highlighting (async, non-blocking)
    sendContent({ action: 'buildSpans' });
    speakFromIndex(fromIndex);
  });
}

function speakFromIndex(fromIndex) {
  speechSynthesis.cancel();

  const voices    = speechSynthesis.getVoices();
  const voiceIdx  = parseInt(voiceSelect.value) || 0;
  const selectedV = voices[voiceIdx] || null;
  const speed     = parseFloat(speedRange.value);
  const pitch     = parseFloat(pitchRange.value);

  state.wordIndex = fromIndex;

  const chunk = state.words.slice(fromIndex).join(' ');
  const utt   = new SpeechSynthesisUtterance(chunk);
  utt.rate    = speed;
  utt.pitch   = pitch;
  if (selectedV) utt.voice = selectedV;

  utt.onboundary = (e) => {
    if (e.name !== 'word') return;
    const spoken      = chunk.substring(0, e.charIndex);
    const wordsSoFar  = spoken.split(/\s+/).filter(Boolean).length;
    const localIndex  = fromIndex + wordsSoFar;
    state.wordIndex   = localIndex;

    renderPreview(state.words, localIndex);
    updateProgress(localIndex, state.words.length);

    if (toggleHL.checked) {
      sendContent({ action: 'highlight', wordIndex: localIndex });
    }
  };

  utt.onend = () => {
    if (state.status === 'reading') {
      setStatus('idle');
      setPlayIcon(true);
      renderPreview([], 0);
      updateProgress(0, 0);
      sendContent({ action: 'clearHighlight' });
    }
  };

  utt.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled') return;
    console.warn('TTS error:', e.error);
    setStatus('idle');
    setPlayIcon(true);
  };

  speechSynthesis.speak(utt);
  setStatus('reading');
  setPlayIcon(false);
}

// ── Buttons ────────────────────────────────────────────────────
btnPlay.addEventListener('click', () => {
  if (state.status === 'idle') {
    startReading(0);
  } else if (state.status === 'reading') {
    speechSynthesis.pause();
    setStatus('paused');
    setPlayIcon(true);
  } else if (state.status === 'paused') {
    speechSynthesis.resume();
    setStatus('reading');
    setPlayIcon(false);
  }
});

btnStop.addEventListener('click', () => {
  speechSynthesis.cancel();
  setStatus('idle');
  setPlayIcon(true);
  state.wordIndex = 0;
  state.words     = [];
  renderPreview([], 0);
  sendContent({ action: 'clearAll' });
  hideWarn();
});

btnRewind.addEventListener('click', () => {
  if (!state.words.length) return;
  const newIdx = Math.max(0, state.wordIndex - 10);
  speakFromIndex(newIdx);
  setStatus('reading');
  setPlayIcon(false);
});
