import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

try {
  const localEnv = await readFile(".env.local", "utf8");
  for (const line of localEnv.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("web", "dist", {
  recursive: true,
  filter: (source) => !source.endsWith("build.mjs"),
});

const supabaseUrl = process.env.SUPABASE_URL || "";
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
await writeFile("dist/supabase-config.js", `window.TRACKLINE_SUPABASE_CONFIG = ${JSON.stringify({ url: supabaseUrl, publishableKey: supabasePublishableKey })};\n`);

const hashAsset = async (path) => createHash("sha256").update(await readFile(path)).digest("hex").slice(0, 12);
const appHash = await hashAsset("dist/app.js");
const stylesHash = await hashAsset("dist/styles.css");
const configHash = await hashAsset("dist/supabase-config.js");
const html = await readFile("dist/index.html", "utf8");
await writeFile("dist/index.html", html
  .replace('href="/styles.css"', `href="/styles.css?v=${stylesHash}"`)
  .replace('src="/supabase-config.js"', `src="/supabase-config.js?v=${configHash}"`)
  .replace('src="/app.js"', `src="/app.js?v=${appHash}"`));

console.log("Static website built in dist/");
