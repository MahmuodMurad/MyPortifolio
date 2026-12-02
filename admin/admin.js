/* Portfolio dashboard.
 * Loads site/data.js from GitHub, edits it with generated forms, and publishes every change
 * (text + uploaded images/files) as ONE commit through the GitHub Git Data API.
 * A GitHub Action (.github/workflows/deploy.yml) then copies site/ to the Pages branch.
 * Nothing runs on a server: the token stays in this browser and only talks to api.github.com. */
(() => {
  "use strict";

  /* ================= helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else if (k in el && k !== "list" && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const getAt = (obj, path) => path.reduce((o, k) => (o == null ? o : o[k]), obj);
  const setAt = (obj, path, val) => {
    let o = obj;
    path.slice(0, -1).forEach((k, i) => {
      if (o[k] == null || typeof o[k] !== "object") o[k] = typeof path[i + 1] === "number" ? [] : {};
      o = o[k];
    });
    o[path[path.length - 1]] = val;
  };
  const ago = (t) => {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} days ago`;
  };
  const toast = (msg, kind = "", ms = 5000) => {
    const t = h("div", { class: `toast ${kind}`, html: msg });
    $("#toasts").append(t);
    setTimeout(() => t.remove(), ms);
  };

  /* ================= config + state ================= */
  const CFG_KEY = "cv-admin-config", TOKEN_KEY = "cv-admin-token", DRAFT_KEY = "cv-admin-draft";
  const DEFAULTS = { owner: "MahmuodMurad", repo: "MyPortifolio", branch: "myportifolio", dir: "site" };
  let cfg = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(CFG_KEY) || "{}") };
  let token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";

  let data = null;        // the content being edited
  let original = "";      // JSON of the last loaded/published version
  let baseSha = "";       // blob sha of data.js we started from (to detect outside edits)
  let pending = {};       // uploads not yet published: key -> { path, dataUrl }
  let tab = "profile";
  const openItems = new Set(); // which collapsible items are open (by path)

  /* ================= GitHub API ================= */
  const API = "https://api.github.com";
  const repoPath = () => `/repos/${cfg.owner}/${cfg.repo}`;
  const inSite = (p) => (cfg.dir ? cfg.dir.replace(/\/+$/, "") + "/" : "") + p;
  async function gh(path, opts = {}) {
    const res = await fetch(API + path, {
      method: opts.method || "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(opts.body ? { "Content-Type": "application/json" } : {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store"
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { msg = (await res.json()).message || msg; } catch { /* keep statusText */ }
      const err = new Error(`${res.status}: ${msg}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }
  const b64ToText = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

  const HEADER = "// Portfolio content. Managed from the dashboard at /admin — or edit by hand.\n// Everything after the assignment below must stay valid JSON.\n";
  const parseDataJs = (text) => {
    const m = text.match(/^window\.CV\s*=\s*/m);
    if (!m) throw new Error("data.js has an unexpected format");
    return JSON.parse(text.slice(m.index + m[0].length).trim().replace(/;\s*$/, ""));
  };
  const buildDataJs = (d) => `${HEADER}window.CV = ${JSON.stringify(d, null, 2)};\n`;

  /* ================= draft (autosave + preview) ================= */
  const isDirty = () => JSON.stringify(data) !== original || Object.keys(pending).length > 0;
  let draftTimer = 0, quotaWarned = false;
  function saveDraft() {
    if (!data) return;
    if (!isDirty()) { localStorage.removeItem(DRAFT_KEY); return; }
    const images = {}, paths = {};
    for (const [k, v] of Object.entries(pending)) { images[k] = v.dataUrl; paths[k] = v.path; }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, images, paths, baseSha, savedAt: Date.now() }));
    } catch {
      if (!quotaWarned) toast("Your browser storage is full, so this draft can't be auto-saved. Publish soon to keep it.", "err", 9000);
      quotaWarned = true;
    }
  }
  const changed = () => {
    updateStatus();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 400);
  };
  const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; } };

  function updateStatus() {
    const dirty = isDirty();
    const st = $("#status");
    st.textContent = dirty ? "Unpublished changes" : "Everything is published";
    st.classList.toggle("dirty", dirty);
    $("#publishBtn").disabled = !dirty;
    $("#discardBtn").disabled = !dirty;
  }

  /* ================= images & files ================= */
  const imgSrc = (name) => (pending[name] ? pending[name].dataUrl : `../img/${encodeURIComponent(name)}.webp`);
  const SIZES = { phone: { w: 480 }, wide: { w: 960, ratio: 0.75 }, square: { w: 560 } };

  async function processImage(file, kind) {
    const bmp = await createImageBitmap(file);
    const spec = SIZES[kind] || SIZES.phone;
    let sw = bmp.width, sh = bmp.height;
    if (spec.ratio && sh > sw * spec.ratio) sh = Math.round(sw * spec.ratio); // keep the top of very tall pages
    const scale = Math.min(1, spec.w / sw);
    const c = document.createElement("canvas");
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, sw, sh, 0, 0, c.width, c.height);
    let url = c.toDataURL("image/webp", 0.82);
    // Older Safari can't encode WebP; JPEG bytes in a .webp file still display (browsers sniff image data).
    if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", 0.85);
    return url;
  }
  async function addImages(files, kind, prefix) {
    const names = [];
    for (const f of files) {
      if (!f.type.startsWith("image/")) { toast(`${esc(f.name)} is not an image`, "err"); continue; }
      try {
        const name = `${slug(prefix)}-${uid()}`;
        pending[name] = { path: `img/${name}.webp`, dataUrl: await processImage(f, kind) };
        names.push(name);
      } catch (e) { toast(`Couldn't read ${esc(f.name)}: ${esc(e.message)}`, "err"); }
    }
    return names;
  }
  const readAsDataUrl = (file) => new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result); r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  // every string used anywhere in the content (to skip uploads that were removed again)
  const usedStrings = () => {
    const out = new Set();
    const walk = (v) => {
      if (typeof v === "string") out.add(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(data);
    return out;
  };

  /* ================= schema ================= */
  const T = (key, label, o = {}) => ({ type: "text", key, label, ...o });
  const TA = (key, label, o = {}) => ({ type: "textarea", key, label, full: true, ...o });
  const B = (key, label, o = {}) => ({ type: "bool", key, label, ...o });
  const U = (key, label, o = {}) => ({ type: "text", key, label, placeholder: "https://…", ...o });
  const SECTION = [T("kicker", "Small label above"), T("title", "Heading"), T("accent", "Heading — highlighted part"), TA("text", "Intro text", { rows: 2 })];

  const TABS = [
    { id: "profile", icon: "👤", title: "Profile & links", desc: "Your name, photo, contact details and resume.", groups: [
      { title: "Profile", path: ["profile"], fields: [
        T("name", "Full name"), T("shortName", "Short name (top-left logo)"),
        T("role", "Title"), T("location", "Location"),
        T("email", "Email"), T("phone", "Phone"),
        B("available", "Show the green “available” dot"),
        { type: "image", key: "photo", label: "Photo", kind: "square", prefix: "profile", full: true }
      ] },
      { title: "Links", path: ["links"], fields: [
        U("linkedin", "LinkedIn"), U("github", "GitHub"), U("whatsapp", "WhatsApp link", { placeholder: "https://wa.me/20…" }),
        { type: "file", key: "cv", label: "Resume (PDF)", accept: "application/pdf,.pdf", prefix: "Mahmoud-Murad-CV", full: true }
      ] },
      { title: "Google & link previews", path: ["meta"], fields: [
        T("title", "Browser tab title", { full: true }), TA("description", "Description", { rows: 2 })
      ] }
    ] },

    { id: "hero", icon: "✨", title: "Hero", desc: "The first screen visitors see.", groups: [
      { title: "Headline", path: ["hero"], fields: [
        T("titleStart", "Headline start"), T("titleOutline", "Outlined word"),
        { type: "strings", key: "words", label: "Rotating words (third line)", full: true },
        TA("subtitle", "Subtitle", { rows: 2 }), T("subtitleBold", "Subtitle — bold part"), T("subtitleEnd", "Subtitle — ending"),
        T("ctaPrimary", "Main button"), T("ctaSecondary", "Second button")
      ] },
      { title: "Numbers", path: ["hero"], fields: [
        { type: "array", key: "stats", full: true, title: (s) => `${s.value ?? ""}${s.suffix || ""} — ${s.label || ""}`,
          newItem: () => ({ value: 0, suffix: "+", label: "New number" }),
          fields: [{ type: "number", key: "value", label: "Number (counts up)" }, T("suffix", "After the number (e.g. K+)"), T("label", "Label", { full: true })] }
      ] },
      { title: "Phones & floating labels", path: ["hero"], fields: [
        { type: "images", key: "phones", label: "Phone screenshots — left, center, right", kind: "phone", max: 3, prefix: "hero", full: true },
        { type: "strings", key: "chips", label: "Floating labels (up to 3)", max: 3, full: true }
      ] },
      { title: "Scrolling tech strip", path: [], fields: [
        { type: "csv", key: "marquee", label: "Words, separated by commas", full: true }
      ] }
    ] },

    { id: "projects", icon: "📱", title: "Projects", count: () => (data.projects || []).length, desc: "Add, edit, reorder or remove projects. The order here is the order on the site.", groups: [
      { title: "Projects", path: [], fields: [
        { type: "array", key: "projects", full: true, addLabel: "Add project",
          thumb: (p) => (p.images && p.images[0]) || (p.shots && p.shots[0]),
          title: (p) => p.name || "Untitled", sub: (p) => p.kind,
          newItem: () => ({ id: `project-${uid()}`, name: "New project", featured: false, isNew: true, kind: "", badge: "", tags: [], hue: 200, glyph: "", summary: "", points: [], tech: [], images: [], shots: [], links: [] }),
          fields: [
            T("name", "Name"), T("id", "ID", { hint: "short and unique, no spaces" }),
            T("kind", "Category line"), T("badge", "Badge text"),
            TA("summary", "Card summary", { rows: 2 }),
            { type: "strings", key: "points", label: "“What I did” bullets (in the popup)", long: true, full: true },
            { type: "csv", key: "tech", label: "Tech tags, separated by commas", full: true },
            { type: "tags", key: "tags", label: "Appears under these filters", full: true },
            { type: "hue", key: "hue", label: "Card color" }, T("glyph", "Icon/emoji (used when there are no images)"),
            B("featured", "Large card (featured)"), B("isNew", "Show “New” badge"),
            { type: "images", key: "images", label: "Phone screenshots", kind: "phone", prefixKey: "id", full: true },
            { type: "images", key: "shots", label: "Web / landscape screenshots (shown in a browser frame)", kind: "wide", prefixKey: "id", full: true },
            { type: "array", key: "links", label: "Store & demo links", full: true, addLabel: "Add link",
              title: (l) => l.label || "Link", sub: (l) => l.url,
              newItem: () => ({ label: "Google Play", url: "" }),
              fields: [T("label", "Button text"), U("url", "Link")] }
          ] }
      ] },
      { title: "Section heading", path: ["sections", "work"], fields: SECTION },
      { title: "Filter buttons", path: [], fields: [
        { type: "array", key: "filters", full: true, addLabel: "Add filter",
          title: (f) => f.label || "Filter", sub: (f) => f.id,
          newItem: () => ({ id: `filter-${uid()}`, label: "New filter" }),
          fields: [T("label", "Button text"), T("id", "ID", { hint: "projects are tagged with this" })] }
      ] }
    ] },

    { id: "about", icon: "🙋", title: "About", desc: "Your story, how you work and the highlight cards.", groups: [
      { title: "Section heading", path: ["sections", "about"], fields: SECTION },
      { title: "About text", path: ["about"], fields: [
        TA("lead", "Opening sentence (large)", { rows: 2 }),
        { type: "strings", key: "paragraphs", label: "Paragraphs", long: true, full: true }
      ] },
      { title: "How I deliver", path: ["about"], fields: [
        T("stepsTitle", "Card title", { full: true }),
        { type: "strings", key: "steps", label: "Steps", full: true }
      ] },
      { title: "Highlight cards", path: ["about"], fields: [
        { type: "array", key: "highlights", full: true, addLabel: "Add card",
          title: (x) => `${x.icon || ""} ${x.title || "Card"}`,
          newItem: () => ({ icon: "⭐", title: "New highlight", text: "" }),
          fields: [T("icon", "Emoji"), T("title", "Title"), TA("text", "Text", { rows: 3 })] }
      ] }
    ] },

    { id: "experience", icon: "💼", title: "Experience", count: () => (data.experience || []).length, desc: "Jobs, teaching and education.", groups: [
      { title: "Section heading", path: ["sections", "experience"], fields: SECTION },
      { title: "Jobs", path: [], fields: [
        { type: "array", key: "experience", full: true, addLabel: "Add job",
          title: (j) => j.role || "Role", sub: (j) => j.company,
          newItem: () => ({ role: "New role", company: "", place: "", period: "", current: false, note: "", points: [] }),
          fields: [
            T("role", "Role"), T("company", "Company"), T("place", "Location / Remote"), T("period", "Period"),
            B("current", "Current job (shows NOW)"), T("note", "Note (optional)"),
            { type: "strings", key: "points", label: "Bullets", long: true, full: true }
          ] }
      ] },
      { title: "Teaching & community", path: [], fields: [
        T("teachingTitle", "Sub-heading", { full: true }),
        { type: "array", key: "teaching", full: true, addLabel: "Add entry",
          title: (t) => t.role || "Entry", sub: (t) => t.company,
          newItem: () => ({ role: "", company: "", period: "", text: "" }),
          fields: [T("role", "Role"), T("company", "Organization"), T("period", "Period"), TA("text", "Description", { rows: 2 })] }
      ] },
      { title: "Education", path: ["education"], fields: [
        T("degree", "Degree"), T("school", "School"), T("year", "Year"),
        { type: "strings", key: "certs", label: "Courses & certificates", full: true }
      ] }
    ] },

    { id: "skills", icon: "🧰", title: "Skills", count: () => (data.skills || []).length, desc: "Skill groups shown in the Toolkit section.", groups: [
      { title: "Section heading", path: ["sections", "skills"], fields: SECTION },
      { title: "Skill groups", path: [], fields: [
        { type: "array", key: "skills", full: true, addLabel: "Add group",
          title: (s) => `${s.icon || ""} ${s.title || "Group"}`, sub: (s) => `${(s.items || []).length} skills`,
          newItem: () => ({ title: "New group", icon: "⭐", wide: false, items: [] }),
          fields: [T("title", "Title"), T("icon", "Emoji"), B("wide", "Wide card"),
            { type: "csv", key: "items", label: "Skills, separated by commas", full: true }] }
      ] }
    ] },

    { id: "contact", icon: "✉️", title: "Contact", desc: "The closing call to action. Email and links come from Profile & links.", groups: [
      { title: "Contact section", path: ["sections", "contact"], fields: SECTION }
    ] }
  ];

  /* ================= field renderers ================= */
  // Every renderer gets (field, absolute path to the value) and returns a DOM node.
  const R = {};
  const label = (f, extra) => h("span", {}, f.label || "", f.hint ? h("span", { class: "hint" }, ` — ${f.hint}`) : null, extra || null);
  const wrap = (f, ...kids) => h("label", { class: `field${f.full ? " full" : ""}` }, label(f), ...kids);
  const box = (f, ...kids) => h("div", { class: `field${f.full ? " full" : ""}` }, f.label ? h("span", { class: "label" }, f.label) : null, ...kids);

  R.text = (f, p) => wrap(f, h("input", {
    type: "text", value: getAt(data, p) ?? "", placeholder: f.placeholder || "",
    oninput: (e) => { setAt(data, p, e.target.value); changed(); refreshTitles(); }
  }));
  R.number = (f, p) => wrap(f, h("input", {
    type: "number", value: getAt(data, p) ?? 0,
    oninput: (e) => { setAt(data, p, e.target.value === "" ? 0 : Number(e.target.value)); changed(); refreshTitles(); }
  }));
  R.textarea = (f, p) => wrap(f, h("textarea", {
    rows: f.rows || 4,
    oninput: (e) => { setAt(data, p, e.target.value); changed(); }
  }, getAt(data, p) ?? ""));
  R.bool = (f, p) => h("label", { class: `toggle field${f.full ? " full" : ""}` },
    h("input", { type: "checkbox", checked: !!getAt(data, p), onchange: (e) => { setAt(data, p, e.target.checked); changed(); } }),
    h("span", {}, f.label));
  R.hue = (f, p) => {
    const v = getAt(data, p) ?? 200;
    const sw = h("span", { class: "sw", style: `background:hsl(${v} 80% 55%)` });
    return box(f, h("div", { class: "hue" }, h("input", {
      type: "range", min: 0, max: 360, value: v,
      oninput: (e) => { setAt(data, p, +e.target.value); sw.style.background = `hsl(${e.target.value} 80% 55%)`; changed(); }
    }), sw));
  };
  R.csv = (f, p) => wrap(f, h("textarea", {
    rows: 2,
    oninput: (e) => { setAt(data, p, e.target.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)); changed(); }
  }, (getAt(data, p) || []).join(", ")));
  R.tags = (f, p) => {
    const cur = new Set(getAt(data, p) || []);
    return box(f, h("div", { class: "chips" }, (data.filters || []).map((opt) => h("label", {},
      h("input", { type: "checkbox", checked: cur.has(opt.id), onchange: (e) => {
        const set = new Set(getAt(data, p) || []);
        e.target.checked ? set.add(opt.id) : set.delete(opt.id);
        setAt(data, p, [...set]); changed();
      } }), opt.label))));
  };

  // list of strings with reorder / remove / add
  R.strings = (f, p) => {
    const arr = getAt(data, p) || [];
    const rows = arr.map((v, i) => h("div", { class: "srow" },
      h(f.long ? "textarea" : "input", {
        ...(f.long ? { rows: 2 } : { type: "text", value: v }),
        oninput: (e) => { getAt(data, p)[i] = e.target.value; changed(); }
      }, f.long ? v : null),
      h("button", { class: "icon-btn", type: "button", title: "Move up", disabled: i === 0, onclick: () => move(p, i, -1) }, "↑"),
      h("button", { class: "icon-btn", type: "button", title: "Move down", disabled: i === arr.length - 1, onclick: () => move(p, i, 1) }, "↓"),
      h("button", { class: "icon-btn danger", type: "button", title: "Remove", onclick: () => removeAt(p, i) }, "✕")));
    const canAdd = !f.max || arr.length < f.max;
    return box(f, h("div", { class: "slist" }, rows,
      canAdd ? h("button", { class: "btn sm add", type: "button", onclick: () => {
        const a = getAt(data, p) || []; a.push(""); setAt(data, p, a); changed(); render(true);
        // focus the new row
        requestAnimationFrame(() => { const all = document.querySelectorAll(`[data-path="${pathKey(p)}"] .srow`); const last = all[all.length - 1]; last && last.querySelector("input,textarea").focus(); });
      } }, "+ Add") : null));
  };

  // one image (value = image name)
  R.image = (f, p) => {
    const name = getAt(data, p);
    const kids = [];
    if (name) kids.push(imgBox(name, f.kind, [["Remove", "✕", () => { setAt(data, p, ""); changed(); render(true); }]]));
    kids.push(uploadTile(f.kind, false, async (files) => {
      const [n] = await addImages(files, f.kind, f.prefix || "img");
      if (n) { setAt(data, p, n); changed(); render(true); }
    }, name ? "Replace" : "Upload"));
    return box(f, h("div", { class: "imgs" }, kids));
  };

  // list of images
  R.images = (f, p) => {
    const arr = getAt(data, p) || [];
    const prefix = f.prefix || getAt(data, [...p.slice(0, -1), f.prefixKey || "id"]) || "img";
    const kids = arr.map((n, i) => imgBox(n, f.kind, [
      ["Move left", "←", () => move(p, i, -1), i === 0],
      ["Move right", "→", () => move(p, i, 1), i === arr.length - 1],
      ["Remove", "✕", () => removeAt(p, i)]
    ]));
    if (!f.max || arr.length < f.max) kids.push(uploadTile(f.kind, true, async (files) => {
      let names = await addImages(files, f.kind, prefix);
      const a = getAt(data, p) || [];
      if (f.max) names = names.slice(0, f.max - a.length);
      setAt(data, p, [...a, ...names]); changed(); render(true);
    }));
    return box(f, h("div", { class: "imgs" }, kids), h("span", { class: "hint" },
      f.kind === "wide" ? "Any size — resized to 960px wide WebP automatically." : "Any size — resized to 480px wide WebP automatically. Drag & drop works too."));
  };

  // a file such as the resume PDF (value = path relative to the site)
  R.file = (f, p) => {
    const cur = getAt(data, p) || "";
    const input = h("input", { type: "file", accept: f.accept || "*/*", hidden: true, onchange: async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) { toast("That file is over 20 MB.", "err"); return; }
      const ext = (file.name.split(".").pop() || "bin").toLowerCase();
      const path = `${slug(f.prefix || "file")}-${new Date().toISOString().slice(0, 10)}-${uid().slice(-4)}.${ext}`;
      pending[path] = { path, dataUrl: await readAsDataUrl(file) };
      setAt(data, p, path); changed(); render(true);
    } });
    return box(f, h("div", { class: "filebox" },
      h("span", { class: "name" }, cur || "No file", pending[cur] ? " (new)" : ""),
      cur && !pending[cur] ? h("a", { class: "btn sm", href: `../${cur}`, target: "_blank", rel: "noopener" }, "Open ↗") : null,
      h("button", { class: "btn sm", type: "button", onclick: () => input.click() }, cur ? "Replace" : "Upload"), input));
  };

  // array of objects: collapsible cards with reorder / duplicate / remove
  R.array = (f, p) => {
    const arr = getAt(data, p) || [];
    const items = arr.map((item, i) => {
      const ip = [...p, i], key = pathKey(ip);
      const thumb = f.thumb && f.thumb(item);
      const d = h("details", { class: "item", open: openItems.has(key), "data-title": key, ontoggle: (e) => {
        e.target.open ? openItems.add(key) : openItems.delete(key);
        if (e.target.open && !e.target.querySelector(".item-body").childElementCount) fillBody();
      } },
        h("summary", {},
          h("span", { class: "chev" }, "▸"),
          thumb ? h("img", { class: "thumb", src: imgSrc(thumb), alt: "" }) : null,
          h("span", { class: "t" }, h("span", { class: "tt" }, f.title(item, i)), f.sub ? h("span", { class: "sub" }, f.sub(item) || "") : null),
          h("span", { class: "item-actions", onclick: (e) => e.preventDefault() },
            h("button", { class: "icon-btn", type: "button", title: "Move up", disabled: i === 0, onclick: () => move(p, i, -1) }, "↑"),
            h("button", { class: "icon-btn", type: "button", title: "Move down", disabled: i === arr.length - 1, onclick: () => move(p, i, 1) }, "↓"),
            h("button", { class: "icon-btn", type: "button", title: "Duplicate", onclick: () => {
              const copy = clone(item);
              if ("id" in copy) copy.id = `${copy.id}-copy`;
              if ("name" in copy) copy.name = `${copy.name} (copy)`;
              getAt(data, p).splice(i + 1, 0, copy); changed(); render(true);
            } }, "⧉"),
            h("button", { class: "icon-btn danger", type: "button", title: "Delete", onclick: () => {
              if (confirm(`Delete “${f.title(item, i)}”?`)) removeAt(p, i);
            } }, "✕"))),
        h("div", { class: "item-body" }));
      // build the (possibly heavy) body only when opened
      const fillBody = () => d.querySelector(".item-body").append(h("div", { class: "fields" }, f.fields.map((ff) => field(ff, [...ip, ff.key]))));
      if (d.open) fillBody();
      return d;
    });
    return box(f, h("div", { class: "arr" }, items,
      h("button", { class: "btn sm add", type: "button", onclick: () => {
        const a = getAt(data, p) || [];
        a.push(f.newItem()); setAt(data, p, a);
        openItems.add(pathKey([...p, a.length - 1]));
        changed(); render(true);
      } }, `+ ${f.addLabel || "Add"}`)));
  };

  const pathKey = (p) => p.join(".");
  function field(f, p) {
    const el = (R[f.type] || R.text)(f, p);
    el.dataset.path = pathKey(p);
    return el;
  }
  function move(p, i, dir) {
    const a = getAt(data, p), j = i + dir;
    if (!a || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    // keep open/closed state attached to the moved items
    const ki = pathKey([...p, i]), kj = pathKey([...p, j]);
    const oi = openItems.has(ki), oj = openItems.has(kj);
    openItems.delete(ki); openItems.delete(kj);
    if (oi) openItems.add(kj);
    if (oj) openItems.add(ki);
    changed(); render(true);
  }
  function removeAt(p, i) {
    getAt(data, p).splice(i, 1);
    [...openItems].filter((k) => k.startsWith(pathKey(p) + ".")).forEach((k) => openItems.delete(k));
    changed(); render(true);
  }
  // update card titles while typing (without re-rendering the form)
  function refreshTitles() {
    document.querySelectorAll("details.item").forEach((d) => {
      const key = d.dataset.title, parts = key.split(".");
      const i = +parts.pop(), arrPath = parts.map((x) => (/^\d+$/.test(x) ? +x : x));
      const f = findArrayField(arrPath);
      const item = getAt(data, [...arrPath, i]);
      if (f && item) {
        d.querySelector(".tt").textContent = f.title(item, i);
        const sub = d.querySelector(".sub");
        if (sub && f.sub) sub.textContent = f.sub(item) || "";
      }
    });
    renderSide();
  }
  function findArrayField(path) {
    // walk the schema of the current tab to find the array field at this path
    const t = TABS.find((x) => x.id === tab);
    const search = (fields, base) => {
      for (const f of fields) {
        const fp = [...base, f.key];
        if (f.type === "array") {
          if (pathKey(fp) === pathKey(path)) return f;
          if (path.length > fp.length && pathKey(path.slice(0, fp.length)) === pathKey(fp)) {
            const r = search(f.fields, [...fp, path[fp.length]]);
            if (r) return r;
          }
        }
      }
      return null;
    };
    for (const g of t.groups) { const r = search(g.fields, g.path); if (r) return r; }
    return null;
  }

  function imgBox(name, kind, ops) {
    return h("div", { class: `imgbox ${kind}` },
      h("img", { src: imgSrc(name), alt: "", loading: "lazy" }),
      pending[name] ? h("span", { class: "new" }, "NEW") : null,
      h("div", { class: "ops" }, ops.map(([title, txt, fn, disabled]) =>
        h("button", { type: "button", title, disabled: !!disabled, onclick: fn }, txt))));
  }
  function uploadTile(kind, multiple, onFiles, text = "Add") {
    const input = h("input", { type: "file", accept: "image/*", multiple, onchange: (e) => { onFiles([...e.target.files]); e.target.value = ""; } });
    return h("label", { class: `upload ${kind}`,
      ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add("drag"); },
      ondragleave: (e) => e.currentTarget.classList.remove("drag"),
      ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove("drag"); onFiles([...e.dataTransfer.files]); }
    }, h("b", {}, "+"), text, input);
  }

  /* ================= page rendering ================= */
  function renderSide() {
    const side = $("#side");
    side.replaceChildren(...TABS.map((t) => h("button", {
      type: "button", class: t.id === tab ? "on" : "",
      onclick: () => { tab = t.id; side.classList.remove("open"); render(); scrollTo(0, 0); }
    }, h("span", { class: "ico" }, t.icon), t.title, t.count ? h("span", { class: "count" }, String(t.count())) : null)));
  }
  function render(keepScroll) {
    const y = scrollY;
    const t = TABS.find((x) => x.id === tab);
    renderSide();
    $("#main").replaceChildren(
      h("div", { class: "page-head" }, h("h2", {}, t.title), t.desc ? h("p", {}, t.desc) : null),
      ...t.groups.map((g) => h("section", { class: "group" },
        h("h3", {}, g.title),
        h("div", { class: "fields" }, g.fields.map((f) => field(f, [...g.path, f.key]))))));
    if (keepScroll) scrollTo(0, y);
  }

  /* ================= load ================= */
  async function load() {
    $("#status").textContent = "Loading from GitHub…";
    const f = await gh(`${repoPath()}/contents/${inSite("data.js")}?ref=${encodeURIComponent(cfg.branch)}`);
    const remote = parseDataJs(b64ToText(f.content));
    baseSha = f.sha;
    original = JSON.stringify(remote);
    data = remote;
    pending = {};

    const d = readDraft();
    if (d && d.data && (JSON.stringify(d.data) !== original || Object.keys(d.images || {}).length)) {
      const stale = d.baseSha !== baseSha;
      const msg = `You have unpublished changes from ${ago(d.savedAt)}.` +
        (stale ? "\n\nThe site was changed since then — restoring them will replace those newer changes." : "") +
        "\n\nRestore them?";
      if (confirm(msg)) {
        data = d.data;
        for (const k of Object.keys(d.images || {})) pending[k] = { path: (d.paths || {})[k] || `img/${k}.webp`, dataUrl: d.images[k] };
      } else localStorage.removeItem(DRAFT_KEY);
    }
    render();
    updateStatus();
  }

  /* ================= publish ================= */
  function validate() {
    const problems = [];
    const ids = (data.projects || []).map((p) => p.id);
    ids.forEach((id, i) => {
      if (!id || /\s/.test(id)) problems.push(`Project “${data.projects[i].name}” needs an ID without spaces.`);
      else if (ids.indexOf(id) !== i) problems.push(`Two projects use the ID “${id}”.`);
    });
    const fids = (data.filters || []).map((f) => f.id);
    fids.forEach((id, i) => {
      if (!id || /\s/.test(id)) problems.push(`Filter “${data.filters[i].label}” needs an ID without spaces.`);
      else if (fids.indexOf(id) !== i) problems.push(`Two filters use the ID “${id}”.`);
    });
    if (!data.profile || !data.profile.name) problems.push("Your name is empty (Profile & links).");
    return problems;
  }
  function changedSections() {
    const before = JSON.parse(original);
    const names = { profile: "profile", links: "links", meta: "SEO", hero: "hero", sections: "headings", filters: "filters", about: "about", experience: "experience", teachingTitle: "teaching", teaching: "teaching", education: "education", projects: "projects", skills: "skills", marquee: "tech strip" };
    const out = new Set();
    for (const k of new Set([...Object.keys(before), ...Object.keys(data)])) {
      if (JSON.stringify(before[k]) !== JSON.stringify(data[k])) out.add(names[k] || k);
    }
    return [...out];
  }

  async function publish() {
    const problems = validate();
    if (problems.length) { alert("Please fix these first:\n\n• " + problems.join("\n• ")); return; }

    const steps = ["Checking GitHub", "Uploading files", "Saving content", "Creating commit"];
    const ol = h("ol", {}, steps.map((s) => h("li", {}, s)));
    const overlay = h("div", { class: "overlay" }, h("div", { class: "box" }, h("h3", {}, "Publishing…"), ol));
    document.body.append(overlay);
    const step = (i) => [...ol.children].forEach((li, j) => { li.className = j < i ? "done" : j === i ? "cur" : ""; });

    try {
      step(0);
      const cur = await gh(`${repoPath()}/contents/${inSite("data.js")}?ref=${encodeURIComponent(cfg.branch)}`);
      if (cur.sha !== baseSha && !confirm("data.js was changed on GitHub after you opened the dashboard (edited somewhere else).\n\nPublishing will replace those changes with yours. Continue?")) {
        overlay.remove(); return;
      }
      const ref = await gh(`${repoPath()}/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
      const parent = ref.object.sha;
      const parentCommit = await gh(`${repoPath()}/git/commits/${parent}`);

      step(1);
      const used = usedStrings();
      const tree = [];
      for (const [key, v] of Object.entries(pending)) {
        if (!used.has(key)) continue; // uploaded, then removed again
        const blob = await gh(`${repoPath()}/git/blobs`, { method: "POST", body: { content: v.dataUrl.split(",")[1], encoding: "base64" } });
        tree.push({ path: inSite(v.path), mode: "100644", type: "blob", sha: blob.sha });
      }

      step(2);
      const dataBlob = await gh(`${repoPath()}/git/blobs`, { method: "POST", body: { content: buildDataJs(data), encoding: "utf-8" } });
      tree.push({ path: inSite("data.js"), mode: "100644", type: "blob", sha: dataBlob.sha });

      step(3);
      const newTree = await gh(`${repoPath()}/git/trees`, { method: "POST", body: { base_tree: parentCommit.tree.sha, tree } });
      const what = changedSections();
      const message = `Update ${what.length ? what.join(", ") : "portfolio"} from dashboard`;
      const commit = await gh(`${repoPath()}/git/commits`, { method: "POST", body: { message, tree: newTree.sha, parents: [parent] } });
      await gh(`${repoPath()}/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { method: "PATCH", body: { sha: commit.sha } });
      step(4);

      original = JSON.stringify(data);
      baseSha = dataBlob.sha;
      pending = {};
      localStorage.removeItem(DRAFT_KEY);
      updateStatus();
      render(true);
      overlay.remove();
      toast(`Published ✓ <a href="https://github.com/${esc(cfg.owner)}/${esc(cfg.repo)}/commit/${commit.sha}" target="_blank" rel="noopener">View commit</a>. The live site updates in about a minute.`, "ok", 9000);
      watchDeploy(commit.sha);
    } catch (e) {
      overlay.remove();
      const hint = e.status === 403 || e.status === 404 ? " Check that your token has Contents: Read and write on this repository." :
        e.status === 409 || e.status === 422 ? " Someone else pushed at the same moment — try Publish again." : "";
      toast(`Publish failed: ${esc(e.message)}.${hint} Your changes are still here.`, "err", 12000);
    }
  }

  // follow the deploy workflow if the token may read Actions (optional permission)
  async function watchDeploy(sha) {
    const st = $("#status");
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 6000));
      if (isDirty()) return; // user started editing again; status line is theirs
      let run;
      try {
        const r = await gh(`${repoPath()}/actions/runs?head_sha=${sha}&per_page=1`);
        run = r.workflow_runs && r.workflow_runs[0];
      } catch { return; } // no Actions permission — the toast already says ~1 minute
      if (!run) { st.textContent = "Waiting for deploy…"; continue; }
      if (run.status !== "completed") { st.textContent = "Deploying…"; continue; }
      if (run.conclusion === "success") {
        st.textContent = "Live ✓ (give GitHub Pages ~30 s)";
        toast(`Deployed ✓ <a href="../" target="_blank" rel="noopener">Open the site</a>`, "ok", 8000);
      } else {
        st.textContent = "Deploy failed";
        toast(`The deploy failed. <a href="${esc(run.html_url)}" target="_blank" rel="noopener">See what happened</a>`, "err", 12000);
      }
      return;
    }
  }

  /* ================= wiring ================= */
  function showLogin(err) {
    $("#app").hidden = true;
    $("#login").hidden = false;
    $("#cfgOwner").value = cfg.owner; $("#cfgRepo").value = cfg.repo; $("#cfgBranch").value = cfg.branch; $("#cfgDir").value = cfg.dir;
    $("#repoName1").textContent = cfg.repo;
    const e = $("#loginError");
    e.hidden = !err; e.textContent = err || "";
  }
  async function start() {
    $("#login").hidden = true;
    $("#app").hidden = false;
    try {
      await load();
    } catch (e) {
      if (e.status === 401) { forget(); showLogin("That token is not valid any more. Please sign in again."); return; }
      showLogin(`Couldn't load the content: ${e.message}`);
    }
  }
  const forget = () => { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); token = ""; };

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#loginBtn");
    token = $("#token").value.trim();
    cfg = {
      owner: $("#cfgOwner").value.trim() || DEFAULTS.owner, repo: $("#cfgRepo").value.trim() || DEFAULTS.repo,
      branch: $("#cfgBranch").value.trim() || DEFAULTS.branch, dir: $("#cfgDir").value.trim()
    };
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    btn.disabled = true; btn.textContent = "Checking…";
    try {
      const repo = await gh(repoPath());
      if (repo.permissions && !repo.permissions.push) throw Object.assign(new Error("This token can read the repository but not write to it. Give it Contents: Read and write."), { status: 0 });
      ($("#remember").checked ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
      $("#token").value = "";
      await start();
    } catch (err) {
      showLogin(err.status === 401 ? "GitHub rejected that token." : err.status === 404 ? `Can't see ${cfg.owner}/${cfg.repo} with this token — check its repository access.` : err.message);
    } finally {
      btn.disabled = false; btn.textContent = "Sign in";
    }
  });

  $("#publishBtn").addEventListener("click", publish);
  $("#discardBtn").addEventListener("click", () => {
    if (!confirm("Throw away all unpublished changes?")) return;
    data = JSON.parse(original); pending = {};
    localStorage.removeItem(DRAFT_KEY);
    updateStatus(); render(true);
  });
  $("#previewBtn").addEventListener("click", () => {
    clearTimeout(draftTimer);
    saveDraft();
    if (!isDirty()) { window.open("../", "cv-preview"); return; }
    window.open("../?preview", "cv-preview");
  });
  $("#logoutBtn").addEventListener("click", () => {
    if (isDirty() && !confirm("You have unpublished changes. They stay saved in this browser. Sign out?")) return;
    forget(); showLogin();
  });
  $("#sideToggle").addEventListener("click", () => $("#side").classList.toggle("open"));
  addEventListener("beforeunload", (e) => { if (data && isDirty()) { saveDraft(); e.preventDefault(); } });
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (isDirty()) publish(); }
  });

  if (token) start(); else showLogin();
})();
