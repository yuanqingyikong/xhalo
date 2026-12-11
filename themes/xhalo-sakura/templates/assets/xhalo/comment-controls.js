const controlsByList = new WeakMap();
const voteButtons = new WeakSet();
const downvoteKey = "xhalo-comment-downvotes";
const pendingVotes = new Set();
const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const icons = {
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  refresh: '<path d="M4.5 9a7.5 7.5 0 0 1 12.8-2.3L20 9m0-5v5h-5M19.5 15A7.5 7.5 0 0 1 6.7 17.3L4 15m0 5v-5h5"/>',
  up: '<path d="M7.5 10 11 4.5A2 2 0 0 1 13 6.7L12 10h5.8a2 2 0 0 1 1.9 2.5l-1.4 5.1a2 2 0 0 1-1.9 1.4H7.5M4 10h3.5v9H4z"/>',
  down: '<path d="M7.5 14 11 19.5a2 2 0 0 0 2-2.2L12 14h5.8a2 2 0 0 0 1.9-2.5l-1.4-5.1A2 2 0 0 0 16.4 5H7.5M4 5h3.5v9H4z"/>',
  reply: '<path d="M20 11.5a7.5 7.5 0 0 1-7.8 7.2 9 9 0 0 1-3.1-.5L5 20l1.1-3.7A6.9 6.9 0 0 1 4 11.5a7.5 7.5 0 0 1 8-7.2 7.5 7.5 0 0 1 8 7.2Z"/>',
};

function icon(name) {
  return `<svg class="xhalo-comment-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

export function formatCommentDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function enhanceCommentDate(root) {
  const time = root.querySelector("time[datetime]");
  const date = formatCommentDate(time?.dateTime);
  if (!date) return;
  // Keep Lit's markers and the native permalink interaction in place.
  const text = [...time.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
  if (text && text.data !== date) text.data = date;
}

function commentTime(comment) {
  return Date.parse(comment.spec.creationTime || comment.metadata.creationTimestamp) || 0;
}

export function hotComments(comments) {
  return [...comments].sort((left, right) =>
    Number(Boolean(right.spec.top)) - Number(Boolean(left.spec.top)) ||
    (right.stats?.upvote ?? 0) - (left.stats?.upvote ?? 0) || commentTime(right) - commentTime(left)
  );
}

function filterComments(comments, term, document) {
  const query = term.toLocaleLowerCase();
  const content = document.createElement("template");
  return comments.filter((comment) => {
    content.innerHTML = comment.spec.content || "";
    return [comment.owner?.displayName, content.content.textContent].some((value) =>
      value?.toLocaleLowerCase().includes(query)
    );
  });
}

export function pagedComments(comments, requestedPage, size) {
  const total = comments.length;
  const totalPages = Math.ceil(total / size);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));
  return {
    items: comments.slice((page - 1) * size, page * size).map((comment) => ({ ...comment })),
    page,
    size,
    total,
    totalPages,
    first: page === 1,
    last: page >= totalPages,
    hasPrevious: page > 1,
    hasNext: page < totalPages,
  };
}

async function requestComments(list, page, size, oldest, signal) {
  const basic = list.configMapData?.basic;
  const replySize = Math.min(basic?.withReplySize ?? 5, basic?.replySize ?? 10);
  const url = new URL(`${list.baseUrl}/apis/api.halo.run/v1alpha1/comments`, location.origin);
  url.search = new URLSearchParams({
    group: list.group,
    kind: list.kind,
    name: list.name,
    version: list.version,
    page,
    size,
    withReplies: basic?.withReplies || false,
    replySize,
  });
  if (oldest) {
    url.searchParams.append("sort", "spec.top,desc");
    url.searchParams.append("sort", "spec.creationTime,asc");
  }
  const response = await fetch(url, { credentials: "same-origin", cache: "no-cache", signal });
  if (!response.ok) throw new Error("无法加载留言");
  return response.json();
}

async function allComments(list, oldest, signal) {
  const comments = new Map();
  let nextPage = 1;
  while (!signal.aborted) {
    const result = await requestComments(list, nextPage, 50, oldest, signal);
    for (const comment of result.items) comments.set(comment.metadata.name, comment);
    if (!result.hasNext || result.items.length === 0) break;
    nextPage++;
  }
  return [...comments.values()];
}

async function refreshVisibleReplyCount(list, result, name, signal) {
  const comment = result.items.find((item) => item.metadata.name === name);
  if (!comment) return;
  const url = new URL(`${list.baseUrl}/apis/api.console.halo.run/v1alpha1/replies`, location.origin);
  url.search = new URLSearchParams({ commentName: name, page: 1, size: 1 });
  for (const filter of ["spec.approved=true", "spec.hidden=false", "!metadata.deletionTimestamp"]) {
    url.searchParams.append("fieldSelector", filter);
  }
  const response = await fetch(url, { credentials: "same-origin", signal });
  if (!response.ok) return;
  const { total } = await response.json();
  comment.status = { ...comment.status, visibleReplyCount: total };
}

function createCommentControls(list) {
  const document = list.ownerDocument;
  const container = document.createElement("div");
  container.innerHTML = `
    <div class="xhalo-comment-tools" role="group" aria-label="评论列表工具">
      <button type="button" data-sort="latest" aria-pressed="true">最新</button>
      <button type="button" data-sort="oldest" aria-pressed="false">最早</button>
      <button type="button" data-sort="hot" aria-pressed="false">热门</button>
      <button type="button" data-search aria-label="搜索留言" title="搜索留言" aria-expanded="false">${icon("search")}</button>
      <button type="button" data-refresh aria-label="刷新留言" title="刷新留言">${icon("refresh")}</button>
    </div>
    <form class="xhalo-comment-search" role="search" aria-label="搜索留言" hidden>
      <input type="search" aria-label="按留言内容或昵称搜索" placeholder="按留言内容或昵称搜索" maxlength="100">
      <button type="submit">搜索</button>
      <button type="button" data-clear>清除</button>
    </form>
    <p class="xhalo-comment-status" role="status"></p>`;
  const [toolbar, search, status] = container.children;
  const input = search.querySelector("input");
  const searchButton = toolbar.querySelector("[data-search]");
  let mode = "latest";
  let term = "";
  let archive;
  let activeRequest;

  list.fetchComments = async (options = {}) => {
    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;
    const { signal } = controller;
    const sort = mode;
    const query = term;
    const page = options.page || list.comments.page || 1;
    if (options.refresh || options.replyCountFor || (options.scrollIntoView && options.page === 1)) archive = undefined;
    toolbar.setAttribute("aria-busy", "true");
    status.textContent = "正在加载留言…";
    try {
      const size = list.configMapData?.basic.size || 20;
      const oldest = sort === "oldest";
      let result;
      if (sort !== "hot" && !query) {
        result = await requestComments(list, page, size, oldest, signal);
        const lastPage = Math.max(result.totalPages, 1);
        if (page > lastPage) result = await requestComments(list, lastPage, size, oldest, signal);
      } else {
        const comments = archive?.oldest === oldest ? archive.comments : await allComments(list, oldest, signal);
        if (signal.aborted || !list.isConnected) return;
        archive = { oldest, comments };
        const matches = query ? filterComments(comments, query, document) : comments;
        result = pagedComments(sort === "hot" ? hotComments(matches) : matches, page, size);
      }
      if (options.replyCountFor) await refreshVisibleReplyCount(list, result, options.replyCountFor, signal);
      if (signal.aborted || !list.isConnected) return;
      list.loadFailed = false;
      list.comments = result;
      list.syncPageToUrl?.();
      status.textContent = query ? `找到 ${result.total} 条相关留言` : "";
      if (options.scrollIntoView) list.scrollIntoView({ block: "start" });
    } catch {
      if (!signal.aborted) status.textContent = "留言加载失败，请刷新重试。";
    } finally {
      if (!signal.aborted) toolbar.removeAttribute("aria-busy");
    }
  };

  for (const button of toolbar.querySelectorAll("[data-sort]")) {
    button.addEventListener("click", () => {
      if (mode === button.dataset.sort) return;
      mode = button.dataset.sort;
      for (const option of toolbar.querySelectorAll("[data-sort]")) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      void list.fetchComments({ page: 1 });
    });
  }
  searchButton.addEventListener("click", () => {
    search.hidden = !search.hidden;
    searchButton.setAttribute("aria-expanded", String(!search.hidden));
    if (!search.hidden) input.focus();
  });
  search.addEventListener("submit", (event) => {
    event.preventDefault();
    term = input.value.trim();
    void list.fetchComments({ page: 1 });
  });
  search.querySelector("[data-clear]").addEventListener("click", () => {
    input.value = "";
    term = "";
    void list.fetchComments({ page: 1 });
    input.focus();
  });
  toolbar.querySelector("[data-refresh]").addEventListener("click", () => {
    void list.fetchComments({ refresh: true });
  });
  return [toolbar, search, status];
}

export function enhanceCommentList(list, root) {
  const heading = root.querySelector(".comment-stats");
  if (!heading || typeof list.fetchComments !== "function" || !list.comments) return;
  if (!controlsByList.has(list)) controlsByList.set(list, createCommentControls(list));
  const controls = controlsByList.get(list);
  if (heading.nextElementSibling !== controls[0]) heading.after(...controls);
}

function readDownvotes() {
  try {
    const votes = JSON.parse(localStorage.getItem(downvoteKey) || "[]");
    return new Set(Array.isArray(votes) ? votes : []);
  } catch {
    return new Set();
  }
}

const downvotes = readDownvotes();

function addDownvote(item, like, name, plural) {
  const button = item.ownerDocument.createElement("button");
  const key = `${plural}/${name}`;
  button.type = "button";
  button.slot = "action";
  button.className = "xhalo-downvote xhalo-comment-action";
  button.title = downvotes.has(key) ? "已点踩" : "点踩";
  button.setAttribute("aria-label", "点踩");
  button.setAttribute("aria-pressed", String(downvotes.has(key)));
  button.innerHTML = icon("down");
  like.after(button);

  button.addEventListener("click", async () => {
    if (pendingVotes.has(key) || downvotes.has(key)) return;
    pendingVotes.add(key);
    button.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(`${item.baseUrl}/apis/api.halo.run/v1alpha1/trackers/downvote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name, plural, group: "content.halo.run" }),
      });
      if (!response.ok) throw new Error("无法点踩");
      downvotes.add(key);
      button.setAttribute("aria-pressed", "true");
      button.setAttribute("aria-label", "点踩");
      button.title = "已点踩";
      try { localStorage.setItem(downvoteKey, JSON.stringify([...downvotes])); } catch { /* keep this visit's vote */ }
    } catch {
      button.title = "点踩失败，点击重试";
      button.setAttribute("aria-label", button.title);
    } finally {
      pendingVotes.delete(key);
      button.removeAttribute("aria-busy");
    }
  });
}

function setActionIcon(button, type) {
  const wrapper = button?.querySelector(".icon-button-icon");
  if (!wrapper || wrapper.querySelector(".xhalo-comment-icon")) return;
  button.classList.add("xhalo-comment-action", `xhalo-comment-${type}`);
  wrapper.insertAdjacentHTML("afterbegin", icon(type));
}

export function enhanceCommentActions(item, root) {
  const like = root.querySelector('button[slot="action"][aria-pressed]');
  const entry = item.reply || item.comment;
  if (!like || !entry?.metadata?.name) return;
  setActionIcon(like, "up");
  if (!voteButtons.has(like)) {
    voteButtons.add(like);
    addDownvote(item, like, entry.metadata.name, item.localName === "reply-item" ? "replies" : "comments");
  }

  const writeReply = root.querySelector(".reply-button");
  const thread = root.querySelector(".show-replies-button");
  setActionIcon(writeReply || thread, "reply");
  const footer = root.querySelector('base-comment-item > div[slot="footer"]');
  const count = item.comment?.status?.visibleReplyCount;
  let toggle = footer?.querySelector(".xhalo-reply-toggle");
  if (!writeReply || !thread || !footer || !count) {
    toggle?.remove();
    writeReply?.removeAttribute("data-reply-count");
    thread?.classList.remove("xhalo-native-thread-toggle");
    return;
  }
  writeReply.dataset.replyCount = count;
  if (!toggle) {
    toggle = item.ownerDocument.createElement("button");
    toggle.type = "button";
    toggle.className = "xhalo-reply-toggle";
    toggle.addEventListener("click", () => root.querySelector(".show-replies-button")?.click());
    footer.append(toggle);
  }
  thread.classList.add("xhalo-native-thread-toggle");
  const expanded = thread.getAttribute("aria-expanded") === "true";
  toggle.setAttribute("aria-expanded", String(expanded));
  const label = expanded ? "收起回复" : `展开 ${count} 条回复`;
  if (toggle.textContent !== label) toggle.textContent = label;
}
