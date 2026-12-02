(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;

  /* ---------- Data (+ dashboard preview mode) ---------- */
  // The dashboard (/admin) opens the site with ?preview: it then shows the unpublished draft
  // from localStorage, including images uploaded in the dashboard but not published yet.
  let CV = window.CV;
  let draftImages = {};
  if (/[?&]preview\b/.test(location.search)) {
    try {
      const d = JSON.parse(localStorage.getItem("cv-admin-draft") || "null");
      if (d && d.data) { CV = d.data; draftImages = d.images || {}; }
    } catch { /* ignore a broken draft */ }
  }
  const img = (n) => draftImages[n] || `img/${n}.webp`;
  // only allow web, mail, phone and relative links
  const url = (u) => {
    u = String(u ?? "").trim();
    return /^(https?:|mailto:|tel:|#|[\w./ -]+$)/i.test(u) ? u : "#";
  };
  const fileUrl = (u) => draftImages[u] || url(u);
  const list = (a) => (Array.isArray(a) ? a : []);
  const P = CV.profile || {}, L = CV.links || {};

  /* ---------- Render ---------- */
  if (CV.meta) {
    if (CV.meta.title) document.title = CV.meta.title;
    if (CV.meta.description) $('meta[name="description"]').setAttribute("content", CV.meta.description);
  }

  // header + footer
  $("#brandPhoto").src = img(P.photo);
  $("#brandName").textContent = P.shortName || P.name || "";
  $("#navCv").href = fileUrl(L.cv);
  $("#footName").textContent = P.name || "";
  const socials = [["LinkedIn", L.linkedin], ["GitHub", L.github], ["WhatsApp", L.whatsapp]].filter(([, u]) => u);
  $("#mmFoot").innerHTML = socials.map(([l, u]) => `<a href="${esc(url(u))}" target="_blank" rel="noopener">${l}</a>`).join("");

  // hero
  const H = CV.hero || {};
  $("#hello").innerHTML = `
    <img class="avatar" src="${esc(img(P.photo))}" alt="${esc(P.name)}" width="56" height="56" fetchpriority="high">
    <div><strong>${esc(P.name)}</strong>
      <span>${P.available ? '<i class="live"></i>' : ""} ${esc(P.role)}${P.location ? ` · ${esc(P.location)}` : ""}</span></div>`;
  $("#heroTitle").innerHTML = `${esc(H.titleStart)} <span class="outline">${esc(H.titleOutline)}</span><br>
    <span class="rotator" aria-live="polite"><span class="rot-word">${esc(list(H.words)[0] || "")}</span></span>`;
  $("#heroSub").innerHTML = `${esc(H.subtitle)} <b>${esc(H.subtitleBold)}</b> ${esc(H.subtitleEnd)}`;
  $("#heroCta").innerHTML = `
    <a class="btn btn-primary magnetic" href="#work">${esc(H.ctaPrimary)} <span class="arrow">→</span></a>
    <a class="btn btn-ghost magnetic" href="#contact">${esc(H.ctaSecondary)}</a>`;
  $("#stats").innerHTML = list(H.stats).map((s) =>
    `<div><dt><span class="count" data-to="${+s.value || 0}">${+s.value || 0}</span>${esc(s.suffix)}</dt><dd>${esc(s.label)}</dd></div>`).join("");
  const hp = list(H.phones), hc = list(H.chips);
  $("#stage").innerHTML = `<div class="orbit o1"></div><div class="orbit o2"></div>
    ${hp[0] ? `<div class="phone p-left"><img src="${esc(img(hp[0]))}" alt=""></div>` : ""}
    ${hp[2] ? `<div class="phone p-right"><img src="${esc(img(hp[2]))}" alt=""></div>` : ""}
    ${hp[1] ? `<div class="phone p-center"><img src="${esc(img(hp[1]))}" alt=""></div>` : ""}
    ${hc.slice(0, 3).map((c, k) => `<div class="float-chip c${k + 1}">${esc(c)}</div>`).join("")}`;

  // section headings
  $$(".section-head[data-sec]").forEach((el) => {
    const s = (CV.sections || {})[el.dataset.sec] || {};
    el.innerHTML = `<span class="kicker">${esc(s.kicker)}</span>
      <h2>${esc(s.title)} <em>${esc(s.accent)}</em></h2>${s.text ? `<p>${esc(s.text)}</p>` : ""}`;
  });

  // projects
  $("#filters").innerHTML = `<button class="chip active" data-filter="all">All</button>` +
    list(CV.filters).map((f) => `<button class="chip" data-filter="${esc(f.id)}">${esc(f.label)}</button>`).join("");

  const phones = (arr, n, eager) =>
    list(arr).slice(0, n).map((s) =>
      `<div class="mini-phone"><img src="${esc(img(s))}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async"></div>`).join("");

  const visual = (p) => {
    const art = list(p.images).length
      ? phones(p.images, p.featured ? 3 : 2)
      : list(p.shots).length
      ? `<img class="p-shot" src="${esc(img(p.shots[0]))}" alt="" loading="lazy" decoding="async">`
      : `<div class="glyph-art">${esc(p.glyph || (p.name || "?")[0])}</div>`;
    return `<div class="p-visual">
      <div class="p-tagline">${p.isNew ? '<span class="pill new">New</span>' : ""}${p.badge ? `<span class="pill">${esc(p.badge)}</span>` : ""}</div>
      ${art}</div>`;
  };

  $("#projects").innerHTML = list(CV.projects).map((p, i) => `
    <article class="project card spot reveal${p.featured ? " featured" : ""}" style="--h:${+p.hue || 0}" data-i="${i}" data-tags="${esc(list(p.tags).join(" "))}" tabindex="0" role="button" aria-label="Open ${esc(p.name)} details">
      ${visual(p)}
      <div class="p-info">
        <span class="p-kind">${esc(p.kind)}</span>
        <h3>${esc(p.name)}<span class="go" aria-hidden="true">↗</span></h3>
        <p class="p-sum">${esc(p.summary)}</p>
        <div class="tags">${list(p.tech).slice(0, p.featured ? 7 : 4).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
      </div>
    </article>`).join("");

  $("#marquee").innerHTML = [...list(CV.marquee), ...list(CV.marquee)].map((t) => `<span>${esc(t)}</span>`).join("");

  // about
  const A = CV.about || {};
  $("#bento").innerHTML = `
    <article class="card about-main reveal">
      <img src="${esc(img(P.photo))}" alt="Portrait of ${esc(P.name)}" class="portrait" loading="lazy">
      <div><p class="lead">${esc(A.lead)}</p>${list(A.paragraphs).map((x) => `<p>${esc(x)}</p>`).join("")}</div>
    </article>
    <article class="card pipeline reveal">
      <h3>${esc(A.stepsTitle)}</h3>
      <ol class="steps">${list(A.steps).map((x, k) => `<li><span>${String(k + 1).padStart(2, "0")}</span>${esc(x)}</li>`).join("")}</ol>
    </article>
    ${list(A.highlights).map((h) => `
    <article class="card mini reveal">
      <div class="mini-icon">${esc(h.icon)}</div><h3>${esc(h.title)}</h3><p>${esc(h.text)}</p>
    </article>`).join("")}`;

  // experience
  $("#timeline").innerHTML = list(CV.experience).map((j) => `
    <article class="job card spot reveal${j.current ? " current" : ""}">
      <div class="job-top">
        <h3>${esc(j.role)} <small>@ ${esc(j.company)}${j.place ? ` · ${esc(j.place)}` : ""}</small>${j.current ? '<span class="badge-now">NOW</span>' : ""}</h3>
        <span class="job-period">${esc(j.period)}</span>
      </div>
      <ul>${list(j.points).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      ${j.note ? `<p class="note">${esc(j.note)}</p>` : ""}
    </article>`).join("");

  $("#teachTitle").textContent = CV.teachingTitle || "";
  $("#teaching").innerHTML = list(CV.teaching).map((t) => `
    <article class="card spot reveal">
      <h4>${esc(t.role)}</h4><span class="org">${esc(t.company)}</span>
      <span class="when">${esc(t.period)}</span><p>${esc(t.text)}</p>
    </article>`).join("");

  const e = CV.education || {};
  $("#education").innerHTML = `
    <div class="edu-icon">🎓</div>
    <div><h3>${esc(e.degree)}</h3><p>${esc(e.school)}${e.year ? ` · ${esc(e.year)}` : ""}</p>
    <div class="tags">${list(e.certs).map((c) => `<span class="tag">${esc(c)}</span>`).join("")}</div></div>`;

  // skills
  $("#skillGrid").innerHTML = list(CV.skills).map((s) => `
    <article class="skill card spot reveal${s.wide ? " wide" : ""}">
      <div class="skill-head"><span class="ic">${esc(s.icon)}</span><h3>${esc(s.title)}</h3><span class="n">${String(list(s.items).length).padStart(2, "0")}</span></div>
      <div class="tags">${list(s.items).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
    </article>`).join("");

  // contact
  const C = (CV.sections || {}).contact || {};
  $("#contactCard").innerHTML = `
    <span class="kicker">${esc(C.kicker)}</span>
    <h2 class="big">${esc(C.title)}<br><em>${esc(C.accent)}</em></h2>
    ${C.text ? `<p>${esc(C.text)}</p>` : ""}
    <div class="contact-actions">
      <button class="btn btn-primary magnetic" id="copyEmail" type="button">
        <span id="emailLabel">${esc(P.email)}</span> <span class="copy-hint">copy</span>
      </button>
      ${L.whatsapp ? `<a class="btn btn-ghost magnetic" href="${esc(url(L.whatsapp))}" target="_blank" rel="noopener">WhatsApp ↗</a>` : ""}
    </div>
    <div class="socials">
      ${[["LinkedIn", L.linkedin], ["GitHub", L.github]].filter(([, u]) => u).map(([l, u]) => `<a href="${esc(url(u))}" target="_blank" rel="noopener">${l}</a>`).join("")}
      <a href="mailto:${esc(P.email)}">Email</a>
      ${L.cv ? `<a href="${esc(fileUrl(L.cv))}" target="_blank" rel="noopener">Resume (PDF)</a>` : ""}
    </div>`;

  $("#year").textContent = new Date().getFullYear();

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      // small stagger for siblings revealed together
      const sibs = $$(".reveal:not(.shown)", el.parentElement);
      el.style.transitionDelay = `${Math.min(sibs.indexOf(el), 5) * 70}ms`;
      el.classList.add("shown");
      io.unobserve(el);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  $$(".reveal").forEach((el) => io.observe(el));

  /* ---------- Rotating hero word ---------- */
  const words = list(CV.hero.words);
  const rot = $(".rot-word");
  if (!reduced && rot && words.length > 1) {
    let w = 0;
    setInterval(() => {
      rot.classList.add("out");
      setTimeout(() => {
        w = (w + 1) % words.length;
        rot.textContent = words[w];
        rot.classList.remove("out");
        rot.classList.add("in");
        void rot.offsetWidth; // restart transition
        rot.classList.remove("in");
      }, 450);
    }, 2600);
  }

  /* ---------- Count-up stats ---------- */
  if (!reduced) {
    const counts = $$(".count");
    const cio = new IntersectionObserver((ents) => ents.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target, to = +el.dataset.to, t0 = performance.now(), d = 1400;
      const step = (t) => {
        const k = Math.min((t - t0) / d, 1);
        el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      cio.unobserve(el);
    }), { threshold: 0.6 });
    counts.forEach((c) => { c.textContent = "0"; cio.observe(c); });
  }

  /* ---------- Phone stage tilt + card spotlight (desktop only) ---------- */
  if (fine && !reduced) {
    const stage = $("#stage");
    let raf = 0;
    addEventListener("pointermove", (ev) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const x = ev.clientX / innerWidth - 0.5, y = ev.clientY / innerHeight - 0.5;
        stage.style.setProperty("--ry", `${x * 14}deg`);
        stage.style.setProperty("--rx", `${-y * 10}deg`);
        const card = ev.target.closest && ev.target.closest(".spot");
        if (card) {
          const r = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${ev.clientX - r.left}px`);
          card.style.setProperty("--my", `${ev.clientY - r.top}px`);
        }
      });
    }, { passive: true });

    // Magnetic buttons
    $$(".magnetic").forEach((b) => {
      b.addEventListener("pointermove", (ev) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(ev.clientX - r.left - r.width / 2) * 0.18}px, ${(ev.clientY - r.top - r.height / 2) * 0.3}px)`;
      });
      b.addEventListener("pointerleave", () => { b.style.transform = ""; });
    });
  }

  /* ---------- Pipeline steps light up in sequence ---------- */
  const steps = $$(".steps li");
  if (steps.length && !reduced) {
    let s = 0;
    const sio = new IntersectionObserver((ents) => {
      if (!ents[0].isIntersecting) return;
      sio.disconnect();
      setInterval(() => {
        steps.forEach((li, i) => li.classList.toggle("lit", i === s));
        s = (s + 1) % steps.length;
      }, 900);
    });
    sio.observe(steps[0].parentElement);
  }

  /* ---------- Filters ---------- */
  $("#filters").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".chip");
    if (!btn) return;
    $$(".chip", ev.currentTarget).forEach((c) => c.classList.toggle("active", c === btn));
    const f = btn.dataset.filter;
    $$(".project").forEach((p) => {
      const show = f === "all" || p.dataset.tags.split(" ").includes(f);
      p.classList.toggle("hide", !show);
      // featured layout only makes sense in the unfiltered view
      p.classList.toggle("featured", show && f === "all" && !!CV.projects[p.dataset.i].featured);
      if (show) p.classList.add("shown");
    });
  });

  /* ---------- Gallery carousel (prev / next buttons, swipe, no scrollbar) ---------- */
  const carousel = (slides, label) => `
    <div class="carousel">
      ${label ? `<span class="car-label">${esc(label)}</span>` : ""}
      <div class="gallery">${slides}</div>
      <div class="car-nav">
        <button class="car-btn prev" type="button" aria-label="Previous image">←</button>
        <div class="car-dots"></div>
        <span class="car-count"></span>
        <button class="car-btn next" type="button" aria-label="Next image">→</button>
      </div>
    </div>`;

  const initCarousel = (car) => {
    const track = $(".gallery", car), slides = [...track.children];
    const prev = $(".prev", car), next = $(".next", car), count = $(".car-count", car), dots = $(".car-dots", car);
    dots.innerHTML = slides.map((_, k) => `<button type="button" aria-label="Image ${k + 1}"></button>`).join("");
    const dotBtns = [...dots.children];
    // position of slide k inside the scroll track (relative to the first slide)
    const posOf = (k) => slides[k].offsetLeft - slides[0].offsetLeft;
    // current = slide whose left edge is closest to the scroll position
    const current = () => {
      let best = 0;
      slides.forEach((_, k) => {
        if (Math.abs(posOf(k) - track.scrollLeft) < Math.abs(posOf(best) - track.scrollLeft)) best = k;
      });
      return best;
    };
    const go = (k) => {
      k = Math.max(0, Math.min(slides.length - 1, k));
      track.scrollTo({ left: posOf(k), behavior: reduced ? "auto" : "smooth" });
    };
    const update = () => {
      const atStart = track.scrollLeft <= 2;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      const k = atEnd ? slides.length - 1 : current();
      prev.disabled = atStart;
      next.disabled = atEnd;
      count.textContent = `${k + 1} / ${slides.length}`;
      dotBtns.forEach((d, j) => d.classList.toggle("on", j === k));
      // hide the controls if everything already fits
      car.classList.toggle("static", atStart && atEnd);
    };
    prev.addEventListener("click", () => go(current() - 1));
    next.addEventListener("click", () => go(current() + 1));
    dotBtns.forEach((d, j) => d.addEventListener("click", () => go(j)));
    let t = 0;
    track.addEventListener("scroll", () => { cancelAnimationFrame(t); t = requestAnimationFrame(update); }, { passive: true });
    $$("img", track).forEach((im) => im.addEventListener("load", update, { once: true }));
    update();
  };

  /* ---------- Modal ---------- */
  const modal = $("#modal"), body = $("#modalBody");
  const open = (i) => {
    const p = CV.projects[i];
    body.innerHTML = `
      <div class="m-hero" style="--h:${+p.hue || 0}">
        <span class="p-kind" style="color:hsl(${+p.hue || 0} 90% 72%)">${esc(p.kind)}</span>
        <h2>${esc(p.name)}</h2>
        <div class="p-tagline" style="position:static">${p.isNew ? '<span class="pill new">New</span>' : ""}${p.badge ? `<span class="pill">${esc(p.badge)}</span>` : ""}</div>
      </div>
      ${list(p.shots).length ? carousel(p.shots.map((s) =>
        `<div class="browser"><div class="browser-bar"><i></i><i></i><i></i></div><img src="${esc(img(s))}" alt="" decoding="async"></div>`).join(""), "Web screens") : ""}
      ${list(p.images).length ? carousel(phones(p.images, 99, true), list(p.shots).length ? "Mobile screens" : "") : ""}
      ${!list(p.images).length && !list(p.shots).length ? '<div style="height:26px"></div>' : ""}
      <div class="m-content">
        <div><h4>What I did</h4><ul>${list(p.points).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        <div><h4>Tech</h4><div class="tags">${list(p.tech).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          ${list(p.links).length ? `<div class="m-links">${p.links.map((lk, k) =>
            `<a class="btn btn-sm ${k === 0 ? "btn-primary" : "btn-ghost"}" href="${esc(url(lk.url))}" target="_blank" rel="noopener">${esc(lk.label)} ↗</a>`).join("")}</div>` : ""}
        </div>
      </div>`;
    modal.showModal();
    body.scrollTop = 0;
    $$(".carousel", body).forEach(initCarousel);
    document.body.style.overflow = "hidden";
  };
  modal.addEventListener("close", () => { document.body.style.overflow = ""; });
  modal.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    const btn = $(`.carousel .${ev.key === "ArrowLeft" ? "prev" : "next"}`, body);
    if (btn && !btn.disabled) { ev.preventDefault(); btn.click(); }
  });
  $("#modalClose").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.close(); });
  $("#projects").addEventListener("click", (ev) => {
    const c = ev.target.closest(".project");
    if (c) open(+c.dataset.i);
  });
  $("#projects").addEventListener("keydown", (ev) => {
    const c = ev.target.closest(".project");
    if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); open(+c.dataset.i); }
  });

  /* ---------- Copy email ---------- */
  const copyBtn = $("#copyEmail"), label = $("#emailLabel");
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(P.email);
      label.textContent = "Copied to clipboard ✓";
    } catch {
      location.href = `mailto:${P.email}`;
      return;
    }
    setTimeout(() => { label.textContent = P.email; }, 1800);
  });

  /* ---------- Mobile menu ---------- */
  const menuBtn = $("#menuBtn");
  const setMenu = (on) => {
    document.body.classList.toggle("menu-open", on);
    menuBtn.setAttribute("aria-expanded", on);
    menuBtn.setAttribute("aria-label", on ? "Close menu" : "Open menu");
  };
  menuBtn.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
  $$("#mobileMenu a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", (ev) => { if (ev.key === "Escape") setMenu(false); });

  /* ---------- Nav: active section pill + hide on scroll down ---------- */
  const nav = $("#nav"), links = $$(".nav-links a"), pill = $(".nav-pill");
  const movePill = (a) => {
    links.forEach((l) => l.classList.toggle("active", l === a));
    if (!a) { pill.style.opacity = 0; return; }
    pill.style.opacity = 1;
    pill.style.left = `${a.offsetLeft}px`;
    pill.style.width = `${a.offsetWidth}px`;
  };
  const secIO = new IntersectionObserver((ents) => {
    ents.forEach((en) => {
      if (en.isIntersecting) movePill(links.find((l) => l.getAttribute("href") === `#${en.target.id}`));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  ["work", "about", "experience", "skills", "contact"].forEach((id) => secIO.observe(document.getElementById(id)));

  let lastY = scrollY, ticking = false;
  addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY;
      nav.classList.toggle("hidden", y > lastY && y > 400 && !modal.open && !document.body.classList.contains("menu-open"));
      if (y < 300) movePill(null);
      lastY = y;
      ticking = false;
    });
  }, { passive: true });
})();
