// content-script.js — injected into WhatsApp Web
// Extracts messages from the DOM and returns them to the side panel.
//
// Tested against WhatsApp Web DOM as of April 2026.
// Key stable selectors:
//   div[role="row"]                    — each message row
//   .message-out / .message-in        — direction
//   div.copyable-text                 — wrapper with data-pre-plain-text="[time, date] Name: "
//   span[data-testid="selectable-text"] — actual message text

function extractMessages(scope, lastN) {
  // Find all message rows in the main panel
  const rows = document.querySelectorAll('#main div[role="row"]');

  if (!rows.length) {
    return { error: "WhatsApp message list not found. Please open a conversation first." };
  }

  const messages = [];

  rows.forEach((row) => {
    // Only process rows that contain an actual message bubble
    const isOutgoing = row.querySelector('.message-out') !== null;
    const isIncoming = row.querySelector('.message-in') !== null;
    if (!isOutgoing && !isIncoming) return;

    // data-pre-plain-text="[18:58, 4/18/2026] Aleš: "
    const copyableEl = row.querySelector('div.copyable-text[data-pre-plain-text]');
    if (!copyableEl) return;

    const prePlainText = copyableEl.getAttribute('data-pre-plain-text');
    const { time, date, sender } = parsPrePlainText(prePlainText);

    // Actual message text
    const textEl = row.querySelector('span[data-testid="selectable-text"]');
    const text = textEl ? textEl.textContent.trim() : "";
    if (!text) return;

    messages.push({ time, date, sender, text, direction: isOutgoing ? "out" : "in" });
  });

  if (messages.length === 0) {
    return { error: "No messages found in the current conversation." };
  }

  // Apply scope filter
  let filtered;

  if (scope === "unread") {
    // Unread divider: WhatsApp renders a row without .message-in/.message-out
    // that contains an unread count marker. We find its position by index.
    const allRows = [...document.querySelectorAll('#main div[role="row"]')];
    const unreadDividerIndex = allRows.findIndex((row) => {
      return !row.querySelector('.message-out') &&
             !row.querySelector('.message-in') &&
             row.textContent.includes('unread');
    });

    if (unreadDividerIndex === -1) {
      return { error: "No unread messages found." };
    }

    // Find which message index corresponds to after the divider
    let msgIndex = 0;
    for (let i = 0; i < allRows.length; i++) {
      if (i < unreadDividerIndex) {
        const hasMsg = allRows[i].querySelector('div.copyable-text[data-pre-plain-text]');
        if (hasMsg) msgIndex++;
      } else break;
    }
    filtered = messages.slice(msgIndex);

    if (filtered.length === 0) {
      return { error: "No unread messages found." };
    }

  } else if (scope === "today") {
    const todayStr = getTodayDateString();
    filtered = messages.filter((m) => m.date === todayStr);

    if (filtered.length === 0) {
      return { error: "No messages from today found." };
    }

  } else {
    // lastN
    filtered = messages.slice(-lastN);
  }

  return { messages: filtered };
}

// Parses data-pre-plain-text: "[18:58, 4/18/2026] Aleš: "
// Returns { time, date, sender }
function parsPrePlainText(raw) {
  if (!raw) return { time: "", date: "", sender: "" };

  // Match "[HH:MM, M/D/YYYY] Name: " or "[HH:MM, DD/MM/YYYY] Name: "
  const match = raw.match(/^\[([^\,]+),\s*([^\]]+)\]\s*(.*?):\s*$/);
  if (!match) return { time: raw, date: "", sender: "" };

  return {
    time: match[1].trim(),
    date: match[2].trim(),
    sender: match[3].trim(),
  };
}

// Returns today's date in the same format WhatsApp uses in data-pre-plain-text.
// WhatsApp uses locale-based format, e.g. "4/18/2026" (M/D/YYYY) in en-US.
function getTodayDateString() {
  const now = new Date();
  return `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
}

// Listen for messages from the side panel
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.type === "EXTRACT_MESSAGES") {
    const result = extractMessages(request.scope, request.lastN || 50);
    sendResponse(result);
  }
  return true;
});
