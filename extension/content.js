(() => {
  if (window.__tipsyCharacterExporter) return;
  window.__tipsyCharacterExporter = true;

  let running = null;
  let last = { state: "idle" };

  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  function setStatus(next) {
    last = next;
    if (button) {
      button.textContent = next.state === "running" ? next.text || "Exporting…" : next.state === "done" ? `Exported ${next.count} ✓` : next.state === "error" ? "Export failed — retry" : "Export my characters";
      button.title = next.state === "error" ? next.error : "Download your Tipsy characters as a ZIP of character cards";
    }
    chrome.runtime.sendMessage({ type: "tipsy-export-status", status: next }).catch(() => {});
  }

  async function exportNow(limit) {
    if (running) return running;
    setStatus({ state: "running", text: "Reading account…" });
    running = TipsyExporter.run({
      limit,
      onProgress: (p) => setStatus({ state: "running", text: p.step === "character" ? `Character ${p.index}/${p.total}…` : p.step === "list" ? "Listing characters…" : "Reading account…" }),
    })
      .then(async (result) => {
        save(result.zip, result.zipName);
        save(new Blob([result.markdown], { type: "text/markdown" }), result.markdownName);
        const status = { state: "done", count: result.cards.length, total: result.totalCreated, zipName: result.zipName, markdownName: result.markdownName, names: result.cards.map((c) => c.json.charNickname) };
        setStatus(status);
        return status;
      })
      .catch((error) => {
        const status = { state: "error", error: String(error?.message || error) };
        setStatus(status);
        return status;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type === "tipsy-export-start") {
      exportNow(Math.max(1, Math.min(200, Number(msg.limit) || 20))).then(reply);
      return true;
    }
    if (msg?.type === "tipsy-export-get") reply(last);
    return false;
  });

  let button = null;
  function mountButton() {
    if (button || !document.body) return;
    button = document.createElement("button");
    button.type = "button";
    button.textContent = "Export my characters";
    Object.assign(button.style, {
      position: "fixed", right: "16px", bottom: "16px", zIndex: 2147483647, padding: "10px 14px", borderRadius: "999px",
      border: "none", background: "#ec4899", color: "#fff", font: "600 13px/1 system-ui, sans-serif", cursor: "pointer",
      boxShadow: "0 4px 14px rgba(0,0,0,.25)",
    });
    button.addEventListener("click", () => exportNow(20));
    document.body.appendChild(button);
  }

  const onEditPage = () => /\/(create|edit)(\/|\?|$)/.test(location.pathname + location.search) || /tab=Characters/.test(location.search);
  const sync = () => (onEditPage() ? mountButton() : (button?.remove(), (button = null)));
  sync();
  let lastPath = location.href;
  setInterval(() => {
    if (location.href !== lastPath) {
      lastPath = location.href;
      sync();
    }
  }, 1000);
})();
