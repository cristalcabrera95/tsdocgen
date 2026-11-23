import { type CallExpression, Node, type SourceFile, SyntaxKind } from "ts-morph";
import type { EndpointDoc, EndpointFlow, FlowExit, FlowStep, FlowStepKind } from "../types.js";
import type { ParseContext } from "./index.js";
import { functionLike } from "./index.js";
import { splitWords } from "./infer.js";

/**
 * Recorrido de una petición deducido del código: cliente → middlewares → handler → funciones del
 * proyecto → base de datos / APIs externas → respuesta. Es análisis estático, así que muestra los
 * caminos posibles (todas las ramas), no una ejecución concreta.
 */

const MAX_DEPTH = 5;
const MAX_CHILDREN = 14;
const HTTP_VERBS = ["get", "post", "put", "patch", "delete", "head", "options", "request"];
const HTTP_RECEIVER = /(^|\.)(axios|https?|\w*[Hh]ttp\w*|\w*[Aa]pi|\w*[Cc]lient|\w*[Ii]nstance|ky|got|request|fetcher)$/;
const HTTP_TYPE = /\b(Axios(Instance|Static)?|HttpClient|KyInstance|Got)\b/;
const SQL_START = /^\s*(select|insert|update|delete|merge|with|exec|execute|call|truncate|create|alter|drop)\b/i;
const SQL_KEYWORDS = new Set(["select", "where", "set", "values", "lateral", "unnest", "dual", "openjson", "string_split"]);

const DB_PACKAGES: [RegExp, string][] = [
    [/^(mssql|tedious)$/, "SQL Server"],
    [/^mysql2?$/, "MySQL"],
    [/^(pg|postgres|pg-promise)$/, "PostgreSQL"],
    [/^(better-sqlite3|sqlite3?)$/, "SQLite"],
    [/^oracledb$/, "Oracle"],
    [/^@prisma\/client$/, "Prisma"],
    [/^(mongoose|mongodb)$/, "MongoDB"],
    [/^knex$/, "SQL (Knex)"],
    [/^sequelize$/, "SQL (Sequelize)"],
    [/^typeorm$/, "SQL (TypeORM)"],
];

const NEST_EXCEPTIONS: Record<string, string> = {
    BadRequestException: "400",
    UnauthorizedException: "401",
    ForbiddenException: "403",
    NotFoundException: "404",
    ConflictException: "409",
    GoneException: "410",
    PayloadTooLargeException: "413",
    UnprocessableEntityException: "422",
    InternalServerErrorException: "500",
    NotImplementedException: "501",
    BadGatewayException: "502",
    ServiceUnavailableException: "503",
};

type Fn = NonNullable<ReturnType<typeof functionLike>>;

export function buildEndpointFlow(ctx: ParseContext, ep: EndpointDoc, middlewares: Node[], handler: Node | undefined): EndpointFlow | undefined {
    const builder = new FlowBuilder(ctx);
    const steps: FlowStep[] = [{ kind: "client", label: `${ep.method} ${ep.path}`, ...clientDetail(ep) }];

    for (const mw of middlewares) {
        const fn = functionLike(mw) ?? (Node.isMethodDeclaration(mw) ? mw : undefined);
        if (fn) steps.push(builder.functionStep(fn, "middleware", 2));
    }
    const handlerFn = handler && functionLike(handler);
    if (handlerFn) steps.push(builder.functionStep(handlerFn, "handler", MAX_DEPTH));
    if (steps.length < 2) return undefined;

    const success = ep.responses.filter((r) => /^2/.test(r.status));
    const main = success[0];
    steps.push({
        kind: "response",
        label: success.length ? success.map((r) => r.status).join(" · ") : "200",
        ...(main?.schema && { detail: schemaLabel(main.schema) }),
    });

    const token = findToken(steps);
    if (token) ep.issuesToken = token;
    return { steps, externals: collectExternals(steps) };
}

function clientDetail(ep: EndpointDoc): { detail?: string } {
    const parts: string[] = [];
    for (const loc of ["path", "query", "header", "cookie"] as const) {
        const names = ep.params.filter((p) => p.in === loc).map((p) => p.name);
        if (names.length) parts.push(`${loc}: ${names.join(", ")}`);
    }
    if (ep.body) parts.push(`body: ${ep.body.contentType}`);
    if (ep.security?.length) parts.push("auth");
    return parts.length ? { detail: parts.join(" · ") } : {};
}

function schemaLabel(schema: import("../types.js").Schema): string {
    switch (schema.kind) {
        case "ref":
            return schema.name;
        case "array":
            return `${schemaLabel(schema.items)}[]`;
        case "primitive":
            return schema.label ?? schema.type;
        case "object":
            return schema.properties.length ? `{ ${schema.properties.slice(0, 4).map((p) => p.name).join(", ")}${schema.properties.length > 4 ? ", …" : ""} }` : "object";
        default:
            return "";
    }
}

class FlowBuilder {
    /** Funciones ya expandidas en este flujo: si reaparecen se muestran sin repetir su contenido. */
    private readonly expanded = new Set<Node>();
    private projectPackages?: Set<string>;

    constructor(private readonly ctx: ParseContext) {}

    functionStep(fn: Fn, kind: FlowStepKind, depthLeft: number, stack: Node[] = []): FlowStep {
        const step: FlowStep = { kind, label: this.labelOf(fn), detail: this.location(fn) };
        const ref = this.ctx.refFor(fn);
        if (ref) step.ref = ref;
        const exits = this.exitsOf(fn);
        if (exits.length) step.exits = exits;
        if (depthLeft > 0 && !this.expanded.has(fn)) {
            this.expanded.add(fn);
            const children = this.childrenOf(fn, depthLeft - 1, [...stack, fn]);
            if (children.length) step.children = children;
        }
        return step;
    }

    private labelOf(fn: Fn): string {
        const ref = this.ctx.refFor(fn);
        if (ref) return ref.label;
        if (Node.isMethodDeclaration(fn)) {
            const cls = fn.getParent();
            return `${Node.isClassDeclaration(cls) && cls.getName() ? `${cls.getName()}.` : ""}${fn.getName()}()`;
        }
        if (Node.isFunctionDeclaration(fn) && fn.getName()) return `${fn.getName()}()`;
        const parent = fn.getParent();
        if (parent && (Node.isVariableDeclaration(parent) || Node.isPropertyAssignment(parent) || Node.isPropertyDeclaration(parent))) return `${parent.getName()}()`;
        return this.ctx.lang === "es" ? "función en línea" : "inline handler";
    }

    private location(node: Node): string {
        const l = this.ctx.location(node);
        return `${l.file}:${l.line}`;
    }

    /** Llamadas en orden de aparición: funciones del proyecto y dependencias externas. */
    private childrenOf(fn: Fn, depthLeft: number, stack: Node[]): FlowStep[] {
        const out: FlowStep[] = [];
        const seen = new Set<string>();
        fn.forEachDescendant((node, traversal) => {
            if (out.length >= MAX_CHILDREN) {
                traversal.stop();
                return;
            }
            // Las funciones declaradas dentro tienen su propio recorrido.
            if (node !== fn && (Node.isFunctionDeclaration(node) || Node.isClassDeclaration(node))) {
                traversal.skip();
                return;
            }
            if (!Node.isCallExpression(node) && !Node.isTaggedTemplateExpression(node)) return;
            const external = this.externalStep(node);
            if (external) {
                const key = `${external.kind}|${external.label}|${external.detail ?? ""}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    out.push(external);
                }
                return;
            }
            if (!Node.isCallExpression(node)) return;
            const contract = this.interfaceMethod(node);
            if (contract) {
                const key = `if|${contract.label}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    out.push(contract);
                }
                return;
            }
            const target = this.calleeFunction(node);
            if (!target || stack.includes(target) || target === fn) return;
            const key = `fn|${target.getStart()}|${target.getSourceFile().getFilePath()}`;
            if (seen.has(key)) return;
            seen.add(key);
            out.push(this.functionStep(target, "function", depthLeft, stack));
        });
        return out;
    }

    /** Llamada a un método de una interfaz del proyecto (this.repo.findById): la implementación se decide en ejecución. */
    private interfaceMethod(call: CallExpression): FlowStep | undefined {
        const expr = call.getExpression();
        if (!Node.isPropertyAccessExpression(expr)) return undefined;
        try {
            const decl = expr.getNameNode().getSymbol()?.getDeclarations()[0];
            if (!decl || !Node.isMethodSignature(decl) || !this.ctx.isIncluded(decl.getSourceFile())) return undefined;
            const iface = decl.getParent();
            const label = `${Node.isInterfaceDeclaration(iface) ? `${iface.getName()}.` : ""}${decl.getName()}()`;
            const ref = this.ctx.refFor(decl);
            return { kind: "function", label, detail: this.location(decl), ...(ref && { ref }) };
        } catch {
            return undefined;
        }
    }

    private calleeFunction(call: CallExpression): Fn | undefined {
        const expr = call.getExpression();
        const nameNode = Node.isPropertyAccessExpression(expr) ? expr.getNameNode() : expr;
        try {
            let sym = nameNode.getSymbol();
            if (!sym) return undefined;
            if (sym.isAlias()) sym = sym.getAliasedSymbol() ?? sym;
            const decl = sym.getDeclarations()[0];
            if (!decl || !this.ctx.isIncluded(decl.getSourceFile())) return undefined;
            return functionLike(decl);
        } catch {
            return undefined;
        }
    }

    // ───────────────────────────── Salidas anticipadas ─────────────────────────────

    private exitsOf(fn: Fn): FlowExit[] {
        const exits: FlowExit[] = [];
        const add = (status: string, label?: string) => {
            if (/^2/.test(status)) return;
            if (!exits.some((e) => e.status === status && e.label === label)) exits.push(label ? { status, label } : { status });
        };
        fn.forEachDescendant((node, traversal) => {
            if (node !== fn && (Node.isFunctionDeclaration(node) || Node.isClassDeclaration(node))) {
                traversal.skip();
                return;
            }
            if (Node.isCallExpression(node)) {
                const expr = node.getExpression();
                if (!Node.isPropertyAccessExpression(expr) || !["status", "code", "sendStatus"].includes(expr.getName())) return;
                const arg = node.getArguments()[0];
                if (!arg || !Node.isNumericLiteral(arg)) return;
                add(arg.getText(), messageAfter(node));
            } else if (Node.isThrowStatement(node)) {
                const e = node.getExpression();
                if (!Node.isNewExpression(e)) return;
                const cls = e.getExpression().getText();
                const msgArg = e.getArguments()[0];
                const msg = msgArg && (Node.isStringLiteral(msgArg) || Node.isNoSubstitutionTemplateLiteral(msgArg)) ? msgArg.getLiteralText() : undefined;
                const status = NEST_EXCEPTIONS[cls] ?? (cls === "HttpException" ? numericArg(e.getArguments()[1]) : undefined);
                add(status ?? "throw", msg ? `${cls}: ${msg}` : cls);
            }
        });
        return exits.slice(0, 8);
    }

    // ───────────────────────────── Dependencias externas ─────────────────────────────

    private externalStep(node: Node): FlowStep | undefined {
        return this.tokenStep(node) ?? this.databaseStep(node) ?? this.httpStep(node) ?? this.otherStep(node);
    }

    private packagesOf(sf: SourceFile): string[] {
        return sf.getImportDeclarations().map((i) => i.getModuleSpecifierValue());
    }

    /** Motor de base de datos: primero los imports del archivo, luego los del proyecto. */
    private engineFor(sf: SourceFile): string {
        for (const pkg of this.packagesOf(sf)) for (const [re, name] of DB_PACKAGES) if (re.test(pkg)) return name;
        if (!this.projectPackages) {
            this.projectPackages = new Set();
            for (const file of sf.getProject().getSourceFiles()) if (this.ctx.isIncluded(file)) this.packagesOf(file).forEach((p) => this.projectPackages!.add(p));
        }
        for (const pkg of this.projectPackages) for (const [re, name] of DB_PACKAGES) if (re.test(pkg)) return name;
        return "Base de datos";
    }

    /** jwt.sign(payload, secret, { expiresIn }) / jwtService.sign() / new SignJWT(payload)…sign() */
    private tokenStep(node: Node): FlowStep | undefined {
        if (!Node.isCallExpression(node)) return undefined;
        const expr = node.getExpression();
        const callee = expr.getText();
        let via: string | undefined;
        if (Node.isPropertyAccessExpression(expr) && /^sign(Async)?$/.test(expr.getName())) {
            const recv = expr.getExpression().getText();
            if (/(^|\.)(jwt|jsonwebtoken|jwtService|JwtService|jose)$/i.test(recv)) via = /service/i.test(recv) ? "JwtService.sign" : "jwt.sign";
            else if (/SignJWT/.test(recv)) via = "jose SignJWT";
        } else if (Node.isIdentifier(expr) && /^sign$/.test(callee)) {
            const decl = expr.getSymbol()?.getDeclarations()[0];
            const imp = decl?.getFirstAncestor((a) => Node.isImportDeclaration(a));
            if (imp && Node.isImportDeclaration(imp) && /jsonwebtoken|jose/.test(imp.getModuleSpecifierValue())) via = "jwt.sign";
        }
        if (!via) return undefined;
        const args = node.getArguments();
        const payload = via === "jose SignJWT" ? signJwtPayload(expr) : args[0];
        const claims = payload && Node.isObjectLiteralExpression(payload) ? payload.getProperties().map((p) => (Node.isPropertyAssignment(p) || Node.isShorthandPropertyAssignment(p) ? p.getName() : "")).filter(Boolean) : [];
        const options = args.find((a, i) => i > 0 && Node.isObjectLiteralExpression(a));
        let expiresIn: string | undefined;
        if (options && Node.isObjectLiteralExpression(options)) {
            const p = options.getProperty("expiresIn");
            const v = p && Node.isPropertyAssignment(p) ? p.getInitializer() : undefined;
            if (v) expiresIn = Node.isStringLiteral(v) || Node.isNoSubstitutionTemplateLiteral(v) ? v.getLiteralText() : Node.isNumericLiteral(v) ? `${v.getText()}s` : undefined;
        }
        if (!expiresIn && via === "jose SignJWT") {
            const m = /setExpirationTime\(\s*["'`]([^"'`]+)/.exec(expr.getText());
            if (m) expiresIn = m[1];
        }
        const parts = [via, ...(expiresIn ? [`exp: ${expiresIn}`] : []), ...(claims.length ? [claims.join(", ")] : [])];
        return {
            kind: "token",
            label: "Token JWT",
            detail: parts.join(" · "),
            code: JSON.stringify({ via, ...(expiresIn && { expiresIn }), ...(claims.length && { claims }) }),
        };
    }

    private databaseStep(node: Node): FlowStep | undefined {
        // SQL escrito en el código: request.query(`SELECT …`), db.execute("…"), sql`…`
        const sqlNode = Node.isTaggedTemplateExpression(node)
            ? node.getTemplate()
            : Node.isCallExpression(node)
              ? node.getArguments().find((a) => Node.isStringLiteral(a) || Node.isNoSubstitutionTemplateLiteral(a) || Node.isTemplateExpression(a))
              : undefined;
        const sqlText = sqlNode && templateText(sqlNode);
        if (sqlText && SQL_START.test(sqlText)) {
            const sql = cleanSql(sqlText);
            const operation = sql.match(SQL_START)![1]!.toUpperCase();
            const tables = sqlTables(sql);
            const isProc = /^(EXEC|EXECUTE|CALL)$/.test(operation);
            return {
                kind: "database",
                label: this.engineFor(node.getSourceFile()),
                detail: isProc ? `${operation} ${tables[0] ?? ""}`.trim() : operation,
                ...(tables.length && { tables }),
                code: sql.length > 1500 ? `${sql.slice(0, 1500)}\n…` : sql,
            };
        }
        if (!Node.isCallExpression(node)) return undefined;
        const expr = node.getExpression();
        if (!Node.isPropertyAccessExpression(expr)) return undefined;
        const op = expr.getName();
        const receiver = expr.getExpression();
        // Prisma: prisma.user.findMany()
        if (Node.isPropertyAccessExpression(receiver) && /prisma|db/i.test(receiver.getExpression().getText()) && /^(find|create|update|delete|upsert|count|aggregate|groupBy)/.test(op)) {
            const model = receiver.getName();
            return { kind: "database", label: "Prisma", detail: `${op} · ${model}`, tables: [model] };
        }
        // MongoDB: db.collection("users").find()
        if (Node.isCallExpression(receiver)) {
            const inner = receiver.getExpression();
            const arg = receiver.getArguments()[0];
            if (Node.isPropertyAccessExpression(inner) && inner.getName() === "collection" && arg && Node.isStringLiteral(arg)) {
                return { kind: "database", label: "MongoDB", detail: `${op} · ${arg.getLiteralText()}`, tables: [arg.getLiteralText()] };
            }
        }
        // Mongoose: User.find() con User = model("User", schema)
        if (Node.isIdentifier(receiver) && /^(find|findOne|findById|create|insertMany|update|updateOne|updateMany|delete|deleteOne|deleteMany|aggregate|countDocuments)/.test(op)) {
            const decl = receiver.getSymbol()?.getAliasedSymbol()?.getDeclarations()[0] ?? receiver.getSymbol()?.getDeclarations()[0];
            const init = decl && Node.isVariableDeclaration(decl) ? decl.getInitializer() : undefined;
            if (init && Node.isCallExpression(init) && /(^|\.)model$/.test(init.getExpression().getText())) {
                const name = init.getArguments()[0];
                const collection = name && Node.isStringLiteral(name) ? name.getLiteralText() : receiver.getText();
                return { kind: "database", label: "MongoDB", detail: `${op} · ${collection}`, tables: [collection] };
            }
        }
        return undefined;
    }

    private httpStep(node: Node): FlowStep | undefined {
        if (!Node.isCallExpression(node)) return undefined;
        const expr = node.getExpression();
        const args = node.getArguments();
        let method: string | undefined;
        let urlNode: Node | undefined;
        let receiver: Node | undefined;
        if (Node.isIdentifier(expr) && ["fetch", "$fetch", "ofetch"].includes(expr.getText())) {
            method = "GET";
            urlNode = args[0];
            const init = args[1];
            if (init && Node.isObjectLiteralExpression(init)) {
                const m = init.getProperty("method");
                const v = m && Node.isPropertyAssignment(m) ? m.getInitializer() : undefined;
                if (v && Node.isStringLiteral(v)) method = v.getLiteralText().toUpperCase();
            }
        } else if (Node.isPropertyAccessExpression(expr) && HTTP_VERBS.includes(expr.getName().toLowerCase())) {
            receiver = expr.getExpression();
            const recText = receiver.getText();
            let typeText = "";
            try {
                typeText = receiver.getType().getText();
            } catch {
                /* tipo no disponible */
            }
            if (!HTTP_RECEIVER.test(recText) && !HTTP_TYPE.test(typeText) && !this.isAxiosInstance(receiver)) return undefined;
            urlNode = args[0];
            if (!urlNode || !(Node.isStringLiteral(urlNode) || Node.isNoSubstitutionTemplateLiteral(urlNode) || Node.isTemplateExpression(urlNode) || Node.isBinaryExpression(urlNode) || Node.isIdentifier(urlNode))) return undefined;
            // Un servidor (app.get("/x", handler)) no es una llamada saliente.
            const last = args[args.length - 1];
            if (args.length >= 2 && last && (Node.isArrowFunction(last) || Node.isFunctionExpression(last))) return undefined;
            method = expr.getName().toUpperCase() === "REQUEST" ? "HTTP" : expr.getName().toUpperCase();
        } else {
            return undefined;
        }
        if (!urlNode) return undefined;
        const { service, path: urlPath } = describeUrl(urlNode, receiver);
        return { kind: "http", label: service ? `API ${service}` : "API externa", detail: `${method} ${urlPath || "/"}` };
    }

    private isAxiosInstance(receiver: Node): boolean {
        const decl = Node.isIdentifier(receiver) ? declOf(receiver) : undefined;
        const init = decl && Node.isVariableDeclaration(decl) ? decl.getInitializer() : undefined;
        return !!init && Node.isCallExpression(init) && /(^|\.)axios\.create$|^create$/.test(init.getExpression().getText());
    }

    private otherStep(node: Node): FlowStep | undefined {
        if (!Node.isCallExpression(node)) return undefined;
        const expr = node.getExpression();
        if (!Node.isPropertyAccessExpression(expr)) return undefined;
        const name = expr.getName();
        const recText = expr.getExpression().getText();
        if (name === "sendMail" || (/(mail|resend|sendgrid|sgMail|ses)/i.test(recText) && /^send/.test(name))) {
            return { kind: "mail", label: "Correo", detail: `${recText}.${name}()` };
        }
        if (/^(fs|fsp|fs\.promises|promises)$/.test(recText) && /^(readFile|writeFile|appendFile|unlink|readdir|mkdir|createReadStream|createWriteStream|rm|copyFile|rename)(Sync)?$/.test(name)) {
            const arg = node.getArguments()[0];
            const target = arg && (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg)) ? ` ${arg.getLiteralText()}` : "";
            return { kind: "file", label: "Sistema de archivos", detail: `${name}${target}` };
        }
        return undefined;
    }
}

// ───────────────────────────── Utilidades ─────────────────────────────

function declOf(node: Node): Node | undefined {
    let sym = node.getSymbol();
    if (!sym) return undefined;
    if (sym.isAlias()) sym = sym.getAliasedSymbol() ?? sym;
    return sym.getDeclarations()[0];
}

function numericArg(node: Node | undefined): string | undefined {
    if (!node) return undefined;
    if (Node.isNumericLiteral(node)) return node.getText();
    if (Node.isPropertyAccessExpression(node)) {
        const map: Record<string, string> = { BAD_REQUEST: "400", UNAUTHORIZED: "401", FORBIDDEN: "403", NOT_FOUND: "404", CONFLICT: "409", INTERNAL_SERVER_ERROR: "500" };
        return map[node.getName()];
    }
    return undefined;
}

/** `res.status(401).json({ message: "Access denied" })` → "Access denied" */
function messageAfter(statusCall: CallExpression): string | undefined {
    const pae = statusCall.getParent();
    const call = pae && Node.isPropertyAccessExpression(pae) ? pae.getParent() : undefined;
    if (!call || !Node.isCallExpression(call)) return undefined;
    const arg = call.getArguments()[0];
    if (!arg) return undefined;
    if (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg)) return arg.getLiteralText();
    if (!Node.isObjectLiteralExpression(arg)) return undefined;
    for (const key of ["message", "error", "msg", "detail", "reason"]) {
        const p = arg.getProperty(key);
        const v = p && Node.isPropertyAssignment(p) ? p.getInitializer() : undefined;
        if (v && (Node.isStringLiteral(v) || Node.isNoSubstitutionTemplateLiteral(v))) return v.getLiteralText();
    }
    return undefined;
}

/** Texto de un literal o template; las expresiones `${x}` se sustituyen por `@x`. */
function templateText(node: Node): string | undefined {
    if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText();
    if (Node.isTemplateExpression(node)) {
        let s = node.getHead().getLiteralText();
        for (const span of node.getTemplateSpans()) s += `@${span.getExpression().getText().replace(/\W+/g, "_")}` + span.getLiteral().getLiteralText();
        return s;
    }
    return undefined;
}

function cleanSql(sql: string): string {
    const lines = sql.replace(/\r/g, "").split("\n");
    while (lines.length && !lines[0]!.trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
    return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0).trimEnd()).join("\n");
}

/** Tablas en FROM / JOIN / INTO / UPDATE / MERGE / EXEC. */
function sqlTables(sql: string): string[] {
    const noComments = sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const out: string[] = [];
    const re = /\b(?:from|join|into|update|merge(?:\s+into)?|exec(?:ute)?|call|table)\s+((?:\[[^\]]+\]|"[^"]+"|`[^`]+`|[\w$#@]+)(?:\.(?:\[[^\]]+\]|"[^"]+"|`[^`]+`|[\w$#]+))*)/gi;
    for (const m of noComments.matchAll(re)) {
        const name = m[1]!.replace(/[[\]"`]/g, "");
        const last = name.split(".").pop()!.toLowerCase();
        if (name.startsWith("@") || SQL_KEYWORDS.has(last) || /^\d/.test(name)) continue;
        if (!out.some((t) => t.toLowerCase() === name.toLowerCase())) out.push(name);
    }
    return out.slice(0, 12);
}

/** Nombre legible del servicio externo y ruta de la URL. */
function describeUrl(urlNode: Node, receiver: Node | undefined): { service?: string; path: string } {
    let service: string | undefined;
    let urlPath = "";
    const pieces: (string | Node)[] = [];
    if (Node.isStringLiteral(urlNode) || Node.isNoSubstitutionTemplateLiteral(urlNode)) pieces.push(urlNode.getLiteralText());
    else if (Node.isTemplateExpression(urlNode)) {
        pieces.push(urlNode.getHead().getLiteralText());
        for (const span of urlNode.getTemplateSpans()) pieces.push(span.getExpression(), span.getLiteral().getLiteralText());
    } else if (Node.isBinaryExpression(urlNode)) {
        pieces.push(urlNode.getLeft(), urlNode.getRight());
    } else pieces.push(urlNode);

    pieces.forEach((p, i) => {
        if (typeof p === "string") urlPath += p;
        else if (i <= 1 && !urlPath) service = serviceName(p) ?? service;
        else urlPath += `{${lastIdentifier(p)}}`;
    });
    const abs = /^https?:\/\/([^/]+)(\/.*)?$/.exec(urlPath);
    if (abs) {
        service ??= abs[1];
        urlPath = abs[2] ?? "/";
    }
    if (!service && receiver) service = receiverService(receiver);
    urlPath = urlPath.split("?")[0]!;
    return { ...(service && { service }), path: urlPath };
}

function lastIdentifier(node: Node): string {
    const ids = node.getDescendantsOfKind(SyntaxKind.Identifier);
    return (ids[ids.length - 1] ?? node).getText();
}

/** `urlWialon` / `process.env.WIALON_URL` / `this.baseUrl` → "Wialon" */
function serviceName(node: Node): string | undefined {
    const text = node.getText();
    const env = /process\.env\.(\w+)/.exec(text);
    if (env) return humanizeEnv(env[1]!);
    if (Node.isIdentifier(node) || Node.isPropertyAccessExpression(node)) {
        const decl = declOf(Node.isPropertyAccessExpression(node) ? node.getNameNode() : node);
        const init = decl && (Node.isVariableDeclaration(decl) || Node.isPropertyDeclaration(decl)) ? decl.getInitializer() : undefined;
        if (init) {
            const initEnv = /process\.env\.(\w+)/.exec(init.getText());
            if (initEnv) return humanizeEnv(initEnv[1]!);
            const lit = /https?:\/\/([^/'"`]+)/.exec(init.getText());
            if (lit) return lit[1];
        }
        return humanizeIdent(Node.isPropertyAccessExpression(node) ? node.getName() : node.getText());
    }
    return undefined;
}

/** axios.create({ baseURL: process.env.WIALON_URL }) */
function receiverService(receiver: Node): string | undefined {
    const decl = Node.isIdentifier(receiver) ? declOf(receiver) : Node.isPropertyAccessExpression(receiver) ? declOf(receiver.getNameNode()) : undefined;
    const init = decl && (Node.isVariableDeclaration(decl) || Node.isPropertyDeclaration(decl)) ? decl.getInitializer() : undefined;
    if (!init || !Node.isCallExpression(init)) return undefined;
    const cfg = init.getArguments()[0];
    if (!cfg || !Node.isObjectLiteralExpression(cfg)) return undefined;
    const p = cfg.getProperty("baseURL") ?? cfg.getProperty("baseUrl") ?? cfg.getProperty("prefixUrl");
    if (p && Node.isPropertyAssignment(p)) return serviceName(p.getInitializerOrThrow());
    if (p && Node.isShorthandPropertyAssignment(p)) return serviceName(p.getNameNode());
    return undefined;
}

const NOISE = new Set(["url", "uri", "base", "host", "api", "endpoint", "server", "root", "domain", "origin", "prefix", "path", "env", "process"]);

function humanizeEnv(name: string): string | undefined {
    const words = name.toLowerCase().split(/_+/).filter((w) => w && !NOISE.has(w));
    return words.length ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") : undefined;
}

function humanizeIdent(name: string): string | undefined {
    const words = splitWords(name).map((w) => w.toLowerCase()).filter((w) => !NOISE.has(w));
    return words.length ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") : undefined;
}

function signJwtPayload(expr: Node): Node | undefined {
    const ne = expr.getFirstDescendant((n) => Node.isNewExpression(n) && /SignJWT/.test(n.getExpression().getText()));
    return ne && Node.isNewExpression(ne) ? ne.getArguments()[0] : undefined;
}

/**
 * Primer paso "token" del flujo (en cualquier nivel). Los datos del token viajan en `code`
 * mientras se construye el flujo; aquí se extraen y se quitan para que no se muestren como consulta.
 */
function findToken(steps: FlowStep[]): import("../types.js").TokenIssue | undefined {
    let found: import("../types.js").TokenIssue | undefined;
    const walk = (list: FlowStep[]) => {
        for (const s of list) {
            if (s.kind === "token" && s.code) {
                found ??= JSON.parse(s.code) as import("../types.js").TokenIssue;
                delete s.code;
            }
            if (s.children) walk(s.children);
        }
    };
    walk(steps);
    return found;
}

function collectExternals(steps: FlowStep[]): EndpointFlow["externals"] {
    const out: EndpointFlow["externals"] = [];
    const walk = (list: FlowStep[]) => {
        for (const s of list) {
            if (["database", "http", "mail", "file"].includes(s.kind)) {
                const existing = out.find((e) => e.kind === s.kind && e.label === s.label);
                if (existing) {
                    for (const t of s.tables ?? []) if (!existing.tables?.includes(t)) (existing.tables ??= []).push(t);
                } else out.push({ kind: s.kind, label: s.label, ...(s.tables && { tables: [...s.tables] }) });
            }
            if (s.children) walk(s.children);
        }
    };
    walk(steps);
    return out;
}
