import { createReadStream, realpathSync, statSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer, STATUS_CODES } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const mediaTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function sendStatus(request, response, status) {
  const body = `${STATUS_CODES[status]}\n`;
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

export function createStaticServer(directory) {
  const root = realpathSync(directory);
  if (!statSync(root).isDirectory()) throw new Error("Document root must be a directory");
  const withinRoot = (path) => path === root || path.startsWith(`${root}${sep}`);

  return createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("Allow", "GET, HEAD");
      sendStatus(request, response, 405);
      return;
    }

    let url;
    let pathname;
    try {
      url = new URL(request.url, "http://localhost");
      pathname = decodeURIComponent(url.pathname);
      if (pathname.includes("\0")) throw new URIError("Invalid pathname");
    } catch {
      sendStatus(request, response, 400);
      return;
    }

    let path = resolve(root, `.${pathname}`);
    if (!withinRoot(path)) {
      sendStatus(request, response, 403);
      return;
    }

    try {
      let information = await stat(path);
      if (information.isDirectory()) {
        if (!url.pathname.endsWith("/")) {
          response.writeHead(301, { Location: `${url.pathname}/${url.search}` });
          response.end();
          return;
        }
        path = resolve(path, "index.html");
        information = await stat(path);
      }
      path = await realpath(path);
      if (!withinRoot(path)) {
        sendStatus(request, response, 403);
        return;
      }
      if (!information.isFile()) {
        sendStatus(request, response, 404);
        return;
      }
      response.writeHead(200, {
        "Content-Type": mediaTypes[extname(path)] ?? "application/octet-stream",
        "Content-Length": information.size,
        "Cache-Control": "no-cache",
      });
      if (request.method === "HEAD") {
        response.end();
        return;
      }
      const stream = createReadStream(path);
      stream.on("error", (error) => response.destroy(error));
      response.on("close", () => stream.destroy());
      stream.pipe(response);
    } catch (error) {
      sendStatus(request, response, ["ENOENT", "ENOTDIR"].includes(error.code) ? 404 : 500);
    }
  });
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === script) {
  const port = Number(process.env.PORT || 8080);
  try {
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new Error("PORT must be an integer from 0 to 65535");
    }
    const server = createStaticServer(resolve(dirname(script), "../dist"));
    server.on("error", (error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => {
      console.log(`Vulgata: http://127.0.0.1:${server.address().port}/`);
    });
  } catch (error) {
    console.error(
      error.code === "ENOENT" ? "dist/ is missing; run npm run build first." : error.message,
    );
    process.exitCode = 1;
  }
}
