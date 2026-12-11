import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
import {
  enhanceGuestAvatar,
  guestPattern,
  guestPhotoUrl,
} from "./templates/assets/xhalo/comment-avatar.js";

const require = createRequire(new URL("../../ui/package.json", import.meta.url));
const { JSDOM } = require("jsdom");
const blog = "https://blog.example.test/";
const hash = createHash("sha256").update("guest@example.test").digest("hex");

function avatarFixture(kind = "Email", source = "", tag = "comment-item") {
  const { window } = new JSDOM("", { url: blog });
  const item = window.document.createElement(tag);
  item[tag === "reply-item" ? "reply" : "comment"] = {
    owner: { kind, displayName: "星空" },
    metadata: { name: "guest-example" },
    spec: { owner: { annotations: { "email-hash": hash } } },
  };
  const base = window.document.createElement("base-comment-item");
  base.userAvatar = source;
  item.attachShadow({ mode: "open" }).append(base);
  const root = base.attachShadow({ mode: "open" });
  root.innerHTML = '<div class="item-avatar"><user-avatar></user-avatar></div>';
  const native = root.querySelector("user-avatar");
  if (source) native.setAttribute("src", source);
  window.document.body.append(item);
  return { window, root, native, base, item };
}

test("patterns are stable, distinct and mirrored", () => {
  const tiles = guestPattern(hash);
  assert.deepEqual(tiles, guestPattern(hash));
  assert.notDeepEqual(tiles, guestPattern("another-guest"));
  assert.equal(tiles.length, 25);
  for (let row = 0; row < 5; row++) {
    const line = tiles.slice(row * 5, row * 5 + 5);
    assert.deepEqual(line, [...line].reverse());
  }
});

test("requests a real Gravatar photo and accepts valid current custom sources", () => {
  assert.equal(guestPhotoUrl(`https://gravatar.com/avatar/${hash}?f=y&d=identicon&size=80`, blog),
    `https://gravatar.com/avatar/${hash}?d=404&s=96`);
  assert.equal(guestPhotoUrl("https://gravatar.com/avatar/undefined", blog), "");
  assert.equal(guestPhotoUrl("javascript:alert(1)", blog), "");
  assert.equal(guestPhotoUrl("/avatar/photo.png", blog), `${blog}avatar/photo.png`);
});

test("replies use a local pattern until a real photo loads, while a photo failure keeps the pattern", () => {
  const source = `https://gravatar.com/avatar/${hash}`;
  const { window, root, native } = avatarFixture("Email", source, "reply-item");
  native.setAttribute("href", "https://reader.example.test/");
  enhanceGuestAvatar(root);
  enhanceGuestAvatar(root);
  const avatar = root.querySelector(".xhalo-guest-avatar");
  assert.equal(avatar.href, "https://reader.example.test/");
  assert.equal(root.querySelectorAll(".xhalo-guest-avatar").length, 1);
  assert.equal(avatar.querySelector(".xhalo-guest-avatar-pattern").children.length, 25);
  assert.equal(avatar.dataset.photo, undefined);
  assert.equal(native.getAttribute("src"), "");
  avatar.querySelector("img").dispatchEvent(new window.Event("load"));
  assert.equal(avatar.dataset.photo, "ready");

  const failed = avatarFixture("Email", source);
  enhanceGuestAvatar(failed.root);
  failed.root.querySelector(".xhalo-guest-avatar img").dispatchEvent(new failed.window.Event("error"));
  enhanceGuestAvatar(failed.root);
  assert.equal(failed.root.querySelector(".xhalo-guest-avatar img"), null);
  assert.ok(failed.root.querySelector(".xhalo-guest-avatar-pattern"));
});

test("guests with third-party avatars disabled render locally and Halo accounts keep uploaded pictures", () => {
  const guest = avatarFixture();
  enhanceGuestAvatar(guest.root);
  assert.ok(guest.root.querySelector(".xhalo-guest-avatar-pattern"));
  assert.equal(guest.root.querySelector(".xhalo-guest-avatar img"), null);

  const admin = avatarFixture("User", "/upload/admin.png");
  enhanceGuestAvatar(admin.root);
  assert.equal(admin.native.getAttribute("src"), "/upload/admin.png");
  assert.equal(admin.root.querySelector(".xhalo-guest-avatar"), null);

  guest.item.comment.owner.kind = "User";
  guest.base.userAvatar = "/upload/admin.png";
  enhanceGuestAvatar(guest.root);
  assert.equal(guest.native.getAttribute("src"), "/upload/admin.png");
  assert.equal(guest.root.querySelector(".xhalo-guest-avatar"), null);
});
