const fs = require("node:fs");
const path = require("node:path");
const pngToIco = require("png-to-ico");

async function main() {
  const root = path.resolve(__dirname, "..");
  const outputDir = path.join(root, "build");
  fs.mkdirSync(outputDir, { recursive: true });
  const png = path.join(root, "icon-512.png");
  if (!fs.existsSync(png)) throw new Error("EJ Nexus 512px icon is missing.");
  const ico = await pngToIco(png);
  fs.writeFileSync(path.join(outputDir, "ej-nexus.ico"), ico);
  process.stdout.write("Created the EJ Nexus Windows icon.\n");
}

main().catch(error => {
  process.stderr.write(String(error.stack || error) + "\n");
  process.exitCode = 1;
});
