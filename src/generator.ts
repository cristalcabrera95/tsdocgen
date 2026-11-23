import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";
import { resolveFromRoot, type TsDocGenConfig } from "./config.js";
import { toOpenApi } from "./openapi.js";
import type { DocsData } from "./types.js";

/** El tema vive en `<paquete>/theme`, junto a `src/` y `dist/`. */
export const THEME_DIR = fileURLToPath(new URL("../theme/", import.meta.url));

function escapeHtml(s: string): string {
    return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Serializa los datos para incrustarlos de forma segura dentro de un <script>. */
function serializeForScript(data: unknown): string {
    return JSON.stringify(data)
        .replace(/</g, "\\u003c")
        .replace(/[\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16));
}

export async function writeSite(data: DocsData, config: TsDocGenConfig): Promise<string> {
    const outDir = resolveFromRoot(config, config.out);
    const assetsDir = path.join(outDir, "assets");
    await fs.ensureDir(assetsDir);

    await fs.copy(path.join(THEME_DIR, "app.css"), path.join(assetsDir, "app.css"));
    await fs.copy(path.join(THEME_DIR, "app.js"), path.join(assetsDir, "app.js"));

    // Los datos van en un .js (no .json) para que el sitio funcione abriendo index.html con file://
    await fs.writeFile(path.join(assetsDir, "docs-data.js"), `window.__TSDOCGEN__ = ${serializeForScript(data)};\n`);
    await fs.writeJson(path.join(outDir, "openapi.json"), toOpenApi(data), { spaces: 2 });

    if (config.logo && !/^(https?:)?\/\//.test(config.logo)) {
        const logoPath = resolveFromRoot(config, config.logo);
        if (await fs.pathExists(logoPath)) {
            const target = path.join(assetsDir, path.basename(logoPath));
            await fs.copy(logoPath, target);
            data.meta.logo = `assets/${path.basename(logoPath)}`;
        }
    }

    const template = await fs.readFile(path.join(THEME_DIR, "index.html"), "utf8");
    const accent = config.accent && /^#[0-9a-f]{3,8}$/i.test(config.accent) ? `<style>:root{--accent:${config.accent}}</style>` : "";
    const html = template
        .replaceAll("{{title}}", escapeHtml(config.title))
        .replaceAll("{{description}}", escapeHtml(config.description ?? `${config.title} — documentación`))
        .replace("{{accent}}", accent)
        .replaceAll("{{lang}}", config.lang)
        .replaceAll("{{cacheBust}}", Date.now().toString(36));
    await fs.writeFile(path.join(outDir, "index.html"), html);
    return outDir;
}
