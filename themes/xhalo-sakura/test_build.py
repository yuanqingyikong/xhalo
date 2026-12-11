from io import BytesIO
from pathlib import Path
import tarfile
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from build import (
    AUTO_CODE_THEME,
    DEFAULT_THEME_COLOR,
    THEME_VERSION,
    UPSTREAM_ROOT,
    UPSTREAM_SHA256,
    UPSTREAM_URL,
    build,
    read_archive,
)


class ThemeBuildTest(unittest.TestCase):
    def test_installer_keeps_theme_isolated_and_includes_both_pages(self):
        with TemporaryDirectory() as directory:
            output = Path(directory) / "theme.zip"
            build(self.make_release(), self.make_font_archive(), output)
            with ZipFile(output) as theme:
                manifest = theme.read("theme.yaml").decode()
                self.assertIn("name: theme-xhalo-sakura\n", manifest)
                self.assertIn(f"version: {THEME_VERSION}", manifest)
                self.assertIn('requires: ">=2.22.2"', manifest)
                self.assertIn("settingName: theme-xhalo-sakura-setting", manifest)
                self.assertIn("configMapName: theme-xhalo-sakura-configMap", manifest)
                self.assertIn("file: page_links.html", manifest)
                for template in ("page_anime.html", "page_timeline.html", "page_friend_feed.html"):
                    self.assertIn(f"file: {template}", manifest)
                    self.assertIn(f"templates/{template}", theme.namelist())

                head = theme.read("templates/module/head/index.html").decode()
                self.assertIn("/xhalo/pages.css", head)
                self.assertIn("/xhalo/pages.js", head)
                self.assertIn("/xhalo/wenkai/lxgwwenkai-regular.css", head)
                self.assertIn("/xhalo/comments.css", head)
                self.assertIn("/xhalo/article.css", head)
                self.assertIn("/xhalo/article.js", head)
                self.assertIn("/xhalo/palette.css", head)
                self.assertIn("/xhalo/syntax.css", head)
                self.assertIn(f"theme.config.general?.theme_skin ?: '{DEFAULT_THEME_COLOR}'", head)
                self.assertIn(f"theme.config.post?.code_pretty ?: '{AUTO_CODE_THEME}'", head)
                self.assertIn("/xhalo/comment-style.js", head)
                self.assertIn('type="module"', head)
                self.assertNotIn("${theme.spec.version}", head)
                hero = theme.read("templates/module/home/focus_tou.html").decode()
                self.assertIn('class="xhalo-home-title" th:text="${site.title}"', hero)
                self.assertIn('th:text="${theme.config.mainScreen.glitch_text}"', hero)
                self.assertIn('focus_tou == \'avatar\'', hero)
                self.assertIn("templates/assets/xhalo/pages.js", theme.namelist())
                self.assertIn("templates/assets/xhalo/pages.css", theme.namelist())
                comment = theme.read("templates/module/comment.html").decode()
                self.assertIn("<xhalo-comment-panel", comment)
                self.assertIn("<halo:comment", comment)
                self.assertIn("theme.config.others.keep_record_mode", comment)
                comment_styles = theme.read("templates/assets/xhalo/comments.css").decode()
                comment_script = theme.read("templates/assets/xhalo/comment-style.js").decode()
                self.assertIn('from "./comment-controls.js"', comment_script)
                self.assertIn("templates/assets/xhalo/comment-controls.js", theme.namelist())
                self.assertIn('from "./comment-avatar.js"', comment_script)
                self.assertIn("templates/assets/xhalo/comment-avatar.js", theme.namelist())
                self.assertIn(".xhalo-guest-avatar-pattern", comment_styles)
                blog_styles = theme.read("templates/assets/xhalo/blog.css").decode()
                self.assertRegex(
                    blog_styles,
                    r"\.site-title img\s*\{[^}]*width:\s*auto;[^}]*object-fit:\s*contain;",
                )
                self.assertIn("当前站点尚未开放游客评论。", comment_script)
                self.assertIn(".form:has(.form__footer > .form-login) > comment-editor", comment_styles)
                self.assertIn("base-comment-item", comment_script)
                self.assertIn("comment-content", comment_script)
                self.assertIn("comment-replies", comment_script)
                self.assertIn(":host(comment-content) .content img", comment_styles)
                self.assertIn(":host(comment-replies) .replies-list > reply-item::before", comment_styles)
                footer = theme.read("templates/module/footer.html").decode()
                self.assertIn('aria-label="页脚快捷链接"', footer)
                self.assertRegex(footer, r'(?s)class="xhalo-footer-meta".*?<xhalo-uptime.*?aria-label="站点统计"')
                post = theme.read("templates/post.html").decode()
                self.assertLess(post.index("<xhalo-article-toc"), post.index('class="xhalo-reading-column"'))
                self.assertIn("theme.config.post?.post_toc", post)
                self.assertIn("theme.config.post?.toc_depth", post)
                self.assertIn("post.spec.cover ?: theme.config.post?.default_article_cover", post)
                self.assertIn("module/comment :: comment", post)
                self.assertIn("macro/content-post :: content-post", post)
                self.assertIn('class="xhalo-reading-date" itemprop="datePublished"', post)
                self.assertNotIn("module/post/post-meta", post)
                content_post = theme.read("templates/macro/content-post.html").decode()
                self.assertIn("module/post/article-credit :: credit", content_post)
                self.assertNotIn('class="post-license"', content_post)
                self.assertIn("module/post/article-links :: links", content_post)
                article_links = theme.read("templates/module/post/article-links.html").decode()
                self.assertIn("post.categories", article_links)
                self.assertIn("post.tags", article_links)
                self.assertIn("post.stats?.comment", article_links)
                self.assertIn('href="#comments"', article_links)
                self.assertIn("module/sharelike :: sharelike", article_links)
                pagination = theme.read("templates/module/post-pagination.html").decode()
                self.assertIn('aria-label="相邻文章"', pagination)
                self.assertIn("上一篇", pagination)
                self.assertIn("下一篇", pagination)
                self.assertNotIn("module/authorprofile :: authorprofile", post)
                credit = theme.read("templates/module/post/article-credit.html").decode()
                self.assertIn("post.owner.displayName", credit)
                self.assertIn("${site.url}${post.status.permalink}", credit)
                self.assertIn("theme.config.post.post_license_text", credit)
                fonts = "templates/assets/xhalo/wenkai/"
                self.assertIn(fonts + "files/lxgwwenkai-regular-subset-1.woff2", theme.namelist())
                self.assertIn(fonts + "OFL.txt", theme.namelist())
                self.assertNotIn(fonts + "files/lxgwwenkai-bold-subset-1.woff2", theme.namelist())
                layout = theme.read("templates/layout.html").decode()
                self.assertIn('th:fragment="html (head, content)"', layout)
                self.assertIn("/themes/theme-xhalo-sakura/", layout)
                self.assertIn("data-xhalo-palette", layout)
                settings = theme.read("settings.yaml").decode()
                self.assertIn("name: theme-xhalo-sakura-setting", settings)
                self.assertIn("name: anime_entries", settings)
                self.assertIn("name: milestones", settings)
                self.assertIn("name: footer_links", settings)
                self.assertIn("label: 站点标题与副标题", settings)
                self.assertIn("label: 首屏副标题", settings)
                self.assertIn("name: glitch_text", settings)
                self.assertRegex(
                    settings,
                    r"(?s)- group: post\s+label: 文章页\s+formSchema:\s+- \$formkit: attachment\s+name: default_article_cover",
                )
                self.assertIn(f'label: 主题基色\n          value: "{DEFAULT_THEME_COLOR}"', settings)
                self.assertIn(f"label: 文章代码高亮主题\n          value: {AUTO_CODE_THEME}", settings)
                self.assertIn("value: Dracula", settings)
                self.assertEqual(theme.read("LICENSE"), b"MIT fixture")
                self.assertNotIn("package.json", theme.namelist())

    def test_unverified_release_is_rejected(self):
        with TemporaryDirectory() as directory:
            release = Path(directory) / "sakura.zip"
            release.write_bytes(self.make_release())
            with self.assertRaisesRegex(ValueError, "release checksum"):
                read_archive(release, UPSTREAM_URL, UPSTREAM_SHA256, "Sakura 2.5.0")

    @staticmethod
    def make_release():
        original = BytesIO()
        with ZipFile(original, "w") as theme:
            theme.writestr(UPSTREAM_ROOT + "theme.yaml", """metadata:
  name: theme-sakura
spec:
  displayName: Sakura
  version: 2.5.0
  repo: https://github.com/LIlGG/halo-theme-sakura.git
  settingName: theme-sakura-setting
  configMapName: theme-sakura-configMap
  require: ">=2.22.2"
  customTemplates:
    page:
      - name: links
        file: page_links.html
""")
            theme.writestr(
                UPSTREAM_ROOT + "settings.yaml",
                """metadata:
  name: theme-sakura-setting
spec:
  forms:
    - group: general
      formSchema:
        - $formkit: color
          name: theme_skin
          label: 主题基色
          value: "#FE9600"
    - group: mainScreen
      formSchema:
        - $formkit: select
          name: focus_tou
          options:
            - value: "glitch-text"
              label: 故障文字
        - $formkit: text
          name: glitch_text
          label: 聚焦故障文本
          value: Hi,Friend
          help: 移动端：将显示在导航栏中，桌面端：该文本只有头部样式开启故障文字才能显示
    - group: post
      label: 文章页
      formSchema:
        - $formkit: select
          name: code_pretty
          label: 文章代码高亮主题
          value: Dracula
          options:
            - value: Dracula
              label: Dracula
""",
            )
            theme.writestr(
                UPSTREAM_ROOT + "annotation-setting.yaml", "name: theme-sakura-post-annotations\n"
            )
            theme.writestr(
                UPSTREAM_ROOT + "templates/layout.html",
                '<html>\n  <head><link href="/themes/theme-sakura/assets/style.css" />\n  </head>\n'
                '  <body class="serif"></body>\n</html>\n',
            )
            theme.writestr(
                UPSTREAM_ROOT + "templates/module/head/index.html",
                '  <meta name="theme-color" th:content="${theme.config.general.theme_skin}"/>\n'
                '  <th:block th:replace="~{module/head/fonts}" />\n'
                '  <link th:href="@{/assets/main-{version}.min.css(version=${theme.spec.version})}" />\n'
                '  <!--/* 高亮代码样式 */-->\n'
                '  <link\n    th:href="@{/assets/dist/css/highlight-{code_pretty}.min.css(code_pretty=${theme.config.post.code_pretty})}"\n  />\n'
                "  <!--/* 获取主题设置中的所有属性保存在 JS 变量中 */-->\n"
                "'_templateId': '[(${_templateId})]'\n",
            )
            theme.writestr(
                UPSTREAM_ROOT + "templates/module/variables/layout.html",
                ':root { --theme-color: [(${theme.config.general.theme_skin})]; }\n',
            )
            theme.writestr(
                UPSTREAM_ROOT + "templates/macro/content-post.html",
                '    <footer class="post-footer">\n'
                '      <div class="post-footer-meta">\n'
                '        <div class="post-license" itemprop="license">Previous license</div>\n'
                '        <div class="post-tags flex-child-center"></div>\n'
                '        <th:block th:replace="~{module/sharelike :: sharelike(${post})}" />\n'
                '      </div>\n'
                '    </footer>\n',
            )
            theme.writestr(
                UPSTREAM_ROOT + "templates/module/post-pagination.html",
                '    <section class="post-pagination">\n'
                '        <a\n'
                '          aria-label="request for the previous page of the article"\n'
                '        ><span class="label" data-i18n="post.prev"></span></a>\n'
                '        <a\n'
                '          aria-label="request for the next page of the article"\n'
                '        ><span class="label" data-i18n="post.next"></span></a>\n'
                '    </section>\n',
            )
            theme.writestr(UPSTREAM_ROOT + "LICENSE", "MIT fixture")
            theme.writestr(UPSTREAM_ROOT + "package.json", "{}")
        return original.getvalue()

    @staticmethod
    def make_font_archive():
        archive = BytesIO()
        with tarfile.open(fileobj=archive, mode="w:gz") as font:
            for name in (
                "lxgwwenkai-regular.css",
                "OFL.txt",
                "files/lxgwwenkai-regular-subset-1.woff2",
                "files/lxgwwenkai-bold-subset-1.woff2",
            ):
                contents = b"fixture"
                member = tarfile.TarInfo("package/" + name)
                member.size = len(contents)
                font.addfile(member, BytesIO(contents))
        return archive.getvalue()
