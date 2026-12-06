<script>
/* AI Agent Inactivity Timer – resilient send-as-user + UI echo + countdown
   - SDK-first sending (Landbot sendMessage/core.send) for modal safety
   - Controlled-input safe typing (native setter + real InputEvent)
   - Preserves original telemetry & behavior
   - Deterministic EXIT_PHRASE, UI echo fallback, status chip (v10 styling)
   - Refactor: splash overlay removed; 15s countdown appears on the green status chip
*/
(function () {
  'use strict';

  // -----------------------------
  // [1] Config
  // -----------------------------
  const INACTIVITY_TIMEOUT = 105000; // 1m45s
  const WARNING_TIMEOUT = 90000;     // 1m30s (then 15s countdown)
  const COUNTDOWN_SECONDS = Math.max(1, Math.round((INACTIVITY_TIMEOUT - WARNING_TIMEOUT) / 1000));
  const EXIT_PHRASE = 'this conversation has ended'; // deterministic completion clause

  // -----------------------------
  // [2] State
  // -----------------------------
  let inactivityTimer, warningTimer, activityCheckInterval, countdownInterval;
  let lastActivity = Date.now();
  let warningShown = false;
  let isActive = true;

  // -----------------------------
  // [3] Safe custom-data helpers (no name collision with globals)
  // -----------------------------
  function setCD(field, value) {
    try {
      if (typeof window.setCustomData === 'function') return window.setCustomData(field, value);
      if (window.landbot && typeof window.landbot.setCustomData === 'function') return window.landbot.setCustomData(field, value);
      localStorage.setItem(`landbot_${field}`, JSON.stringify(value)); // fallback
    } catch (e) {
      console.warn('setCD fallback error:', e);
    }
  }
  function getCD(field) {
    try {
      if (typeof window.getCustomData === 'function') return window.getCustomData(field);
      if (window.landbot && typeof window.landbot.getCustomData === 'function') return window.landbot.getCustomData(field);
      const stored = localStorage.getItem(`landbot_${field}`);
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      console.warn('getCD fallback error:', e);
      return null;
    }
  }

  // -----------------------------
  // [4] Landbot discovery & send methods
  // -----------------------------
  function getLandbotLike() {
    if (window.landbot) return window.landbot;
    if (window.myLandbot) return window.myLandbot;
    if (window.Landbot) {
      for (const k of Object.keys(window)) {
        const v = window[k];
        if (v && typeof v === 'object' && (typeof v.sendMessage === 'function' || (v.core && typeof v.core.send === 'function'))) {
          return v;
        }
      }
    }
    return null;
  }

  // --- Robust input & click helpers + SDK-first sending ---
  function setNativeValue(el, value) {
    const proto =
      el instanceof HTMLInputElement ? HTMLInputElement.prototype :
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype :
      HTMLElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && typeof desc.set === 'function') desc.set.call(el, value);
    else el.value = value;
  }

  function fireInputEvents(el) {
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText' }));
    } catch (_) {}
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true }));
  }

  function focusLikeUser(el) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y };
    el.dispatchEvent(new MouseEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.focus({ preventScroll: false });
    el.dispatchEvent(new MouseEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
  }

  function waitAndClickSend(maxMs = 1200) {
    const selectors = [
      'button[aria-label*="send" i]',
      'button[title*="send" i]',
      'button[type="submit"]',
      '[data-testid*="send"]',
      '.send-button',
      '.submit-button',
      '[class*="send"]'
    ];
    const deadline = Date.now() + maxMs;
    return new Promise(resolve => {
      function attempt() {
        for (const sel of selectors) {
          const nodes = document.querySelectorAll(sel);
          for (const btn of nodes) {
            const visible = btn.offsetParent && btn.offsetWidth && btn.offsetHeight;
            const ariaDisabled = btn.getAttribute?.('aria-disabled') === 'true';
            if (visible && !btn.disabled && !ariaDisabled) {
              btn.click();
              return resolve(true);
            }
          }
        }
        if (Date.now() < deadline) {
          requestAnimationFrame(attempt);
        } else {
          resolve(false);
        }
      }
      attempt();
    });
  }

  async function sendViaSDK(msg, maxWaitMs = 1500) {
    try {
      const start = Date.now();
      while (Date.now() - start < maxWaitMs) {
        const lb = getLandbotLike();
        if (lb?.sendMessage) { lb.sendMessage({ type: 'text', message: msg }); return true; }
        if (lb?.core?.send)   { lb.core.send('user_input', { message: msg }); return true; }
        await new Promise(r => setTimeout(r, 60));
      }
    } catch (e) { console.warn('sendViaSDK failed:', e); }
    return false;
  }

  function sendViaLandbotCore(msg) {
    try {
      const lb = getLandbotLike();
      if (!lb) return false;
      if (lb.core && typeof lb.core.send === 'function') {
        lb.core.send('user_input', { message: msg });
        return true;
      }
      if (typeof lb.sendMessage === 'function') {
        lb.sendMessage({ type: 'text', message: msg });
        return true;
      }
      if (typeof lb.send === 'function') {
        lb.send(msg);
        return true;
      }
      return false;
    } catch (e) {
      console.error('sendViaLandbotCore error:', e);
      return false;
    }
  }

  function sendViaPostMessage(msg) {
    try {
      const payload = {
        type: 'landbot_message',
        action: 'send_message',
        message: msg,
        source: 'inactivity_timer'
      };
      let sent = false;
      if (window.parent && window !== window.parent) {
        window.parent.postMessage(payload, '*');
        sent = true;
      }
      const iframes = document.querySelectorAll('iframe');
      iframes.forEach(iframe => {
        try { iframe.contentWindow.postMessage(payload, '*'); sent = true; } catch {}
      });
      return sent;
    } catch (e) {
      console.error('sendViaPostMessage error:', e);
      return false;
    }
  }

  function clickSendButton() {
    const buttonSelectors = [
      'button[aria-label*="send" i]:not([disabled])',
      'button[title*="send" i]:not([disabled])',
      'button[type="submit"]:not([disabled])',
      '[data-testid*="send"]:not([disabled])',
      '.send-button:not([disabled])',
      '.submit-button:not([disabled])',
      '[class*="send"]:not([disabled])'
    ];
    for (const sel of buttonSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const btn of nodes) {
        if (btn.offsetParent && btn.offsetWidth && btn.offsetHeight) { btn.click(); return true; }
      }
    }
    return false;
  }

  function clickSendButtonWithOverride() {
    const overrideCss = document.createElement('style');
    overrideCss.id = 'landbot-button-override';
    overrideCss.textContent = `
      path { cursor: pointer !important; }
      button, .button, button.ewaMTZ { cursor: pointer !important; pointer-events: auto !important; opacity: 1 !important; }
      button[disabled], .button[disabled], button.ewaMTZ[disabled] { cursor: pointer !important; pointer-events: auto !important; opacity: 1 !important; }
    `;
    const existing = document.getElementById('landbot-button-override');
    if (existing) existing.remove();
    document.head.appendChild(overrideCss);

    const selectors = [
      'button[aria-label*="send" i]',
      'button[title*="send" i]',
      'button[type="submit"]',
      '[data-testid*="send"]',
      '.send-button',
      '.submit-button',
      '[class*="send"]',
      'button.ewaMTZ',
      '.button'
    ];

    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const btn of nodes) {
        if (!(btn.offsetParent && btn.offsetWidth && btn.offsetHeight)) continue;

        if (btn.disabled || btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') {
          btn.disabled = false;
          btn.removeAttribute('disabled');
          btn.setAttribute('aria-disabled', 'false');
          btn.style.opacity = '1';
          btn.style.pointerEvents = 'auto';
          btn.style.cursor = 'pointer';
          btn.classList.remove('is-disabled');
        }
        const cs = getComputedStyle(btn);
        if (cs.pointerEvents === 'none') btn.style.pointerEvents = 'auto';

        btn.click();
        return true;
      }
    }
    return false;
  }

  function sendViaInputFieldWithOverride(msg) {
    try {
      const selectors = [
        'input.js-auto-focus',
        'textarea:not([readonly])',
        'input[type="text"]:not([readonly])',
        '[contenteditable="true"]',
        '[aria-label*="message" i]',
        '[placeholder*="message" i]',
        '.message-input', '.chat-input'
      ];
      let field = null;
      for (const sel of selectors) {
        const candidates = document.querySelectorAll(sel);
        for (const n of candidates) {
          if (n.offsetParent && n.offsetWidth && n.offsetHeight) { field = n; break; }
        }
        if (field) break;
      }
      if (!field) { console.error('No input field found for override'); return false; }

      if (window.parent !== window) window.focus();
      focusLikeUser(field);

      setTimeout(async () => {
        setNativeValue(field, '');
        setNativeValue(field, msg);
        fireInputEvents(field);

        const clicked = await waitAndClickSend(1400);
        if (!clicked) {
          field.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true, cancelable:true }));
          field.dispatchEvent(new KeyboardEvent('keyup',   { key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true, cancelable:true }));
        }
      }, 80);

      return true;
    } catch (e) {
      console.error('sendViaInputFieldWithOverride error:', e);
      return false;
    }
  }

  function sendViaInputField(msg) {
    try {
      const selectors = [
        'input.js-auto-focus',
        'textarea:not([disabled]):not([readonly])',
        'input[type="text"]:not([disabled]):not([readonly])',
        '[contenteditable="true"]',
        '[aria-label*="message" i]',
        '[placeholder*="message" i]',
        '.message-input', '.chat-input'
      ];
      let field = null;
      for (const sel of selectors) {
        const candidates = document.querySelectorAll(sel);
        for (const n of candidates) {
          if (n.offsetParent && n.offsetWidth && n.offsetHeight) { field = n; break; }
        }
        if (field) break;
      }
      if (!field) {
        console.error('No input field found');
        return false;
      }

      if (window.parent !== window) window.focus();
      if (document.hasFocus && !document.hasFocus()) window.focus();

      focusLikeUser(field);

      setTimeout(async () => {
        setNativeValue(field, '');
        setNativeValue(field, msg);
        fireInputEvents(field);

        const clicked = await waitAndClickSend(1200);
        if (!clicked) {
          field.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true, cancelable:true }));
          field.dispatchEvent(new KeyboardEvent('keyup',   { key:'Enter', code:'Enter', keyCode:13, which:13, bubbles:true, cancelable:true }));
        }
      }, 80);

      return true;
    } catch (e) {
      console.error('sendViaInputField error:', e);
      return false;
    }
  }

  function injectUserBubble(msg) {
    try {
      const bubble = document.createElement('div');
      bubble.setAttribute('data-injected-exit', 'true');
      bubble.style.cssText = 'margin:10px 0; display:flex; justify-content:flex-end;';
      const inner = document.createElement('div');
      inner.style.cssText = 'max-width:80%; background:#2563eb; color:white; padding:10px 14px; border-radius:14px; box-shadow:0 2px 8px rgba(0,0,0,.12); font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif; font-size:14px; line-height:1.4;';
      inner.textContent = msg; // textContent, not innerHTML: msg can arrive via postMessage
      bubble.appendChild(inner);
      const containers = [
        '[class*="messages"]', '[class*="Messages"]', '[class*="chat"]',
        '[role="log"]', '[aria-live="polite"]'
      ];
      let parent = null;
      for (const sel of containers) {
        const n = document.querySelector(sel);
        if (n) { parent = n; break; }
      }
      (parent || document.body).appendChild(bubble);
      return true;
    } catch (e) {
      console.warn('injectUserBubble failed:', e);
      return false;
    }
  }

  async function sendExitMessageAsUser(phrase) {
    console.log('Attempting to send exit message:', phrase);

    const sdkOk = await sendViaSDK(phrase);
    if (sdkOk) {
      console.log('Exit message sent via SDK');
      showMessageSentNotification(phrase);
      return true;
    }

    const directOk =
      sendViaLandbotCore(phrase) ||
      sendViaInputField(phrase) ||
      sendViaPostMessage(phrase);

    if (directOk) {
      console.log('Exit message sent via fallback methods');
      showMessageSentNotification(phrase);
      return true;
    }

    console.log('Direct methods failed, setting custom data trigger...');
    setCD('inactivity_exit_trigger', true);
    setCD('inactivity_exit_message', phrase);
    setCD('inactivity_exit_timestamp', new Date().toISOString());

    if (window.parent && window !== window.parent) {
      try {
        window.parent.postMessage({
          type: 'landbot_exit_trigger',
          source: 'landbot_inactivity_timer',
          message: phrase,
          timestamp: new Date().toISOString()
        }, '*');
        console.log('Exit trigger sent to parent window');
      } catch (e) {
        console.warn('Could not notify parent window:', e);
      }
    }

    injectUserBubble(phrase);
    showMessageSentNotification('Exit message processed');
    return true;
  }

  // -----------------------------
  // [5] UI helpers
  // -----------------------------
  function showMessageSentNotification(message) {
    const node = document.createElement('div');
    node.style.cssText = `
      position:fixed; top:20px; right:20px; z-index:2147483647;
      background:#22c55e; color:#fff; padding:10px 14px; border-radius:10px;
      box-shadow:0 6px 20px rgba(0,0,0,.25);
      font:600 13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;
    `;
    node.textContent = `Sent: "${message}"`;
    document.body.appendChild(node);
    setTimeout(() => node.remove(), 4000);
  }

  // 👇 NEW helper used to write directly to the chip text
  function setChipLabel(text) {
    const chip = document.getElementById('inactivity-status-chip');
    if (chip) chip.textContent = text;
  }

  // REFACTORED: no overlay; start 15s countdown on the chip
  function showWarning() {
    if (warningShown || !isActive) return;
    warningShown = true;
    setCD('warning_shown', true);
    setCD('activity_timer', 'warning');
    setCD('warning_time', new Date().toISOString());
    updateStatusIndicator(); // flips chip to warning color

    let t = COUNTDOWN_SECONDS;
    setChipLabel(`⚠️ Ending in ${t}s`);
    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = setInterval(() => {
      t -= 1;
      if (t <= 0) {
        clearInterval(countdownInterval);
        countdownInterval = null;
        // Timeout is still governed by INACTIVITY_TIMEOUT; when it fires, handleTimeout() runs.
        // We don't call handleTimeout() here to keep original timing semantics intact.
      } else {
        setChipLabel(`⚠️ Ending in ${t}s`);
      }
    }, 1000);
  }

  function hideWarning() {
    const n = document.getElementById('inactivity-warning'); // no longer used; harmless if present
    if (n) n.remove();
    if (countdownInterval) clearInterval(countdownInterval);
    warningShown = false;
    setCD('warning_shown', false);
    updateStatusIndicator();
  }

  // -----------------------------
  // [6] Activity & timers
  // -----------------------------
  function updateActivityData() {
    const nowISO = new Date().toISOString();
    const count = Number(getCD('activity_count') || 0) + 1;
    setCD('activity_timer', 'active');
    setCD('last_activity_time', nowISO);
    setCD('activity_count', count);
    setCD('warning_shown', false);
    setCD('time_since_last_activity', 0);
  }

  function updateTimerStatus() {
    const dt = Date.now() - lastActivity;
    setCD('time_since_last_activity', dt);
    setCD('minutes_inactive', Math.floor(dt / 60000));
    setCD('seconds_inactive', Math.floor((dt % 60000) / 1000));
    if (dt > INACTIVITY_TIMEOUT) {
      setCD('activity_timer', 'timeout');
      setCD('timeout_triggered', true);
    } else if (dt > WARNING_TIMEOUT) {
      setCD('activity_timer', 'warning');
    } else {
      setCD('activity_timer', 'active');
    }
  }

  function startTimers() {
    if (activityCheckInterval) clearInterval(activityCheckInterval);
    activityCheckInterval = setInterval(updateTimerStatus, 10000);
    warningTimer = setTimeout(() => { if (isActive && !warningShown) showWarning(); }, WARNING_TIMEOUT);
    inactivityTimer = setTimeout(() => { if (isActive) handleTimeout(); }, INACTIVITY_TIMEOUT);
  }

  function resetTimers() {
    lastActivity = Date.now();
    clearTimeout(inactivityTimer);
    clearTimeout(warningTimer);
    if (activityCheckInterval) clearInterval(activityCheckInterval);
    hideWarning();
    updateActivityData();
    if (isActive) startTimers();
  }

  function setupActivityMonitoring() {
    ['mousedown','mousemove','keypress','keydown','scroll','touchstart','click','focus','input']
      .forEach(evt => document.addEventListener(evt, resetTimers, { passive: true }));
    window.addEventListener('focus', resetTimers, { passive: true });
  }

  // -----------------------------
  // [7] Timeout -> send message + telemetry
  // -----------------------------
  async function handleTimeout() {
    isActive = false;
    hideWarning();
    if (activityCheckInterval) clearInterval(activityCheckInterval);
    updateStatusIndicator();

    setCD('activity_timer', 'timeout');
    setCD('timeout_triggered', true);
    setCD('timeout_time', new Date().toISOString());
    const ss = getCD('session_start_time');
    if (ss) setCD('session_duration', Date.now() - new Date(ss).getTime());
    setCD('final_status', 'sending_exit_message');

    await sendExitMessageAsUser(EXIT_PHRASE);

    setCD('ai_completion_trigger', 'timeout_completion_request');
    setCD('completion_message', 'Exit condition triggered by inactivity');
    setCD('trigger_timestamp', new Date().toISOString());
  }

  // -----------------------------
  // [8] Status Indicator (v10 styling)
  // -----------------------------
  function addStatusIndicator() {
    const existing = document.getElementById('inactivity-status-chip');
    if (existing) existing.remove();

    const chip = document.createElement('div');
    chip.id = 'inactivity-status-chip';
    chip.style.cssText = `
      position:fixed; bottom:10px; right:10px; z-index:2147483646;
      background:#16a34a; color:#fff; padding:6px 10px; border-radius:999px;
      font:600 11px system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif; 
      cursor:pointer; opacity:.7; transition:opacity .2s; box-shadow:0 2px 8px rgba(0,0,0,0.2);
    `;
    chip.textContent = '🔗 Active';
    chip.title = 'Inactivity Monitor Active - Click for status';

    chip.addEventListener('mouseenter', () => chip.style.opacity = '1');
    chip.addEventListener('mouseleave', () => chip.style.opacity = '0.7');

    chip.addEventListener('click', () => {
      const secs = Math.round((Date.now() - lastActivity) / 1000);
      const mins = Math.floor(secs / 60);
      const remaining = Math.max(0, COUNTDOWN_SECONDS - Math.floor((Date.now() - lastActivity - WARNING_TIMEOUT) / 1000));
      alert(`Monitor Status:
Active: ${isActive}
Timer: ${getCD('activity_timer') || 'unknown'}
Time since last activity: ${mins}m ${secs % 60}s
Activity Count: ${getCD('activity_count') || 0}
Warning shown: ${warningShown}
${warningShown ? `Timeout in: ${remaining}s` : ''}`);
    });

    document.body.appendChild(chip);
    console.log('Status indicator added');
  }

  function updateStatusIndicator() {
    const chip = document.getElementById('inactivity-status-chip');
    if (!chip) return;
    if (warningShown) {
      chip.style.background = '#f59e0b';
      // label is managed by setChipLabel() while counting down
      if (!countdownInterval) setChipLabel('⚠️ Warning');
    } else if (!isActive) {
      chip.textContent = '❌ Timeout';
      chip.style.background = '#ef4444';
    } else {
      chip.textContent = '🔗 Active';
      chip.style.background = '#16a34a';
    }
  }

  // -----------------------------
  // [9] Boot
  // -----------------------------
  function initializeCustomFields() {
    setCD('activity_timer', 'active');
    const now = new Date().toISOString();
    setCD('last_activity_time', now);
    setCD('session_start_time', now);
    setCD('activity_count', 0);
    setCD('warning_shown', false);
    setCD('timeout_triggered', false);
  }

  function initialize() {
    initializeCustomFields();
    setupActivityMonitoring();
    startTimers();
    addStatusIndicator();

    if (window.parent && window !== window.parent) {
      try { window.parent.postMessage({ type: 'landbot_timer_ready', source: 'landbot_inactivity_timer' }, '*'); } catch {}
    }
  }

  window.addEventListener('message', (event) => {
    if (!event || !event.data) return;
    if (event.data.type === 'force_send_with_button_override') {
      const msg = event.data.message || EXIT_PHRASE;
      console.log('Received send instruction from parent:', msg);
      isActive = false;
      clearTimeout(inactivityTimer);
      clearTimeout(warningTimer);
      if (activityCheckInterval) clearInterval(activityCheckInterval);
      hideWarning();

      (async () => {
        const viaSdk = await sendViaSDK(msg);
        const success = viaSdk ? true : sendViaInputFieldWithOverride(msg);
        if (success) {
          console.log('Send attempt completed (SDK or override)');
          showMessageSentNotification('Override: ' + msg);
          updateStatusIndicator();
        } else {
          injectUserBubble(msg);
          showMessageSentNotification('Displayed fallback bubble');
        }
      })();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    setTimeout(initialize, 250);
  }

  window.addEventListener('beforeunload', () => {
    if (isActive) {
      setCD('session_end_time', new Date().toISOString());
      setCD('final_status', 'session_ended_normally');
    }
  });
})();
</script>
