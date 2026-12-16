import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { Auth } from "./auth.js";

const MIME: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
};

const LIVE_RELOAD = `<script>(()=>{const es=new EventSource("/__tsdocgen/reload");es.onmessage=()=>location.reload();})();</script>`;

export interface DevServer {
    url: string;
    reload(): void;
    close(): void;
}

/**
 * Servidor estático mínimo con recarga en vivo vía Server-Sent Events.
 * Si se indica `auth`, todas las rutas (incluida la recarga) exigen iniciar sesión.
 */
export function startServer(root: string, port: number, auth?: Auth): Promise<DevServer> {
    const clients = new Set<http.ServerResponse>();

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url ?? "/", "http://localhost");

        if (auth) {
            try {
                if (await auth.handle(req, res, url)) return;
            } catch {
                if (!res.headersSent) res.writeHead(500).end();
                return;
            }
        }

        if (url.pathname === "/__tsdocgen/reload") {
            res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
            res.write(": connected\n\n");
            clients.add(res);
            req.on("close", () => clients.delete(res));
            return;
        }

        let file = path.join(root, decodeURIComponent(url.pathname));
        if (!file.startsWith(root)) {
            res.writeHead(403).end();
            return;
        }
        if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
        if (!fs.existsSync(file)) {
            res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
            return;
        }

        const ext = path.extname(file);
        res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
        res.setHeader("Cache-Control", "no-store");
        if (!auth) res.setHeader("Access-Control-Allow-Origin", "*");
        if (ext === ".html") {
            res.end(
                fs
                    .readFileSync(file, "utf8")
                    .replace("</head>", `${auth?.headSnippet ?? ""}</head>`)
                    .replace("</body>", `${LIVE_RELOAD}${auth?.logoutSnippet ?? ""}</body>`),
            );
        } else {
            fs.createReadStream(file).pipe(res);
        }
    });

    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, () => {
            resolve({
                url: `http://localhost:${port}`,
                reload: () => clients.forEach((c) => c.write("data: reload\n\n")),
                close: () => {
                    clients.forEach((c) => c.end());
                    server.close();
                },
            });
        });
    });
}
