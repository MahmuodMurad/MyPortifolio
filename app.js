(() => {
  "use strict";
  const CV = window.CV;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const img = (n) => `img/${n}.webp`;

  /* ---------- Render ---------- */
  const phones = (list, n, eager) =>
    list.slice(0, n).map((s) =>
      `<div class="mini-phone"><img src="${img(s)}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async"></div>`).join("");

  const visual = (p) => {
    const art = p.images.length
      ? phones(p.images, p.featured ? 3 : 2)
      : p.shots
      ? `<img class="p-shot" src="${img(p.shots[0])}" alt="" loading="lazy" decoding="async">`
      : `<div class="glyph-art">${esc(p.glyph || p.name[0])}</div>`;
    return `<div class="p-visual">
      <div class="p-tagline">${p.isNew ? '<span class="pill new">New</span>' : ""}<span class="pill">${esc(p.badge)}</span></div>
      ${art}</div>`;
  };

  $("#projects").innerHTML = CV.projects.map((p, i) => `
    <article class="project card spot reveal${p.featured ? " featured" : ""}" style="--h:${p.hue}" data-i="${i}" data-tags="${p.tags.join(" ")}" tabindex="0" role="button" aria-label="Open ${esc(p.name)} details">
      ${visual(p)}
      <div class="p-info">
        <span class="p-kind">${esc(p.kind)}</span>
        <h3>${esc(p.name)}<span class="go" aria-hidden="true">↗</span></h3>
        <p class="p-sum">${esc(p.summary)}</p>
        <div class="tags">${p.tech.slice(0, p.featured ? 7 : 4).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
      </div>
    </article>`).join("");

  $("#marquee").innerHTML = [...CV.marquee, ...CV.marquee].map((t) => `<span>${esc(t)}</span>`).join("");

  $("#timeline").innerHTML = CV.experience.map((j) => `
    <article class="job card spot reveal${j.current ? " current" : ""}">
      <div class="job-top">
        <h3>${esc(j.role)} <small>@ ${esc(j.company)} · ${esc(j.place)}</small>${j.current ? '<span class="badge-now">NOW</span>' : ""}</h3>
        <span class="job-period">${esc(j.period)}</span>
      </div>
      <ul>${j.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      ${j.note ? `<p class="note">${esc(j.note)}</p>` : ""}
    </article>`).join("");

  $("#teaching").innerHTML = CV.teaching.map((t) => `
    <article class="card spot reveal">
      <h4>${esc(t.role)}</h4><span class="org">${esc(t.company)}</span>
      <span class="when">${esc(t.period)}</span><p>${esc(t.text)}</p>
    </article>`).join("");

  const e = CV.education;
  $("#education").innerHTML = `
    <div class="edu-icon">🎓</div>
    <div><h3>${esc(e.degree)}</h3><p>${esc(e.school)} · ${esc(e.year)}</p>
    <div class="tags">${e.certs.map((c) => `<span class="tag">${esc(c)}</span>`).join("")}</div></div>`;

  $("#skillGrid").innerHTML = CV.skills.map((s) => `
    <article class="skill card spot reveal${s.wide ? " wide" : ""}">
      <div class="skill-head"><span class="ic">${s.icon}</span><h3>${esc(s.title)}</h3><span class="n">${String(s.items.length).padStart(2, "0")}</span></div>
      <div class="tags">${s.items.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
    </article>`).join("");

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
  const words = ["end-to-end.", "for mobile.", "for the web.", "with real APIs.", "offline-first.", "people use."];
  const rot = $(".rot-word");
  if (!reduced && rot) {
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
      <div class="m-hero" style="--h:${p.hue}">
        <span class="p-kind" style="color:hsl(${p.hue} 90% 72%)">${esc(p.kind)}</span>
        <h2>${esc(p.name)}</h2>
        <div class="p-tagline" style="position:static">${p.isNew ? '<span class="pill new">New</span>' : ""}<span class="pill">${esc(p.badge)}</span></div>
      </div>
      ${p.shots ? carousel(p.shots.map((s) =>
        `<div class="browser"><div class="browser-bar"><i></i><i></i><i></i></div><img src="${img(s)}" alt="" decoding="async"></div>`).join(""), "Web screens") : ""}
      ${p.images.length ? carousel(phones(p.images, 99, true), p.shots ? "Mobile screens" : "") : ""}
      ${!p.images.length && !p.shots ? '<div style="height:26px"></div>' : ""}
      <div class="m-content">
        <div><h4>What I did</h4><ul>${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        <div><h4>Tech</h4><div class="tags">${p.tech.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          ${p.links.length ? `<div class="m-links">${p.links.map(([l, u], k) =>
            `<a class="btn btn-sm ${k === 0 ? "btn-primary" : "btn-ghost"}" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join("")}</div>` : ""}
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
      await navigator.clipboard.writeText(CV.email);
      label.textContent = "Copied to clipboard ✓";
    } catch {
      location.href = `mailto:${CV.email}`;
      return;
    }
    setTimeout(() => { label.textContent = CV.email; }, 1800);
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
