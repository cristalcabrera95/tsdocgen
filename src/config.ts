import path from "node:path";
import fs from "fs-extra";

export interface TsDocGenConfig {
    /** Título que aparece en la barra lateral y en la pestaña del navegador. */
    title: string;
    /** Descripción corta mostrada en la página de introducción. */
    description?: string;
    /** Versión de la API o del proyecto. */
    version?: string;
    /** URL base usada para los ejemplos de código y el cliente de pruebas. */
    baseUrl?: string;
    /** Globs de archivos a analizar (relativos a `root`). */
    include: string[];
    /** Globs a excluir. */
    exclude: string[];
    /** Carpeta de salida. */
    out: string;
    /** Ruta a un tsconfig.json opcional para resolver tipos. */
    tsconfig?: string;
    /** Archivo markdown usado como página de introducción. */
    intro?: string;
    /** Idioma de la interfaz. */
    lang: "es" | "en";
    /** Orden explícito de los grupos de endpoints. */
    groups?: string[];
    /** Documentar funciones y clases exportadas (sección "Referencia"). */
    reference: boolean;
    /** Documentar todas las interfaces/tipos exportados, no solo los usados por endpoints. */
    allModels: boolean;
    /** URL o ruta (relativa a la salida) de un logo. */
    logo?: string;
    /** Color de acento (hex). */
    accent?: string;
    /**
     * Deducir la documentación del código cuando no hay comentarios: descripciones a partir
     * de nombres y tipos, ejemplos, excepciones lanzadas, etc.
     */
    infer: boolean;
    /** Detectar endpoints de Express, Fastify, NestJS y clientes HTTP (axios, fetch, HttpClient). */
    frameworks: boolean;
    /** Generar la página de módulos (archivos, importaciones y dependencias). */
    modules: boolean;
    /**
     * Autenticación de la API. Si no se indica, se intenta deducir de los headers usados
     * (Authorization, X-API-Key…). Ejemplos:
     *   { "type": "bearer" }
     *   { "type": "apiKey", "in": "header", "name": "X-API-Key" }
     *   [{ "type": "basic" }, { "type": "apiKey", "in": "query", "name": "api_key" }]
     */
    auth?: AuthConfig | AuthConfig[] | false;
    /** Analizadores adicionales para otros lenguajes (rutas o paquetes de npm). */
    plugins?: string[];
    /** Directorio raíz contra el que se resuelven las rutas. */
    root: string;
}

export interface AuthConfig {
    type: "apiKey" | "bearer" | "basic";
    id?: string;
    in?: "header" | "query" | "cookie";
    name?: string;
    bearerFormat?: string;
    description?: string;
}

export const CONFIG_FILE = "tsdocgen.config.json";

export const SOURCE_GLOB = "**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}";

const DEFAULTS: Omit<TsDocGenConfig, "root"> = {
    title: "API Docs",
    include: [`src/${SOURCE_GLOB}`],
    exclude: [
        "**/*.d.ts",
        "**/*.{spec,test}.{ts,tsx,js,jsx,mjs,cjs}",
        "**/__tests__/**",
        "**/*.min.js",
        "**/node_modules/**",
        "**/{dist,build,coverage,out,.next}/**",
    ],
    out: "docs",
    lang: "en",
    reference: true,
    allModels: true,
    infer: true,
    frameworks: true,
    modules: true,
};

export type ConfigOverrides = Partial<Omit<TsDocGenConfig, "root">>;

export async function loadConfig(configPath: string | undefined, overrides: ConfigOverrides): Promise<TsDocGenConfig> {
    const resolved = path.resolve(configPath ?? CONFIG_FILE);
    let fileConfig: Partial<TsDocGenConfig> = {};
    let root = process.cwd();

    if (await fs.pathExists(resolved)) {
        fileConfig = await fs.readJson(resolved);
        root = path.dirname(resolved);
    } else if (configPath) {
        throw new Error(`No se encontró el archivo de configuración: ${resolved}`);
    }

    const clean = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined));
    const config: TsDocGenConfig = { ...DEFAULTS, ...fileConfig, ...clean, root };

    // Proyectos sin carpeta src/: se analiza todo el directorio.
    if (!fileConfig.include && !clean.include && !(await fs.pathExists(path.join(root, "src")))) {
        config.include = [SOURCE_GLOB];
    }
    if (!config.tsconfig) {
        const candidate = path.join(root, "tsconfig.json");
        if (await fs.pathExists(candidate)) config.tsconfig = "tsconfig.json";
    }
    if (!config.intro) {
        const readme = path.join(root, "README.md");
        if (await fs.pathExists(readme)) config.intro = "README.md";
    }
    return config;
}

export function resolveFromRoot(config: TsDocGenConfig, p: string): string {
    return path.isAbsolute(p) ? p : path.join(config.root, p);
}

export async function writeDefaultConfig(dir: string): Promise<string> {
    const target = path.join(dir, CONFIG_FILE);
    if (await fs.pathExists(target)) throw new Error(`${CONFIG_FILE} ya existe en ${dir}`);
    const { title: _title, lang: _lang, reference, allModels, infer, frameworks, modules, ...rest } = DEFAULTS;
    await fs.writeJson(
        target,
        {
            title: path.basename(dir),
            description: "Documentación generada con tsdocgen",
            version: "1.0.0",
            baseUrl: "https://api.example.com",
            ...rest,
            lang: "es",
            reference,
            allModels,
            infer,
            frameworks,
            modules,
        },
        { spaces: 2 },
    );
    return target;
}
