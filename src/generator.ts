import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";
import type { DocsCipher } from "./cipher.js";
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

/**
 * Escribe el sitio. Con `cipher` (DOCS_USER/DOCS_PASSWORD definidas), los datos y el OpenAPI
 * se guardan cifrados dentro de docs-data.js y el sitio pide iniciar sesión (theme/gate.js).
 */
export async function writeSite(data: DocsData, config: TsDocGenConfig, cipher?: DocsCipher): Promise<string> {
    const outDir = resolveFromRoot(config, config.out);
    const assetsDir = path.join(outDir, "assets");
    await fs.ensureDir(assetsDir);

    await fs.copy(path.join(THEME_DIR, "app.css"), path.join(assetsDir, "app.css"));
    await fs.copy(path.join(THEME_DIR, "app.js"), path.join(assetsDir, "app.js"));

    // Los datos van en un .js (no .json) para que el sitio funcione abriendo index.html con file://
    const dataFile = path.join(assetsDir, "docs-data.js");
    const openapiFile = path.join(outDir, "openapi.json");
    const gateFile = path.join(assetsDir, "gate.js");
    if (cipher) {
        const encrypted = cipher.encrypt(JSON.stringify({ data, openapi: toOpenApi(data) }));
        await fs.writeFile(dataFile, `window.__TSDOCGEN_ENC__ = ${JSON.stringify(encrypted)};\n`);
        await fs.copy(path.join(THEME_DIR, "gate.js"), gateFile);
        // No dejar en claro un openapi.json de una generación anterior sin protección.
        await fs.remove(openapiFile);
    } else {
        await fs.writeFile(dataFile, `window.__TSDOCGEN__ = ${serializeForScript(data)};\n`);
        await fs.writeJson(openapiFile, toOpenApi(data), { spaces: 2 });
        await fs.remove(gateFile);
    }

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
    const cacheBust = Date.now().toString(36);
    const appSrc = `assets/app.js?v=${cacheBust}`;
    const scripts = cipher
        ? `<script src="assets/gate.js?v=${cacheBust}" data-app="${appSrc}"></script>`
        : `<script src="${appSrc}"></script>`;
    const html = template
        .replaceAll("{{title}}", escapeHtml(config.title))
        .replaceAll("{{description}}", escapeHtml(config.description ?? `${config.title} — documentación`))
        .replace("{{accent}}", accent)
        .replaceAll("{{lang}}", config.lang)
        .replace("{{scripts}}", scripts)
        .replaceAll("{{cacheBust}}", cacheBust);
    await fs.writeFile(path.join(outDir, "index.html"), html);
    return outDir;
}
