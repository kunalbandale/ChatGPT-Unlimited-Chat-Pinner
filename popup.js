// popup.js
const STORAGE_KEY = "pinnedChats";

async function getPinned() {
  try {
    const data = await chrome.storage.local.get({ [STORAGE_KEY]: [] });
    return data[STORAGE_KEY] || [];
  } catch (error) {
    console.error("Error getting pinned chats in popup:", error);
    return [];
  }
}

function render(items) {
  const root = document.getElementById("list");
  root.innerHTML = "";
  if (!items || items.length === 0) {
    root.innerHTML = "<div>No pinned chats</div>";
    return;
  }
  for (const it of items) {
    const div = document.createElement("div");
    div.className = "item";
    div.innerHTML = `<div class="title" title="${it.title}">${it.title}</div>
      <div style="display:flex;gap:6px">
        <button data-url="${it.url}" class="open">Open</button>
        <button data-id="${it.id}" class="unpin">Unpin</button>
      </div>`;
    root.appendChild(div);
  }
  root.querySelectorAll(".open").forEach(b => b.addEventListener("click", (e) => {
    const url = e.target.dataset.url;
    if (url) chrome.tabs.create({ url });
    window.close();
  }));
  root.querySelectorAll(".unpin").forEach(b => b.addEventListener("click", async (e) => {
    const id = e.target.dataset.id;
    let list = await getPinned();
    list = list.filter(i => i.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEY]: list });
    render(list);
  }));
}

(async () => {
  try {
    const items = await getPinned();
    render(items);
  } catch (error) {
    console.error("Error initializing popup:", error);
    document.getElementById("list").innerHTML = "<div>Error loading pinned chats</div>";
  }
})();
