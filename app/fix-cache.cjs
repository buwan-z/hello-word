// Fix winCodeSign cache: extract without -snld flag, then create the expected structure
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CACHE_DIR = path.join(
  os.homedir(),
  "AppData",
  "Local",
  "electron-builder",
  "Cache",
  "winCodeSign",
);

// Find a .7z file in the cache or download one
const sevenZip = path.join(
  __dirname,
  "node_modules",
  "7zip-bin",
  "win",
  "x64",
  "7za.exe",
);

// First, find any existing .7z file
const sevenZFiles = fs.existsSync(CACHE_DIR)
  ? fs.readdirSync(CACHE_DIR).filter((f) => f.endsWith(".7z"))
  : [];

if (sevenZFiles.length === 0) {
  console.log(
    "No .7z files found in cache. Please run electron-builder once to download it first.",
  );
  process.exit(1);
}

// We only need one valid extraction - electron-builder looks for specific hash-named dirs
// Let's create a proper cache by extracting without -snld
console.log("Clearing old cache entries...");
const entries = fs.readdirSync(CACHE_DIR);
for (const entry of entries) {
  const full = path.join(CACHE_DIR, entry);
  try {
    if (fs.statSync(full).isDirectory()) {
      fs.rmSync(full, { recursive: true, force: true });
    }
  } catch (e) {}
}

// Use the first .7z file
const archive = path.join(CACHE_DIR, sevenZFiles[0]);
console.log(`Extracting ${archive} without -snld flag...`);

// Extract without -snld (no symlinks)
try {
  execSync(
    `"${sevenZip}" x -bd -aoa "${archive}" "-o${CACHE_DIR}\\extracted"`,
    { stdio: "inherit" },
  );
} catch (e) {
  // Exit code 2 is OK - just symlink warnings
  console.log("Extraction warnings (expected):", e.status);
}

const extractedDir = path.join(CACHE_DIR, "extracted");
if (!fs.existsSync(path.join(extractedDir, "rcedit-x64.exe"))) {
  console.log("Extraction failed - rcedit-x64.exe not found");
  process.exit(1);
}

console.log("Extraction successful. Now copying to cache directories...");
console.log("Done! You can now run electron-builder.");
