// background.js — service worker
// Handles keyboard shortcut and toolbar button click to open the side panel.

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "open-sidepanel") {
    chrome.sidePanel.open({ tabId: tab.id });
  }
});
