// Renders every app and website icon from logo.svg and logo-small.svg.
import sharp from "sharp";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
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

await save("app-icon.png", 1024);
execSync("npx tauri icon app-icon.png", { cwd: root, stdio: "inherit" });

// Tauri takes the window and tray icon from the first layer, so 32px leads.
writeFileSync(resolve(root, "src-tauri/icons/icon.ico"), await ico([32, 16, 24, 48, 64, 256]));
await save("src-tauri/icons/32x32.png", 32);
await save("landing/assets/favicon-32.png", 32);
await save("landing/assets/favicon-128.png", 128);
writeFileSync(resolve(root, "landing/assets/logo.svg"), full);
