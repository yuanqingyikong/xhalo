<p align="center">
    <a href="https://www.halo.run" target="_blank" rel="noopener noreferrer">
        <img width="100" src="https://www.halo.run/logo" alt="Halo logo" />
    </a>
</p>

<p align="center"><b>Halo</b> [ˈheɪloʊ]，强大易用的开源建站工具。</p>
<p align="center">
<a href="https://github.com/halo-dev/halo/releases"><img alt="GitHub release" src="https://img.shields.io/github/release/halo-dev/halo.svg?style=flat-square&include_prereleases" /></a>
<a href="https://hub.docker.com/r/halohub/halo"><img alt="Docker pulls" src="https://img.shields.io/docker/pulls/halohub/halo?style=flat-square" /></a>
<a href="https://github.com/halo-dev/halo/commits"><img alt="GitHub last commit" src="https://img.shields.io/github/last-commit/halo-dev/halo.svg?style=flat-square" /></a>
<a href="https://github.com/halo-dev/halo/actions"><img alt="GitHub Workflow Status" src="https://img.shields.io/github/actions/workflow/status/halo-dev/halo/halo.yaml?branch=main&style=flat-square" /></a>
<a href="https://codecov.io/gh/halo-dev/halo"><img alt="Codecov percentage" src="https://img.shields.io/codecov/c/github/halo-dev/halo/main?style=flat-square&token=YsRUg9fall"/></a>
<a href="https://gitcode.com/feizhiyun/Halo"><img src="https://gitcode.com/feizhiyun/Halo/star/badge.svg" alt="GitCode Stars"></a>
<a href="https://www.producthunt.com/posts/halo-6b401e75-bb58-4dff-9fe9-2ada3323c874?utm_source=badge-featured&utm_medium=badge&utm_souce=badge-halo&#0045;6b401e75&#0045;bb58&#0045;4dff&#0045;9fe9&#0045;2ada3323c874" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=407442&theme=light" alt="Halo - Powerful&#0032;and&#0032;easy&#0045;to&#0045;use&#0032;Open&#0045;Source&#0032;website&#0032;building&#0032;tool | Product Hunt" style="height: 20px;" height="20px" /></a>
<br />
<a href="https://www.halo.run">官网</a>
<a href="https://docs.halo.run">文档</a>
<a href="https://bbs.halo.run">社区</a>
<a href="https://gitee.com/halo-dev">Gitee</a>
<a href="https://t.me/halo_dev">Telegram 频道</a>
</p>

[![Watch the video](https://www.halo.run/upload/halo-github-screenshot.png)](https://www.bilibili.com/video/BV15x4y1U7RU/?share_source=copy_web&vd_source=0ab6cf86ca512a363f04f18b86f55b86)

---

## Halo 是什么？

Halo 社区版是一款开源建站工具，可用于搭建个人博客、知识库和企业官网。

## 快速开始

使用 JDK 21、Node.js 24.11 或更新版本以及项目指定的 pnpm 构建：

```bash
./gradlew downloadPluginPresets build -x check
```

Windows PowerShell 使用 `./gradlew.bat`。构建后运行 `application/build/libs` 中的 Halo JAR。本构建基于社区版，去掉了 AI 页面工坊预装，并保留去除推广内容的应用市场。

已有站点可在插件列表的「应用市场 → ··· → 升级」中上传 `application/build/generated-resources/plugin-presets/presets/plugins/appstore.jar`。如果手动更新应用市场插件本身，先确认新版本已应用本仓库的展示修改。

已有社区版站点若启用了 AI 页面工坊，可以在插件管理中停用它。

## Halo 官方演示

- 环境地址：<https://demo.halocms.site>
- 后台地址：<https://demo.halocms.site/console>
- 用户名：`demo`
- 密码：`P@ssw0rd123..`

## 社区版

**Halo 社区版**：开源免费， 遵循 GPLv3 协议

- [x] 适合个人开发者、技术爱好者、开源项目
- [x] 零成本搭建博客、作品集、技术文档站
- [x] 超过 100 款免费主题和插件

## 应用生态

- **应用市场**：提供丰富的站点主题与功能插件，[立即访问](https://www.halo.run/store/apps)
- **成为开发者**：支持自主发布并管理应用，[了解详情](https://www.halo.run/archives/halo-app-store-developer-onboarding-app-creation)
- [halo-sigs/awesome-halo](https://github.com/halo-sigs/awesome-halo)

## 许可证

[![license](https://img.shields.io/github/license/halo-dev/halo.svg?style=flat-square)](https://github.com/halo-dev/halo/blob/master/LICENSE)

Halo 使用 GPL-v3.0 协议开源，请遵守开源协议。

## 贡献

参考 [CONTRIBUTING](https://github.com/halo-dev/halo/blob/main/CONTRIBUTING.md)。

<a href="https://github.com/halo-dev/halo/graphs/contributors"><img src="https://opencollective.com/halo/contributors.svg?width=890&button=false" /></a>
