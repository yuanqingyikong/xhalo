(() => {
  const PAGE_SIZE = 18;
  const folded = (value) => value.normalize("NFKC").toLowerCase().trim();
  const number = (value) => (value ? Number(value) : -1);

  class AnimeCollection extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.grid = this.querySelector("[data-anime-grid]");
      if (!this.grid) return;
      this.ready = true;
      this.entries = Array.from(this.grid.children);
      this.controls = this.querySelector("[data-anime-controls]");
      this.controls.hidden = false;
      this.filters = Array.from(this.querySelectorAll("[data-filter]"));
      this.search = this.querySelector("[data-anime-search]");
      this.sort = this.querySelector("[data-anime-sort]");
      this.random = this.querySelector("[data-anime-random]");
      this.more = this.querySelector("[data-anime-more]");
      this.dialog = this.querySelector("[data-anime-dialog]");
      this.filter = "all";

      this.dialog.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          this.dialog.close();
        }
      });

      for (const button of this.filters) {
        button.addEventListener("click", () => {
          this.filter = button.dataset.filter;
          for (const filter of this.filters) {
            filter.setAttribute("aria-pressed", String(filter === button));
          }
          this.reset();
        });
      }
      this.search.addEventListener("input", () => this.reset());
      this.sort.addEventListener("change", () => this.reset());
      this.random.addEventListener("click", () => {
        const entry = this.matches[Math.floor(Math.random() * this.matches.length)];
        if (entry) this.open(entry);
      });
      this.more.querySelector("button").addEventListener("click", () => {
        this.limit += PAGE_SIZE;
        this.render();
      });
      for (const entry of this.entries) {
        const button = entry.querySelector("[data-anime-open]");
        button.disabled = false;
        button.addEventListener("click", () => this.open(entry));
      }

      this.reset();
    }

    reset() {
      this.limit = PAGE_SIZE;
      this.render();
    }

    render() {
      const query = folded(this.search.value);
      this.matches = this.entries.filter((entry) => (
        (this.filter === "all" || this.filter === entry.dataset.state)
        && folded(entry.querySelector("h2").textContent).includes(query)
      ));
      if (this.sort.value !== "default") {
        const sort = this.sort.value;
        this.matches.sort((a, b) => number(b.dataset[sort]) - number(a.dataset[sort]));
      }

      const visible = this.matches.slice(0, this.limit);
      const shown = new Set(visible);
      for (const entry of this.entries) entry.hidden = !shown.has(entry);
      this.grid.append(...visible);
      this.querySelector("[data-anime-count]").textContent = String(this.matches.length);
      this.querySelector("[data-anime-empty]").hidden = this.matches.length > 0;
      this.random.disabled = this.matches.length === 0;
      this.more.hidden = this.matches.length <= this.limit;
    }

    open(entry) {
      const title = entry.querySelector("h2").textContent.trim();
      this.dialog.querySelector("[data-detail-title]").textContent = title;
      const details = [entry.querySelector(".xhalo-state").textContent.trim(), entry.dataset.year];
      if (entry.dataset.score) details.push(`我的评分 ${entry.dataset.score} / 10`);
      this.dialog.querySelector("[data-detail-meta]").textContent = details.filter(Boolean).join(" · ");

      const note = this.dialog.querySelector("[data-detail-note]");
      note.textContent = entry.querySelector("[data-anime-note]").textContent.trim();
      note.hidden = !note.textContent;

      const cover = this.dialog.querySelector("[data-detail-cover]");
      const source = entry.querySelector(".xhalo-poster img");
      cover.hidden = !source;
      if (source) cover.src = source.src;
      else cover.removeAttribute("src");

      const link = this.dialog.querySelector("[data-detail-link]");
      const address = entry.querySelector("[data-anime-link]").textContent.trim();
      link.hidden = !/^https?:\/\//i.test(address);
      if (link.hidden) link.removeAttribute("href");
      else link.href = address;

      if (!this.dialog.open) this.dialog.showModal();
    }
  }

  class BlogTimeline extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.ready = true;
      const list = this.querySelector("[data-timeline-list]");
      const events = Array.from(list.children).filter((event) => /^\d{4}-\d{2}-\d{2}$/.test(event.dataset.date));
      events.sort((a, b) => b.dataset.date.localeCompare(a.dataset.date));
      this.querySelector("[data-timeline-empty]").hidden = events.length > 0;
      if (!events.length) {
        list.replaceChildren();
        return;
      }

      const groups = new Map();
      const years = this.querySelector("[data-year-links]");
      let previousMonth = "";
      for (const event of events) {
        const year = event.dataset.date.slice(0, 4);
        if (!groups.has(year)) {
          const section = document.createElement("section");
          section.className = "xhalo-timeline-group";
          section.id = `timeline-${year}`;
          const heading = document.createElement("h2");
          heading.textContent = year;
          heading.className = "xhalo-timeline-year";
          const entries = document.createElement("ol");
          entries.className = "xhalo-timeline-list";
          section.append(heading, entries);
          groups.set(year, entries);
          list.before(section);

          const link = document.createElement("a");
          link.href = `#${section.id}`;
          link.textContent = year;
          years.append(link);
        }
        const month = event.dataset.date.slice(0, 7);
        if (month !== previousMonth && groups.get(year).children.length) {
          event.classList.add("xhalo-event-new-month");
        }
        previousMonth = month;
        event.querySelector("time").textContent = event.dataset.date.slice(5).replace("-", ".");
        groups.get(year).append(event);
      }
      list.remove();
      years.hidden = groups.size < 2;
    }
  }

  class FriendLinksPage extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.ready = true;

      this.cards = Array.from(this.querySelectorAll(".xhalo-links-groups .xhalo-link-card"));
      this.sections = Array.from(this.querySelectorAll("[data-group-section]"));
      this.tabs = Array.from(this.querySelectorAll("[data-group-filter]"));
      this.searchInput = this.querySelector("[data-links-search]");
      this.totalNode = this.querySelector("[data-links-total]");
      this.emptyNode = this.querySelector("[data-links-empty]");
      this.randomButton = this.querySelector("[data-links-random]");
      this.toastNode = this.querySelector("[data-links-toast]");
      this.activeGroup = "all";

      const extractHost = (raw) => {
        try {
          return new URL(raw, window.location.origin).hostname.replace(/^www\./i, "");
        } catch (_) {
          return "";
        }
      };

      for (const card of this.cards) {
        const hostNode = card.querySelector("[data-link-host]");
        const host = extractHost(card.dataset.url || card.href || "");
        if (hostNode) hostNode.textContent = host;
        card.dataset.haystack = folded([
          card.querySelector(".xhalo-link-name")?.textContent || "",
          card.querySelector(".xhalo-link-desc")?.textContent || "",
          host,
        ].join(" "));
      }

      if (this.totalNode) this.totalNode.textContent = String(this.cards.length);
      if (this.randomButton) this.randomButton.disabled = this.cards.length === 0;

      const filtersWrap = this.querySelector("[data-links-filters]");
      if (filtersWrap && this.sections.length < 2) {
        for (const tab of this.tabs) {
          if (tab.dataset.groupFilter !== "all") tab.hidden = true;
        }
      }

      for (const img of this.querySelectorAll("img[data-link-avatar]")) {
        const showFallback = () => {
          img.hidden = true;
          const fallback = img.parentElement?.querySelector(".xhalo-link-fallback");
          if (fallback) fallback.hidden = false;
        };
        img.addEventListener("error", showFallback, { once: true });
        if (img.complete && img.naturalWidth === 0) showFallback();
      }

      const applyFilters = () => {
        const query = folded(this.searchInput?.value || "");
        let visibleCount = 0;
        for (const section of this.sections) {
          const groupMatch = this.activeGroup === "all" || section.dataset.groupSection === this.activeGroup;
          let sectionVisible = 0;
          for (const card of section.querySelectorAll(".xhalo-link-card")) {
            const matched = groupMatch && (!query || (card.dataset.haystack || "").includes(query));
            card.hidden = !matched;
            if (matched) sectionVisible += 1;
          }
          section.hidden = sectionVisible === 0;
          visibleCount += sectionVisible;
        }
        if (this.emptyNode) this.emptyNode.hidden = visibleCount > 0;
        if (this.randomButton) this.randomButton.disabled = visibleCount === 0;
      };

      for (const tab of this.tabs) {
        tab.addEventListener("click", () => {
          this.activeGroup = tab.dataset.groupFilter || "all";
          for (const item of this.tabs) {
            item.setAttribute("aria-pressed", String(item === tab));
          }
          applyFilters();
        });
      }

      if (this.searchInput) {
        this.searchInput.addEventListener("input", applyFilters);
      }

      if (this.randomButton) {
        this.randomButton.addEventListener("click", () => {
          const pool = this.cards.filter((card) => !card.hidden);
          if (!pool.length) return;
          const chosen = pool[Math.floor(Math.random() * pool.length)];
          if (chosen?.href) window.open(chosen.href, "_blank", "noopener,noreferrer");
        });
      }

      applyFilters();
      this.setupBusinessCard(extractHost);
      this.setupApplyTemplate();
    }

    setupBusinessCard(extractHost) {
      const codeNode = this.querySelector("[data-card-code]");
      const hostNode = this.querySelector("[data-card-host]");
      const copyButton = this.querySelector("[data-card-copy]");
      const formatButtons = Array.from(this.querySelectorAll("[data-card-formats] button[data-format]"));
      if (!codeNode) return;

      const name = this.dataset.cardName || document.title || "拾光印迹";
      const url = this.dataset.cardUrl || window.location.origin;
      const avatar = this.dataset.cardAvatar
        ? new URL(this.dataset.cardAvatar, window.location.origin).href
        : `${window.location.origin}/favicon.ico`;
      const desc = this.dataset.cardDesc || "";
      if (hostNode) hostNode.textContent = extractHost(url);

      const renderSnippet = (format) => {
        if (format === "json") {
          return JSON.stringify({ name, url, avatar, description: desc }, null, 2);
        }
        if (format === "md") {
          return `[${name}](${url}) — ${desc}`;
        }
        if (format === "text") {
          return `名称：${name}\n网址：${url}\n头像：${avatar}\n简介：${desc}`;
        }
        return `name: ${name}\nurl: ${url}\navatar: ${avatar}\ndescription: ${desc}`;
      };

      let currentFormat = "yaml";
      const update = (format) => {
        currentFormat = format;
        codeNode.textContent = renderSnippet(format);
        for (const btn of formatButtons) {
          btn.setAttribute("aria-selected", String(btn.dataset.format === format));
        }
      };

      for (const btn of formatButtons) {
        btn.addEventListener("click", () => update(btn.dataset.format || "yaml"));
      }
      update(currentFormat);

      if (copyButton) {
        copyButton.addEventListener("click", async () => {
          const ok = await this.copyText(codeNode.textContent || "");
          const original = copyButton.textContent;
          copyButton.textContent = ok ? "已复制 ✓" : "请手动复制";
          window.setTimeout(() => { copyButton.textContent = original; }, 1800);
        });
      }
    }

    setupApplyTemplate() {
      const applyButton = this.querySelector("[data-copy-template]");
      if (!applyButton) return;
      const template = "站点名称：\n站点链接：https://\n一句话简介：\n头像链接：https://\nRSS（可选）：";
      applyButton.addEventListener("click", async () => {
        const ok = await this.copyText(template);
        this.showToast(ok ? "已复制申请信模板，可直接粘贴留言或发邮件 ✓" : "复制失败，请手动填写");
        const comments = document.getElementById("comments");
        if (comments) comments.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    showToast(message) {
      if (!this.toastNode) return;
      this.toastNode.textContent = message;
      this.toastNode.hidden = false;
      window.clearTimeout(this.toastTimer);
      this.toastTimer = window.setTimeout(() => { this.toastNode.hidden = true; }, 3200);
    }

    async copyText(value) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value);
          return true;
        }
      } catch (_) {}
      try {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.append(area);
        area.select();
        const ok = document.execCommand("copy");
        area.remove();
        return ok;
      } catch (_) {
        return false;
      }
    }
  }

  if (!customElements.get("xhalo-anime")) customElements.define("xhalo-anime", AnimeCollection);
  if (!customElements.get("xhalo-timeline")) customElements.define("xhalo-timeline", BlogTimeline);
  if (!customElements.get("xhalo-links")) customElements.define("xhalo-links", FriendLinksPage);
})();
