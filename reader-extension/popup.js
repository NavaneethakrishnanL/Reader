// ── VoiceRead Popup v3 ─────────────────────────────────────────
'use strict';

// ── State ──────────────────────────────────────────────────────
let state = {
  voiceFilter: 'natural',
  status:    'idle',   // idle | reading | paused
  wordIndex: 0,
  words:     [],
};

// ── DOM ────────────────────────────────────────────────────────
const btnPlay      = document.getElementById('btnPlay');
const btnStop      = document.getElementById('btnStop');
const btnRewind    = document.getElementById('btnRewind');
const iconPlay     = document.getElementById('iconPlay');
const speedRange   = document.getElementById('speedRange');
const pitchRange   = document.getElementById('pitchRange');
const voiceSelect  = document.getElementById('voiceSelect');
const speedVal     = document.getElementById('speedVal');
const pitchVal     = document.getElementById('pitchVal');
const statusDot    = document.getElementById('statusDot');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const progressPct  = document.getElementById('progressPct');
const wordPreview  = document.getElementById('wordPreview');
const toggleHL     = document.getElementById('toggleHighlight');
const toggleClick  = document.getElementById('toggleClickMode');
const warnBanner   = document.getElementById('warnBanner');
const warnTitle    = document.getElementById('warnTitle');
const warnBody     = document.getElementById('warnBody');
const clickBadge   = document.getElementById('clickBadge');
// voiceQuality filter is handled by tab buttons in popup.html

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

// ── VOICE SYSTEM ───────────────────────────────────────────────
// Natural-sounding voices – keyword patterns to prefer
const NATURAL_KEYWORDS = [
  // Google neural voices (Chrome)
  'google', 'natural', 'neural', 'wavenet', 'studio',
  // Microsoft voices (Edge / Windows)
  'aria', 'jenny', 'guy', 'ana', 'ryan', 'sonia', 'libby', 'natasha',
  // Apple voices (macOS/iOS)
  'samantha', 'karen', 'daniel', 'moira', 'tessa',
  // Generic quality markers
  'enhanced', 'premium', 'hd', 'online',
];

const ROBOTIC_KEYWORDS = ['espeak', 'mbrola', 'cmu', 'kal'];

function scoreVoice(v) {
  const name = v.name.toLowerCase();
  if (ROBOTIC_KEYWORDS.some(k => name.includes(k))) return -10;
  let score = 0;
  if (!v.localService) score += 5;          // online voices are usually better
  if (NATURAL_KEYWORDS.some(k => name.includes(k))) score += 10;
  if (/en[-_]US/i.test(v.lang)) score += 3; // prefer en-US
  if (/en/i.test(v.lang)) score += 1;
  return score;
}

function isShowVoice(v, filterMode) {
  if (filterMode === 'all') return true;
  if (filterMode === 'natural') return scoreVoice(v) >= 5;
  return /en/i.test(v.lang); // 'english' mode
}

let allVoices = [];
let voiceLoadRetries = 0;

function loadVoices() {
  const voices = speechSynthesis.getVoices();
  if (!voices.length && voiceLoadRetries < 10) {
    voiceLoadRetries++;
    setTimeout(loadVoices, 200);
    return;
  }
  allVoices = voices;
  renderVoiceSelect();
}

function renderVoiceSelect() {
  const filterMode = state.voiceFilter;
  const filtered   = allVoices
    .map((v, i) => ({ v, i, score: scoreVoice(v) }))
    .filter(({ v }) => isShowVoice(v, filterMode))
    .sort((a, b) => b.score - a.score);

  voiceSelect.innerHTML = '';

  if (!filtered.length) {
    const opt = document.createElement('option');
    opt.textContent = 'No voices found';
    voiceSelect.appendChild(opt);
    return;
  }

  filtered.forEach(({ v, i, score }) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;          // ← key fix: use voiceURI not index
    const tag = score >= 10 ? ' ✦' : score >= 5 ? ' ·' : '';
    opt.textContent = `${v.name} (${v.lang})${tag}`;
    voiceSelect.appendChild(opt);
  });

  // Restore saved voice by URI
  chrome.storage.sync.get(['voiceURI'], r => {
    if (r.voiceURI && voiceSelect.querySelector(`option[value="${CSS.escape(r.voiceURI)}"]`)) {
      voiceSelect.value = r.voiceURI;
    } else {
      // Auto-select best available voice
      const best = filtered[0];
      if (best) voiceSelect.value = best.v.voiceURI;
    }
  });
}

// Get current selected voice object
function getSelectedVoice() {
  const uri = voiceSelect.value;
  return allVoices.find(v => v.voiceURI === uri) || null;
}


speechSynthesis.onvoiceschanged = loadVoices;
loadVoices();

voiceSelect.addEventListener('change', () => {
  chrome.storage.sync.set({ voiceURI: voiceSelect.value });
});

// ── Restore settings ───────────────────────────────────────────
chrome.storage.sync.get(['speed','pitch','highlight','clickMode'], r => {
  if (r.speed !== undefined) {
    speedRange.value = r.speed;
    speedVal.textContent = parseFloat(r.speed).toFixed(1) + '×';
  }
  if (r.pitch !== undefined) {
    pitchRange.value = r.pitch;
    pitchVal.textContent = parseFloat(r.pitch).toFixed(1);
  }
  if (r.highlight !== undefined) toggleHL.checked = r.highlight;
  if (r.clickMode) {
    toggleClick.checked = true;
    clickBadge.classList.add('show');
    sendContent({ action: 'enableClickMode' });
  }
});

speedRange.addEventListener('input', () => {
  const v = parseFloat(speedRange.value).toFixed(1);
  speedVal.textContent = v + '×';
  chrome.storage.sync.set({ speed: v });
});
pitchRange.addEventListener('input', () => {
  const v = parseFloat(pitchRange.value).toFixed(1);
  pitchVal.textContent = v;
  chrome.storage.sync.set({ pitch: v });
});

// ── Toggles ────────────────────────────────────────────────────
toggleHL.addEventListener('change', () => {
  chrome.storage.sync.set({ highlight: toggleHL.checked });
  if (!toggleHL.checked) sendContent({ action: 'clearHighlight' });
});

toggleClick.addEventListener('change', () => {
  chrome.storage.sync.set({ clickMode: toggleClick.checked });
  if (toggleClick.checked) {
    clickBadge.classList.add('show');
    sendContent({ action: 'buildSpans' }, () => {
      sendContent({ action: 'enableClickMode' });
    });
  } else {
    clickBadge.classList.remove('show');
    sendContent({ action: 'disableClickMode' });
  }
});

// ── Seek from content script click ────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'seekToWord' && msg.wordIndex !== undefined) {
    if (state.words.length) {
      speakFromIndex(msg.wordIndex);
    } else {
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

// ── Word preview ───────────────────────────────────────────────
function renderPreview(words, current) {
  if (!words || !words.length) {
    wordPreview.innerHTML = '<span class="placeholder-text">Press play to start reading…</span>';
    return;
  }
  const start = Math.max(0, current - 2);
  const end   = Math.min(words.length - 1, current + 5);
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

// ── TEXT NATURALIZER ───────────────────────────────────────────
// Makes raw scraped text sound more natural when spoken
function naturalizeText(raw) {
  return raw
    // Fix excessive whitespace
    .replace(/[ \t]+/g, ' ')
    // Add pause after headings (ALL CAPS lines)
    .replace(/^([A-Z][A-Z\s]{4,})$/gm, '$1.')
    // Add proper pauses after punctuation (ensure space after periods)
    .replace(/([.!?])([A-Z])/g, '$1 $2')
    // Convert bullet chars to natural phrasing
    .replace(/^\s*[•·▪▸►‣‐–—]\s*/gm, '. ')
    .replace(/^\s*\d+\.\s+/gm, '. ')  // numbered lists
    // Remove URLs (they sound terrible)
    .replace(/https?:\/\/\S+/g, '')
    // Remove markdown remnants
    .replace(/[*_`#]{1,3}/g, '')
    // Remove excessive punctuation
    .replace(/([.!?,;:]){2,}/g, '$1')
    // Normalize dashes to pauses
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s*–\s*/g, ', ')
    // Expand common abbreviations for better TTS
    .replace(/\betc\b/gi, 'etcetera')
    .replace(/\bvs\.\b/gi, 'versus')
    .replace(/\be\.g\.\b/gi, 'for example')
    .replace(/\bi\.e\.\b/gi, 'that is')
    .replace(/\bw\/\b/gi, 'with')
    .replace(/\bw\/o\b/gi, 'without')
    .replace(/\bAI\b/g, 'A I')
    .replace(/\bML\b/g, 'M L')
    .replace(/\bAPI\b/g, 'A P I')
    .replace(/\bUI\b/g, 'U I')
    .replace(/\bUX\b/g, 'U X')
    // Clean up multiple spaces/newlines
    .replace(/\n{3,}/g, '\n\n')
    .replace(/  +/g, ' ')
    .trim();
}

// ── Core reading ───────────────────────────────────────────────
function startReading(fromIndex = 0) {
  hideWarn();
  sendContent({ action: 'getText' }, response => {
    if (!response) {
      showWarn('Could not connect', 'Refresh the page and try again.');
      return;
    }
    if (response.error === 'not_enough_content') {
      showWarn(
        response.isLoginWall ? 'Sign-in required' : 'Not enough content',
        response.isLoginWall
          ? `Please sign in to "${response.hint}" first, then open VoiceRead again.`
          : `No readable text found. Try selecting text manually before pressing Play.`
      );
      return;
    }

    const cleaned   = naturalizeText(response.text);
    state.words     = cleaned.split(/\s+/).filter(Boolean);
    if (!state.words.length) return;

    sendContent({ action: 'buildSpans' });
    speakFromIndex(fromIndex);
  });
}

function speakFromIndex(fromIndex) {
  speechSynthesis.cancel();

  // Tiny delay after cancel so Chrome doesn't drop the new utterance
  setTimeout(() => {
    const voice = getSelectedVoice();
    const speed = parseFloat(speedRange.value);
    const pitch = parseFloat(pitchRange.value);

    state.wordIndex = fromIndex;

    const chunk = state.words.slice(fromIndex).join(' ');
    const utt   = new SpeechSynthesisUtterance(chunk);

    utt.rate  = speed;
    utt.pitch = pitch;

    // ── Key fix: assign voice object directly ──────────────────
    if (voice) {
      utt.voice = voice;
      utt.lang  = voice.lang;
    }

    utt.onboundary = (e) => {
      if (e.name !== 'word') return;
      const spoken     = chunk.substring(0, e.charIndex);
      const wordsSoFar = spoken.split(/\s+/).filter(Boolean).length;
      const localIdx   = fromIndex + wordsSoFar;
      state.wordIndex  = localIdx;

      renderPreview(state.words, localIdx);
      updateProgress(localIdx, state.words.length);
      if (toggleHL.checked) {
        sendContent({ action: 'highlight', wordIndex: localIdx });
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
      // If voice failed, try fallback (no voice specified)
      if (e.error === 'voice-unavailable') {
        const fallback = new SpeechSynthesisUtterance(chunk);
        fallback.rate  = speed;
        fallback.pitch = pitch;
        speechSynthesis.speak(fallback);
        return;
      }
      setStatus('idle');
      setPlayIcon(true);
    };

    speechSynthesis.speak(utt);
    setStatus('reading');
    setPlayIcon(false);
  }, 120); // small delay avoids Chrome's cancel race condition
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
  speakFromIndex(Math.max(0, state.wordIndex - 10));
  setStatus('reading');
  setPlayIcon(false);
});

// ── Voice quality tab buttons ──────────────────────────────────
document.querySelectorAll('.q-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.q-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    state.voiceFilter = tab.dataset.filter;
    renderVoiceSelect();
  });
});
