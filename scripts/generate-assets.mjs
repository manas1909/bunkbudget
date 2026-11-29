import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");

fs.mkdirSync(ICONS_DIR, { recursive: true });

// Crisp Academic Cobalt calendar-check mark matching AppShell branding
function buildIconSvg({ size, maskable = false }) {
  const bgColor = "#1D4ED8";
  const fgColor = "#FFFFFF";
  const accentGreen = "#10B981";
  const radius = maskable ? 0 : Math.round(size * 0.22);
  // Safe zone for maskable is inner 80% (~60% icon mark)
  const scale = maskable ? 0.56 : 0.68;
  const markSize = size * scale;
  const offset = (size - markSize) / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="${bgColor}" />
  <g transform="translate(${offset.toFixed(2)}, ${offset.toFixed(2)}) scale(${(markSize / 24).toFixed(4)})" fill="none" stroke="${fgColor}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 2v4" />
    <path d="M16 2v4" />
    <rect width="18" height="18" x="3" y="4" rx="2.5" />
    <path d="M3 10h18" />
    <path d="m9 16 2 2 4-4" stroke="${accentGreen}" stroke-width="2.4" />
  </g>
</svg>`;
}

// Crisp 1200x630 Open Graph preview card matching Academic Ledger aesthetic
const OG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#F8F7F4" />
  <rect x="44" y="44" width="1112" height="542" rx="24" fill="#FFFFFF" stroke="#E5E2DA" stroke-width="2" />

  <!-- Top Brand Row -->
  <rect x="92" y="96" width="68" height="68" rx="16" fill="#1D4ED8" />
  <g transform="translate(105, 109) scale(1.75)" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 2v4" />
    <path d="M16 2v4" />
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M3 10h18" />
    <path d="m9 16 2 2 4-4" stroke="#10B981" stroke-width="2.3" />
  </g>
  <text x="180" y="138" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="38" font-weight="700" fill="#18181B">BunkBudget</text>
  <text x="180" y="166" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="18" font-weight="500" fill="#52525B">College Attendance Tracker</text>

  <!-- Main Headline -->
  <text x="92" y="256" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="52" font-weight="700" fill="#18181B">Know exactly what you can skip.</text>
  <text x="92" y="308" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="25" font-weight="400" fill="#52525B">75% Attendance Tracker &#183; Offline PWA &#183; Zero Login</text>

  <!-- Mini Academic Ledger Subject Cards -->
  <rect x="92" y="356" width="492" height="176" rx="16" fill="#F8F7F4" stroke="#E5E2DA" stroke-width="1.5" />
  <text x="120" y="396" font-family="Consolas, monospace" font-size="17" font-weight="700" fill="#1D4ED8">CS24205</text>
  <text x="120" y="428" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#18181B">Computer Organization</text>
  <text x="458" y="424" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="#047857">84.62%</text>
  <rect x="120" y="448" width="436" height="10" rx="5" fill="#E5E2DA" />
  <rect x="120" y="448" width="368" height="10" rx="5" fill="#10B981" />
  <rect x="120" y="476" width="170" height="32" rx="8" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.5" />
  <text x="138" y="497" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="16" font-weight="700" fill="#047857">Safe to miss 3</text>

  <rect x="616" y="356" width="492" height="176" rx="16" fill="#F8F7F4" stroke="#E5E2DA" stroke-width="1.5" />
  <text x="644" y="396" font-family="Consolas, monospace" font-size="17" font-weight="700" fill="#1D4ED8">MA24201</text>
  <text x="644" y="428" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#18181B">Discrete Mathematics</text>
  <text x="982" y="424" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="#B45309">76.00%</text>
  <rect x="644" y="448" width="436" height="10" rx="5" fill="#E5E2DA" />
  <rect x="644" y="448" width="331" height="10" rx="5" fill="#F59E0B" />
  <rect x="644" y="476" width="224" height="32" rx="8" fill="#FFFBEB" stroke="#FDE68A" stroke-width="1.5" />
  <text x="662" y="497" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="16" font-weight="700" fill="#B45309">Attend next 4 for 80%</text>
</svg>`;

async function main() {
  const faviconSvg = buildIconSvg({ size: 512, maskable: false });
  fs.writeFileSync(path.join(PUBLIC_DIR, "icon.svg"), faviconSvg, "utf8");

  await sharp(Buffer.from(buildIconSvg({ size: 192, maskable: false })))
    .png()
    .toFile(path.join(ICONS_DIR, "icon-192.png"));

  await sharp(Buffer.from(buildIconSvg({ size: 512, maskable: false })))
    .png()
    .toFile(path.join(ICONS_DIR, "icon-512.png"));

  await sharp(Buffer.from(buildIconSvg({ size: 512, maskable: true })))
    .png()
    .toFile(path.join(ICONS_DIR, "icon-maskable-512.png"));

  await sharp(Buffer.from(buildIconSvg({ size: 180, maskable: false })))
    .png()
    .toFile(path.join(ICONS_DIR, "apple-touch-icon.png"));

  await sharp(Buffer.from(OG_SVG))
    .png()
    .toFile(path.join(PUBLIC_DIR, "og-image.png"));

  console.log("Generated PWA icons and og-image.png in public/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
