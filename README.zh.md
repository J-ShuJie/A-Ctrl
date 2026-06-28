# A-Ctrl

[English](./README.md) | 中文 | [Deutsch](./README.de.md)

## 简介

A-Ctrl 是一个本地优先的创作项目档案工具，用来保存创作过程中的素材、输入、输出、来源链接、生成结果和项目字段。它适合复现工作流，也适合保留来自不同互联网平台的生成结果。普通用户可在 [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases) 下载 Windows 安装包。

A-Ctrl 仍在持续开发中，部分 UI、外观包和功能流程可能会随版本调整。欢迎通过 GitHub Issues 提交问题反馈、功能建议或使用体验。

README 当前提供 English、中文、Deutsch 三版。软件内置语言选项包括中文、English、Deutsch、Español、Português、Français。

A-Ctrl 的核心特点，是把散乱的文件和记录以 GUI 形式整理成体系，让用户可以更直观地浏览、查找和维护创作资料，避免相关文件长期散落在下载目录、聊天记录或临时文件夹中。

![A-Ctrl 主界面](./assets/readme/main-zh-default.png)

## 目录

- [最近更新](#最近更新)
- [下载与运行](#下载与运行)
- [A-Ctrl 能做什么](#a-ctrl-能做什么)
- [UI 外观展示](#ui-外观展示)
- [更新记录](#更新记录)
- [许可证](#许可证)

## 最近更新

**0.1.1 - 2026-06-28**

- 更新公开 README、截图、下载入口和源码运行说明。
- 从当前公开发布范围中移除上一版 Release 提到的 Q 版小助手方向。

发布版更新记录见 [CHANGELOG.md](./CHANGELOG.md)。
## 下载与运行

### 普通用户

从 [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases) 下载 Windows 安装包。

### 开发者

需要 Node.js、Rust 和 Tauri 2 开发环境。

```bash
cd tauri-app
npm install
npm run start
```

## A-Ctrl 能做什么

### 适合场景

- 把 AI 生成、视觉设计、文本创作、资料收集等过程中的输入和结果归到项目里。
- 保存一个项目下的参考图、草稿、成品、来源链接、JSON 数据和分享链接。
- 整理个人创作者的设计方案、文本资料、素材记录和多词条项目。
- 长期保存、搜索、筛选、导出和迁移需要继续维护的创作资料。

### 主要能力

- 以项目、文件夹和集合组织创作数据。
- 保存项目详情、自定义字段、输入素材、结果文件和关联资源。
- 支持部分 JSON 文件、部分平台分享链接、本地文件和专用的 `.actrl` 文件导入。
- 支持原样文件结构化导出、zip 无损文件导出等多种导出方式。
- 支持搜索、筛选、重复检测、素材复用分析和对比视图。
- 支持新建手动方案，用于快速适配常见工作流程。
- 支持 UI 外观包更换，用户可以自制需要和喜欢的外观包。

## UI 外观展示

目前内置三套 UI 外观：

<table>
  <tr>
    <th>Default</th>
    <th>Legacy Warm</th>
    <th>Hard Yellow</th>
  </tr>
  <tr>
    <td>已适配</td>
    <td>已适配</td>
    <td>开发中，尚未完成</td>
  </tr>
  <tr>
    <td><img src="./assets/readme/main-en-default.png" alt="Default 主界面" width="320"></td>
    <td><img src="./assets/readme/main-legacy-warm.png" alt="Legacy Warm 主界面" width="320"></td>
    <td><img src="./assets/readme/main-hard-yellow.png" alt="Hard Yellow 主界面" width="320"></td>
  </tr>
  <tr>
    <td><img src="./assets/readme/detail-default.png" alt="Default 项目详情页" width="320"></td>
    <td><img src="./assets/readme/detail-legacy-warm.png" alt="Legacy Warm 项目详情页" width="320"></td>
    <td><img src="./assets/readme/detail-hard-yellow.png" alt="Hard Yellow 项目详情页" width="320"></td>
  </tr>
</table>

## 更新记录

见 [CHANGELOG.md](./CHANGELOG.md) 和 [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases)。

## 许可证

本项目使用 MIT License。
