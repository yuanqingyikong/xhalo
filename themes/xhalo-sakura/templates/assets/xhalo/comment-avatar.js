const guestAvatars = new WeakMap();
const gravatarHosts = new Set(["gravatar.com", "www.gravatar.com", "secure.gravatar.com"]);
const gravatarPath = /^\/avatar\/(?:[\da-f]{32}|[\da-f]{64})(?:\.(?:jpg|png))?$/i;

function httpUrl(value, base) {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return /^(https?):$/.test(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function guestPhotoUrl(source, base) {
  const url = httpUrl(source, base);
  if (!url) return "";
  if (gravatarHosts.has(url.hostname)) {
    if (!gravatarPath.test(url.pathname)) return "";
    for (const parameter of ["default", "forcedefault", "f", "size"]) {
      url.searchParams.delete(parameter);
    }
    url.searchParams.set("d", "404");
    url.searchParams.set("s", "96");
  }
  return url.href;
}

export function guestPattern(seed) {
  let hash = 2166136261;
  for (const character of seed) {
    hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  }
  return Array.from({ length: 25 }, (_, index) => {
    const column = index % 5;
    const cell = Math.floor(index / 5) * 3 + Math.min(column, 4 - column);
    return index === 12 ? 3 : (hash >>> (cell * 2)) & 3;
  });
}

function createAvatar(document, name, website, seed, photo) {
  const avatar = document.createElement(website ? "a" : "span");
  avatar.className = "xhalo-guest-avatar";
  if (website) {
    avatar.href = website.href;
    avatar.target = "_blank";
    avatar.rel = "noopener noreferrer nofollow ugc";
    avatar.setAttribute("aria-label", `访问 ${name} 的网站`);
  }

  const pattern = document.createElement("span");
  pattern.className = "xhalo-guest-avatar-pattern";
  pattern.setAttribute("aria-hidden", "true");
  for (const tone of guestPattern(seed)) {
    const cell = document.createElement("span");
    if (tone) cell.dataset.tone = tone;
    pattern.append(cell);
  }
  avatar.append(pattern);

  if (photo) {
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("load", () => { avatar.dataset.photo = "ready"; }, { once: true });
    image.addEventListener("error", () => image.remove(), { once: true });
    image.src = photo;
    avatar.append(image);
  }
  return avatar;
}

export function enhanceGuestAvatar(root) {
  const baseItem = root.host;
  const item = baseItem.getRootNode().host;
  const entry = item?.reply || item?.comment;
  const nativeAvatar = root.querySelector(".item-avatar > user-avatar");
  if (!nativeAvatar) return;

  const previous = guestAvatars.get(nativeAvatar);
  if (entry?.owner?.kind !== "Email") {
    if (previous) {
      previous.node.remove();
      nativeAvatar.removeAttribute("data-xhalo-guest-replaced");
      nativeAvatar.setAttribute("src", baseItem.userAvatar || "");
      guestAvatars.delete(nativeAvatar);
    }
    return;
  }

  const document = root.ownerDocument;
  const name = entry.owner.displayName || "游客";
  const emailHash = entry.spec?.owner?.annotations?.["email-hash"];
  const seed = emailHash || entry.owner.displayName || entry.metadata?.name || "guest";
  const photo = guestPhotoUrl(baseItem.userAvatar, document.baseURI);
  const website = httpUrl(nativeAvatar.getAttribute("href"), document.baseURI);
  const signature = JSON.stringify([seed, name, photo, website?.href]);
  if (previous?.signature !== signature || !previous.node.isConnected) {
    const node = createAvatar(document, name, website, seed, photo);
    previous?.node.remove();
    nativeAvatar.after(node);
    guestAvatars.set(nativeAvatar, { node, signature });
    nativeAvatar.setAttribute("data-xhalo-guest-replaced", "");
  }
  // Once our image takes over, the original avatar never needs to render its default image.
  if (nativeAvatar.getAttribute("src")) nativeAvatar.setAttribute("src", "");
}
