const go = document.getElementById("go");
const statusEl = document.getElementById("status");
const limitEl = document.getElementById("limit");

function show(s) {
  if (!s || s.state === "idle") { statusEl.textContent = ""; go.disabled = false; return; }
  go.disabled = s.state === "running";
  if (s.state === "running") statusEl.textContent = s.text || "Exporting…";
  if (s.state === "error") statusEl.textContent = `Export failed: ${s.error}\nMake sure you are logged in to tipsy.chat, then try again.`;
  if (s.state === "done") statusEl.textContent = `Exported ${s.count} of ${s.total} characters.\nSaved ${s.zipName} and ${s.markdownName} to your downloads.`;
}

async function tipsyTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url?.startsWith("https://tipsy.chat/") ? tab : null;
}

chrome.runtime.onMessage.addListener((msg) => { if (msg?.type === "tipsy-export-status") show(msg.status); });

(async () => {
  const tab = await tipsyTab();
  if (!tab) {
    go.textContent = "Open tipsy.chat";
    go.onclick = () => chrome.tabs.create({ url: "https://tipsy.chat/" });
    statusEl.textContent = "Open tipsy.chat and log in, then click the extension again.";
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: "tipsy-export-get" }).then(show).catch(() => {
    statusEl.textContent = "Reload the tipsy.chat tab once, then try again.";
  });
  go.onclick = async () => {
    show({ state: "running", text: "Starting…" });
    try {
      show(await chrome.tabs.sendMessage(tab.id, { type: "tipsy-export-start", limit: limitEl.value }));
    } catch (e) {
      show({ state: "error", error: "Reload the tipsy.chat tab once, then try again." });
    }
  };
})();
