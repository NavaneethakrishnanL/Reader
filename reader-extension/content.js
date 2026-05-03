// ── VoiceRead Content Script v2 ────────────────────────────────
(function () {
  'use strict';

  let wordSpans    = [];
  let clickModeOn  = false;
  let wordMapBuilt = false;

  const SKIP_SELECTORS = [
    'script','style','noscript','iframe','svg','canvas',
    'nav','footer','header',
    '[role="navigation"]','[role="banner"]','[role="contentinfo"]',
    '[aria-hidden="true"]',
    '.cookie-banner','.gdpr','.ad','.ads','.advertisement',
    '.sidebar','.site-footer','.site-header','.menu','.navbar',
    '.sr-only','.visually-hidden',
  ].join(',');

  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','TEXTAREA','INPUT','SELECT','BUTTON','MARK']);

  function findMainContent() {
    const candidates = [
      'main','article','[role="main"]',
      '.lesson-content','.course-content','.content-body',
      '.post-content','.entry-content','.page-content',
      '.article-body','.markdown-body','.prose',
      '#content','#main','#main-content','#lesson-body',
    ];
    for (const sel of candidates) {
      try {
        const el = document.querySelector(sel);
        if (el && el.innerText && el.innerText.trim().length > 100) return el;
      } catch(e) {}
    }
    return null;
  }

  function extractText() {
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 15) {
      return { text: sel.toString().trim(), fromSelection: true };
    }

    const root  = findMainContent() || document.body;
    const clone = root.cloneNode(true);
    clone.querySelectorAll(SKIP_SELECTORS).forEach(el => el.remove());
    clone.querySelectorAll('[style]').forEach(el => {
      const s = el.getAttribute('style') || '';
      if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(s)) el.remove();
    });

    const raw = (clone.innerText || clone.textContent || '')
      .replace(/\t/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/(\r?\n){3,}/g, '\n\n')
      .trim();

    const wordCount = raw.split(/\s+/).filter(Boolean).length;

    if (wordCount < 20) {
      return {
        text: '',
        error: 'not_enough_content',
        hint: document.title || 'this page',
        url: window.location.href,
        isLoginWall: /sign.?in|log.?in|register|login/i.test(document.body.innerText || ''),
      };
    }

    return { text: raw, fromSelection: false };
  }

  // ── Word-span management ──────────────────────────────────────
  function clearWordSpans() {
    wordSpans.forEach(({ el }) => {
      try {
        if (el.parentNode) el.parentNode.replaceChild(document.createTextNode(el.textContent), el);
      } catch(e) {}
    });
    wordSpans    = [];
    wordMapBuilt = false;
  }

  function buildWordSpans(root) {
    clearWordSpans();

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(p.tagName)) return NodeFilter.FILTER_REJECT;
        try { if (p.closest && p.closest(SKIP_SELECTORS)) return NodeFilter.FILTER_REJECT; } catch(e) {}
        const cs = window.getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
        if (!node.textContent.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    let idx = 0;
    nodes.forEach(node => {
      const parts = node.textContent.split(/(\s+)/);
      const frag  = document.createDocumentFragment();

      parts.forEach(part => {
        if (/^\s*$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
          return;
        }
        const span = document.createElement('mark');
        span.dataset.vrIdx = idx;
        span.textContent   = part;
        Object.assign(span.style, {
          background:'transparent', color:'inherit',
          padding:'0', margin:'0', borderRadius:'3px',
          transition:'background 0.1s, box-shadow 0.1s',
          display:'inline', cursor: clickModeOn ? 'pointer' : 'auto',
          fontFamily:'inherit', fontSize:'inherit', fontWeight:'inherit',
        });
        if (clickModeOn) {
          span.title = `▶ Read from "${part}"`;
          span.addEventListener('click', onWordClick);
        }
        wordSpans.push({ el: span, globalIndex: idx, word: part });
        frag.appendChild(span);
        idx++;
      });

      try { node.parentNode.replaceChild(frag, node); } catch(e) {}
    });

    wordMapBuilt = true;
    return idx; // total word count
  }

  function highlightWordSpan(globalIdx) {
    wordSpans.forEach(({ el }) => {
      el.style.background = 'transparent';
      el.style.boxShadow  = 'none';
    });
    const entry = wordSpans.find(w => w.globalIndex === globalIdx);
    if (!entry) return;
    Object.assign(entry.el.style, {
      background: 'rgba(124,106,255,0.35)',
      boxShadow:  '0 0 0 2px rgba(124,106,255,0.5)',
    });
    try { entry.el.scrollIntoView({ behavior:'smooth', block:'center', inline:'nearest' }); } catch(e) {}
  }

  function clearHighlight() {
    wordSpans.forEach(({ el }) => {
      el.style.background = 'transparent';
      el.style.boxShadow  = 'none';
    });
  }

  function onWordClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const idx = parseInt(e.currentTarget.dataset.vrIdx, 10);
    if (!isNaN(idx)) chrome.runtime.sendMessage({ action: 'seekToWord', wordIndex: idx });
  }

  function setClickMode(on) {
    clickModeOn = on;
    wordSpans.forEach(({ el }) => {
      el.style.cursor = on ? 'pointer' : 'auto';
      el.removeEventListener('click', onWordClick);
      if (on) {
        el.title = `▶ Start from "${el.textContent}"`;
        el.addEventListener('click', onWordClick);
      } else {
        el.title = '';
      }
    });
  }

  // ── Message listener ──────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    switch (msg.action) {
      case 'getText':      respond(extractText()); break;
      case 'buildSpans': {
        const root = findMainContent() || document.body;
        respond({ ok: true, wordCount: buildWordSpans(root) });
        break;
      }
      case 'enableClickMode':  setClickMode(true);  respond({ ok: true }); break;
      case 'disableClickMode': setClickMode(false); respond({ ok: true }); break;
      case 'highlight':
        if (msg.wordIndex !== undefined && wordMapBuilt) highlightWordSpan(msg.wordIndex);
        respond({ ok: true });
        break;
      case 'clearHighlight': clearHighlight();   respond({ ok: true }); break;
      case 'clearAll':       clearWordSpans();   respond({ ok: true }); break;
      default: respond({ ok: false });
    }
    return true;
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) clearHighlight(); });
})();
