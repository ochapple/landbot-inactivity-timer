<script>
/*
  Dual Modal Wrapper for Landbot
  - Original External App Modal (unchanged behavior)
  - AI Sales Agent Modal (direct Landbot URL)
  - SDK-first coordination with AI Agent Inactivity Timer inside the child iframe
  - Safe postMessage bridge + focus management for controlled inputs
*/
var _landbot = this;
this.onLoad(function () {
  // Hide the custom-html div to prevent empty space
  var style = _landbot.document.createElement('style');
  style.textContent = 'div#custom-html { display: none !important; }';
  _landbot.document.head.appendChild(style);

  // ========================================
  // MODAL 1: Original External App Modal (UNCHANGED)
  // ========================================
  var modalDiv = _landbot.document.createElement('div');
  modalDiv.id = 'myModal';
  modalDiv.style.cssText = 'display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:999999;';

  var backgroundDiv = _landbot.document.createElement('div');
  backgroundDiv.className = 'modal-background';
  backgroundDiv.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;';

  var contentDiv = _landbot.document.createElement('div');
  contentDiv.className = 'modal-content';
  contentDiv.style.cssText = 'position:relative;background:#fff;border-radius:12px;margin:20px auto;max-width:400px;max-height:90vh;overflow:hidden;box-shadow:0 10px 25px rgba(0,0,0,0.2);z-index:1000000;';

  var closeButton = _landbot.document.createElement('button');
  closeButton.className = 'modal-close';
  closeButton.innerHTML = '×';
  closeButton.style.cssText = 'position:absolute;top:12px;right:12px;background:#72DFAC;color:#000;border:none;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer;z-index:1000001;display:flex;align-items:center;justify-content:center;font-weight:bold;box-shadow:0 2px 4px rgba(0,0,0,0.2);';

  var iframe = _landbot.document.createElement('iframe');
  iframe.id = 'chatbot-iframe';
  iframe.src = 'https://yourdomainappurl';
  iframe.style.cssText = 'border:none;width:100%;height:510px;display:block;z-index:1000000;';
  iframe.setAttribute('frameborder', '0');
  iframe.setAttribute('allow', 'microphone; camera; geolocation');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');

  contentDiv.appendChild(closeButton);
  contentDiv.appendChild(iframe);
  modalDiv.appendChild(backgroundDiv);
  modalDiv.appendChild(contentDiv);
  _landbot.document.body.appendChild(modalDiv);

  // ========================================
  // MODAL 2: AI Sales Agent Modal (DIRECT LANDBOT)
  // ========================================
  var aiModalDiv = _landbot.document.createElement('div');
  aiModalDiv.id = 'aiSalesAgentModal';
  aiModalDiv.style.cssText = 'display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:999997;';

  var aiBackgroundDiv = _landbot.document.createElement('div');
  aiBackgroundDiv.className = 'ai-modal-background';
  aiBackgroundDiv.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;';

  var aiContentDiv = _landbot.document.createElement('div');
  aiContentDiv.className = 'ai-modal-content';
  aiContentDiv.style.cssText = 'position:relative;background:#fff;border-radius:15px;margin:2.5% auto;width:95%;height:95%;max-width:1200px;max-height:800px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);z-index:1000000;display:flex;flex-direction:column;';

  var aiHeaderDiv = _landbot.document.createElement('div');
  aiHeaderDiv.style.cssText = 'background:linear-gradient(45deg,#72dfac,#2ab473);color:#fff;padding:15px 20px;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';

  var aiTitleSpan = _landbot.document.createElement('h3');
  aiTitleSpan.textContent = 'AI Sales Assistant';
  aiTitleSpan.style.cssText = 'margin:0;font-size:18px;';

  var aiCloseButton = _landbot.document.createElement('button');
  aiCloseButton.innerHTML = '×';
  aiCloseButton.style.cssText = 'background:none;border:none;color:#fff;font-size:24px;cursor:pointer;padding:5px 10px;border-radius:50%;width:40px;height:40px;display:flex;align-items:center;justify-content:center;font-weight:bold;';

  var aiIframe = _landbot.document.createElement('iframe');
  aiIframe.id = 'aiSalesAgentIframe';
  aiIframe.src = 'https://landbot.pro/v3/H-yourbotcode/index.html';
  aiIframe.style.cssText = 'border:none;width:100%;height:100%;flex-grow:1;z-index:1000000;';
  aiIframe.setAttribute('frameborder', '0');
  aiIframe.setAttribute('allow', 'microphone; camera; geolocation');
  aiIframe.setAttribute('tabindex', '-1'); // allow programmatic focus

  aiHeaderDiv.appendChild(aiTitleSpan);
  aiHeaderDiv.appendChild(aiCloseButton);
  aiContentDiv.appendChild(aiHeaderDiv);
  aiContentDiv.appendChild(aiIframe);
  aiModalDiv.appendChild(aiBackgroundDiv);
  aiModalDiv.appendChild(aiContentDiv);
  _landbot.document.body.appendChild(aiModalDiv);

  // ========================================
  // MODAL 1 FUNCTIONS (ORIGINAL)
  // ========================================
  function openModal() {
    modalDiv.style.setProperty('display', 'block', 'important');
    modalDiv.style.setProperty('z-index', '999999', 'important');
    iframe.src = iframe.src; // Force reload
    console.log('Original modal opened');
  }

  function closeModal() {
    modalDiv.style.display = 'none';
    console.log('Original modal closed');
  }

  // ========================================
  // MODAL 2 FUNCTIONS (AI SALES AGENT)
  // ========================================
  function openSalesAgent() {
    console.log('Opening AI Sales Agent modal...');
    aiModalDiv.style.setProperty('display', 'flex', 'important');
    aiModalDiv.style.setProperty('align-items', 'center', 'important');
    aiModalDiv.style.setProperty('justify-content', 'center', 'important');
    aiModalDiv.style.setProperty('z-index', '999997', 'important');
    _landbot.document.body.style.overflow = 'hidden';

    // Force iframe reload to ensure fresh session
    var currentSrc = aiIframe.src;
    aiIframe.src = '';
    setTimeout(function () {
      aiIframe.src = currentSrc;
      console.log('AI Sales Agent iframe reloaded');
      // Hint focus into the child frame for controlled input readiness
      try { aiIframe.focus(); } catch (_) {}
    }, 100);

    console.log('AI Sales Agent modal opened');
  }

  function closeSalesAgent() {
    console.log('Closing AI Sales Agent modal...');
    aiModalDiv.style.display = 'none';
    _landbot.document.body.style.overflow = '';
    aiIframe.src = '';
    console.log('AI Sales Agent modal closed');
  }

  // ========================================
  // MODAL RESIZE FUNCTIONALITY
  // ========================================
  function resizeAiModal(size, reason) {
    console.log('Resizing AI modal to: ' + size + ' (reason: ' + reason + ')');
    var styles = {
      compact: 'margin:5% auto;width:85%;height:80%;max-width:900px;max-height:600px;',
      normal:  'margin:2.5% auto;width:95%;height:95%;max-width:1200px;max-height:800px;',
      large:   'margin:1% auto;width:98%;height:98%;max-width:1400px;max-height:900px;'
    };
    if (styles[size]) {
      aiContentDiv.style.cssText =
        'position:relative;background:#fff;border-radius:15px;' +
        styles[size] +
        'overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);z-index:1000000;display:flex;flex-direction:column;';
      console.log('AI modal resized to ' + size + ' mode');
    } else {
      console.warn('Unknown modal size: ' + size);
    }
  }

  // ========================================
  // EVENT LISTENERS - MODAL 1 (ORIGINAL)
  // ========================================
  closeButton.addEventListener('click', closeModal);
  backgroundDiv.addEventListener('click', closeModal);

  // ========================================
  // EVENT LISTENERS - MODAL 2 (AI SALES AGENT)
  // ========================================
  aiCloseButton.addEventListener('click', closeSalesAgent);
  aiBackgroundDiv.addEventListener('click', closeSalesAgent);

  // ========================================
  // SHARED EVENT LISTENERS
  // ========================================
  _landbot.document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (modalDiv.style.display === 'block') closeModal();
      if (aiModalDiv.style.display === 'flex') closeSalesAgent();
    }
  });

  // ========================================
  // IFRAME MESSAGE HANDLING (AI Sales Agent only)
  // ========================================
  _landbot.window.addEventListener('message', function (event) {
    try {
      console.log('Raw message received:', event);
      var origin = event.origin || '';
      var data = event.data || {};
      var isFromLandbot = origin.indexOf('landbot.pro') !== -1 || origin.indexOf('landbot.io') !== -1;
      var isFromInactivityTimer = data && data.source === 'landbot_inactivity_timer';

      if (!isFromLandbot && !isFromInactivityTimer) {
        console.log('Message rejected - wrong origin/source:', origin, data ? data.source : 'no source');
        return;
      }

      console.log('Accepted message:', data);

      if (data.type === 'landbot_timer_ready') {
        console.log('AI Sales Agent inactivity timer is ready');
      }

      if (data.type === 'landbot_resize_modal') {
        var size = data.size || 'normal';
        var reason = data.reason || 'unknown';
        resizeAiModal(size, reason);
      }

      if (data.type === 'landbot_exit_trigger') {
        console.log('Received exit trigger from AI Sales Agent:', data.message);

        // Ask child to send via SDK first; it will fall back to DOM override internally
        if (aiIframe && aiIframe.contentWindow) {
          try { aiIframe.focus(); } catch (_) {}
          aiIframe.contentWindow.postMessage({
            type: 'force_send_with_button_override',
            try_sdk_first: true,
            message: data.message,
            source: 'parent_modal'
          }, '*');
          console.log('Sent SDK-first/override instruction to iframe');
        }

        // Also reflect to parent bot context (if any core is available)
        if (typeof _landbot.window.setCustomData === 'function') {
          _landbot.window.setCustomData('ai_agent_exit_message', data.message);
          _landbot.window.setCustomData('ai_agent_timeout', true);
          console.log('Set custom data for exit message');
        }
        if (_landbot.window.landbot && _landbot.window.landbot.core && typeof _landbot.window.landbot.core.send === 'function') {
          _landbot.window.landbot.core.send('user_input', { message: data.message });
          console.log('Exit message sent via parent Landbot core');
        }

        setTimeout(closeSalesAgent, 3000);
      }

      if (data.type === 'landbot_timeout') {
        console.log('AI Sales Agent conversation ended due to inactivity');
        setTimeout(closeSalesAgent, 8000);
      }

      if (data.type === 'landbot_request_modal_close') {
        console.log('AI Sales Agent requested modal closure');
        var delay = data.delay_ms || 5000;
        console.log('Waiting ' + delay + 'ms before closing modal...');
        setTimeout(closeSalesAgent, delay);
      }

      if (data.type === 'landbot_warning_shown') {
        console.log('AI Sales Agent showing inactivity warning');
      }

      if (data.type === 'landbot_error') {
        console.error('AI Sales Agent error:', data.error);
      }
    } catch (err) {
      console.error('Message handling error:', err);
    }
  });

  // ========================================
  // EXIT TRIGGER MONITORING (Custom Data Bridge)
  // ========================================
  function monitorForExitTrigger() {
    console.log('Starting custom data exit trigger monitoring...');
    var checkInterval = setInterval(function () {
      if (aiIframe && aiIframe.contentWindow) {
        aiIframe.contentWindow.postMessage({
          type: 'check_exit_trigger',
          source: 'modal_monitor'
        }, '*');
      }
    }, 500);
    setTimeout(function () {
      clearInterval(checkInterval);
      console.log('Exit trigger monitoring stopped');
    }, 10000);
    return checkInterval;
  }

  function handleExitTriggerResponse(exitMessage) {
    console.log('Exit trigger detected, sending message via parent bot:', exitMessage);
    if (typeof _landbot.window.setCustomData === 'function') {
      _landbot.window.setCustomData('ai_agent_exit_message', exitMessage);
      _landbot.window.setCustomData('ai_agent_timeout', true);
    }
    if (_landbot.window.landbot && _landbot.window.landbot.core) {
      _landbot.window.landbot.core.send('user_input', { message: exitMessage });
      console.log('Exit message sent via parent Landbot core');
    }
    setTimeout(closeSalesAgent, 2000);
  }

  // ========================================
  // MAKE FUNCTIONS GLOBALLY AVAILABLE
  // ========================================
  _landbot.window.openModal = openModal;
  _landbot.window.closeModal = closeModal;
  _landbot.window.openSalesAgent = openSalesAgent;
  _landbot.window.closeSalesAgent = closeSalesAgent;
  _landbot.window.openAiAgent = openSalesAgent;
  _landbot.window.closeAiAgent = closeSalesAgent;

  // ========================================
  // IFRAME LOAD HANDLERS
  // ========================================
  iframe.onload = function () { console.log('Original chatbot iframe loaded successfully'); };
  iframe.onerror = function () { console.error('Failed to load original chatbot iframe'); };
  aiIframe.onload = function () { console.log('AI Sales Agent iframe loaded successfully'); };
  aiIframe.onerror = function () { console.error('Failed to load AI Sales Agent iframe'); };

  console.log('Dual modal system initialized');
  console.log('Available functions: openModal()/closeModal() for original, openSalesAgent()/closeSalesAgent() for AI Sales Agent');
});
</script>
