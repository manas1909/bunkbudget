import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TEMPLATE_PATH = path.join(ROOT, "src", "sw-template.js");
const OUTPUT_PATH = path.join(ROOT, "public", "sw.js");

function collectFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const hash = crypto.createHash("sha256");

const inputs = [
  path.join(ROOT, "package.json"),
  path.join(ROOT, "public", "manifest.webmanifest"),
  ...collectFiles(path.join(ROOT, "src")),
  ...collectFiles(path.join(ROOT, "public", "icons")),
];

for (const filePath of inputs) {
  if (!fs.existsSync(filePath)) continue;
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  hash.update(rel);
  hash.update(fs.readFileSync(filePath));
}

const digest = hash.digest("hex").slice(0, 12);
const cacheVersion = `bunkbudget-${digest}`;

const template = fs.readFileSync(TEMPLATE_PATH, "utf8");
const stamped = template.replace("__CACHE_VERSION__", cacheVersion);

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, stamped, "utf8");

console.log(`Stamped public/sw.js with CACHE_VERSION=${cacheVersion}`);
