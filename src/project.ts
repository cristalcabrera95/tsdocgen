import path from "node:path";
import fg from "fast-glob";
import fs from "fs-extra";
import { assignFiles, type LanguageAnalyzer, loadPlugins } from "./analyzers.js";
import { resolveFromRoot, type TsDocGenConfig } from "./config.js";
import { renderMarkdown } from "./markdown.js";
import { applySecurity, buildAuthFlow } from "./security.js";
import { typescriptAnalyzer } from "./parser/index.js";
import type { DocsData, NavGroup } from "./types.js";

export interface ParseResult {
    data: DocsData;
    files: string[];
    warnings: string[];
}

/** Analiza el proyecto con todos los analizadores disponibles y combina el resultado. */
export async function parseProject(config: TsDocGenConfig, version: string): Promise<ParseResult> {
    const warnings: string[] = [];
    const outGlob = path.relative(config.root, resolveFromRoot(config, config.out)).replace(/\\/g, "/");
    const files = await fg(config.include, {
        cwd: config.root,
        ignore: [...config.exclude, ...(outGlob && !outGlob.startsWith("..") ? [`${outGlob}/**`] : [])],
        absolute: true,
        onlyFiles: true,
    });
    if (!files.length) warnings.push(`Ningún archivo coincide con ${config.include.join(", ")}`);
    files.sort();

    // Los plugins van primero para que puedan reemplazar al analizador incluido.
    const analyzers: LanguageAnalyzer[] = [...(await loadPlugins(config, warnings)), typescriptAnalyzer];
    const data: DocsData = {
        meta: {
            title: config.title,
            lang: config.lang,
            generatedAt: new Date().toISOString(),
            generator: `tsdocgen ${version}`,
            ...(config.description && { description: config.description }),
            ...(config.version && { version: config.version }),
            ...(config.baseUrl && { baseUrl: config.baseUrl.replace(/\/$/, "") }),
            ...(config.logo && { logo: config.logo }),
            ...(config.accent && { accent: config.accent }),
        },
        nav: [],
        endpoints: [],
        models: [],
        symbols: [],
        modules: [],
    };

    for (const [analyzer, assigned] of assignFiles(files, analyzers)) {
        const result = await analyzer.analyze({ config, files: assigned, warnings, version });
        data.endpoints.push(...(result.endpoints ?? []));
        data.models.push(...(result.models ?? []));
        data.symbols.push(...(result.symbols ?? []));
        if (config.modules) data.modules.push(...(result.modules ?? []));
    }
    dedupeIds(data, warnings);
    applySecurity(data, config);
    buildAuthFlow(data);
    data.models.sort((a, b) => a.name.localeCompare(b.name));
    data.modules.sort((a, b) => a.path.localeCompare(b.path));

    if (config.intro) {
        const introPath = resolveFromRoot(config, config.intro);
        if (await fs.pathExists(introPath)) {
            const intro = renderMarkdown(await fs.readFile(introPath, "utf8"));
            if (intro) data.intro = intro;
        } else {
            warnings.push(`No se encontró el archivo de introducción ${config.intro}`);
        }
    }

    data.nav = buildNav(data, config);
    return { data, files, warnings };
}

function dedupeIds(data: DocsData, warnings: string[]): void {
    const seen = new Set<string>();
    for (const item of [...data.endpoints, ...data.models, ...data.symbols, ...data.modules]) {
        if (seen.has(item.id)) warnings.push(`Id duplicado "${item.id}"; revisa los plugins`);
        seen.add(item.id);
    }
}

function buildNav(data: DocsData, config: TsDocGenConfig): NavGroup[] {
    const groups = new Map<string, NavGroup>();
    const endpoints = [...data.endpoints];
    const order = config.groups ?? [];
    const groupIndex = (g: string) => (order.includes(g) ? order.indexOf(g) : order.length);

    // Orden estable: primero por config.groups, luego por aparición; dentro, por @order.
    const firstSeen = new Map<string, number>();
    endpoints.forEach((e, i) => firstSeen.has(e.group) || firstSeen.set(e.group, i));
    endpoints.sort(
        (a, b) =>
            groupIndex(a.group) - groupIndex(b.group) ||
            firstSeen.get(a.group)! - firstSeen.get(b.group)! ||
            a.order - b.order,
    );
    data.endpoints = endpoints;

    for (const e of endpoints) {
        if (!groups.has(e.group)) groups.set(e.group, { name: e.group, kind: "endpoints", items: [] });
        groups.get(e.group)!.items.push({
            id: e.id,
            kind: "endpoint",
            title: e.title,
            method: e.method,
            ...(e.deprecated && { deprecated: true }),
        });
    }
    for (const s of data.symbols) {
        const key = `ref:${s.group}`;
        if (!groups.has(key)) groups.set(key, { name: s.group, kind: "reference", items: [] });
        groups.get(key)!.items.push({ id: s.id, kind: s.kind, title: s.name, ...(s.deprecated && { deprecated: true }) });
    }
    const nav = [...groups.values()];
    if (data.models.length) {
        nav.push({
            name: config.lang === "es" ? "Modelos" : "Models",
            kind: "models",
            items: data.models.map((m) => ({ id: m.id, kind: "model" as const, title: m.name, ...(m.deprecated && { deprecated: true }) })),
        });
    }
    return nav;
}
