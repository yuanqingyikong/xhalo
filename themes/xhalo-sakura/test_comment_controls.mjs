import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import {
  enhanceCommentActions,
  enhanceCommentDate,
  enhanceCommentList,
  formatCommentDate,
  pagedComments,
} from "./templates/assets/xhalo/comment-controls.js";

const require = createRequire(new URL("../../ui/package.json", import.meta.url));
const { JSDOM } = require("jsdom");
const settle = () => new Promise(setImmediate);

function openPage() {
  const { window } = new JSDOM("", { url: "https://blog.example.test/archives/sample" });
  Object.assign(globalThis, { location: window.location, localStorage: window.localStorage, Node: window.Node });
  return window.document;
}

function comment(name, content, upvote = 0, top = false) {
  return { metadata: { name }, owner: { displayName: name }, spec: { content, top }, stats: { upvote } };
}

test("formats the date in China time while preserving the native permalink markup", () => {
  const document = openPage();
  const host = document.createElement("comment-link");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = '<button><time datetime="2026-11-23T18:02:00Z"><!--lit-->两小时前</time></button>';
  const time = root.querySelector("time");
  const marker = time.firstChild;
  enhanceCommentDate(root);
  assert.equal(time.textContent, "2026-11-24");
  assert.equal(time.firstChild, marker);
  assert.equal(time.dateTime, "2026-11-23T18:02:00Z");
  assert.equal(formatCommentDate("invalid"), "");
});

test("sorts and searches beyond the first page and refreshes the active selection", async () => {
  const document = openPage();
  const currentPage = comment("new", "普通留言", 1);
  const earlierPage = comment("Old Nickname", "<p>图<span>片</span>测试</p>", 5);
  const pinned = comment("pin", "置顶", 0, true);
  const list = document.createElement("comment-list");
  const root = list.attachShadow({ mode: "open" });
  root.innerHTML = '<div class="comment-list-main"><h3 class="comment-stats">3 条评论</h3></div>';
  document.body.append(list);
  Object.assign(list, {
    baseUrl: "", group: "content.halo.run", kind: "Post", name: "sample", version: "v1alpha1",
    comments: pagedComments([pinned, currentPage, earlierPage], 1, 2),
    configMapData: { basic: { size: 2, withReplies: true, withReplySize: 2 } },
    fetchComments() {},
  });
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(url);
    const page = Number(url.searchParams.get("page"));
    if (url.searchParams.has("sort")) return Response.json(pagedComments([pinned, earlierPage, currentPage], page, 2));
    return Response.json(pagedComments([pinned, currentPage, earlierPage], page, 2));
  };

  enhanceCommentList(list, root);
  root.querySelector('[data-sort="oldest"]').click();
  await settle();
  assert.deepEqual(requests[0].searchParams.getAll("sort"), ["spec.top,desc", "spec.creationTime,asc"]);
  assert.equal(list.comments.items[1].owner.displayName, earlierPage.owner.displayName);

  root.querySelector('[data-sort="hot"]').click();
  await settle();
  assert.deepEqual(requests.slice(1).map((url) => url.searchParams.get("page")), ["1", "2"]);
  assert.deepEqual(list.comments.items.map((item) => item.metadata.name), ["pin", "Old Nickname"]);
  assert.equal(list.comments.hasNext, true);
  assert.equal(requests.at(-1).searchParams.get("replySize"), "2");

  root.querySelector("[data-search]").click();
  assert.equal(root.activeElement, root.querySelector("input"));
  const search = root.querySelector("form");
  search.querySelector("input").value = "图片";
  search.dispatchEvent(new document.defaultView.Event("submit", { cancelable: true }));
  await settle();
  assert.equal(list.comments.total, 1);
  assert.equal(list.comments.items[0].owner.displayName, earlierPage.owner.displayName);

  root.querySelector("[data-refresh]").click();
  await settle();
  assert.deepEqual(requests.slice(-2).map((url) => url.searchParams.get("page")), ["1", "2"]);
  assert.equal(list.comments.total, 1);
  assert.equal(root.querySelector('[data-sort="hot"]').getAttribute("aria-pressed"), "true");
  enhanceCommentList(list, root);
  assert.equal(root.querySelectorAll(".xhalo-comment-tools").length, 1);
});

test("reuses native replies and sends a downvote only once to the existing HALO endpoint", async () => {
  const document = openPage();
  const item = document.createElement("comment-item");
  item.baseUrl = "";
  item.comment = { ...comment("entry", "留言"), status: { visibleReplyCount: 2 } };
  const root = item.attachShadow({ mode: "open" });
  root.innerHTML = `<base-comment-item>
    <button slot="action" aria-pressed="false"><div class="icon-button-icon"><i></i></div></button>
    <button slot="action" class="show-replies-button" aria-expanded="true"></button>
    <button slot="action" class="reply-button"><div class="icon-button-icon"><i></i></div></button>
    <div slot="footer"></div>
  </base-comment-item>`;
  document.body.append(item);
  const nativeToggle = root.querySelector(".show-replies-button");
  nativeToggle.addEventListener("click", () => nativeToggle.setAttribute("aria-expanded", "false"));
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, method: options.method, body: JSON.parse(options.body) });
    return new Response(null, { status: 200 });
  };

  enhanceCommentActions(item, root);
  root.querySelector(".xhalo-reply-toggle").click();
  enhanceCommentActions(item, root);
  assert.equal(root.querySelector(".xhalo-reply-toggle").textContent, "展开 2 条回复");
  const down = root.querySelector(".xhalo-downvote");
  down.click();
  down.click();
  await settle();
  assert.equal(down.getAttribute("aria-pressed"), "true");
  assert.deepEqual(requests, [{
    url: "/apis/api.halo.run/v1alpha1/trackers/downvote",
    method: "POST",
    body: { name: "entry", plural: "comments", group: "content.halo.run" },
  }]);
  assert.deepEqual(JSON.parse(localStorage.getItem("xhalo-comment-downvotes")), ["comments/entry"]);
});
