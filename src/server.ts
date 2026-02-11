import { createServer } from "http";
import { readFileSync, existsSync } from "fs";
import { resolve, extname, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = resolve(__dirname, "..", "web");
const DATA_PATH = resolve(__dirname, "..", "data", "pet.json");
const PORT = 3333;

const MIME: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const httpServer = createServer((req, res) => {
  const url = req.url ?? "/";

  // CORS headers for local dev
  res.setHeader("Access-Control-Allow-Origin", "*");

  // API: pet state
  if (url === "/api/status") {
    if (!existsSync(DATA_PATH)) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "No pet data found" }));
      return;
    }
    try {
      const data = readFileSync(DATA_PATH, "utf-8");
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" });
      res.end(data);
    } catch {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Failed to read pet data" }));
    }
    return;
  }

  // Static files
  const filePath = resolve(WEB_DIR, url === "/" ? "index.html" : url.slice(1));

  // Prevent path traversal
  if (!filePath.startsWith(WEB_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = extname(filePath);
  const mime = MIME[ext] || "application/octet-stream";

  try {
    const content = readFileSync(filePath);
    res.writeHead(200, { "Content-Type": mime });
    res.end(content);
  } catch {
    res.writeHead(500);
    res.end("Server error");
  }
});

httpServer.listen(PORT, () => {
  console.log(`Tamagotchi web UI: http://localhost:${PORT}`);
});
