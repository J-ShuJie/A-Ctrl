import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(scriptDir, "..");
const repoDir = path.resolve(appDir, "..");
const releaseDir = path.join(appDir, "src-tauri", "target", "release");
const nsisDir = path.join(releaseDir, "nsis", "x64");
const bundleDir = path.join(releaseDir, "bundle", "nsis");
const distributionDir = path.join(repoDir, "distribution");
const skipTauriBuild = process.argv.includes("--skip-tauri-build");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? appDir,
    shell: process.platform === "win32",
    stdio: "inherit",
  });

  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.status}`);
  }
}

function readDefine(content, name) {
  const match = content.match(new RegExp(`!define ${name} "([^"]*)"`));
  if (!match) {
    throw new Error(`Unable to find NSIS define: ${name}`);
  }
  return match[1];
}

function installerPathFromScript(content) {
  const productName = readDefine(content, "PRODUCTNAME");
  const version = readDefine(content, "VERSION");
  const arch = readDefine(content, "ARCH");
  return path.join(bundleDir, `${productName}_${version}_${arch}-setup.exe`);
}

function patchInstallerScript(finalInstallerPath, temporaryInstallerPath) {
  const installerScript = path.join(nsisDir, "installer.nsi");
  let content = readFileSync(installerScript, "utf8");
  const resolvedFinalInstallerPath = finalInstallerPath ?? installerPathFromScript(content);

  const checkboxPattern =
    /  Pop \$DeleteAppDataCheckbox\r?\n  SendMessage \$HWNDPARENT \$\{WM_GETFONT\} 0 0 \$1/;
  const checkedCheckbox =
    "  Pop $DeleteAppDataCheckbox\r\n" +
    "  SendMessage $DeleteAppDataCheckbox ${BM_SETCHECK} ${BST_CHECKED} 0\r\n" +
    "  SendMessage $HWNDPARENT ${WM_GETFONT} 0 0 $1";

  if (!content.includes(checkedCheckbox)) {
    if (!checkboxPattern.test(content)) {
      throw new Error("Unable to find NSIS uninstall data checkbox block.");
    }
    content = content.replace(checkboxPattern, checkedCheckbox);
  }

  const outfilePath = temporaryInstallerPath;
  content = content.replace(/!define OUTFILE ".*"/, `!define OUTFILE "${outfilePath}"`);

  writeFileSync(installerScript, content, "utf8");
  return resolvedFinalInstallerPath;
}

function makensisPath() {
  const localAppData = process.env.LOCALAPPDATA;
  const candidates = [
    localAppData ? path.join(localAppData, "tauri", "NSIS", "makensis.exe") : "",
    localAppData ? path.join(localAppData, "tauri", "NSIS", "Bin", "makensis.exe") : "",
  ].filter(Boolean);

  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error("Unable to find Tauri NSIS makensis.exe.");
  }
  return found;
}

if (!skipTauriBuild) {
  run("npm", ["run", "tauri", "build", "--", "--bundles", "nsis"]);
}

const temporaryInstallerPath = path.join(bundleDir, "a-ctrl-setup-patched.exe");
const installerPath = patchInstallerScript(null, temporaryInstallerPath);
run(makensisPath(), ["installer.nsi"], { cwd: nsisDir });

mkdirSync(distributionDir, { recursive: true });
copyFileSync(temporaryInstallerPath, installerPath);
const distributionPath = path.join(distributionDir, path.basename(installerPath));
copyFileSync(installerPath, distributionPath);
rmSync(temporaryInstallerPath, { force: true });

for (const dir of [bundleDir, distributionDir]) {
  for (const name of readdirSync(dir)) {
    if (
      name.endsWith("-setup.exe") &&
      name !== path.basename(installerPath) &&
      /[åæµ´°¹ñŸ]/.test(name)
    ) {
      rmSync(path.join(dir, name), { force: true });
    }
  }
}

console.log(distributionPath);
