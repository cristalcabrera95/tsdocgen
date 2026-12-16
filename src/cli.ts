#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { Command } from "commander";
import ora from "ora";
import { createAuth } from "./auth.js";
import { createDocsCipher, type DocsCipher } from "./cipher.js";
import { type ConfigOverrides, loadConfig, resolveFromRoot, type TsDocGenConfig, writeDefaultConfig } from "./config.js";
import { type DocsCredentials, loadDocsCredentials } from "./env.js";
import { THEME_DIR, writeSite } from "./generator.js";
import { parseProject } from "./project.js";
import { startServer } from "./server.js";

const VERSION = "0.3.0";

interface BuildOptions {
    config?: string;
    out?: string;
    include?: string[];
    title?: string;
    baseUrl?: string;
    lang?: string;
    tsconfig?: string;
}

function overridesFrom(opts: BuildOptions): ConfigOverrides {
    const o: ConfigOverrides = {};
    if (opts.out) o.out = opts.out;
    if (opts.include?.length) o.include = opts.include;
    if (opts.title) o.title = opts.title;
    if (opts.baseUrl) o.baseUrl = opts.baseUrl;
    if (opts.lang === "es" || opts.lang === "en") o.lang = opts.lang;
    if (opts.tsconfig) o.tsconfig = opts.tsconfig;
    return o;
}

/** Contraseñas más cortas son demasiado fáciles de adivinar sin conexión contra el sitio cifrado. */
const MIN_PASSWORD_LENGTH = 12;

/**
 * Lee DOCS_USER/DOCS_PASSWORD del proyecto y, si están, prepara el cifrado del sitio.
 * Se hace una vez por ejecución: la derivación de la clave es costosa a propósito.
 */
async function loadProtection(config: TsDocGenConfig): Promise<{ credentials: DocsCredentials; cipher: DocsCipher } | null> {
    const credentials = await loadDocsCredentials(config.root);
    if (!credentials) return null;
    if (credentials.password.length < MIN_PASSWORD_LENGTH) {
        console.log(
            chalk.yellow("  ⚠ ") +
                `DOCS_PASSWORD tiene menos de ${MIN_PASSWORD_LENGTH} caracteres: el sitio generado se puede atacar sin conexión, usa una contraseña más larga.`,
        );
    }
    return { credentials, cipher: await createDocsCipher(credentials) };
}

async function build(config: TsDocGenConfig, quiet = false, cipher?: DocsCipher): Promise<{ outDir: string; files: string[] }> {
    const spinner = quiet ? null : ora("Analizando proyecto…").start();
    const started = Date.now();
    try {
        const { data, files, warnings } = await parseProject(config, VERSION);
        if (spinner) spinner.text = "Generando sitio…";
        const outDir = await writeSite(data, config, cipher);
        const ms = Date.now() - started;
        const summary = `${data.endpoints.length} endpoints · ${data.models.length} modelos · ${data.symbols.length} símbolos`;
        if (spinner) spinner.succeed(`${chalk.green("Documentación generada")} en ${chalk.cyan(path.relative(process.cwd(), outDir) || ".")} ${chalk.dim(`(${summary}, ${ms} ms)`)}`);
        else console.log(chalk.dim(`[${new Date().toLocaleTimeString()}]`), chalk.green("✔ Regenerado"), chalk.dim(`${summary}, ${ms} ms`));
        for (const w of warnings) console.log(chalk.yellow("  ⚠ ") + w);
        return { outDir, files };
    } catch (err) {
        spinner?.fail("Error al generar la documentación");
        throw err;
    }
}

const program = new Command();

program.name("tsdocgen").description("Generador automático de documentación para proyectos TypeScript y JavaScript").version(VERSION);

const withBuildOptions = (cmd: Command) =>
    cmd
        .option("-c, --config <path>", "archivo de configuración (por defecto tsdocgen.config.json)")
        .option("-o, --out <dir>", "carpeta de salida")
        .option("-i, --include <globs...>", "archivos a analizar")
        .option("-t, --title <title>", "título de la documentación")
        .option("-b, --base-url <url>", "URL base de la API")
        .option("-l, --lang <lang>", "idioma de la interfaz (es | en)")
        .option("--tsconfig <path>", "ruta a tsconfig.json");

withBuildOptions(program.command("build").alias("generate").description("Genera el sitio de documentación"))
    .action(async (opts: BuildOptions) => {
        const config = await loadConfig(opts.config, overridesFrom(opts));
        const protection = await loadProtection(config);
        await build(config, false, protection?.cipher);
        console.log(
            protection
                ? chalk.dim("  Protegida con DOCS_USER / DOCS_PASSWORD: los datos van cifrados y el sitio pide iniciar sesión")
                : chalk.dim("  Sin protección: define DOCS_USER y DOCS_PASSWORD en el .env del proyecto para pedir inicio de sesión"),
        );
    });

withBuildOptions(program.command("serve").alias("dev").description("Genera, sirve y regenera la documentación al guardar cambios"))
    .option("-p, --port <port>", "puerto", "4000")
    .option("--no-watch", "no vigilar cambios")
    .action(async (opts: BuildOptions & { port: string; watch: boolean }) => {
        const config = await loadConfig(opts.config, overridesFrom(opts));
        const protection = await loadProtection(config);
        const cipher = protection?.cipher;
        const { outDir } = await build(config, false, cipher);
        const auth = protection ? createAuth(protection.credentials, config.title, config.lang, protection.cipher.keyBase64) : undefined;
        const server = await startServer(outDir, Number(opts.port), auth);
        console.log(`\n  ${chalk.bold("tsdocgen")} sirviendo en ${chalk.cyan.underline(server.url)}`);
        console.log(
            auth
                ? chalk.dim("  Inicio de sesión activado (DOCS_USER / DOCS_PASSWORD)\n")
                : chalk.dim("  Sin inicio de sesión: define DOCS_USER y DOCS_PASSWORD en el .env del proyecto para activarlo\n"),
        );

        if (!opts.watch) return;
        const watchDirs = new Set<string>();
        for (const pattern of config.include) {
            const base = pattern.split(/[*{]/)[0]!.replace(/[\\/][^\\/]*$/, "") || ".";
            watchDirs.add(resolveFromRoot(config, base));
        }
        if (config.intro) watchDirs.add(path.dirname(resolveFromRoot(config, config.intro)));
        watchDirs.add(THEME_DIR);

        let timer: NodeJS.Timeout | undefined;
        let building = false;
        const rebuild = () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                if (building) return rebuild();
                building = true;
                try {
                    await build(config, true, cipher);
                    server.reload();
                } catch (err) {
                    console.error(chalk.red("✖"), (err as Error).message);
                } finally {
                    building = false;
                }
            }, 150);
        };
        const outResolved = path.resolve(outDir);
        for (const dir of watchDirs) {
            if (!fs.existsSync(dir)) continue;
            fs.watch(dir, { recursive: true }, (_event, filename) => {
                if (!filename) return;
                const full = path.resolve(dir, filename.toString());
                if (full.startsWith(outResolved) || full.includes("node_modules")) return;
                if (/\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|md|css|html|json)$/.test(full)) rebuild();
            });
        }
        console.log(chalk.dim("  Vigilando cambios… (Ctrl+C para salir)\n"));
    });

program
    .command("init")
    .description("Crea un tsdocgen.config.json en el directorio actual")
    .action(async () => {
        const file = await writeDefaultConfig(process.cwd());
        console.log(chalk.green("✔"), `Creado ${path.relative(process.cwd(), file)}`);
    });

program.parseAsync().catch((err: Error) => {
    console.error(chalk.red("✖"), err.message);
    if (process.env.DEBUG) console.error(err.stack);
    process.exit(1);
});
