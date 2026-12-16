import path from "node:path";
import fs from "fs-extra";

export interface DocsCredentials {
    user: string;
    password: string;
}

/**
 * Parser mínimo de archivos `.env` (KEY=valor, comillas simples/dobles, `export` opcional,
 * comentarios con `#`). Evita añadir `dotenv` como dependencia.
 */
export function parseEnv(content: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const raw of content.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
        if (!m) continue;
        let value = m[2]!;
        const quote = value[0];
        if ((quote === '"' || quote === "'") && value.lastIndexOf(quote) > 0) {
            value = value.slice(1, value.lastIndexOf(quote));
            if (quote === '"') value = value.replace(/\\n/g, "\n").replace(/\\"/g, '"');
        } else {
            value = value.replace(/\s+#.*$/, "").trim();
        }
        out[m[1]!] = value;
    }
    return out;
}

/**
 * Lee `DOCS_USER` y `DOCS_PASSWORD` del entorno del proceso o, si no están, del `.env`
 * del proyecto documentado (`root`). Devuelve `null` si no hay credenciales configuradas.
 * Lanza un error si solo una de las dos está definida, para no servir la documentación
 * sin protección por un error de configuración.
 */
export async function loadDocsCredentials(root: string): Promise<DocsCredentials | null> {
    const envFile = path.join(root, ".env");
    const fileVars = (await fs.pathExists(envFile)) ? parseEnv(await fs.readFile(envFile, "utf8")) : {};

    const user = process.env.DOCS_USER ?? fileVars.DOCS_USER ?? "";
    const password = process.env.DOCS_PASSWORD ?? fileVars.DOCS_PASSWORD ?? "";

    if (!user && !password) return null;
    if (!user || !password) {
        throw new Error("Se definió solo una de DOCS_USER / DOCS_PASSWORD: define ambas para activar el inicio de sesión.");
    }
    return { user, password };
}
