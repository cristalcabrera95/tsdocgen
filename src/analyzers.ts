import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "fs-extra";
import { resolveFromRoot, type TsDocGenConfig } from "./config.js";
import type { EndpointDoc, ModelDoc, ModuleDoc, SymbolDoc } from "./types.js";

/**
 * Un analizador convierte los archivos de un lenguaje en el formato común de
 * documentación (`DocsData`). El de TypeScript/JavaScript viene incluido; para
 * otros lenguajes se registra un plugin con `"plugins": ["./mi-analizador.js"]`
 * en tsdocgen.config.json, cuyo export por defecto es un `LanguageAnalyzer`.
 */
export interface LanguageAnalyzer {
    /** Nombre corto, p. ej. "typescript" o "python". */
    name: string;
    /** Extensiones que procesa, con punto: [".py"]. */
    extensions: string[];
    analyze(ctx: AnalyzerContext): Promise<AnalyzerResult> | AnalyzerResult;
}

export interface AnalyzerContext {
    config: TsDocGenConfig;
    /** Rutas absolutas de los archivos asignados a este analizador. */
    files: string[];
    /** Agrega aquí los avisos que se mostrarán en consola. */
    warnings: string[];
    /** Versión de tsdocgen. */
    version: string;
}

export interface AnalyzerResult {
    endpoints?: EndpointDoc[];
    models?: ModelDoc[];
    symbols?: SymbolDoc[];
    modules?: ModuleDoc[];
}

/** Ayuda de tipos para escribir plugins. */
export function defineAnalyzer(analyzer: LanguageAnalyzer): LanguageAnalyzer {
    return analyzer;
}

function isAnalyzer(value: unknown): value is LanguageAnalyzer {
    const v = value as LanguageAnalyzer | undefined;
    return !!v && typeof v.name === "string" && Array.isArray(v.extensions) && typeof v.analyze === "function";
}

/** Carga los plugins declarados en la configuración (rutas relativas o paquetes de npm). */
export async function loadPlugins(config: TsDocGenConfig, warnings: string[]): Promise<LanguageAnalyzer[]> {
    const out: LanguageAnalyzer[] = [];
    const require = createRequire(path.join(config.root, "package.json"));
    for (const spec of config.plugins ?? []) {
        try {
            const local = resolveFromRoot(config, spec);
            const file = (await fs.pathExists(local)) ? local : require.resolve(spec);
            const mod = await import(pathToFileURL(file).href);
            const candidates = [mod.default, mod.analyzer, ...(Array.isArray(mod.default) ? mod.default : [])].flat();
            const found = candidates.filter(isAnalyzer);
            if (!found.length) warnings.push(`El plugin ${spec} no exporta un analizador válido (name, extensions, analyze)`);
            out.push(...found);
        } catch (err) {
            warnings.push(`No se pudo cargar el plugin ${spec}: ${(err as Error).message}`);
        }
    }
    return out;
}

/** Asigna cada archivo al primer analizador que acepte su extensión. */
export function assignFiles(files: string[], analyzers: LanguageAnalyzer[]): Map<LanguageAnalyzer, string[]> {
    const out = new Map<LanguageAnalyzer, string[]>();
    for (const file of files) {
        const lower = file.toLowerCase();
        const analyzer = analyzers.find((a) => a.extensions.some((ext) => lower.endsWith(ext.toLowerCase())));
        if (!analyzer) continue;
        if (!out.has(analyzer)) out.set(analyzer, []);
        out.get(analyzer)!.push(file);
    }
    return out;
}
