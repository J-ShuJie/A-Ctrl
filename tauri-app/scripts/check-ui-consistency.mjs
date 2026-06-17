/**
 * check-ui-consistency.mjs
 * UI 一致性自动化检查脚本
 * 扫描 .vue 文件，检测违规的 Tailwind 类名用法
 *
 * 运行：npm run check:ui
 */

import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";

// ── 白名单色阶（§1.1） ──
const ALLOWED_COLOR_PREFIXES = [
  "slate", "indigo", "red", "amber", "emerald", "white", "black", "transparent",
];

// ── 允许的 z-index 值（§8.1） ──
const ALLOWED_ZINDEX = new Set([
  "z-0", "z-10", "z-20", "z-30", "z-40", "z-50", "z-60", "z-70",
]);

// ── 允许的圆角值（§4.1） ──
const ALLOWED_ROUNDED = new Set([
  "rounded-md", "rounded-xl", "rounded-full", "rounded", "rounded-lg",
  "rounded-none",
]);

// ── 允许的阴影值（§4.2） ──
const ALLOWED_SHADOW = new Set([
  "shadow-sm", "shadow-lg", "shadow-2xl", "shadow-none", "shadow",
]);

// ── ui/ 目录下的组件文件不检查（它们是样式的合法来源） ──
const UI_COMPONENT_DIR = join("src", "components", "ui");

const violations = [];

function walkDir(dir) {
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      walkDir(fullPath);
    } else if (entry.endsWith(".vue")) {
      checkFile(fullPath);
    }
  }
}

function checkFile(filePath) {
  const rel = relative(".", filePath).replace(/\\/g, "/");

  // ui/ 目录下的组件是样式源，不检查
  if (rel.startsWith(UI_COMPONENT_DIR.replace(/\\/g, "/"))) {
    return;
  }

  const content = readFileSync(filePath, "utf-8");

  // 提取 template 区域的 class 属性值
  const classRegex = /class="([^"]+)"/g;
  let match;

  while ((match = classRegex.exec(content)) !== null) {
    const classes = match[1].split(/\s+/);

    for (const cls of classes) {
      // 检查未注册的颜色
      const colorMatch = cls.match(
        /^(?:bg|text|border|ring|divide|from|to|via)-([a-z]{2,})-\d+/,
      );
      if (colorMatch) {
        const colorName = colorMatch[1];
        if (!ALLOWED_COLOR_PREFIXES.includes(colorName)) {
          violations.push({
            file: rel,
            class: cls,
            rule: `色阶 "${colorName}" 不在 §1.1 白名单内`,
          });
        }
      }

      // 检查未注册的 z-index
      if (/^z-\d+$/.test(cls) && !ALLOWED_ZINDEX.has(cls)) {
        violations.push({
          file: rel,
          class: cls,
          rule: `z-index "${cls}" 不在 §8.1 阶梯内`,
        });
      }

      // 检查未注册的圆角
      if (/^rounded(-[a-z]+)?$/.test(cls) && !ALLOWED_ROUNDED.has(cls)) {
        violations.push({
          file: rel,
          class: cls,
          rule: `圆角 "${cls}" 不在 §4.1 白名单内`,
        });
      }

      // 检查未注册的阴影
      if (/^shadow(-[a-z0-9]+)?$/.test(cls) && !ALLOWED_SHADOW.has(cls)) {
        violations.push({
          file: rel,
          class: cls,
          rule: `阴影 "${cls}" 不在 §4.2 白名单内`,
        });
      }
    }
  }
}

// 执行
const srcDir = join(".", "src");
try {
  walkDir(srcDir);
} catch (error) {
  console.error("扫描失败:", error.message);
  process.exit(1);
}

if (violations.length === 0) {
  console.log("✅ UI 一致性检查通过，未发现违规。");
} else {
  console.log(`❌ 发现 ${violations.length} 处 UI 违规:\n`);
  for (const v of violations) {
    console.log(`  ${v.file}`);
    console.log(`    类名: ${v.class}`);
    console.log(`    规则: ${v.rule}\n`);
  }
  process.exit(1);
}
