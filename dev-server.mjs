import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import railcore from "./api/railcore.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");
const port = Number(process.env.PORT) || 4173;
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };

async function loadLocalEnvironment() {
  try {
    const source = await readFile(path.join(root, ".env.local"), "utf8");
    for (const line of source.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function jsonResponse(response) {
  response.status = (status) => { response.statusCode = status; return response; };
  response.json = (body) => { response.setHeader("Content-Type", "application/json; charset=utf-8"); response.end(JSON.stringify(body)); };
  return response;
}

await loadLocalEnvironment();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/api/railcore") {
    request.query = Object.fromEntries(url.searchParams.entries());
    try { await railcore(request, jsonResponse(response)); }
    catch { if (!response.headersSent) { response.statusCode = 500; response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify({ success: false, error: { code: "LOCAL_FUNCTION_ERROR", message: "The local data route failed." } })); } }
    return;
  }

  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const filename = path.resolve(dist, `.${decodeURIComponent(pathname)}`);
  if (!filename.startsWith(`${dist}${path.sep}`) && filename !== path.join(dist, "index.html")) {
    response.writeHead(403); response.end("Forbidden"); return;
  }
  try {
    const info = await stat(filename);
    if (!info.isFile()) throw new Error("Not a file");
    response.writeHead(200, { "Content-Type": mime[path.extname(filename)] || "application/octet-stream", "Cache-Control": "no-cache" });
    response.end(await readFile(filename));
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Trackline running at http://localhost:${port}`));
