import crypto from "node:crypto";
import type http from "node:http";
import type { DocsCredentials } from "./env.js";

export const LOGIN_PATH = "/__tsdocgen/login";
export const LOGOUT_PATH = "/__tsdocgen/logout";

const COOKIE = "tsdocgen_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_BODY = 4 * 1024;

const TEXTS = {
    es: { heading: "Iniciar sesión", user: "Usuario", password: "Contraseña", submit: "Entrar", invalid: "Usuario o contraseña incorrectos.", locked: "Demasiados intentos. Inténtalo de nuevo más tarde.", logout: "Cerrar sesión" },
    en: { heading: "Sign in", user: "Username", password: "Password", submit: "Sign in", invalid: "Invalid username or password.", locked: "Too many attempts. Try again later.", logout: "Sign out" },
} as const;

export type Lang = keyof typeof TEXTS;

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Comparación en tiempo constante (se comparan los hashes para igualar longitudes). */
function safeEqual(a: string, b: string): boolean {
    const ha = crypto.createHash("sha256").update(a).digest();
    const hb = crypto.createHash("sha256").update(b).digest();
    return crypto.timingSafeEqual(ha, hb);
}

/** Solo rutas locales, para evitar redirecciones abiertas (`//evil.com`, `https://…`). */
function safeNext(next: string | null | undefined): string {
    return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

function readCookie(req: http.IncomingMessage, name: string): string | undefined {
    for (const part of (req.headers.cookie ?? "").split(";")) {
        const [k, ...v] = part.trim().split("=");
        if (k === name) return v.join("=");
    }
    return undefined;
}

function readBody(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let size = 0;
        let tooLarge = false;
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => {
            if (tooLarge) return;
            size += c.length;
            if (size > MAX_BODY) {
                tooLarge = true;
                chunks.length = 0;
                reject(new Error("Body too large"));
                return;
            }
            chunks.push(c);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}

export interface Auth {
    /**
     * Atiende las rutas de login/logout y bloquea las peticiones sin sesión.
     * Devuelve `true` si la petición ya fue respondida.
     */
    handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): Promise<boolean>;
    /** Script inyectado en las páginas HTML con el botón de cerrar sesión. */
    logoutSnippet: string;
    /**
     * Script para `<head>` que entrega la clave de descifrado a la sesión ya autenticada,
     * para no pedir las credenciales dos veces (servidor + sitio cifrado).
     */
    headSnippet: string;
}

export function createAuth(credentials: DocsCredentials, title: string, lang: Lang, unlockKey?: string): Auth {
    const t = TEXTS[lang] ?? TEXTS.en;
    const sessions = new Map<string, number>();
    const failures = new Map<string, { count: number; until: number }>();

    const isAuthenticated = (req: http.IncomingMessage): boolean => {
        const token = readCookie(req, COOKIE);
        if (!token) return false;
        const expires = sessions.get(token);
        if (!expires) return false;
        if (expires < Date.now()) {
            sessions.delete(token);
            return false;
        }
        return true;
    };

    const cookieAttrs = (req: http.IncomingMessage) =>
        `Path=/; HttpOnly; SameSite=Strict${req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""}`;

    const loginPage = (next: string, error?: string) => `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(t.heading)} · ${escapeHtml(title)}</title>
<style>
:root{color-scheme:dark;--accent:#ff7a1a}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0e0f;color:#ececed;font:15px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
@media (prefers-color-scheme:light){:root{color-scheme:light}body{background:#fafafa;color:#18181b}.card{background:#fff!important;border-color:#e4e4e7!important}input{background:#fff!important;border-color:#d4d4d8!important;color:#18181b!important}}
.card{width:min(360px,calc(100vw - 32px));padding:32px;border:1px solid #262628;border-radius:12px;background:#161617}
h1{margin:0 0 4px;font-size:20px}
p.sub{margin:0 0 24px;color:#8e8e94;font-size:14px}
label{display:block;margin:0 0 6px;font-size:13px;font-weight:500}
input{width:100%;margin:0 0 16px;padding:10px 12px;border:1px solid #323235;border-radius:8px;background:#0e0e0f;color:#ececed;font:inherit}
input:focus{outline:2px solid var(--accent);outline-offset:1px}
button{width:100%;padding:10px;border:0;border-radius:8px;background:var(--accent);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.error{margin:0 0 16px;padding:10px 12px;border-radius:8px;background:rgba(255,93,93,.12);color:#ff5d5d;font-size:14px}
</style>
</head>
<body>
<form class="card" method="post" action="${LOGIN_PATH}">
<h1>${escapeHtml(t.heading)}</h1>
<p class="sub">${escapeHtml(title)}</p>
${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ""}
<input type="hidden" name="next" value="${escapeHtml(next)}">
<label for="u">${escapeHtml(t.user)}</label>
<input id="u" name="username" autocomplete="username" required autofocus>
<label for="p">${escapeHtml(t.password)}</label>
<input id="p" name="password" type="password" autocomplete="current-password" required>
<button type="submit">${escapeHtml(t.submit)}</button>
</form>
</body>
</html>`;

    const sendLogin = (res: http.ServerResponse, status: number, next: string, error?: string) => {
        res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY" });
        res.end(loginPage(next, error));
    };

    const logoutSnippet = `<a href="${LOGOUT_PATH}" style="position:fixed;right:16px;bottom:16px;z-index:9999;padding:6px 12px;border-radius:999px;background:var(--bg-elev-2,#1c1c1e);border:1px solid var(--border,#262628);color:var(--text-muted,#8e8e94);font:500 12px var(--font-sans,system-ui);text-decoration:none">${escapeHtml(t.logout)}</a>`;

    // La clave es base64 (sin comillas ni "<"), segura dentro de un literal de script.
    const headSnippet = unlockKey && /^[A-Za-z0-9+/=]+$/.test(unlockKey) ? `<script>window.__TSDOCGEN_KEY__="${unlockKey}";</script>` : "";

    return {
        logoutSnippet,
        headSnippet,
        async handle(req, res, url) {
            if (url.pathname === LOGIN_PATH) {
                if (req.method === "GET") {
                    if (isAuthenticated(req)) {
                        res.writeHead(302, { Location: safeNext(url.searchParams.get("next")) }).end();
                    } else {
                        sendLogin(res, 200, safeNext(url.searchParams.get("next")));
                    }
                    return true;
                }
                if (req.method !== "POST") {
                    res.writeHead(405, { Allow: "GET, POST" }).end();
                    return true;
                }

                const ip = req.socket.remoteAddress ?? "unknown";
                const now = Date.now();
                const record = failures.get(ip);
                if (record && record.until > now && record.count >= MAX_FAILURES) {
                    sendLogin(res, 429, "/", t.locked);
                    return true;
                }

                let form: URLSearchParams;
                try {
                    form = new URLSearchParams(await readBody(req));
                } catch {
                    res.writeHead(413, { Connection: "close" }).end();
                    return true;
                }
                const next = safeNext(form.get("next"));
                // Se evalúan ambas comparaciones siempre para no filtrar cuál de las dos falló.
                const userOk = safeEqual(form.get("username") ?? "", credentials.user);
                const passOk = safeEqual(form.get("password") ?? "", credentials.password);

                if (!(userOk && passOk)) {
                    const current = record && record.until > now ? record : { count: 0, until: now + LOCKOUT_MS };
                    current.count++;
                    failures.set(ip, current);
                    sendLogin(res, 401, next, t.invalid);
                    return true;
                }

                failures.delete(ip);
                for (const [token, exp] of sessions) if (exp < now) sessions.delete(token);
                const token = crypto.randomBytes(32).toString("base64url");
                sessions.set(token, now + SESSION_TTL_MS);
                res.writeHead(303, {
                    Location: next,
                    "Set-Cookie": `${COOKIE}=${token}; ${cookieAttrs(req)}; Max-Age=${SESSION_TTL_MS / 1000}`,
                    "Cache-Control": "no-store",
                });
                res.end();
                return true;
            }

            if (url.pathname === LOGOUT_PATH) {
                const token = readCookie(req, COOKIE);
                if (token) sessions.delete(token);
                res.writeHead(303, { Location: LOGIN_PATH, "Set-Cookie": `${COOKIE}=; ${cookieAttrs(req)}; Max-Age=0` }).end();
                return true;
            }

            if (isAuthenticated(req)) return false;

            const wantsHtml = req.method === "GET" && (req.headers.accept ?? "").includes("text/html");
            if (wantsHtml) {
                const next = url.pathname + url.search;
                res.writeHead(302, { Location: `${LOGIN_PATH}?next=${encodeURIComponent(next)}`, "Cache-Control": "no-store" }).end();
            } else {
                res.writeHead(401, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end("Unauthorized");
            }
            return true;
        },
    };
}
