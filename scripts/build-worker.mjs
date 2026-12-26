import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
const assets = {};
async function walk(dir) {
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.name.startsWith(".")) continue;
    if (f.isDirectory()) {
      if (f.name !== "server") await walk(p);
    } else if (!p.endsWith(".map"))
      assets["/" + path.relative("dist", p).replaceAll("\\", "/")] = (
        await readFile(p)
      ).toString("base64");
  }
}
await walk("dist");
const generated = "const assets=" + JSON.stringify(assets) + ";\n";
await writeFile("worker/assets.js", generated + "export default assets;\n");
await mkdir("dist/server", { recursive: true });
const { build } = await import('esbuild');
await build({entryPoints:['worker/index.js'],outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2020',minify:true,legalComments:'eof'});
await mkdir("dist/.openai", { recursive: true });
await writeFile(
  "dist/.openai/hosting.json",
  await readFile(".openai/hosting.json"),
);
console.log(`Worker built: ${Object.keys(assets).length} assets, ${Math.round((await readFile('dist/server/index.js')).length/1024)} KB`);
