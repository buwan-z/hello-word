/**
 * Build script for Windows - works around winCodeSign symlink issue
 */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const https = require("https");
const os = require("os");

const WINSIGN_URL =
  "https://github.com/electron-userland/electron-builder-binaries/releases/download/winCodeSign-2.6.0/winCodeSign-2.6.0.7z";
const CACHE_DIR = path.join(
  os.homedir(),
  "AppData",
  "Local",
  "electron-builder",
  "Cache",
  "winCodeSign",
);

function exec(cmd, opts = {}) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", shell: "cmd.exe", ...opts });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https
      .get(url, (res) => {
        if (res.statusCode === 302 || res.statusCode === 301) {
          https
            .get(res.headers.location, (res2) => {
              res2.pipe(file);
              file.on("finish", () => {
                file.close();
                resolve();
              });
            })
            .on("error", reject);
        } else {
          res.pipe(file);
          file.on("finish", () => {
            file.close();
            resolve();
          });
        }
      })
      .on("error", reject);
  });
}

async function ensureWinCodeSign() {
  // Find existing cache dir with actual content
  if (fs.existsSync(CACHE_DIR)) {
    const entries = fs.readdirSync(CACHE_DIR).filter((e) => !e.endsWith(".7z"));
    for (const entry of entries) {
      const dirPath = path.join(CACHE_DIR, entry);
      if (fs.statSync(dirPath).isDirectory()) {
        const signtool = path.join(
          dirPath,
          "windows-10",
          "x64",
          "signtool.exe",
        );
        const rcedit = path.join(dirPath, "rcedit-x64.exe");
        if (fs.existsSync(signtool) || fs.existsSync(rcedit)) {
          console.log(`winCodeSign cache already present at: ${dirPath}`);
          return;
        }
      }
    }
  }

  // Download and extract without -snld flag
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wcs-"));
  const archivePath = path.join(tmpDir, "winCodeSign.7z");

  console.log("Downloading winCodeSign...");
  await downloadFile(WINSIGN_URL, archivePath);

  // Find 7za
  const sevenZip = path.join(
    __dirname,
    "node_modules",
    "7zip-bin",
    "win",
    "x64",
    "7za.exe",
  );
  if (!fs.existsSync(sevenZip)) {
    throw new Error("7za.exe not found at " + sevenZip);
  }

  // Extract to a temp location without -snld (no symlink creation)
  const extractDir = path.join(CACHE_DIR, "winCodeSign-extracted");
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  console.log("Extracting winCodeSign (without symlink flag)...");
  try {
    execSync(`"${sevenZip}" x -bd -aoa "${archivePath}" "-o${extractDir}"`, {
      stdio: "inherit",
    });
  } catch (e) {
    // May exit with code 2 due to missing symlinks, but files are still extracted
    console.log("7z extraction had symlink warnings (expected on Windows)");
  }

  // Verify extraction succeeded
  const rcedit = path.join(extractDir, "rcedit-x64.exe");
  if (!fs.existsSync(rcedit)) {
    throw new Error("Extraction failed - rcedit-x64.exe not found");
  }

  console.log("winCodeSign extracted successfully");

  // Cleanup
  fs.unlinkSync(archivePath);
  fs.rmdirSync(tmpDir, { recursive: true });
}

async function main() {
  try {
    // Step 1: Build frontend
    console.log("\n=== Step 1: Building frontend ===");
    exec("npx vite build");

    // Step 2: Build electron TypeScript
    console.log("\n=== Step 2: Building electron code ===");
    exec("npx tsc -p tsconfig.electron.json");

    // Step 3: Ensure winCodeSign cache
    console.log("\n=== Step 3: Preparing winCodeSign cache ===");
    await ensureWinCodeSign();

    // Step 4: Run electron-builder with dir target first (portable, no NSIS)
    console.log("\n=== Step 4: Building portable exe ===");
    exec("npx electron-builder --win portable");

    console.log("\n=== Build complete! ===");
    console.log("Output directory: release/");

    // List output
    const releaseDir = path.join(__dirname, "release");
    if (fs.existsSync(releaseDir)) {
      const files = fs.readdirSync(releaseDir);
      console.log("Release files:", files);
    }
  } catch (e) {
    console.error("Build failed:", e.message);
    process.exit(1);
  }
}

main();
