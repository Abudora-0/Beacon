// Renders every app and website icon, and the installer artwork.
import sharp from "sharp";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const full = readFileSync(resolve(root, "logo.svg"));
// The status dot turns to mush below 48px, so small sizes drop it.
const small = readFileSync(resolve(root, "logo-small.svg"));

const render = (size) =>
  sharp(size < 48 ? small : full)
    .resize(size, size)
    .png()
    .toBuffer();

const save = async (file, size) => writeFileSync(resolve(root, file), await render(size));

// An .ico is a small directory followed by the images, which may be PNGs.
async function ico(sizes) {
  const images = await Promise.all(sizes.map(render));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[i].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += images[i].length;
  });
  return Buffer.concat([header, ...images]);
}

// Installers only take 24-bit bitmaps, which sharp can't write.
async function bmp(svg, file) {
  const { data, info } = await sharp(Buffer.from(svg))
    .flatten({ background: "#ffffff" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const out = Buffer.alloc(54 + rowSize * height);
  out.write("BM");
  out.writeUInt32LE(out.length, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  // Rows run bottom to top, pixels are BGR.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * channels;
      const to = 54 + (height - 1 - y) * rowSize + x * 3;
      out[to] = data[from + 2];
      out[to + 1] = data[from + 1];
      out[to + 2] = data[from];
    }
  }
  writeFileSync(resolve(root, file), out);
}

const canvas = (width, height, scale, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI">${body}</svg>`;

// The mark without its tile, for use on the accent colour or inside one.
const pills = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size / 32})">
    <rect x="7" y="8" width="18" height="6.5" rx="3.25" fill="#fff"/>
    <rect x="7" y="17.5" width="18" height="6.5" rx="3.25" fill="#fff" fill-opacity="0.55"/>
    <circle cx="21.5" cy="11.25" r="2" fill="#0f7b0f"/>
  </g>`;
const mark = (x, y, size) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${(size * 7) / 32}" fill="#005fb8"/>${pills(x, y, size)}`;
const text = (x, y, size, fill, content, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${content}</text>`;

// Sidebar and header art for both installers. NSIS stretches its images to the
// display scale, so they are drawn at 1.5x to stay sharp.
async function installerArt() {
  const dir = "src-tauri/installer";
  mkdirSync(resolve(root, dir), { recursive: true });
  const bold = 'font-weight="600" text-anchor="middle"';

  await bmp(
    canvas(164, 314, 1.5, `<rect width="164" height="314" fill="#005fb8"/>
      ${pills(26, 58, 112)}
      ${text(82, 200, 30, "#fff", "Beacon", bold)}
      ${text(82, 222, 11, "#cfe3f5", "Your local projects,", 'text-anchor="middle"')}
      ${text(82, 238, 11, "#cfe3f5", "in one window", 'text-anchor="middle"')}`),
    `${dir}/nsis-sidebar.bmp`
  );
  await bmp(
    canvas(150, 57, 1.5, `<rect width="150" height="57" fill="#fff"/>
      ${mark(41, 13, 31)}
      ${text(80, 35, 18, "#1b1b1b", "Beacon", 'font-weight="600"')}`),
    `${dir}/nsis-header.bmp`
  );
  await bmp(
    canvas(493, 58, 1, `<rect width="493" height="58" fill="#fff"/>
      ${mark(441, 10, 38)}`),
    `${dir}/wix-banner.bmp`
  );
  // The MSI draws its own dark text over everything right of the sidebar.
  await bmp(
    canvas(493, 312, 1, `<rect width="493" height="312" fill="#fff"/>
      <rect width="164" height="312" fill="#005fb8"/>
      ${pills(26, 58, 112)}
      ${text(82, 200, 30, "#fff", "Beacon", bold)}`),
    `${dir}/wix-dialog.bmp`
  );
}

await save("app-icon.png", 1024);
execSync("npx tauri icon app-icon.png", { cwd: root, stdio: "inherit" });

// Tauri takes the window and tray icon from the first layer, so 32px leads.
writeFileSync(resolve(root, "src-tauri/icons/icon.ico"), await ico([32, 16, 24, 48, 64, 256]));
await save("src-tauri/icons/32x32.png", 32);
await save("landing/assets/favicon-32.png", 32);
await save("landing/assets/favicon-128.png", 128);
writeFileSync(resolve(root, "landing/assets/logo.svg"), full);
await installerArt();
