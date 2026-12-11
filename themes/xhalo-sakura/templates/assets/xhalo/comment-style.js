import { enhanceCommentActions, enhanceCommentDate, enhanceCommentList } from "./comment-controls.js";
import { enhanceGuestAvatar } from "./comment-avatar.js";

(() => {
  let stylesheet;
  const configuredFields = new WeakSet();
  const styledComponents =
    "base-form, comment-list, comment-content, comment-replies, comment-item, reply-item, base-comment-item, comment-link";
  const nestedComponents = `${styledComponents}, comment-form, reply-form`;

  async function loadStyles(url) {
    const result = await fetch(url);
    if (!result.ok) return null;
    const sheet = new CSSStyleSheet();
    return sheet.replace(await result.text());
  }

  function configureLoginNotice(root) {
    const footer = root.querySelector(".form__footer");
    if (!footer?.querySelector(".form-login") || footer.querySelector(".xhalo-comment-guest-disabled")) {
      return;
    }

    const notice = root.ownerDocument.createElement("p");
    notice.className = "xhalo-comment-guest-disabled";
    notice.hidden = true;
    notice.textContent = "当前站点尚未开放游客评论。";
    footer.prepend(notice);
  }

  function configureGuestForm(root) {
    const fields = root.querySelector(".form-inputs");
    if (!fields) return;

    const login = fields.querySelector(".form-login-link");
    if (login) login.hidden = true;
    for (const name of ["displayName", "email", "website"]) {
      const input = fields.querySelector(`input[name="${name}"]`);
      if (!input || configuredFields.has(input)) continue;
      configuredFields.add(input);

      input.required = name !== "website";
      input.placeholder = `${input.placeholder}（${input.required ? "必填" : "选填"}）`;
      if (name === "displayName") {
        input.pattern = ".*\\S.*";
        input.title = "昵称至少要有一个非空白字符";
      }
    }
  }

  class CommentPanel extends HTMLElement {
    connectedCallback() {
      this.observed = new WeakSet();
      this.observer = new MutationObserver(() => this.refresh());
      if (window.CSSStyleSheet?.prototype.replace && this.dataset.stylesheet) {
        stylesheet ??= loadStyles(this.dataset.stylesheet).catch(() => null);
      }
      this.observe(this);
      this.refresh();
    }

    disconnectedCallback() {
      this.observer?.disconnect();
    }

    observe(root) {
      if (!root || this.observed.has(root)) return;
      const options = root.host?.localName === "comment-link"
        ? { childList: true, subtree: true, characterData: true, attributeFilter: ["datetime"] }
        : { childList: true, subtree: true };
      if (root.host?.localName === "base-comment-item") options.attributeFilter = ["src", "href"];
      this.observer.observe(root, options);
      this.observed.add(root);
    }

    collectRoots(root, styled) {
      this.observe(root);
      for (const component of root.querySelectorAll(nestedComponents)) {
        const child = component.shadowRoot;
        if (!child) continue;
        if (component.localName === "base-form") {
          configureLoginNotice(child);
          configureGuestForm(child);
          if (component.getRootNode().host?.localName === "comment-form") {
            component.toggleAttribute("data-xhalo-main-form", true);
            const editor = child.querySelector("comment-editor")?.shadowRoot;
            if (editor) styled.push(editor);
          }
        }
        if (component.localName === "comment-list") enhanceCommentList(component, child);
        if (component.localName === "comment-link") enhanceCommentDate(child);
        if (component.matches("comment-item, reply-item")) enhanceCommentActions(component, child);
        if (component.matches(styledComponents)) styled.push(child);
        this.collectRoots(child, styled);
      }
    }

    async refresh() {
      const widget = this.querySelector("comment-widget")?.shadowRoot;
      if (!widget) return;
      const roots = [];
      this.collectRoots(widget, roots);
      if (!roots.length || !window.CSSStyleSheet?.prototype.replace || !this.dataset.stylesheet) {
        return;
      }

      // The widget's public variables still apply if a plugin version changes its markup.
      stylesheet ??= loadStyles(this.dataset.stylesheet).catch(() => null);
      const sheet = await stylesheet;
      if (!sheet || !this.isConnected) return;
      for (const root of roots) {
        if (!root.adoptedStyleSheets.includes(sheet)) {
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        }
        if (root.host?.localName === "base-comment-item") enhanceGuestAvatar(root);
      }
    }
  }

  if (!customElements.get("xhalo-comment-panel")) {
    customElements.define("xhalo-comment-panel", CommentPanel);
  }
})();
