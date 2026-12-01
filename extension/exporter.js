(() => {
  const API = "https://api.tipsy.chat/api/v1";

  async function call(path, body) {
    const res = await fetch(`${API}/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", platform: "pc_web" },
      body: JSON.stringify(body || {}),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.code !== 0) throw new Error(`${path}: ${json?.msg || res.status}`);
    return json.data;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function listCreated() {
    const all = [];
    for (let page = 0, pages = 1; page < pages && page < 50; page++) {
      const data = await call("user/created/list", { page, size: 200, review_stage: "all", types: ["character"], language_code: "en" });
      pages = Number.isSafeInteger(data.total_pages) ? data.total_pages : 1;
      for (const item of data.list || []) if (item.item_type === "character" && item.character) all.push(item);
    }
    return all;
  }

  const chats = (item) => Number(item.character?.stats?.total_messages ?? item.character?.total_messages ?? 0);

  function toCardJson(detail, rank) {
    const c = detail.character || {};
    const stats = detail.stats || {};
    const tags = (c.tags || []).map((t) => t.desc || t.alias).filter(Boolean);
    return {
      charNickname: c.nickname || "",
      charGender: c.gender || "",
      charShortDescribe: c.introduction || c.card_tagline || "",
      charLongDescribe: detail.background ?? c.background ?? "",
      charGreeting: c.greeting || "",
      charScenario: c.scenario || "",
      charDialogStyle: Array.isArray(c.dialog_style) ? c.dialog_style.map((t) => ({ role: t.role || "all", message: t.message || t.content || "" })) : [],
      replyRequirement: detail.custom_prompt?.reply_requirement || "",
      authorNote: c.author_note || "",
      alternateGreetings: (Array.isArray(c.alternate_greetings) ? c.alternate_greetings : Array.isArray(c.greetings) ? c.greetings.slice(1) : []).map((g) => (typeof g === "string" ? g : g?.content || g?.message || "")).filter(Boolean),
      charIsPublic: !!c.is_public,
      tags,
      tipsy: {
        rank,
        characterId: c.character_id,
        url: `https://tipsy.chat/chat/${c.character_id}`,
        totalMessages: Number(stats.total_messages || 0),
        likes: Number(stats.like_counts || 0),
        nsfw: !!c.nsfw,
        characterType: c.character_type,
        language: c.lang || "",
        imageUrl: detail.origin_image_url || c.image_url || "",
        avatarUrl: c.face_url || "",
        exportedAt: new Date().toISOString(),
      },
    };
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes, crc = 0xffffffff) {
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return crc;
  }
  const finishCrc = (c) => (c ^ 0xffffffff) >>> 0;

  function base64Utf8(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function withCardChunk(png, keyword, text) {
    const data = new TextEncoder().encode(`${keyword}\0${text}`);
    const type = new TextEncoder().encode("tEXt");
    const chunk = new Uint8Array(12 + data.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length);
    chunk.set(type, 4);
    chunk.set(data, 8);
    view.setUint32(8 + data.length, finishCrc(crc32(data, crc32(type))));
    const ihdrEnd = 8 + 12 + new DataView(png.buffer, png.byteOffset).getUint32(8);
    const out = new Uint8Array(png.length + chunk.length);
    out.set(png.subarray(0, ihdrEnd), 0);
    out.set(chunk, ihdrEnd);
    out.set(png.subarray(ihdrEnd), ihdrEnd + chunk.length);
    return out;
  }

  const MAX_SIDE = 1600;
  async function imageAsPng(url) {
    let bitmap;
    if (url) {
      try {
        const res = await fetch(url, { credentials: "omit" });
        if (res.ok) bitmap = await createImageBitmap(await res.blob());
      } catch {}
    }
    const scale = bitmap ? Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height)) : 1;
    const w = bitmap ? Math.max(1, Math.round(bitmap.width * scale)) : 400;
    const h = bitmap ? Math.max(1, Math.round(bitmap.height * scale)) : 600;
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (bitmap) ctx.drawImage(bitmap, 0, 0, w, h);
    else {
      ctx.fillStyle = "#222";
      ctx.fillRect(0, 0, w, h);
    }
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), hasImage: !!bitmap };
  }

  function zip(files) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const f of files) {
      const name = enc.encode(f.name);
      const crc = finishCrc(crc32(f.bytes));
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, f.bytes.length, true);
      lv.setUint32(22, f.bytes.length, true);
      lv.setUint16(26, name.length, true);
      local.set(name, 30);
      const cen = new Uint8Array(46 + name.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, f.bytes.length, true);
      cv.setUint32(24, f.bytes.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      cen.set(name, 46);
      parts.push(local, f.bytes);
      central.push(cen);
      offset += local.length + f.bytes.length;
    }
    const cenSize = central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cenSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: "application/zip" });
  }

  const safeName = (s) => (s || "character").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "character";

  function markdown(cards, account) {
    const lines = [
      `# Tipsy characters`,
      ``,
      `Account: ${account.nickname || ""} (${account.user_id || ""}) · exported ${new Date().toISOString()} · ${cards.length} characters, sorted by total chats.`,
      ``,
      `The ZIP holds one PNG character card per character (picture plus a base64 JSON "chara" text chunk), manifest.json with chats and example dialogue, and this summary.`,
      ``,
      `| # | Name | Chats | Public | File |`,
      `|---|---|---|---|---|`,
      ...cards.map((c) => `| ${c.json.tipsy.rank} | ${c.json.charNickname.replace(/\|/g, "/")} | ${c.json.tipsy.totalMessages} | ${c.json.charIsPublic ? "yes" : "no"} | ${c.file} |`),
      ``,
    ];
    for (const { json: j, file } of cards) {
      lines.push(`## ${j.tipsy.rank}. ${j.charNickname}`, ``);
      lines.push(`- Tipsy: ${j.tipsy.url}`, `- Chats: ${j.tipsy.totalMessages} · Likes: ${j.tipsy.likes} · Gender: ${j.charGender || "-"} · Public: ${j.charIsPublic ? "yes" : "no"} · NSFW: ${j.tipsy.nsfw ? "yes" : "no"}`);
      lines.push(`- Tags: ${j.tags.join(", ") || "-"}`, `- Card file: ${file}`, `- Image: ${j.tipsy.imageUrl || "-"}`, ``);
      const section = (title, body) => body && lines.push(`### ${title}`, ``, body, ``);
      section("Description", j.charShortDescribe);
      section("Opening", j.charGreeting);
      section("Background", j.charLongDescribe);
      section("Scenario", j.charScenario);
      section("Example dialogues", j.charDialogStyle.map((t) => `${t.role}: ${t.message}`).join("\n\n"));
      section("Reply setting", j.replyRequirement);
      section("Creator's note", j.authorNote);
    }
    return lines.join("\n");
  }

  function dialogueText(turns) {
    return turns.filter((t) => t.message).map((t) => `${t.role === "user" ? "{{user}}" : "{{char}}"}: ${t.message}`).join("\n");
  }

  function manifestFor(cards, account) {
    return {
      source: "tipsy",
      exportedAt: new Date().toISOString(),
      exporterVersion: chrome.runtime.getManifest().version,
      account: { userId: account.user_id || "", nickname: account.nickname || "" },
      cards: cards.map(({ json: j, file }) => ({
        file,
        name: j.charNickname,
        chats: j.tipsy.totalMessages,
        likes: j.tipsy.likes,
        isPublic: j.charIsPublic,
        exampleDialogues: j.charDialogStyle.length ? [dialogueText(j.charDialogStyle)] : [],
        alternateGreetings: j.alternateGreetings || [],
        authorNote: j.authorNote || "",
      })),
    };
  }

  async function run({ limit = 20, onProgress = () => {} } = {}) {
    onProgress({ step: "account" });
    const account = await call("user/info", {});
    if (!account?.user_id) throw new Error("Not logged in to Tipsy");
    onProgress({ step: "list" });
    const items = (await listCreated()).sort((a, b) => chats(b) - chats(a));
    const picked = items.slice(0, limit);
    const cards = [];
    const files = [];
    for (let i = 0; i < picked.length; i++) {
      const item = picked[i];
      onProgress({ step: "character", index: i + 1, total: picked.length, name: item.title });
      const detail = await call("user/created/detail", { item_id: item.item_id, item_type: "character", review_stage: "all" }).then((d) => d.character);
      const json = toCardJson(detail, i + 1);
      const { bytes, hasImage } = await imageAsPng(json.tipsy.imageUrl || json.tipsy.avatarUrl);
      json.tipsy.hasImage = hasImage;
      const file = `${String(i + 1).padStart(2, "0")}-${safeName(json.charNickname)}.png`;
      files.push({ name: file, bytes: withCardChunk(bytes, "chara", base64Utf8(JSON.stringify(json))) });
      cards.push({ json, file });
      await sleep(300);
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const summary = markdown(cards, account);
    const enc = new TextEncoder();
    files.push({ name: "manifest.json", bytes: enc.encode(JSON.stringify(manifestFor(cards, account), null, 2)) });
    files.push({ name: "_summary.md", bytes: enc.encode(summary) });
    return {
      account: { user_id: account.user_id, nickname: account.nickname },
      totalCreated: items.length,
      cards,
      zip: zip(files),
      zipName: `tipsy-characters-${stamp}.zip`,
      markdown: summary,
      markdownName: `tipsy-characters-${stamp}.md`,
    };
  }

  globalThis.TipsyExporter = { run, call };
})();
