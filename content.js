
// ---------------------------- Storage Utilities ----------------------------
const STORAGE_KEY = "pinnedChats";

/** Check if Chrome extension APIs are available */
function isChromeExtensionAvailable() {
  return typeof chrome !== 'undefined' && 
         chrome.runtime && 
         chrome.storage && 
         chrome.storage.local;
}

/** Get value from storage with default */
function storageGet(key, defaultValue) {
  return new Promise((resolve) => {
    // Check if Chrome extension APIs are available
    if (!isChromeExtensionAvailable()) {
      // Chrome extension APIs not available, using localStorage fallback
      try {
        const stored = localStorage.getItem(`cgpt_pinner_${key}`);
        const result = stored ? JSON.parse(stored) : defaultValue;
        resolve(result);
      } catch (e) {
        // localStorage fallback error
        resolve(defaultValue);
      }
      return;
    }
    
    try {
      chrome.storage.local.get({ [key]: defaultValue }, (result) => {
        if (chrome.runtime.lastError) {
          console.error("Storage get error:", chrome.runtime.lastError);
          resolve(defaultValue);
        } else {
          resolve(result ? result[key] : defaultValue);
        }
      });
    } catch (e) {
      console.error("Storage get exception:", e);
      resolve(defaultValue);
    }
  });
}

/** Set value in storage */
function storageSet(key, value) {
  return new Promise((resolve, reject) => {
    // Check if Chrome extension APIs are available
    if (!isChromeExtensionAvailable()) {
      // Chrome extension APIs not available, using localStorage fallback
      try {
        localStorage.setItem(`cgpt_pinner_${key}`, JSON.stringify(value));
        resolve();
      } catch (e) {
        // localStorage fallback error
        reject(e);
      }
      return;
    }
    
    try {
      chrome.storage.local.set({ [key]: value }, () => {
        if (chrome.runtime.lastError) {
          console.error("Storage set error:", chrome.runtime.lastError);
          reject(chrome.runtime.lastError);
        } else {
          resolve();
        }
      });
    } catch (e) {
      console.error("Storage set exception:", e);
      reject(e);
    }
  });
}

async function getPinned() {
  try {
    return await storageGet(STORAGE_KEY, []);
  } catch (error) {
    console.error("Error getting pinned chats:", error);
    return [];
  }
}

async function setPinned(list) {
  try {
    await storageSet(STORAGE_KEY, list);
  } catch (error) {
    console.error("Error setting pinned chats:", error);
  }
}

/** Migrate data from localStorage to chrome.storage if needed */
async function migrateStorageData() {
  try {
    if (!isChromeExtensionAvailable()) {
      return; // No migration needed if Chrome APIs aren't available
    }
    
    // Check if we have data in localStorage that needs migration
    const localData = localStorage.getItem(`cgpt_pinner_${STORAGE_KEY}`);
    if (localData) {
      const parsedData = JSON.parse(localData);
      if (Array.isArray(parsedData) && parsedData.length > 0) {
        // Migrating data from localStorage to chrome.storage
        await setPinned(parsedData);
        localStorage.removeItem(`cgpt_pinner_${STORAGE_KEY}`);
        // Migration completed
      }
    }
  } catch (error) {
    console.error("Error during storage migration:", error);
  }
}

// ---------------------------- Utilities ----------------------------

/** Get chat id and URL from anchor */
function extractChatUrlAndIdFromAnchor(anchor) {
  if (!anchor) return null;
  const href = anchor.getAttribute("href") || anchor.href || "";
  const fullUrl = href.startsWith("http") ? href : new URL(href, location.origin).href;
  const m = fullUrl.match(/\/c\/([a-zA-Z0-9\-]+)/);
  const id = m ? m[1] : null;
  return { url: fullUrl, id };
}

/** Create element from HTML string */
function elFromHTML(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html.trim();
  return tmp.firstChild;
}

/** Safe DOM manipulation that doesn't interfere with React */
function safeInsertAfter(newNode, referenceNode) {
  try {
    if (referenceNode && referenceNode.parentNode) {
      referenceNode.parentNode.insertBefore(newNode, referenceNode.nextSibling);
      return true;
    }
    return false;
  } catch (e) {
    console.error("Safe insert failed:", e);
    return false;
  }
}

// ---------------------------- Pin Logic ----------------------------

async function isPinnedById(id) {
  if (!id) return false;
  const list = await getPinned();
  return list.some(item => item.id === id);
}

async function togglePin(chatInfo) {
  if (!chatInfo || !chatInfo.id) return;
  let list = await getPinned();
  const exists = list.findIndex(it => it.id === chatInfo.id);
  if (exists >= 0) {
    list.splice(exists, 1); // unpin
  } else {
    list.unshift({
      id: chatInfo.id,
      url: chatInfo.url,
      title: chatInfo.title || "Untitled Chat",
      addedAt: Date.now()
    });
  }
  await setPinned(list);
  renderPinnedList();
}

// ---------------------------- UI Rendering ----------------------------

async function renderPinnedList() {
  try {
    // Check for existing containers and remove duplicates
    const existingContainers = document.querySelectorAll("#cgpt-pinned-container");
    if (existingContainers.length > 1) {
              // Found duplicate containers, removing extras
      // Keep only the first one, remove the rest
      for (let i = 1; i < existingContainers.length; i++) {
        existingContainers[i].remove();
      }
    }
    
    let container = document.querySelector("#cgpt-pinned-container");
    if (!container) {
      // Wait for the page to be fully loaded and React to be stable
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const sidebar = document.querySelector("nav");
      if (!sidebar) {
        console.log("Sidebar not found, retrying in 2 seconds...");
        setTimeout(renderPinnedList, 2000);
        return;
      }
      
      // Double-check that no container was created while we were waiting
      container = document.querySelector("#cgpt-pinned-container");
      if (container) {
        // Container was created by another process, using existing one
      } else {
        // Create container with isolated styling to avoid conflicts
        container = document.createElement("div");
        container.id = "cgpt-pinned-container";
        container.setAttribute("data-extension-version", "1.0.0");
        container.style.cssText = `
          padding: 12px 8px;
          border-bottom: 1px solid rgba(255,255,255,0.1);
          margin-bottom: 12px;
          background-color: rgba(255,255,255,0.02);
          border-radius: 8px;
          margin: 8px;
          position: relative;
          z-index: 1;
          font-family: inherit;
        `;
        
        // Insert at the very beginning of the sidebar, before "New chat"
        const firstChild = sidebar.firstChild;
        if (firstChild) {
          sidebar.insertBefore(container, firstChild);
        } else {
          sidebar.appendChild(container);
        }
        
        // Created new pinned container
      }
    }

    const list = await getPinned();
    container.innerHTML = "<h3 style='font-size:16px;margin-bottom:12px;color:inherit;font-weight:600;text-align:center;'>ChatGPT Pinning Extension</h3>";

    if (!list.length) {
      container.innerHTML += "<div style='color:#888;font-size:12px;padding:4px 0;'>No pinned chats</div>";
      return;
    }

    list.forEach(item => {
      const el = elFromHTML(`<div style="margin:4px 0;padding:6px 8px;border-radius:6px;background:rgba(255,255,255,0.05);display:flex;align-items:center;justify-content:space-between;">
        <a href="${item.url}" style="color:inherit;text-decoration:none;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.title}</a>
        <button data-id="${item.id}" style="margin-left:8px;font-size:10px;background:none;border:none;color:#888;cursor:pointer;padding:2px 4px;border-radius:3px;">❌</button>
      </div>`);
      
      // Use event delegation to avoid conflicts with React
      const button = el.querySelector("button");
      if (button) {
        button.addEventListener("click", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          await togglePin(item);
        }, { passive: false });
      }
      
      container.appendChild(el);
    });
  } catch (error) {
    console.error("Error rendering pinned list:", error);
  }
}

// ---------------------------- Context Menu ----------------------------

function addPinButtons() {
  try {
    // Target specific sidebar conversation elements
    // ChatGPT uses various selectors for chat items in the sidebar
    const selectors = [
      'nav a[href*="/c/"]', // Main navigation links
      'nav [data-testid="conversation-turn-2"] a[href*="/c/"]', // Conversation items
      'nav [role="listitem"] a[href*="/c/"]', // List items
      'nav .flex a[href*="/c/"]', // Flex containers
      'nav .group a[href*="/c/"]', // Group containers
      'nav .relative a[href*="/c/"]', // Relative positioned items
      'nav .w-full a[href*="/c/"]', // Full width items
    ];
    
    // Combine all selectors to get all chat links in the sidebar
    let allChatLinks = [];
    selectors.forEach(selector => {
      const links = document.querySelectorAll(selector);
      allChatLinks = allChatLinks.concat(Array.from(links));
    });
    
    // Remove duplicates based on href
    const uniqueLinks = allChatLinks.filter((link, index, self) => 
      index === self.findIndex(l => l.href === link.href)
    );
    
    // Found chat links in sidebar
    
    uniqueLinks.forEach(anchor => {
      const info = extractChatUrlAndIdFromAnchor(anchor);
      if (!info || !info.id) return;
      
      // Check if this specific anchor already has a pin button
      const existingButton = anchor.nextElementSibling;
      if (existingButton && existingButton.classList.contains("pin-button")) {
        return; // Button already exists for this anchor
      }
      
      // Clean up any orphaned buttons in the same container
      const container = anchor.closest('nav') || anchor.parentElement;
      if (container) {
        const orphanedButtons = container.querySelectorAll(".pin-button");
        orphanedButtons.forEach(btn => {
          // Remove buttons that don't have a chat link as sibling
          const hasChatLinkSibling = btn.nextElementSibling?.href?.includes('/c/') || 
                                   btn.previousElementSibling?.href?.includes('/c/');
          if (!hasChatLinkSibling) {
            btn.remove();
          }
        });
      }
      
      const btn = document.createElement("button");
      btn.className = "pin-button";
      btn.textContent = "📌";
      btn.setAttribute("data-chat-id", info.id);
      btn.setAttribute("title", `Pin "${anchor.textContent.trim()}"`);
      btn.style.cssText = `
        margin-left: 4px;
        font-size: 12px;
        background: none;
        border: none;
        cursor: pointer;
        padding: 2px;
        border-radius: 3px;
        color: inherit;
        transition: all 0.2s ease;
        opacity: 0.8;
        display: inline-block;
        vertical-align: middle;
        line-height: 1;
        position: relative;
        z-index: 10;
      `;
      
      // Add hover effect
      btn.addEventListener("mouseenter", () => {
        btn.style.opacity = "1";
        btn.style.transform = "scale(1.1)";
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.opacity = "0.8";
        btn.style.transform = "scale(1)";
      });
      
      // Use event delegation and prevent propagation
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await togglePin({
          id: info.id,
          url: info.url,
          title: anchor.textContent.trim()
        });
      }, { passive: false });
      
      // Insert button after the anchor
      safeInsertAfter(btn, anchor);
    });
  } catch (error) {
    console.error("Error adding pin buttons:", error);
  }
}

// ---------------------------- Init ----------------------------

function initObserver() {
  try {
    // Use a more targeted observer that focuses on sidebar changes
    let observerTimeout;
    const observer = new MutationObserver((mutations) => {
      // Debounce the observer to avoid excessive calls
      clearTimeout(observerTimeout);
      observerTimeout = setTimeout(() => {
        // Check if any mutations involve sidebar navigation
        const hasRelevantChanges = mutations.some(mutation => {
          // Check if mutation is in the navigation area
          const target = mutation.target;
          const isInNav = target.closest('nav') || 
                         target.matches('nav') || 
                         target.closest('[role="navigation"]');
          
          if (!isInNav) return false;
          
          // Check added nodes for chat links or navigation items
          for (let node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              // Check if the node itself is a chat link
              if (node.matches && node.matches("a[href*='/c/']")) return true;
              // Check if the node contains chat links
              if (node.querySelector && node.querySelector("a[href*='/c/']")) return true;
              // Check for common navigation item patterns
              if (node.matches && (
                node.matches('[role="listitem"]') ||
                node.matches('.flex') ||
                node.matches('.group') ||
                node.matches('.relative')
              )) return true;
            }
          }
          
          // Check if attributes changed on navigation elements
          if (mutation.type === 'attributes' && 
              (mutation.attributeName === 'href' || mutation.attributeName === 'class')) {
            return true;
          }
          
          return false;
        });
        
        if (hasRelevantChanges) {
          addPinButtons();
        }
      }, 100); // Slightly longer debounce to avoid excessive calls
    });
    
    // Find the navigation element to observe
    const navElement = document.querySelector('nav') || 
                      document.querySelector('[role="navigation"]') || 
                      document.body;
    
    // Observe with targeted options
    observer.observe(navElement, { 
      childList: true, 
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'class', 'style'],
      characterData: false
    });
    
    // Also add a periodic check as backup, but less frequent
    setInterval(() => {
      addPinButtons();
    }, 3000); // Check every 3 seconds as backup
    
    // MutationObserver initialized for sidebar changes
    
  } catch (error) {
    console.error("Error initializing observer:", error);
  }
}

// Global flag to prevent multiple initializations
let extensionInitialized = false;

(async function init() {
  try {
    // Prevent multiple initializations
    if (extensionInitialized) {
      console.log("🔧 Extension already initialized, skipping...");
      return;
    }
    
    // Initializing ChatGPT Pinner extension
    
    // Check if we're on the right domain
    if (!window.location.hostname.includes('chat.openai.com') && !window.location.hostname.includes('chatgpt.com')) {
      // Not on ChatGPT domain, extension may not work properly
    }
    
    // Check Chrome extension availability
    if (!isChromeExtensionAvailable()) {
      // Chrome extension APIs not available, using localStorage fallback
    }
    
    // Migrate any existing data
    await migrateStorageData();
    
    // Wait for the page to be fully loaded before initializing
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => {
          initObserver();
          renderPinnedList();
          addPinButtons(); // Initial button addition
        }, 1000);
      });
    } else {
      // Page already loaded, wait a bit for React to stabilize
      setTimeout(() => {
        initObserver();
        renderPinnedList();
        addPinButtons(); // Initial button addition
      }, 1000);
    }
    
    // Multiple initialization attempts to catch different loading scenarios
    const initAttempts = [2000, 4000, 6000, 10000];
    initAttempts.forEach(delay => {
      setTimeout(() => {
        // Clean up any duplicate containers first
        const existingContainers = document.querySelectorAll("#cgpt-pinned-container");
        if (existingContainers.length > 1) {
          console.log(`Found ${existingContainers.length} duplicate containers, cleaning up...`);
          for (let i = 1; i < existingContainers.length; i++) {
            existingContainers[i].remove();
          }
        }
        addPinButtons();
        renderPinnedList();
      }, delay);
    });
    
    // ChatGPT Pinner extension initialized successfully
    extensionInitialized = true;
    

    

    
    // Add scroll event listener for sidebar to catch dynamically loaded chats
    const handleSidebarScroll = () => {
      // Debounce scroll events
      clearTimeout(window.scrollTimeout);
      window.scrollTimeout = setTimeout(() => {
        addPinButtons();
      }, 200);
    };
    
    // Listen for scroll events on the sidebar
    const navElement = document.querySelector('nav');
    if (navElement) {
      navElement.addEventListener('scroll', handleSidebarScroll, { passive: true });
      // Scroll listener added to sidebar
    }
    
    // Also listen for scroll on the main document in case sidebar scroll is captured there
    document.addEventListener('scroll', handleSidebarScroll, { passive: true });
    
  } catch (error) {
    console.error("❌ Error initializing extension:", error);
  }
})();

