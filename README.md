# A-Ctrl

English | [中文](./README.zh.md) | [Deutsch](./README.de.md)

## Introduction

A-Ctrl is a local-first desktop archive for creative projects. It stores source material, inputs, outputs, source links, generated results, and project fields so creators can reproduce workflows and keep results from different platforms together. Windows installers are available from [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases).

A-Ctrl is still in active development. Some UI details, appearance packs, and workflows may change between versions. Feedback, bug reports, and feature suggestions are welcome through GitHub Issues.

The README is currently maintained in English, Chinese, and German. The app includes language options for Chinese, English, German, Spanish, Portuguese, and French.

A-Ctrl turns scattered files and records into a structured GUI workspace, making creative data easier to browse, search, maintain, export, and move.

![A-Ctrl main view](./assets/readme/main-en-default.png)

## Contents

- [Latest Updates](#latest-updates)
- [Download And Run](#download-and-run)
- [What A-Ctrl Does](#what-a-ctrl-does)
- [UI Appearance](#ui-appearance)
- [Changelog](#changelog)
- [License](#license)

## Latest Updates

**0.1.1 - 2026-06-28**

- Refreshed the public README, screenshots, download path, and source-running instructions.
- Removed the previously announced Q-style assistant direction from the current public release scope.

See [CHANGELOG.md](./CHANGELOG.md) for the release-facing change history.
## Download And Run

### End Users

Download the Windows installer from [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases).

### Developers

Node.js, Rust, and a Tauri 2 development environment are required.

```bash
cd tauri-app
npm install
npm run start
```

## What A-Ctrl Does

### Use Cases

- Group inputs and outputs from AI generation, visual design, writing, and research into projects.
- Keep reference images, drafts, final files, source links, JSON data, and shared links under one project.
- Organize personal design plans, text material, source notes, and projects with multiple entries.
- Preserve, search, filter, export, and transfer creative work that needs long-term maintenance.

### Main Features

- Organize creative data by projects, folders, and collections.
- Store project details, custom fields, input assets, output files, and related resources.
- Import selected JSON files, selected platform share links, local files, and dedicated `.actrl` packages.
- Export original structured files, lossless zip packages, and other project outputs.
- Search, filter, detect duplicates, analyze asset reuse, and compare views.
- Create manual project schemes for recurring workflows.
- Switch UI appearance packs and build custom appearance packs.

## UI Appearance

A-Ctrl currently includes three built-in UI appearances:

<table>
  <tr>
    <th>Default</th>
    <th>Legacy Warm</th>
    <th>Hard Yellow</th>
  </tr>
  <tr>
    <td>Adapted</td>
    <td>Adapted</td>
    <td>In development, unfinished</td>
  </tr>
  <tr>
    <td><img src="./assets/readme/main-en-default.png" alt="Default main view" width="320"></td>
    <td><img src="./assets/readme/main-legacy-warm.png" alt="Legacy Warm main view" width="320"></td>
    <td><img src="./assets/readme/main-hard-yellow.png" alt="Hard Yellow main view" width="320"></td>
  </tr>
  <tr>
    <td><img src="./assets/readme/detail-default.png" alt="Default project detail view" width="320"></td>
    <td><img src="./assets/readme/detail-legacy-warm.png" alt="Legacy Warm project detail view" width="320"></td>
    <td><img src="./assets/readme/detail-hard-yellow.png" alt="Hard Yellow project detail view" width="320"></td>
  </tr>
</table>

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) and [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases).

## License

This project is released under the MIT License.
