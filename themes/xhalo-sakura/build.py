"""Build an independently installable Halo theme from the Sakura 2.5.0 release."""

import argparse
import hashlib
from io import BytesIO
from pathlib import Path
import tarfile
import urllib.request
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
THEME_ID = "theme-xhalo-sakura"
THEME_VERSION = "2.5.28"
DEFAULT_THEME_COLOR = "#2f6f5e"
AUTO_CODE_THEME = "xhalo-auto"
UPSTREAM_ROOT = "halo-theme-sakura-2.5.0/"
UPSTREAM_URL = (
    "https://www.halo.run/store/apps/app-YGkgz/releases/download/"
    "app-release-me2en1md/assets/app-release-me2en1md-o2bqihm5"
)
UPSTREAM_SHA256 = "f7f16d6c99a3810803832916dcc007e56bb37e8e4607de1c4c53738c0ee46231"
FONT_URL = "https://registry.npmjs.org/lxgw-wenkai-webfont/-/lxgw-wenkai-webfont-1.7.0.tgz"
FONT_SHA256 = "5294aaeb3bc6f3949d8c209103eab696c9ce3e606a14f8e6b87bba3b7287c8a2"
FONT_FILES = {"lxgwwenkai-regular.css", "OFL.txt", "LICENSE"}
ROOT_FILES = {"theme.yaml", "settings.yaml", "annotation-setting.yaml", "LICENSE"}
TEXT_EXTENSIONS = {".html", ".yaml", ".yml", ".css", ".js", ".json", ".svg"}


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Unexpected upstream template: {old}")
    return text.replace(old, new, 1)


def read_archive(source, url, sha256, name):
    if source:
        data = source.read_bytes()
    else:
        with urllib.request.urlopen(url, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        raise ValueError(f"{name} release checksum does not match")
    return data


def add_font(files, data):
    with tarfile.open(fileobj=BytesIO(data), mode="r:gz") as package:
        for member in package:
            name = member.name.removeprefix("package/")
            regular_subset = (
                name.startswith("files/lxgwwenkai-regular-subset-") and name.endswith(".woff2")
            )
            if member.isfile() and (name in FONT_FILES or regular_subset):
                with package.extractfile(member) as content:
                    files[f"templates/assets/xhalo/wenkai/{name}"] = content.read()


def build(data, font, output):
    files = {}
    with ZipFile(BytesIO(data)) as upstream:
        for path in upstream.namelist():
            if path.endswith("/") or not path.startswith(UPSTREAM_ROOT):
                continue
            name = path.removeprefix(UPSTREAM_ROOT)
            if name not in ROOT_FILES and not name.startswith(("templates/", "i18n/")):
                continue
            contents = upstream.read(path)
            if Path(name).suffix in TEXT_EXTENSIONS:
                contents = contents.replace(b"/themes/theme-sakura/", f"/themes/{THEME_ID}/".encode())
            if name == "templates/assets/images/load/rotating-ball-o.svg":
                contents = contents.replace(b"#FFA500", DEFAULT_THEME_COLOR.encode()).replace(b"#fff8eb", b"#f0f6f3")
            if name == "templates/assets/images/load/orange.progress-bar-stripe-loader.svg":
                contents = contents.replace(b'"orange"', b'"' + DEFAULT_THEME_COLOR.encode() + b'"')
                contents = contents.replace(b'"#ffffcb"', b'"#f0f6f3"')
                contents = contents.replace(b"rgb(254, 250, 199)", b"transparent")
            if name.endswith(".html"):
                # Sakura's bundled files retain their upstream version suffix.
                contents = contents.replace(b"${theme.spec.version}", b"${'2.5.0'}")
            files[name] = contents

    manifest = files["theme.yaml"].decode()
    manifest = replace_once(manifest, "  displayName: Sakura", "  displayName: Sakura · xhalo")
    manifest = replace_once(manifest, "  name: theme-sakura\n", f"  name: {THEME_ID}\n")
    manifest = replace_once(manifest, "  version: 2.5.0\n", f"  version: {THEME_VERSION}\n")
    manifest = manifest.replace("theme-sakura-setting", f"{THEME_ID}-setting")
    manifest = manifest.replace("theme-sakura-configMap", f"{THEME_ID}-configMap")
    manifest = replace_once(manifest, "  repo: https://github.com/LIlGG/halo-theme-sakura.git\n", "")
    manifest = replace_once(manifest, '  require: ">=2.22.2"', '  requires: ">=2.22.2"\n  license:\n    - name: MIT')
    manifest = replace_once(manifest, "        file: page_links.html\n", """        file: page_links.html
      - name: 追番
        description: 展示自己维护的动画收藏
        file: page_anime.html
      - name: 时光轴
        description: 按年份展示公开文章和站点里程碑
        file: page_timeline.html
      - name: 友链动态
        description: 展示链接管理插件公开的 RSS 和 Atom 文章
        file: page_friend_feed.html
""")
    files["theme.yaml"] = manifest.encode()

    settings = files["settings.yaml"].decode().replace("theme-sakura-setting", f"{THEME_ID}-setting")
    settings = replace_once(
        settings,
        'label: 主题基色\n          value: "#FE9600"',
        f'label: 主题基色\n          value: "{DEFAULT_THEME_COLOR}"',
    )
    settings = replace_once(settings, 'label: 故障文字\n', 'label: 站点标题与副标题\n')
    settings = replace_once(
        settings,
        'label: 聚焦故障文本\n          value: Hi,Friend\n'
        '          help: 移动端：将显示在导航栏中，桌面端：该文本只有头部样式开启故障文字才能显示',
        'label: 首屏副标题\n          value: ""\n'
        '          help: 在首屏站点标题下方显示，也用于移动端侧栏。建议填写一句简短的话。',
    )
    settings = replace_once(
        settings,
        "    - group: post\n      label: 文章页\n      formSchema:\n",
        """    - group: post
      label: 文章页
      formSchema:
        - $formkit: attachment
          name: default_article_cover
          label: 默认文章封面
          help: 未设置单篇封面时使用这张图。留空时沿用随机封面设置。
""",
    )
    settings = replace_once(
        settings,
        'label: 文章代码高亮主题\n          value: Dracula\n          options:',
        "label: 文章代码高亮主题\n"
        f"          value: {AUTO_CODE_THEME}\n"
        "          options:\n"
        f"            - value: {AUTO_CODE_THEME}\n"
        "              label: 随浅色与深色模式切换",
    )
    files["settings.yaml"] = (settings.rstrip() + "\n" + (ROOT / "settings-addon.yaml").read_text(encoding="utf-8")).encode()
    files["annotation-setting.yaml"] = files["annotation-setting.yaml"].replace(
        b"name: theme-sakura-", f"name: {THEME_ID}-".encode()
    )

    post_path = "templates/macro/content-post.html"
    post = files[post_path].decode()
    footer_start = '      <div class="post-footer-meta">\n        <div class="post-license"'
    footer_meta = post[post.index(footer_start):post.index("    </footer>")]
    files[post_path] = replace_once(
        post,
        footer_meta,
        '      <th:block th:replace="~{module/post/article-credit :: credit(${post})}" />\n'
        '      <th:block th:replace="~{module/post/article-links :: links(${post})}" />\n',
    ).encode()

    pagination_path = "templates/module/post-pagination.html"
    pagination = files[pagination_path].decode()
    pagination = replace_once(
        pagination, 'class="post-pagination">', 'class="post-pagination" aria-label="相邻文章">'
    )
    for direction, label, relation in (("prev", "上一篇", "previous"), ("next", "下一篇", "next")):
        pagination = replace_once(
            pagination,
            f'<span class="label" data-i18n="post.{direction}"></span>',
            f'<span class="label">{label}</span>',
        )
        pagination = replace_once(
            pagination,
            f'          aria-label="request for the {relation} page of the article"\n',
            "",
        )
        pagination = pagination.replace(f'alt="The cover picture of the {relation} content"', 'alt=""')
    files[pagination_path] = pagination.encode()

    layout = files["templates/layout.html"].decode()
    theme_color = f"theme.config.general?.theme_skin ?: '{DEFAULT_THEME_COLOR}'"
    default_color = f"#strings.equalsIgnoreCase(({theme_color}), '{DEFAULT_THEME_COLOR}')"
    layout = replace_once(layout, 'class="serif">', f'''class="serif"
        th:attr="data-xhalo-palette=${{{default_color} ? 'default' : null}}"
        th:classappend="${{theme.config.xhalo_blog?.wenkai != false}} ? 'xhalo-wenkai' : ''">''')
    layout = replace_once(layout, "  </head>", '''    <th:block th:if="${_extraHead != null}">
      <th:block th:replace="${_extraHead}" />
    </th:block>
  </head>''')
    files["templates/layout.html"] = (layout.rstrip() + '''

<th:block th:fragment="html (head, content)">
  <th:block th:replace="~{layout :: layout(_title = null, _header = null, _content = ${content}, _extraHead = ${head})}" />
</th:block>
''').encode()

    variables_path = "templates/module/variables/layout.html"
    files[variables_path] = replace_once(
        files[variables_path].decode(),
        "[(${theme.config.general.theme_skin})]",
        f"[(${{{theme_color}}})]",
    ).encode()

    head = files["templates/module/head/index.html"].decode()
    head = replace_once(head, 'th:content="${theme.config.general.theme_skin}"', f'th:content="${{{theme_color}}}"')
    auto_code = f"(theme.config.post?.code_pretty ?: '{AUTO_CODE_THEME}') == '{AUTO_CODE_THEME}'"
    head = replace_once(
        head,
        '    th:href="@{/assets/dist/css/highlight-',
        f'    th:unless="${{{auto_code}}}"\n    th:href="@{{/assets/dist/css/highlight-',
    )
    head = replace_once(head, '<th:block th:replace="~{module/head/fonts}" />', '''
  <th:block th:if="${theme.config.xhalo_blog?.wenkai == false}">
    <th:block th:replace="~{module/head/fonts}" />
  </th:block>'''.strip())
    head = replace_once(head, '  <!--/* 获取主题设置中的所有属性保存在 JS 变量中 */-->', '''
  <link rel="alternate" type="application/rss+xml" th:title="${site.title}" th:href="@{/rss.xml}" />
  <meta property="og:site_name" th:content="${site.title}" />
  <meta property="og:type" th:content="${post != null ? 'article' : 'website'}" />
  <meta property="og:title" th:content="${post != null ? post.spec.title : (singlePage != null ? singlePage.spec.title : site.title)}" />
  <meta property="og:description" th:content="${post != null ? (post.status?.excerpt ?: site.subtitle) : (singlePage != null ? (singlePage.status?.excerpt ?: site.subtitle) : site.subtitle)}" />
  <meta property="og:image" th:if="${(post != null and !#strings.isEmpty(post.spec.cover)) or (singlePage != null and !#strings.isEmpty(singlePage.spec.cover)) or !#strings.isEmpty(site.logo)}"
        th:content="${post != null and !#strings.isEmpty(post.spec.cover) ? post.spec.cover : (singlePage != null and !#strings.isEmpty(singlePage.spec.cover) ? singlePage.spec.cover : site.logo)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="stylesheet" th:href="${#theme.assets('/xhalo/palette.css')}" />
  <link rel="stylesheet" th:href="${#theme.assets('/xhalo/pages.css')}" />
  <link rel="stylesheet" th:href="${#theme.assets('/xhalo/blog.css')}" />
  <link rel="stylesheet" th:href="${#theme.assets('/xhalo/comments.css')}" />
  <link rel="stylesheet" th:href="${#theme.assets('/xhalo/article.css')}" />
  <link rel="stylesheet" th:if="${theme.config.xhalo_blog?.wenkai != false}"
        th:href="${#theme.assets('/xhalo/wenkai/lxgwwenkai-regular.css')}" />
  <script defer th:src="${#theme.assets('/xhalo/pages.js')}"></script>
  <script defer th:src="${#theme.assets('/xhalo/blog.js')}"></script>
  <script type="module" th:src="${#theme.assets('/xhalo/comment-style.js')}"></script>
  <script defer th:src="${#theme.assets('/xhalo/article.js')}"></script>
  <!--/* 获取主题设置中的所有属性保存在 JS 变量中 */-->''')
    head = replace_once(
        head,
        '  <!--/* 高亮代码样式 */-->',
        f'''  <!--/* 高亮代码样式 */-->
  <link rel="stylesheet" th:if="${{{auto_code}}}" th:href="${{#theme.assets('/xhalo/syntax.css')}}" />''',
    )
    # Custom elements initialize their own pages; skip missing upstream page/links/tag/category chunks (avoid 404).
    files["templates/module/head/index.html"] = replace_once(
        head,
        "'_templateId': '[(${_templateId})]'",
        "'_templateId': '[(${_templateId == 'page' or _templateId == 'links' or _templateId == 'tag' or _templateId == 'category' or (singlePage != null and (singlePage.spec.template == 'page_anime.html'"
        " or singlePage.spec.template == 'page_timeline.html'"
        " or singlePage.spec.template == 'page_friend_feed.html'"
        " or singlePage.spec.template == 'page_links.html')) ? '' : _templateId})]'",
    ).encode()

    for path in (ROOT / "templates").rglob("*"):
        if path.is_file():
            files[path.relative_to(ROOT).as_posix()] = path.read_bytes()
    add_font(files, font)
    output.parent.mkdir(parents=True, exist_ok=True)
    staged = output.with_suffix(".part")
    with ZipFile(staged, "w", ZIP_DEFLATED) as result:
        for name, contents in sorted(files.items()):
            result.writestr(name, contents)
    staged.replace(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Official Sakura 2.5.0 ZIP")
    parser.add_argument("--font-source", type=Path, help="LXGW WenKai Webfont 1.7.0 tarball")
    parser.add_argument(
        "--output", type=Path, default=ROOT / "build" / f"{THEME_ID}-{THEME_VERSION}.zip"
    )
    options = parser.parse_args()
    release = read_archive(options.source, UPSTREAM_URL, UPSTREAM_SHA256, "Sakura 2.5.0")
    font = read_archive(options.font_source, FONT_URL, FONT_SHA256, "LXGW WenKai Webfont")
    build(release, font, options.output)
    print(options.output.resolve())


if __name__ == "__main__":
    main()
