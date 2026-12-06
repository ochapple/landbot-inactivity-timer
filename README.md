# Landbot AI Agent Inactivity Timer + Dual Modal

**Never lose lead data when a visitor walks away mid-chat.**

An inactivity timer for [Landbot](https://landbot.io) bots, including the new **Landbot AI Agent block**. When a visitor goes quiet, the timer ends the AI Agent conversation itself, so the agent's exit Output fires and the data it has captured so far is sent on (to email, CRM, Slack, a webhook) instead of sitting in an abandoned chat.

Built and used in production by **Oliver Chapple** at Webdadi (PropTech SaaS serving 500+ UK estate agents). First published on the [Landbot Community](https://community.landbot.io/c/formulas/inactivity-timer-for-the-new-ai-agent-so-you-get-sent-the-data-captured-without-losing-it-if-a-user-doesn-t-complete-a-convo).

---

## The problem

The Landbot AI Agent block runs in a conversational loop. It only hands control back to your flow when one of your **Outputs** (exit conditions) fires, for example "user has given their name, email and phone" or "user asks to talk to a human".

If the visitor simply stops replying, no Output ever fires. The conversation never exits, and the next steps in your flow (sending the lead to your inbox or CRM, notifying sales) never run. Partly captured leads are effectively lost.

At the time of writing, Landbot's AI Agent documentation describes no built-in inactivity timeout or automatic exit for users who stop replying.

## The approach

Rather than fight the platform, the timer works *with* the AI Agent's own exit logic:

1. **Detect inactivity in the browser.** The script watches for user activity (mouse, keyboard, touch, scroll, focus). After 1m30s idle it starts a 15-second countdown. Both are configurable at the top of the script.
2. **Warn the user.** A small status chip in the corner turns amber and counts down, so a visitor who is still there can carry on; any activity resets the timer.
3. **End the conversation from the user's side.** When the countdown expires, the script sends a fixed exit phrase (`this conversation has ended` by default) into the AI Agent chat as a user message.
4. **Let Landbot do the rest.** That message matches an exit condition you have set up in the AI Agent, so the agent exits normally and your flow continues: data is stored and sent exactly as if the user had finished.

Because the exit happens through the AI Agent's own Outputs, there is no unofficial back door and nothing to break when Landbot changes the agent's internals.

### Sending the exit message reliably

The message is sent **SDK-first**: the script uses Landbot's own SDK (`sendMessage` / `core.send`) where it can. If that isn't available it falls back, in order, to typing into the chat input as a user would (using the native value setter and real input events so the chat's controlled input accepts it), to a `postMessage` bridge to the parent page, and finally to setting custom-data flags and showing the message in the chat. That keeps it working across full-page bots, embedded bots and modal pop-ups.

The script also records telemetry as Landbot custom data (`activity_timer`, `last_activity_time`, `activity_count`, `timeout_triggered`, `session_duration` and others), which you can use in your flow or reporting.

### Why a modal script is needed for pop-up bots

For full-page bots the timer can see the chat directly. For bots launched in a modal (pop-up), the timer needs access to the chatbot's page elements to detect inactivity, so the **Dual Modal** script launches the bot in a way that gives the timer that access. The two scripts work in tandem.

### Other uses

- **Parent bots with nested bots.** Use the timer in a parent chatbot that jumps to nested bots: the parent can listen for the keyword sent in the timeout message and jump to the right place.
- **Third-party widgets.** The Dual Modal script's first modal (`myModal`) launches any third-party widget URL in an iframe. We used it for a custom AI assistant backed by a vector database with RAG (retrieval-augmented generation) responses.

---

## What's in the repo

| File | Purpose |
| --- | --- |
| `src/inactivity-timer.js` | Inactivity timer with countdown on the status chip; goes in the AI Agent bot |
| `src/dual-modal.js` | Goes in the parent bot. Launches (1) a third-party widget in `myModal` and (2) the AI Agent bot in a modal, and relays exit triggers between them |

## Setup

### 1. In the AI Agent bot (Design tab → Custom JS)

Paste `src/inactivity-timer.js`, including its `<script></script>` tags. Adjust `INACTIVITY_TIMEOUT`, `WARNING_TIMEOUT` and `EXIT_PHRASE` at the top if needed.

In the AI Agent block, add an **Output / exit condition** that fires when the user says `this conversation has ended` (or your own `EXIT_PHRASE`), and wire it to the blocks that store and send your data.

### 2. In the parent chatbot (Design tab → Custom JS)

Paste the **Dual Modal** script, including its `<script></script>` tags, then set:

- `aiIframe.src`: your **AI Agent bot URL** (replace `https://landbot.pro/v3/H-yourbotcode/index.html`)
- `iframe.src`: your **third-party widget URL** (replace `https://yourdomainappurl`)

### 3. Open the modals from your Landbot flows

Add a Code block with one of:

```js
this.window.openModal();       // External app / third-party widget modal (myModal)
this.window.openSalesAgent();  // AI Sales Agent modal
this.window.openAiAgent();     // Alias for openSalesAgent
```

## Key features

**Smart message handling**
- Listens for inactivity timeout messages from the AI Agent iframe
- Sends the exit message SDK-first, with a fallback input simulation
- Closes the AI Sales Agent modal automatically when the conversation ends
- Handles `landbot_request_modal_close` messages for a clean shutdown

**Independent operation**
- Both modals work independently of each other
- ESC closes whichever modal is open
- Separate z-index levels prevent stacking conflicts

**Robust error handling**
- Verbose console logging for debugging and telemetry
- Iframe load/error detection with console output
- Proper clean-up on close, including resetting the iframe `src`

## Known limitations

- The `postMessage` bridge uses `'*'` as the target origin, and the timer's message listener does not check the sender's origin. For high-security deployments, restrict both to your own and Landbot's domains.
- The status chip is visible to visitors and its click-for-status uses `alert()`; hide or restyle it for production if you prefer.
- The DOM fallbacks rely on Landbot's current page structure and may need updating if Landbot changes its widget markup. The SDK route is preferred for that reason.

---

## About the author

**Oliver Chapple** builds AI-driven workflow automation. Founder of Webdadi (PropTech SaaS, 16 years, 500+ estate agents, exited 2025), where he was hands-on with the AI chatbot, vector-database and integration work. Now runs [aiassists.me](https://aiassists.me), developing ideas and technology into MVPs.

Other public work:
- [Integrating Confluence with a Landbot + OpenAI chatbot](https://community.atlassian.com/forums/discussion/858605/integrate-confluence-with-chatbot) (Atlassian Community)
- [Original Landbot Community post](https://community.landbot.io/c/formulas/inactivity-timer-for-the-new-ai-agent-so-you-get-sent-the-data-captured-without-losing-it-if-a-user-doesn-t-complete-a-convo)

## Licence

MIT © Oliver Chapple. Free to use and adapt; please keep the credit.
