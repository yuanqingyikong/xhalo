(() => {
  class SiteUptime extends HTMLElement {
    connectedCallback() {
      const start = Date.parse(`${this.dataset.start}T00:00:00+08:00`);
      if (!Number.isFinite(start) || start > Date.now()) return;
      const days = this.querySelector("[data-days]");
      const hours = this.querySelector("[data-hours]");
      const update = () => {
        const elapsed = Math.floor((Date.now() - start) / 3_600_000);
        days.textContent = Math.floor(elapsed / 24).toLocaleString("zh-CN");
        hours.textContent = String(elapsed % 24);
      };
      update();
      this.hidden = false;
      this.timer = setInterval(update, 60_000);
    }

    disconnectedCallback() {
      clearInterval(this.timer);
    }
  }

  class FriendFeed extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      const more = this.querySelector("[data-feed-more]");
      if (!more) return;
      this.ready = true;
      more.hidden = false;
      more.addEventListener("click", () => this.loadMore(more));
    }

    async loadMore(button) {
      const url = new URL(this.dataset.endpoint, location.origin);
      url.searchParams.set("limit", "12");
      url.searchParams.set("beforePublishedAt", this.dataset.before);
      url.searchParams.set("beforeId", this.dataset.cursor);
      const statuses = this.querySelector("[data-feed-status]");
      const list = this.querySelector("[data-feed-list]");
      button.disabled = true;
      statuses.hidden = false;
      statuses.textContent = "正在加载较早的动态…";

      try {
        const response = await fetch(url, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Feed HTTP ${response.status}`);
        const page = await response.json();
        for (const item of page.items) list.append(this.makeEntry(item));
        const hasMore = page.hasNext && page.nextBeforeId && page.nextBeforePublishedAt;
        if (hasMore) {
          this.dataset.before = page.nextBeforePublishedAt;
          this.dataset.cursor = page.nextBeforeId;
        }
        statuses.textContent = hasMore ? `已加载 ${page.items.length} 篇文章` : "已显示全部动态。";
        button.hidden = !hasMore;
      } catch {
        statuses.textContent = "暂时无法加载更多动态，请重试。";
      } finally {
        button.disabled = false;
      }
    }

    makeEntry(item) {
      const entry = this.querySelector("[data-feed-template]").content.cloneNode(true);
      const title = entry.querySelector("[data-feed-title]");
      title.textContent = item.title || "无标题文章";
      if (/^https?:\/\/\S+$/i.test(item.url)) title.href = item.url;

      const time = entry.querySelector("[data-feed-date]");
      if (item.publishedAt) {
        time.dateTime = item.publishedAt;
        time.textContent = item.publishedAt.slice(0, 10);
        time.hidden = false;
      }
      for (const [selector, value] of [
        ["[data-feed-source]", item.author],
        ["[data-feed-excerpt]", item.summary],
      ]) {
        const text = entry.querySelector(selector);
        text.textContent = value || "";
        text.hidden = !value;
      }
      return entry;
    }
  }

  if (!customElements.get("xhalo-uptime")) customElements.define("xhalo-uptime", SiteUptime);
  if (!customElements.get("xhalo-friend-feed")) customElements.define("xhalo-friend-feed", FriendFeed);

  // Global Forest Sage Light/Dark mode toggle synced across full blog
  const MODE_KEY = "xhalo-color-mode";
  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  function isDarkMode() {
    return document.documentElement.classList.contains("dark") || document.body.classList.contains("dark");
  }

  function applyColorMode(dark) {
    document.documentElement.classList.toggle("dark", dark);
    document.body.classList.toggle("dark", dark);
    for (const btn of document.querySelectorAll(".xhalo-theme-toggle")) {
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "切换到浅色模式" : "切换到深色模式");
      btn.title = dark ? "切换到浅色模式" : "切换到深色模式";
      btn.innerHTML = dark ? SUN_SVG : MOON_SVG;
    }
  }

  function mountThemeToggle() {
    let saved = "";
    try { saved = localStorage.getItem(MODE_KEY) || ""; } catch (_) {}
    if (saved === "dark" || saved === "light") {
      applyColorMode(saved === "dark");
    }
    const anchor = document.querySelector("#main-container > .site-header .searchbox")
      || document.querySelector("#main-container > .site-header .header-user-avatar");
    if (!anchor || anchor.parentElement?.querySelector(".xhalo-theme-toggle")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "xhalo-theme-toggle";
    btn.addEventListener("click", () => {
      const next = !isDarkMode();
      try { localStorage.setItem(MODE_KEY, next ? "dark" : "light"); } catch (_) {}
      applyColorMode(next);
    });
    anchor.before(btn);
    applyColorMode(isDarkMode());
  }

  // Fix /photos infinite spinner when 0 photos exist
  function fixEmptyPhotos() {
    const content = document.querySelector(".masonry-container .photos-content");
    if (!content) return;
    const hasPhotos = Boolean(content.querySelector(".gallery-item, img"));
    if (!hasPhotos) {
      content.classList.remove("loading");
      if (!content.querySelector(".xhalo-photos-empty")) {
        const empty = document.createElement("div");
        empty.className = "xhalo-photos-empty";
        empty.innerHTML = "<strong>光影胶片还在冲洗中</strong>暂时还没有上传照片，敬请期待。";
        content.append(empty);
      }
    }
  }

  // Decode percent-encoded Chinese permalinks in article credit box
  function decodeCreditLinks() {
    for (const link of document.querySelectorAll(".xhalo-article-credit a")) {
      const raw = link.textContent || "";
      if (/%[0-9A-Fa-f]{2}/.test(raw)) {
        try { link.textContent = decodeURI(raw); } catch (_) {}
      }
    }
  }

  // Ensure comment widget initializes reliably after PJAX transitions
  function ensurePjaxComments() {
    const host = document.querySelector("#comments comment-widget, #comments comment-next");
    if (!host) return;
    window.setTimeout(() => {
      const hasRendered = host.shadowRoot?.children?.length > 0 || host.children.length > 0;
      if (!hasRendered && host.isConnected) {
        const clone = host.cloneNode(true);
        host.replaceWith(clone);
      }
    }, 900);
  }

  function runEnhancements() {
    mountThemeToggle();
    fixEmptyPhotos();
    decodeCreditLinks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runEnhancements, { once: true });
  } else {
    runEnhancements();
  }
  document.addEventListener("pjax:complete", () => {
    runEnhancements();
    ensurePjaxComments();
  });
})();
