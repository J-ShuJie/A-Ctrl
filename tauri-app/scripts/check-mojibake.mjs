import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";

const workspaceRoot = process.cwd();
const scanRoots = ["src", "src-tauri", "docs", "scripts"];
const rootFiles = [
  "index.html",
  "README.md",
  "vite.config.ts",
  "tsconfig.json",
  "tsconfig.node.json",
  "package.json",
];
const allowedExtensions = new Set([
  ".vue",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".html",
  ".css",
  ".md",
  ".rs",
  ".toml",
]);
const skippedDirectories = new Set(["node_modules", "dist", "target", ".git"]);
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const replacementCharacter = "\uFFFD";
const suspiciousFragments = [
  // UTF-8 Chinese text decoded as GBK/GB18030.
  "\u93c8\u20ac\u6769",
  "\u93c2\u56e6\u6b22\u6fb6",
  "\u95c6\u55d7\u608e",
  "\u6924\u572d\u6d30",
  "\u9365\u70b4\u6579",
  "\u6d93\u5d89\u6aba",
  "\u6d93\u5d86\u656e",
  "\u7487\u950b\u7730",
  "\u9422\u71b8\u579a",
  "\u93c2\u677f\u7f13",
  "\u93c2\u7470\u7d21",
  "\u93b5\u5b2a\u59e9",
  "\u935a\u5d87\u041e",
  "\u93c3\u5815\u68ff",
  "\u7edb\u6da2\u20ac",
  "\u6748\u64b3\u53c6",
  "\u6748\u64b3\u56ad",
  "\u93cc\u30e6\u58d8",
  "\u93c0\u60e7\u7d14",
  "\u7ead\ue1bf\ue17b",
  "\u6d93\ue15f\u6783",
  "\u9352\u6d97\u7d94\u5997",
  // UTF-8 text decoded as Windows-1252/Latin-1.
  "\u00e4\u00b8\u00ad\u00e6",
  "\u00e9\u00a1\u00b9\u00e7\u009b",
  "\u00e6\u0096\u0087\u00e4\u00bb\u00b6",
  "\u00e6\u0096\u00b0\u00e5\u00bb\u00ba",
  "\u00e8\u00af\u00b7\u00e6\u00b1\u0082",
  "\u00e4\u00b8\u008d\u00e6\u0094\u00af",
];
const latinMojibakePattern =
  /(?:[\u00c2-\u00c3][\u0080-\u00bf]|[\u00e2\u00e3][\u0080-\u00bf][\u0080-\u00bf]){2,}/gu;
const cjkMojibakeChars = new Set(
  "\u93c8\u20ac\u6769\u93c2\u56e6\u6b22\u6fb6\u95c6\u55d7\u608e\u6924\u572d\u6d30\u9365\u70b4\u6579\u6d93\u5d89\u6aba\u656e\u7487\u950b\u7730\u9422\u71b8\u579a\u677f\u7f13\u7470\u7d21\u93b5\u5b2a\u59e9\u935a\u5d87\u041e\u93c3\u5815\u68ff\u7edb\u6da2\u6748\u64b3\u53c6\u56ad\u93cc\u30e6\u58d8\u93c0\u60e7\u7d14\u7ead\ue1bf\ue17b\ue15f\u6783\u9352\u6d97\u7d94\u5997",
);
const cjkRunPattern = /[\u3400-\u9fff\ue000-\uf8ff]{4,}/gu;

function shouldScanFile(filePath) {
  return allowedExtensions.has(path.extname(filePath).toLowerCase());
}

function collectFiles(targetPath, collected) {
  const stats = statSync(targetPath);
  if (stats.isFile()) {
    if (shouldScanFile(targetPath)) {
      collected.push(targetPath);
    }
    return;
  }

  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.isDirectory() && skippedDirectories.has(entry.name)) {
      continue;
    }

    collectFiles(path.join(targetPath, entry.name), collected);
  }
}

function findLineNumber(content, matchIndex) {
  let lineNumber = 1;
  for (let index = 0; index < matchIndex; index += 1) {
    if (content[index] === "\n") {
      lineNumber += 1;
    }
  }
  return lineNumber;
}

function getLineText(content, lineNumber) {
  const lines = content.split(/\r?\n/u);
  return lines[lineNumber - 1] ?? "";
}

function addFinding(findings, seen, filePath, lineNumber, reason, lineText) {
  const key = `${filePath}:${lineNumber}:${reason}`;
  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  findings.push({
    filePath,
    lineNumber,
    reason,
    lineText,
  });
}

function isLikelyChineseMojibakeRun(text) {
  const suspiciousCount = [...text].filter((char) => cjkMojibakeChars.has(char)).length;
  return suspiciousCount >= 3 && suspiciousCount / [...text].length >= 0.45;
}

const filesToScan = [];

for (const relativePath of scanRoots) {
  const absolutePath = path.join(workspaceRoot, relativePath);
  if (existsSync(absolutePath)) {
    collectFiles(absolutePath, filesToScan);
  }
}

for (const relativePath of rootFiles) {
  const absolutePath = path.join(workspaceRoot, relativePath);
  if (existsSync(absolutePath) && shouldScanFile(absolutePath)) {
    filesToScan.push(absolutePath);
  }
}

const findings = [];

for (const filePath of filesToScan) {
  const seen = new Set();
  const bytes = readFileSync(filePath);
  let content = "";

  try {
    content = utf8Decoder.decode(bytes);
  } catch (error) {
    addFinding(
      findings,
      seen,
      filePath,
      1,
      "invalid UTF-8 byte sequence",
      error instanceof Error ? error.message : String(error),
    );
    continue;
  }

  for (const pattern of suspiciousFragments) {
    let searchStart = 0;
    while (searchStart < content.length) {
      const matchIndex = content.indexOf(pattern, searchStart);
      if (matchIndex === -1) {
        break;
      }

      const lineNumber = findLineNumber(content, matchIndex);
      addFinding(
        findings,
        seen,
        filePath,
        lineNumber,
        `suspicious mojibake fragment "${pattern}"`,
        getLineText(content, lineNumber),
      );

      searchStart = matchIndex + pattern.length;
    }
  }

  let latinMatch = latinMojibakePattern.exec(content);
  while (latinMatch) {
    const lineNumber = findLineNumber(content, latinMatch.index);
    addFinding(
      findings,
      seen,
      filePath,
      lineNumber,
      `likely Latin-1/Windows-1252 mojibake "${latinMatch[0]}"`,
      getLineText(content, lineNumber),
    );
    latinMatch = latinMojibakePattern.exec(content);
  }

  let cjkMatch = cjkRunPattern.exec(content);
  while (cjkMatch) {
    if (isLikelyChineseMojibakeRun(cjkMatch[0])) {
      const lineNumber = findLineNumber(content, cjkMatch.index);
      addFinding(
        findings,
        seen,
        filePath,
        lineNumber,
        `likely Chinese mojibake run "${cjkMatch[0]}"`,
        getLineText(content, lineNumber),
      );
    }
    cjkMatch = cjkRunPattern.exec(content);
  }

  let replacementIndex = content.indexOf(replacementCharacter);
  while (replacementIndex !== -1) {
    const lineNumber = findLineNumber(content, replacementIndex);
    addFinding(
      findings,
      seen,
      filePath,
      lineNumber,
      'replacement character "\\uFFFD"',
      getLineText(content, lineNumber),
    );

    replacementIndex = content.indexOf(replacementCharacter, replacementIndex + 1);
  }
}

if (findings.length > 0) {
  console.error("Detected possible mojibake or encoding damage:");
  for (const finding of findings) {
    console.error(`- ${path.relative(workspaceRoot, finding.filePath)}:${finding.lineNumber} ${finding.reason}`);
    console.error(`  ${finding.lineText.trim()}`);
  }
  process.exit(1);
}

console.log("Encoding check passed.");
