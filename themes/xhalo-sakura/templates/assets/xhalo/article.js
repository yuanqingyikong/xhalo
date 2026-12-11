(() => {
  const wideScreen = matchMedia("(min-width: 1000px)");

  function headingId(heading, title, index) {
    if (heading.id && document.getElementById(heading.id) === heading) return heading.id;

    const slug = title.normalize("NFKC").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    const base = `section-${slug || index + 1}`;
    let id = base;
    for (let n = 2; document.getElementById(id); n++) id = `${base}-${n}`;
    heading.id = id;
    return id;
  }

  class ArticleToc extends HTMLElement {
    connectedCallback() {
      this.listeners = new AbortController();
      this.frame = requestAnimationFrame(() => this.render(this.listeners.signal));
    }

    disconnectedCallback() {
      this.listeners.abort();
      cancelAnimationFrame(this.frame);
    }

    render(signal) {
      const content = this.parentElement.querySelector(".xhalo-reading-card .entry-content");
      const rootList = this.querySelector(".xhalo-toc-list");
      const details = this.querySelector("details");
      if (!content || !rootList || !details) return;

      rootList.replaceChildren();
      const stack = [];
      const entries = [];
      for (const heading of content.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
        const title = heading.textContent.trim();
        if (!title || heading.closest("[hidden], [data-toc-ignore]")) continue;
        const level = Number(heading.tagName.slice(1));
        while (stack.at(-1)?.level >= level) stack.pop();

        const parent = stack.at(-1);
        if (parent && !parent.sublist) {
          parent.sublist = document.createElement("ol");
          parent.item.append(parent.sublist);
        }

        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = "#" + encodeURIComponent(headingId(heading, title, entries.length));
        link.textContent = title;
        item.append(link);
        (parent?.sublist ?? rootList).append(item);

        const entry = { heading, link, item, parent, level, depth: stack.length };
        entries.push(entry);
        stack.push(entry);
      }

      this.hidden = !entries.length;
      if (!entries.length) return;

      const syncDetails = () => { details.open = wideScreen.matches; };
      syncDetails();
      wideScreen.addEventListener("change", syncDetails, { signal });
      this.addEventListener("click", event => {
        if (!wideScreen.matches && event.target.closest("nav a")) details.open = false;
      }, { signal });

      const expandedDepth = Number(this.dataset.depth) || 0;
      const top = entries[0].heading;
      let current;
      const update = () => {
        const offset = parseFloat(getComputedStyle(top).scrollMarginTop) + 8;
        let active = entries[0];
        for (const entry of entries) {
          if (entry.heading.getBoundingClientRect().top > offset) break;
          active = entry;
        }
        if (current === active) return;
        current?.link.removeAttribute("aria-current");
        active.link.setAttribute("aria-current", "location");
        current = active;

        const branch = new Set();
        for (let entry = active; entry; entry = entry.parent) branch.add(entry);
        for (const entry of entries) {
          if (entry.sublist) entry.sublist.hidden = entry.depth >= expandedDepth && !branch.has(entry);
        }
      };

      const scheduleUpdate = () => {
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(update);
      };
      window.addEventListener("scroll", scheduleUpdate, { passive: true, signal });
      window.addEventListener("resize", scheduleUpdate, { signal });

      // The browser may have resolved the initial fragment before these IDs existed.
      const target = entries.find(entry => entry.link.hash === location.hash);
      target?.heading.scrollIntoView();
      update();
    }
  }

  if (!customElements.get("xhalo-article-toc")) {
    customElements.define("xhalo-article-toc", ArticleToc);
  }

  // Reading progress bar on article pages
  let progressAbort;
  function setupReadingProgress() {
    progressAbort?.abort();
    const existing = document.querySelector(".xhalo-read-progress");
    const card = document.querySelector(".xhalo-reading-card");
    if (!card) {
      existing?.remove();
      return;
    }
    const bar = existing || Object.assign(document.createElement("div"), { className: "xhalo-read-progress" });
    if (!existing) document.body.append(bar);
    progressAbort = new AbortController();
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = card.getBoundingClientRect();
      const total = Math.max(1, card.offsetHeight - window.innerHeight * 0.65);
      const passed = Math.max(0, -rect.top);
      const ratio = Math.max(0, Math.min(1, passed / total));
      bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true, signal: progressAbort.signal });
    window.addEventListener("resize", schedule, { signal: progressAbort.signal });
    update();
  }

  // Collapsible long code blocks (> 440px)
  function setupCodeCollapse() {
    for (const pre of document.querySelectorAll(".xhalo-reading-card .entry-content pre")) {
      if (pre.dataset.xhaloFoldReady || pre.closest(".xhalo-code-fold-wrap")) continue;
      if (pre.scrollHeight <= 440) continue;
      pre.dataset.xhaloFoldReady = "1";
      const wrap = document.createElement("div");
      wrap.className = "xhalo-code-fold-wrap is-collapsed";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.append(pre);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "xhalo-code-fold-btn";
      btn.textContent = "展开全部代码";
      btn.addEventListener("click", () => {
        const collapsed = wrap.classList.toggle("is-collapsed");
        btn.textContent = collapsed ? "展开全部代码" : "收起代码";
      });
      wrap.append(btn);
    }
  }

  // Lightweight native <dialog> image lightbox
  let lightboxDialog;
  function getLightbox() {
    if (lightboxDialog && lightboxDialog.isConnected) return lightboxDialog;
    lightboxDialog = document.createElement("dialog");
    lightboxDialog.className = "xhalo-lightbox";
    lightboxDialog.setAttribute("aria-label", "图片预览");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "xhalo-lightbox-close";
    close.setAttribute("aria-label", "关闭预览");
    close.textContent = "×";
    const img = document.createElement("img");
    img.alt = "";
    lightboxDialog.append(close, img);
    const dismiss = () => { if (lightboxDialog.open) lightboxDialog.close(); };
    close.addEventListener("click", dismiss);
    img.addEventListener("click", dismiss);
    lightboxDialog.addEventListener("click", (e) => { if (e.target === lightboxDialog) dismiss(); });
    document.body.append(lightboxDialog);
    return lightboxDialog;
  }

  function setupLightbox() {
    const content = document.querySelector(".xhalo-reading-card .entry-content");
    if (!content || content.dataset.xhaloLightboxReady) return;
    content.dataset.xhaloLightboxReady = "1";
    content.addEventListener("click", (event) => {
      const img = event.target.closest("img");
      if (!img || img.matches(".avatar, .emoji, .emoticon")) return;
      if (img.closest("a[href]") || img.closest("[data-fancybox]")) return;
      const src = img.currentSrc || img.src;
      if (!src) return;
      const dialog = getLightbox();
      const preview = dialog.querySelector("img");
      preview.src = src;
      preview.alt = img.alt || "";
      if (!dialog.open) dialog.showModal();
    });
  }

  function initArticleEnhancements() {
    setupReadingProgress();
    setupCodeCollapse();
    setupLightbox();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initArticleEnhancements, { once: true });
  } else {
    initArticleEnhancements();
  }
  document.addEventListener("pjax:complete", initArticleEnhancements);
})();
