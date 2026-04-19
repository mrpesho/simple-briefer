# SimpleBriefer

A Chrome extension that summarizes WhatsApp Web conversations using Gemini Nano — Chrome's built-in, on-device AI. Your messages never leave your browser.

## Features

- Summarize the last N messages, unread messages, or today's messages
- Output language selector (English, Spanish, Japanese, or auto-detect)
- Copy summary as Markdown
- Fully private — no server, no API key, no data sent anywhere

## Requirements

- Google Chrome 131 or later
- Gemini Nano enabled (one-time setup, see below)

## Enable Gemini Nano

Gemini Nano is built into Chrome but needs to be turned on manually:

1. Open `chrome://flags/#optimization-guide-on-device-model` and set it to **Enabled BypassPerfRequirement**
2. Open `chrome://flags/#prompt-api-for-gemini-nano` and set it to **Enabled**
3. If available, open `chrome://flags/#summarizer-api-for-gemini-nano` and set it to **Enabled Multilingual**
4. Restart Chrome
5. Open DevTools on any page (`F12`), go to the **Console** tab, and trigger the model download:
   ```js
   await self.Summarizer.create()
   ```
6. Wait a few minutes for the model to download (~1.7 GB). To check the status:
   ```js
   await self.LanguageModel.availability()  // or self.Summarizer.availability()
   // returns: 'downloadable' → 'downloading' → 'available'
   ```
7. Once the status is `'available'`, reload the extension at `chrome://extensions` and refresh the WhatsApp Web tab.

> If the model doesn't become available, go to `chrome://components`, find **Optimization Guide On Device Model**, and click **Check for update**. If it still doesn't work, fully quit and restart Chrome.

You only need to do this once.

## Installation

1. Clone or download this repository
2. Open `chrome://extensions`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked** and select the project folder

## Usage

1. Open [WhatsApp Web](https://web.whatsapp.com) and open a conversation
2. Click the SimpleBriefer icon in the Chrome toolbar (or press `Alt+S`)
3. Choose what to summarize and the output language
4. Click **Summarize**

## License

MIT
