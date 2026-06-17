# A-Ctrl

A-Ctrl 是一个本地桌面应用，用来整理创作记录、生成结果、项目素材和相关字段。它可以理解为一个面向创作过程的档案柜。

## 功能

- 建立和编辑项目记录。
- 按文件夹、集合和项目整理内容。
- 导入分享链接、JSON、`.actrl` 包和本地文件。
- 保存输入素材、结果文件、自定义字段和项目详情。
- 支持搜索、筛选、重复检测、素材复用分析和导出。
- 支持本地工作区持久化和 UI 外观包。

## 下载

正式安装包会通过 GitHub Releases 发布。Windows 安装包文件不提交到源码仓库。

## 从源码运行

需要 Node.js、Rust 和 Tauri 2 开发环境。

```bash
cd tauri-app
npm install
npm run dev
```

## 构建

```bash
cd tauri-app
npm run build
```

生成 Windows 分发安装包：

```bash
cd tauri-app
npm run build:distribution
```

构建产物会输出到 `distribution/`，该目录不纳入 Git。

## 许可证

本项目使用 MIT License。详见 [LICENSE](LICENSE)。
