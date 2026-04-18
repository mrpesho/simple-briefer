// sidepanel.js — side panel logic
// Handles UI interactions, message extraction via content script, and AI summarization.
//
// Chrome 147+ API surface:
//   self.Summarizer  — purpose-built summarization API
//   self.LanguageModel — general prompt API (fallback)

// ── DOM refs ──────────────────────────────────────────────────────────────────
const aiStatusEl    = document.getElementById("ai-status");
const controlsEl    = document.getElementById("controls");
const scopeEl       = document.getElementById("scope");
const lastNFieldEl  = document.getElementById("lastN-field");
const lastNEl       = document.getElementById("lastN");
const summarizeBtn  = document.getElementById("summarize-btn");
const outputSection = document.getElementById("output-section");
const outputMetaEl  = document.getElementById("output-meta");
const summaryTextEl = document.getElementById("summary-text");
const copyBtn       = document.getElementById("copy-btn");
const loadingEl     = document.getElementById("loading");
const errorMsgEl    = document.getElementById("error-msg");
const setupGuideEl  = document.getElementById("setup-guide");

// ── AI availability check ─────────────────────────────────────────────────────
async function checkAiAvailability() {
  // Chrome 147+ exposes self.Summarizer and self.LanguageModel as top-level globals.
  // Older builds used self.ai.summarizer / self.ai.languageModel.
  const api = getAiApi();

  if (!api) {
    showSetupGuide();
    return false;
  }

  try {
    const status = await api.availability();

    if (status === "unavailable") {
      showSetupGuide();
      return false;
    }

    if (status === "downloadable" || status === "downloading") {
      showNotice(
        status === "downloading"
          ? "Gemini Nano is downloading (~1.7 GB). Please wait and try again in a few minutes."
          : "Gemini Nano model needs to download first. Click Summarize to trigger the download, then wait a few minutes."
      );
      // Still allow the UI — the create() call will trigger/await the download.
    }

    return true;
  } catch {
    showSetupGuide();
    return false;
  }
}

// Returns the best available AI API object, or null if none is found.
function getAiApi() {
  if (typeof self.Summarizer !== "undefined") return self.Summarizer;
  if (self.ai?.summarizer)                    return self.ai.summarizer;
  return null;
}

function showSetupGuide() {
  controlsEl.classList.add("hidden");
  setupGuideEl.classList.remove("hidden");
}

function showNotice(msg) {
  aiStatusEl.textContent = msg;
  aiStatusEl.classList.remove("hidden");
}

function hideNotice() {
  aiStatusEl.classList.add("hidden");
}

// ── Scope selector ────────────────────────────────────────────────────────────
scopeEl.addEventListener("change", () => {
  lastNFieldEl.classList.toggle("hidden", scopeEl.value !== "lastN");
});

// ── Summarize ─────────────────────────────────────────────────────────────────
summarizeBtn.addEventListener("click", runSummarize);

async function runSummarize() {
  clearOutput();
  hideNotice();
  setLoading(true);

  try {
    // 1. Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });


    if (!tab || !tab.url?.includes("web.whatsapp.com")) {
      showError("Please open a WhatsApp Web conversation first.");
      return;
    }

    // 2. Extract messages from the page via content script
    const scope = scopeEl.value;
    const lastN = parseInt(lastNEl.value, 10) || 50;

    let result;
    try {
      result = await chrome.tabs.sendMessage(tab.id, {
        type: "EXTRACT_MESSAGES",
        scope,
        lastN,
      });
    } catch {
      showError("Could not connect to WhatsApp Web. Try refreshing the page and reopening the panel.");
      return;
    }

    if (result.error) {
      showError(result.error);
      return;
    }

    const { messages } = result;
    if (!messages || messages.length === 0) {
      showError("No messages found to summarize.");
      return;
    }

    // 3. Format messages for the AI
    const formattedText = formatMessagesForAI(messages);

    // 4. Summarize with on-device AI
    const summary = await summarizeWithAI(formattedText);

    // 5. Show result
    const scopeLabel = getScopeLabel(scope, messages.length);
    showSummary(summary, scopeLabel);

  } catch (err) {
    showError("Something went wrong: " + err.message);
  } finally {
    setLoading(false);
  }
}

function formatMessagesForAI(messages) {
  return messages
    .map((m) => {
      const who = m.direction === "out" ? "Me" : "Them";
      const time = m.time ? ` [${m.time}]` : "";
      return `${who}${time}: ${m.text}`;
    })
    .join("\n");
}

async function summarizeWithAI(text) {
  // Gemini Nano has a limited context window — truncate to most recent content.
  const maxChars = 12000;
  const truncated = text.length > maxChars
    ? "[Earlier messages omitted]\n...\n" + text.slice(-maxChars)
    : text;

  const api = getAiApi();

  if (!api) {
    throw new Error("On-device AI is not available. Please check the setup guide.");
  }

  // self.Summarizer API (Chrome 147+)
  if (typeof self.Summarizer !== "undefined") {
    const summarizer = await self.Summarizer.create({
      format: "plain-text",
      length: "medium",
      outputLanguage: "en",
    });
    const result = await summarizer.summarize(truncated);
    summarizer.destroy();
    return result;
  }

  // Fallback: self.ai.summarizer (older Chrome builds)
  const summarizer = await self.ai.summarizer.create({
    type: "tl;dr",
    format: "plain-text",
    length: "medium",
  });
  const result = await summarizer.summarize(truncated);
  summarizer.destroy();
  return result;
}

// ── Output helpers ────────────────────────────────────────────────────────────
function getScopeLabel(scope, count) {
  if (scope === "unread") return `${count} unread message${count !== 1 ? "s" : ""}`;
  if (scope === "today")  return `${count} message${count !== 1 ? "s" : ""} from today`;
  return `Last ${count} message${count !== 1 ? "s" : ""}`;
}

function showSummary(text, meta) {
  outputMetaEl.textContent = meta;
  summaryTextEl.textContent = text;
  outputSection.classList.remove("hidden");
}

function clearOutput() {
  outputSection.classList.add("hidden");
  errorMsgEl.classList.add("hidden");
  errorMsgEl.textContent = "";
  summaryTextEl.textContent = "";
}

function showError(msg) {
  errorMsgEl.textContent = msg;
  errorMsgEl.classList.remove("hidden");
}

function setLoading(on) {
  loadingEl.classList.toggle("hidden", !on);
  summarizeBtn.disabled = on;
}

// ── Copy button ───────────────────────────────────────────────────────────────
copyBtn.addEventListener("click", async () => {
  const text = summaryTextEl.textContent;
  if (!text) return;
  await navigator.clipboard.writeText(text);
  copyBtn.textContent = "Copied!";
  setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
});

// ── Init ──────────────────────────────────────────────────────────────────────
checkAiAvailability();
