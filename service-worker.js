// service-worker.js
// Minimal background service worker. Keeps extension ready for future background tasks.

chrome.runtime.onInstalled.addListener(async () => {
    console.log("Pinnable ChatGPT installed.");
    // initialize storage if not present
    try {
      const result = await chrome.storage.local.get({ pinnedChats: [] });
      if (!result.pinnedChats) {
        await chrome.storage.local.set({ pinnedChats: [] });
      }
    } catch (error) {
      console.error("Error initializing storage:", error);
    }
});

// Handle extension startup
chrome.runtime.onStartup.addListener(async () => {
    console.log("Pinnable ChatGPT started.");
    try {
      // Ensure storage is properly initialized
      const result = await chrome.storage.local.get({ pinnedChats: [] });
      if (!Array.isArray(result.pinnedChats)) {
        await chrome.storage.local.set({ pinnedChats: [] });
      }
    } catch (error) {
      console.error("Error during startup:", error);
    }
});

// Centralize updates to pinned chats with better error handling
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.type === "GET_PINNED") {
      chrome.storage.local.get({ pinnedChats: [] })
        .then(result => {
          // Ensure we always return an array
          const pinned = Array.isArray(result.pinnedChats) ? result.pinnedChats : [];
          sendResponse({ pinned, success: true });
        })
        .catch(error => {
          console.error("Error getting pinned chats:", error);
          sendResponse({ pinned: [], success: false, error: error.message });
        });
      // indicates async sendResponse
      return true;
    }
    
    if (message && message.type === "SET_PINNED") {
      chrome.storage.local.set({ pinnedChats: message.pinned })
        .then(() => {
          sendResponse({ success: true });
        })
        .catch(error => {
          console.error("Error setting pinned chats:", error);
          sendResponse({ success: false, error: error.message });
        });
      return true;
    }
});

// Note: chrome.runtime.onError is not available in Manifest V3
// Error handling is done through try-catch blocks in individual functions

// Note: chrome.tabs.onUpdated requires "tabs" permission which we don't have
// Content scripts are automatically injected via manifest.json content_scripts
  