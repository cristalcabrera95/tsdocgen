import path from "node:path";
import {
    type CallExpression,
    type ClassDeclaration,
    type MethodDeclaration,
    Node,
    type ParameterDeclaration,
    type SourceFile,
    SyntaxKind,
    type Type,
} from "ts-morph";
import { normalizeMd, renderMarkdown } from "../markdown.js";
import type { EndpointDoc, EndpointOrigin, HttpMethod, ParamDoc, ParamLocation, ResponseDoc, Schema } from "../types.js";
import type { ParseContext } from "./index.js";
import { extractPathParams, functionLike } from "./index.js";
import { endpointTitle, groupName, humanize, splitWords } from "./infer.js";
import { readJsDoc } from "./schema.js";

/**
 * Detección de endpoints sin comentarios a partir del código:
 *
 * - Servidores: Express / Router, Fastify, Hono, Koa-router (`app.get("/ruta", handler)`).
 * - NestJS: `@Controller()` + `@Get()`, `@Param()`, `@Query()`, `@Body()`…
 * - Clientes HTTP: axios, Angular HttpClient, ky, fetch (`http.get<User[]>("/users")`).
 *
 * Los tipos se toman de los genéricos (`Request<P, Res, Body, Query>`, `axios.get<T>`), de los
 * decoradores y del uso dentro del handler (`req.query.page`, `res.status(404).json(...)`).
 */

const VERBS = ["get", "post", "put", "patch", "delete", "head", "options", "all"];
const NEST_VERBS = ["Get", "Post", "Put", "Patch", "Delete", "Head", "Options", "All"];
const CLIENT_RECEIVER = /(^|\.)(axios|https?|http[A-Z]?\w*|\w*[Hh]ttp[Cc]lient|\w*[Aa]pi|\w*[Cc]lient|ky|got|request|\$http|instance|fetcher|httpService)$/;
const CLIENT_TYPE = /\b(Axios(Instance|Static)?|HttpClient|KyInstance|Got)\b/;
const BASE_EXPR = /(base|url|host|api|endpoint|root|server|origin|domain|prefix)/i;

type FnNode = Extract<ReturnType<typeof functionLike>, Node>;

export function detectFrameworkEndpoints(ctx: ParseContext, sourceFiles: SourceFile[]): void {
    const mounts = routeMounts(ctx, sourceFiles);
    const eachCall = (sf: SourceFile, fn: (call: CallExpression) => unknown) =>
        sf.forEachDescendant((node) => {
            if (!Node.isCallExpression(node)) return;
            try {
                fn(node);
            } catch (err) {
                ctx.warnings.push(`${ctx.location(node).file}:${node.getStartLineNumber()}: no se pudo analizar la llamada (${(err as Error).message})`);
            }
        });
    // Primero los servidores: si un cliente llama a una ruta que el propio proyecto define, se enlaza a ella.
    for (const sf of sourceFiles) {
        for (const cls of sf.getClasses()) if (cls.getDecorator("Controller")) detectNestController(ctx, cls);
        eachCall(sf, (call) => detectServerRoute(ctx, call, mounts));
    }
    for (const sf of sourceFiles) eachCall(sf, (call) => detectClientCall(ctx, call));
}

// ───────────────────────────── Utilidades ─────────────────────────────

function literalText(node: Node | undefined): string | undefined {
    if (!node) return undefined;
    if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText();
    if (Node.isIdentifier(node)) {
        const decl = node.getSymbol()?.getDeclarations()[0];
        if (decl && Node.isVariableDeclaration(decl)) {
            const init = decl.getInitializer();
            if (init && (Node.isStringLiteral(init) || Node.isNoSubstitutionTemplateLiteral(init))) return init.getLiteralText();
        }
    }
    return undefined;
}

function joinPath(...parts: (string | undefined)[]): string {
    const joined = parts
        .filter((p): p is string => !!p)
        .join("/")
        .replace(/\/{2,}/g, "/")
        .replace(/\/$/, "");
    return toBraces(joined.startsWith("/") ? joined : `/${joined}`) || "/";
}

/** `/users/:id?` → `/users/{id}` (formato OpenAPI). */
function toBraces(p: string): string {
    return p.replace(/:(\w+)\??/g, "{$1}");
}

/** Identificador más a la izquierda de una cadena `a.b().c` */
function rootIdentifier(node: Node): string | undefined {
    let n: Node = node;
    for (let i = 0; i < 20; i++) {
        if (Node.isIdentifier(n)) return n.getText();
        if (Node.isPropertyAccessExpression(n) || Node.isElementAccessExpression(n)) n = n.getExpression();
        else if (Node.isCallExpression(n)) n = n.getExpression();
        else if (Node.isAwaitExpression(n) || Node.isParenthesizedExpression(n) || Node.isNonNullExpression(n)) n = n.getExpression();
        else if (n.getKind() === SyntaxKind.ThisKeyword) return "this";
        else return undefined;
    }
    return undefined;
}

function declarationOf(node: Node): Node | undefined {
    const nameNode = Node.isPropertyAccessExpression(node) ? node.getNameNode() : node;
    let sym = nameNode.getSymbol();
    if (!sym) return undefined;
    if (sym.isAlias()) sym = sym.getAliasedSymbol() ?? sym;
    let decl = sym.getDeclarations()[0];
    // export default router
    if (decl && Node.isExportAssignment(decl)) {
        const inner = decl.getExpression();
        decl = Node.isIdentifier(inner) ? declarationOf(inner) : inner;
    }
    return decl;
}

function resolveHandler(node: Node | undefined): FnNode | undefined {
    if (!node) return undefined;
    if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) return node;
    if (Node.isCallExpression(node)) {
        // Fábricas: updateUser(service) devuelve el handler
        const callee = declarationOf(node.getExpression());
        const factory = callee && functionLike(callee);
        if (factory) {
            let returned: FnNode | undefined;
            factory.forEachDescendant((n, traversal) => {
                if (returned) {
                    traversal.stop();
                    return;
                }
                if (Node.isReturnStatement(n)) {
                    const e = n.getExpression();
                    if (e && (Node.isArrowFunction(e) || Node.isFunctionExpression(e))) returned = e;
                }
            });
            if (!returned && Node.isArrowFunction(factory)) {
                const body = factory.getBody();
                if (Node.isArrowFunction(body) || Node.isFunctionExpression(body)) returned = body;
            }
            if (returned) return returned;
        }
        // Envolturas: asyncHandler(fn), catchErrors(controller.list)
        const args = node.getArguments();
        return resolveHandler(args[args.length - 1]);
    }
    if (Node.isIdentifier(node) || Node.isPropertyAccessExpression(node)) {
        const decl = declarationOf(node);
        return decl ? functionLike(decl) : undefined;
    }
    return undefined;
}

function isCallable(node: Node | undefined): boolean {
    if (!node) return false;
    if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) return true;
    try {
        return node.getType().getCallSignatures().length > 0 || !!resolveHandler(node);
    } catch {
        return false;
    }
}

function isUseless(schema: Schema | undefined): boolean {
    return !schema || (schema.kind === "primitive" && ["any", "unknown", "void", "never"].includes(schema.type) && !schema.label);
}

function isAnyLike(schema: Schema | undefined): boolean {
    return !schema || (schema.kind === "primitive" && ["any", "unknown", "void", "never"].includes(schema.type));
}

/** Valor literal de un nodo (objetos, arreglos, strings, números…) o undefined si no es literal. */
function literalValue(node: Node): unknown {
    if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText();
    if (Node.isNumericLiteral(node)) return node.getLiteralValue();
    if (node.getKind() === SyntaxKind.TrueKeyword) return true;
    if (node.getKind() === SyntaxKind.FalseKeyword) return false;
    if (node.getKind() === SyntaxKind.NullKeyword) return null;
    if (Node.isPrefixUnaryExpression(node) && Node.isNumericLiteral(node.getOperand())) return -Number(node.getOperand().getText());
    return undefined;
}

/** Ejemplo generado desde el tipo pero con los valores literales que aparecen en el código. */
function exampleFrom(ctx: ParseContext, schema: Schema, expr: Node | undefined): string {
    const base = ctx.builder.example(schema);
    if (expr && Node.isObjectLiteralExpression(expr) && base && typeof base === "object" && !Array.isArray(base)) {
        const obj = base as Record<string, unknown>;
        for (const prop of expr.getProperties()) {
            if (!Node.isPropertyAssignment(prop)) continue;
            const init = prop.getInitializer();
            const value = init && literalValue(init);
            if (value !== undefined) obj[prop.getName().replace(/^["']|["']$/g, "")] = value;
        }
    }
    return typeof base === "string" ? base : JSON.stringify(base, null, 2);
}

function propertiesToParams(ctx: ParseContext, schema: Schema, location: ParamLocation): ParamDoc[] {
    let s: Schema | undefined = schema;
    if (s.kind === "ref") s = ctx.builder.models.get(s.name)?.schema;
    if (!s || s.kind !== "object") return [];
    return s.properties.map((p) => {
        const param: ParamDoc = { name: p.name, in: location, schema: p.schema, required: location === "path" || p.required };
        if (p.description) param.description = p.description;
        if (p.example !== undefined) param.example = typeof p.example === "string" ? p.example : JSON.stringify(p.example);
        if (p.default !== undefined) param.default = p.default;
        return param;
    });
}

function addParam(ep: EndpointDoc, param: ParamDoc): void {
    const existing = ep.params.find((p) => p.in === param.in && p.name === param.name);
    if (!existing) ep.params.push(param);
    else if (isAnyLike(existing.schema) && !isAnyLike(param.schema)) Object.assign(existing, param);
}

function addResponse(ep: EndpointDoc, response: ResponseDoc): void {
    const existing = ep.responses.find((r) => r.status === response.status);
    if (!existing) ep.responses.push(response);
    else if (!existing.schema && response.schema) Object.assign(existing, response);
}

interface Seed {
    method: HttpMethod;
    path: string;
    origin: EndpointOrigin;
    group: string;
    /** Nodo donde se declara (para la ubicación en el código). */
    node: Node;
    /** Función que implementa el endpoint. */
    handler?: FnNode;
    /** Nombre con el que se deduce el título (handler o método). */
    name?: string;
    /** Nodo con JSDoc del que tomar título y descripción. */
    docNode?: Node;
    baseUrl?: string;
}

function createEndpoint(ctx: ParseContext, seed: Seed): EndpointDoc | undefined {
    if (ctx.hasRoute(seed.method, seed.path)) return undefined;
    const doc = seed.docNode ? readJsDoc(seed.docNode) : undefined;
    let title: string | undefined;
    let description: string | undefined;
    let auto = false;
    if (doc?.description) {
        const [first, ...rest] = doc.description.split("\n");
        title = first!.trim();
        description = rest.join("\n").trim() || undefined;
    }
    if (!title) {
        title = endpointTitle(seed.method, seed.path, seed.name, ctx.lang);
        auto = true;
    }
    const ep: EndpointDoc = {
        id: ctx.uniqueId(`${seed.method}-${seed.path}`),
        kind: "endpoint",
        title,
        method: seed.method,
        path: seed.path,
        group: seed.group,
        order: 0,
        params: [],
        responses: [],
        tags: [],
        origin: seed.origin,
        source: ctx.location(seed.node),
    };
    if (auto) ep.auto = true;
    if (!description && auto && seed.name && splitWords(seed.name).length > 1 && ctx.config.infer) {
        const sentence = humanize(seed.name, ctx.lang, "sentence");
        if (sentence) description = `${sentence}.`;
    }
    if (description) {
        ep.descriptionMd = normalizeMd(description)!;
        ep.description = renderMarkdown(description)!;
    }
    if (doc?.tags.some((t) => t.name === "deprecated")) ep.deprecated = true;
    if (seed.baseUrl) ep.baseUrl = seed.baseUrl;
    for (const name of extractPathParams(seed.path)) {
        ep.params.push({ name, in: "path", required: true, schema: { kind: "primitive", type: "string" } });
    }
    return ep;
}

function finish(ctx: ParseContext, ep: EndpointDoc, handler?: Node, middlewares: Node[] = []): void {
    if (!ep.responses.length) ep.responses.push({ status: ep.method === "POST" ? "201" : "200", description: "", contentType: "application/json" });
    ep.responses.sort((a, b) => a.status.localeCompare(b.status));
    // Los parámetros de ruta primero, en el orden en que aparecen en la URL.
    const order: ParamLocation[] = ["path", "query", "header", "cookie"];
    ep.params.sort((a, b) => order.indexOf(a.in) - order.indexOf(b.in));
    ctx.addEndpoint(ep, handler, middlewares);
}

// ───────────────────────────── Express / Fastify / Hono / Koa ─────────────────────────────

/**
 * Declaraciones que representan al mismo router: si `usersRouter = createUsersRouter()`, también
 * cuenta la variable `router` que devuelve la fábrica.
 */
function routerDeclarations(decl: Node, depth = 0): Node[] {
    const out = [decl];
    if (depth > 2 || !Node.isVariableDeclaration(decl)) return out;
    const init = decl.getInitializer();
    if (!init || !Node.isCallExpression(init)) return out;
    const callee = declarationOf(init.getExpression());
    const fn = callee && functionLike(callee);
    if (!fn) return out;
    fn.forEachDescendant((n, traversal) => {
        if (n !== fn && (Node.isFunctionDeclaration(n) || Node.isArrowFunction(n) || Node.isFunctionExpression(n))) {
            traversal.skip();
            return;
        }
        if (!Node.isReturnStatement(n)) return;
        const expr = n.getExpression();
        const inner = expr && Node.isIdentifier(expr) ? declarationOf(expr) : undefined;
        if (inner) out.push(...routerDeclarations(inner, depth + 1));
    });
    return out;
}

interface Mount {
    prefix: string;
    parent?: Node;
    /** Llamada `use` que monta el router (para respetar el orden de los middlewares). */
    call: Node;
    /** Middlewares del montaje: `app.use("/maps", authenticateToken, maps)`. */
    middlewares: FnNode[];
}

interface Mounts {
    prefixes: Map<Node, Mount>;
    /** `router.use(mw)` / `app.use(mw)` sin prefijo, por receptor. */
    uses: Map<Node, { call: Node; fns: FnNode[] }[]>;
}

const mountsCache = new WeakMap<ParseContext, Mounts>();

/** Un argumento de `use` es middleware si es una función del proyecto (y no un manejador de errores). */
function projectMiddleware(ctx: ParseContext, node: Node): FnNode | undefined {
    const fn = resolveHandler(node);
    if (!fn || !ctx.isIncluded(fn.getSourceFile()) || fn.getParameters().length >= 4) return undefined;
    return fn;
}

/**
 * Prefijos y middlewares montados con `app.use("/api/users", auth, usersRouter)`, `router.use(auth)`,
 * `app.route("/x", sub)` (Hono) o `fastify.register(plugin, { prefix: "/x" })`. Se calcula una vez.
 */
function routeMounts(ctx: ParseContext, sourceFiles: SourceFile[]): Mounts {
    const cached = mountsCache.get(ctx);
    if (cached) return cached;
    const mounts: Mounts = { prefixes: new Map(), uses: new Map() };
    for (const file of sourceFiles) {
        file.forEachDescendant((node) => {
            if (!Node.isCallExpression(node)) return;
            const expr = node.getExpression();
            if (!Node.isPropertyAccessExpression(expr)) return;
            const name = expr.getName();
            const args = node.getArguments();
            const parent = declarationOf(expr.getExpression());
            let prefix: string | undefined;
            let targets: Node[] = [];
            if ((name === "use" || name === "route") && args.length >= 1) {
                prefix = literalText(args[0]);
                if (prefix === undefined && name === "use") {
                    const fns = args.map((a) => projectMiddleware(ctx, a)).filter((f): f is FnNode => !!f);
                    if (fns.length && parent) {
                        if (!mounts.uses.has(parent)) mounts.uses.set(parent, []);
                        mounts.uses.get(parent)!.push({ call: node, fns });
                    }
                    return;
                }
                targets = args.slice(1);
            } else if (name === "register" && args.length >= 2 && Node.isObjectLiteralExpression(args[1])) {
                const p = args[1].getProperty("prefix");
                prefix = p && Node.isPropertyAssignment(p) ? literalText(p.getInitializer()) : undefined;
                targets = [args[0]!];
            }
            if (prefix === undefined) return;
            const middlewares: FnNode[] = [];
            const routers: Node[] = [];
            for (const t of targets) {
                const mw = projectMiddleware(ctx, t);
                if (mw) middlewares.push(mw);
                else if (!Node.isCallExpression(t)) {
                    const target = declarationOf(t);
                    if (target) routers.push(target);
                }
            }
            for (const target of routers) {
                for (const d of routerDeclarations(target)) mounts.prefixes.set(d, { prefix, call: node, middlewares, ...(parent && { parent }) });
            }
        });
    }
    mountsCache.set(ctx, mounts);
    return mounts;
}

function fullPrefix(decl: Node | undefined, mounts: Mounts): string {
    const parts: string[] = [];
    for (let i = 0, d = decl; d && i < 10; i++) {
        const entry = mounts.prefixes.get(d);
        if (!entry) break;
        parts.unshift(entry.prefix);
        d = entry.parent;
    }
    return parts.join("/");
}

/** Middlewares que se ejecutan antes de una ruta, desde la app hasta el router que la declara. */
function inheritedMiddlewares(decl: Node | undefined, routeCall: Node, mounts: Mounts): FnNode[] {
    const out: FnNode[] = [];
    let at = routeCall;
    for (let i = 0, d = decl; d && i < 10; i++) {
        for (const use of mounts.uses.get(d) ?? []) {
            // En el mismo archivo solo cuentan los `use` declarados antes de la ruta.
            if (use.call.getSourceFile() !== at.getSourceFile() || use.call.getStart() < at.getStart()) out.push(...use.fns);
        }
        const entry = mounts.prefixes.get(d);
        if (!entry) break;
        out.push(...entry.middlewares);
        at = entry.call;
        d = entry.parent;
    }
    return [...new Set(out)];
}

function detectServerRoute(ctx: ParseContext, call: CallExpression, mounts: Mounts): boolean {
    const expr = call.getExpression();
    if (!Node.isPropertyAccessExpression(expr)) return false;
    const verb = expr.getName().toLowerCase();
    const args = call.getArguments();
    let receiver = expr.getExpression();
    let routeText: string | undefined;
    let handlerArg: Node | undefined;
    let method: string | undefined;

    if (verb === "route" && args.length === 1 && Node.isObjectLiteralExpression(args[0])) {
        // fastify.route({ method: "GET", url: "/x", handler })
        const obj = args[0];
        const get = (k: string) => {
            const p = obj.getProperty(k);
            if (p && Node.isPropertyAssignment(p)) return p.getInitializer();
            if (p && (Node.isShorthandPropertyAssignment(p) || Node.isMethodDeclaration(p))) return p;
            return undefined;
        };
        method = literalText(get("method"));
        routeText = literalText(get("url") ?? get("path"));
        const h = get("handler");
        handlerArg = h && Node.isShorthandPropertyAssignment(h) ? h.getNameNode() : h;
        if (!method || routeText === undefined) return false;
    } else {
        if (!VERBS.includes(verb)) return false;
        // router.route("/x").get(handler)
        if (Node.isCallExpression(receiver)) {
            const inner = receiver.getExpression();
            if (Node.isPropertyAccessExpression(inner) && inner.getName() === "route") {
                routeText = literalText(receiver.getArguments()[0]);
                receiver = inner.getExpression();
            }
        }
        if (routeText === undefined) {
            if (args.length < 2) return false;
            routeText = literalText(args[0]);
        }
        handlerArg = args[args.length - 1];
        method = verb === "all" ? "GET" : verb;
    }
    if (routeText === undefined || !(routeText.startsWith("/") || routeText === "" || routeText === "*")) return false;
    if (!isCallable(handlerArg)) return false;

    const handler = resolveHandler(handlerArg);
    const receiverDecl = declarationOf(receiver);
    const prefix = fullPrefix(receiverDecl, mounts);
    const routePath = joinPath(prefix, routeText);
    const typeText = safeTypeText(receiver);
    const origin: EndpointOrigin = /Fastify/.test(typeText) || /fastify/i.test(receiver.getText()) ? "fastify" : "express";
    const prefixSegment = prefix.split("/").filter((s) => s && !s.startsWith(":")).pop();
    const fileBase = path.basename(call.getSourceFile().getFilePath());
    const group = groupName(prefixSegment ?? (/^(index|app|server|main|routes?)\./.test(fileBase) ? routePath.split("/").filter((s) => s && !/^[:{]/.test(s))[0] ?? "API" : fileBase));
    const handlerName =
        (handler && handlerNameOf(handler)) ??
        (handlerArg && Node.isCallExpression(handlerArg) ? handlerArg.getExpression().getText().split(".").pop() : undefined);
    const ep = createEndpoint(ctx, {
        method: method.toUpperCase() as HttpMethod,
        path: routePath,
        origin,
        group,
        node: call,
        ...(handler && { handler }),
        ...(handlerName && { name: handlerName }),
        docNode: docNodeOf(handler) ?? call.getParentWhile((n) => !Node.isStatement(n)) ?? call,
    });
    if (!ep) return true;

    const routeGeneric = call.getTypeArguments()[0];
    if (routeGeneric) applyFastifyGeneric(ctx, ep, ctx.builder.fromType(routeGeneric.getType(), routeGeneric));
    // Middlewares entre la ruta y el handler (requireApiKey, validate…): headers, query y errores que responden.
    const middlewares: FnNode[] = inheritedMiddlewares(receiverDecl, call, mounts).filter((fn) => fn !== handler);
    if (verb !== "route") {
        for (const mw of args.slice(routeText === literalText(args[0]) ? 1 : 0, -1)) {
            const fn = resolveHandler(mw);
            if (fn && fn !== handler && !middlewares.includes(fn)) middlewares.push(fn);
        }
    }
    for (const fn of middlewares) analyzeHandler(ctx, ep, fn);
    if (handler) analyzeHandler(ctx, ep, handler);
    finish(ctx, ep, handler, middlewares);
    return true;
}

function safeTypeText(node: Node): string {
    try {
        return node.getType().getText();
    } catch {
        return "";
    }
}

function handlerNameOf(fn: FnNode): string | undefined {
    if (Node.isFunctionDeclaration(fn) || Node.isMethodDeclaration(fn)) return fn.getName();
    const parent = fn.getParent();
    if (parent && (Node.isVariableDeclaration(parent) || Node.isPropertyAssignment(parent) || Node.isPropertyDeclaration(parent))) return parent.getName();
    return undefined;
}

function docNodeOf(fn: FnNode | undefined): Node | undefined {
    if (!fn) return undefined;
    if (Node.isFunctionDeclaration(fn) || Node.isMethodDeclaration(fn)) return fn;
    const parent = fn.getParent();
    return parent && (Node.isVariableDeclaration(parent) || Node.isPropertyAssignment(parent) || Node.isPropertyDeclaration(parent)) ? parent : undefined;
}

/** `{ Body: X; Querystring: Y; Params: Z; Headers: H; Reply: R }` (genéricos de Fastify). */
function applyFastifyGeneric(ctx: ParseContext, ep: EndpointDoc, schema: Schema): boolean {
    let s: Schema | undefined = schema;
    if (s.kind === "ref") s = ctx.builder.models.get(s.name)?.schema;
    if (!s || s.kind !== "object") return false;
    const keys = new Map(s.properties.map((p) => [p.name, p.schema]));
    if (![...keys.keys()].some((k) => ["Body", "Querystring", "Params", "Headers", "Reply"].includes(k))) return false;
    if (keys.get("Params")) propertiesToParams(ctx, keys.get("Params")!, "path").forEach((p) => addParam(ep, p));
    if (keys.get("Querystring")) propertiesToParams(ctx, keys.get("Querystring")!, "query").forEach((p) => addParam(ep, p));
    if (keys.get("Headers")) propertiesToParams(ctx, keys.get("Headers")!, "header").forEach((p) => addParam(ep, p));
    const body = keys.get("Body");
    if (body && !isUseless(body)) ep.body = { contentType: "application/json", schema: body, example: ctx.exampleText(body) };
    const reply = keys.get("Reply");
    if (reply && !isUseless(reply)) addResponse(ep, { status: "200", description: "", contentType: "application/json", schema: reply, example: ctx.exampleText(reply) });
    return true;
}

/** Tipos de los parámetros del handler y uso de `req` / `res` dentro del cuerpo. */
function analyzeHandler(ctx: ParseContext, ep: EndpointDoc, handler: FnNode): void {
    const hadAuthorization = ep.params.some((p) => p.in === "header" && p.name.toLowerCase() === "authorization");
    const params = handler.getParameters();
    const reqParam = params[0];
    const resParam = params[1];

    // Request<P, ResBody, ReqBody, ReqQuery> (Express) o FastifyRequest<{ Body, Querystring… }>
    const reqType = reqParam?.getTypeNode();
    if (reqType && Node.isTypeReference(reqType)) {
        const typeArgs = reqType.getTypeArguments();
        const first = typeArgs[0];
        const firstSchema = first ? ctx.builder.fromType(first.getType(), first) : undefined;
        if (!(firstSchema && applyFastifyGeneric(ctx, ep, firstSchema))) {
            const [p, resBody, reqBody, query] = typeArgs.map((t) => ctx.builder.fromType(t.getType(), t));
            if (p) propertiesToParams(ctx, p, "path").forEach((x) => addParam(ep, x));
            if (resBody && !isUseless(resBody)) addResponse(ep, { status: successStatus(ep), description: "", contentType: "application/json", schema: resBody, example: ctx.exampleText(resBody) });
            if (reqBody && !isUseless(reqBody)) ep.body = { contentType: "application/json", schema: reqBody, example: ctx.exampleText(reqBody) };
            if (query) propertiesToParams(ctx, query, "query").forEach((x) => addParam(ep, x));
        }
    }
    // Response<T>
    const resType = resParam?.getTypeNode();
    if (resType && Node.isTypeReference(resType)) {
        const t = resType.getTypeArguments()[0];
        const schema = t && ctx.builder.fromType(t.getType(), t);
        if (schema && !isUseless(schema)) addResponse(ep, { status: successStatus(ep), description: "", contentType: "application/json", schema, example: ctx.exampleText(schema) });
    }

    const reqName = reqParam ? paramName(reqParam) : undefined;
    const resName = resParam ? paramName(resParam) : undefined;
    // Hono (c) y Koa (ctx) usan un solo objeto de contexto.
    const ctxName = params.length === 1 || /^(c|ctx|context)$/.test(reqName ?? "") ? reqName : undefined;
    const reqRoots = new Set([reqName, ctxName && `${ctxName}.req`, ctxName && `${ctxName}.request`].filter(Boolean) as string[]);

    handler.forEachDescendant((node) => {
        // req.query.page / req.headers.authorization / req.params.id / req.body
        if (Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node)) {
            const objText = node.getExpression().getText();
            const key = Node.isPropertyAccessExpression(node) ? node.getName() : literalText(node.getArgumentExpression());
            if (!key) return;
            const loc = locationOf(objText, reqRoots, ctxName);
            if (loc === "header") addParam(ep, { name: key, in: "header", required: false, schema: { kind: "primitive", type: "string" } });
            else if (loc === "query") addParam(ep, { name: key, in: "query", required: false, schema: { kind: "primitive", type: "string" } });
            else if (loc === "body" && !ep.body) addBodyProperty(ctx, ep, key);
            return;
        }
        // const { page, limit } = req.query
        if (Node.isVariableDeclaration(node)) {
            const init = node.getInitializer();
            const nameNode = node.getNameNode();
            if (!init) return;
            const initText = stripAwait(init).getText();
            const loc = locationOf(initText, reqRoots, ctxName, true);
            if (!loc) return;
            if (loc === "body" && !ep.body) {
                // const dto: CreateUserDto = req.body  /  const dto = req.body as CreateUserDto
                const typed = node.getTypeNode() ?? (Node.isAsExpression(init) ? init.getTypeNode() : undefined);
                if (typed) {
                    const schema = ctx.builder.fromType(typed.getType(), typed);
                    if (!isUseless(schema)) {
                        ep.body = { contentType: "application/json", schema, example: ctx.exampleText(schema) };
                        return;
                    }
                }
            }
            if (Node.isObjectBindingPattern(nameNode)) {
                for (const el of nameNode.getElements()) {
                    const key = (el.getPropertyNameNode()?.getText() ?? el.getName()).replace(/^["']|["']$/g, "");
                    const required = !el.getInitializer();
                    const elType = ctx.builder.fromType(el.getType(), el);
                    const schema: Schema = isAnyLike(elType) ? { kind: "primitive", type: "string" } : elType;
                    if (loc === "query") addParam(ep, { name: key, in: "query", required: false, schema, ...(el.getInitializer() && { default: el.getInitializer()!.getText() }) });
                    else if (loc === "path") addParam(ep, { name: key, in: "path", required: true, schema });
                    else if (loc === "header") addParam(ep, { name: key, in: "header", required: false, schema });
                    else if (loc === "body") addBodyProperty(ctx, ep, key, required);
                }
            }
            return;
        }
        if (Node.isCallExpression(node)) {
            analyzeCallInHandler(ctx, ep, node, { reqRoots, resName, ctxName });
            return;
        }
        // Koa: ctx.body = valor / ctx.status = 201
        if (ctxName && Node.isBinaryExpression(node) && node.getOperatorToken().getKind() === SyntaxKind.EqualsToken) {
            const left = node.getLeft().getText();
            if (left === `${ctxName}.body` || left === `${ctxName}.response.body`) {
                addTypedResponse(ctx, ep, node.getRight(), successStatus(ep));
            }
        }
    });

    // Authorization leído y usado tal cual (jwt.verify(token)) sin quitar "Bearer ": el token va sin prefijo.
    const authParam = !hadAuthorization && ep.params.find((p) => p.in === "header" && p.name.toLowerCase() === "authorization");
    if (authParam && !authParam.format) authParam.format = /bearer|basic|split\s*\(|replace\s*\(|slice\s*\(|substring\s*\(|startsWith\s*\(/i.test(handler.getText()) ? "scheme" : "raw";

    // Fastify / Hono / NestJS-like: el valor devuelto es la respuesta.
    if (!ep.responses.some((r) => r.schema) && !resName) {
        const ret = handler.getReturnType();
        const schema = ctx.builder.fromType(ret, handler);
        if (!isUseless(schema) && !(schema.kind === "primitive" && schema.label && /Response|Reply/.test(schema.label))) {
            addResponse(ep, { status: successStatus(ep), description: "", contentType: "application/json", schema, example: ctx.exampleText(schema) });
        }
    }
}

function stripAwait(node: Node): Node {
    let n = node;
    while (Node.isAwaitExpression(n) || Node.isParenthesizedExpression(n) || Node.isAsExpression(n)) n = n.getExpression();
    return n;
}

function paramName(p: ParameterDeclaration): string | undefined {
    const n = p.getNameNode();
    return Node.isIdentifier(n) ? n.getText() : undefined;
}

function successStatus(ep: EndpointDoc): string {
    return ep.method === "POST" ? "201" : "200";
}

/** ¿`text` es `req.query`, `req.headers`, `req.params`, `req.body`…? */
function locationOf(text: string, reqRoots: Set<string>, ctxName: string | undefined, exact = true): "query" | "path" | "header" | "body" | undefined {
    const candidates: [string, "query" | "path" | "header" | "body"][] = [];
    for (const root of reqRoots) {
        candidates.push([`${root}.query`, "query"], [`${root}.params`, "path"], [`${root}.headers`, "header"], [`${root}.body`, "body"]);
    }
    if (ctxName) candidates.push([`${ctxName}.query`, "query"], [`${ctxName}.params`, "path"], [`${ctxName}.headers`, "header"], [`${ctxName}.request.body`, "body"]);
    for (const [prefix, loc] of candidates) if (exact ? text === prefix : text.startsWith(prefix)) return loc;
    return undefined;
}

function addBodyProperty(ctx: ParseContext, ep: EndpointDoc, key: string, required = true): void {
    if (ep.body?.schema && ep.body.schema.kind !== "object") return;
    const schema = (ep.body?.schema as Extract<Schema, { kind: "object" }> | undefined) ?? { kind: "object", properties: [] };
    if (!schema.properties.some((p) => p.name === key)) schema.properties.push({ name: key, schema: { kind: "primitive", type: "string" }, required });
    ep.body = { contentType: "application/json", schema, example: ctx.exampleText(schema) };
}

function addTypedResponse(ctx: ParseContext, ep: EndpointDoc, expr: Node | undefined, status: string): void {
    if (!expr) {
        addResponse(ep, { status, description: "", contentType: "application/json" });
        return;
    }
    const schema = ctx.builder.fromType(expr.getType(), expr);
    if (isUseless(schema)) {
        addResponse(ep, { status, description: "", contentType: "application/json" });
        return;
    }
    addResponse(ep, { status, description: "", contentType: "application/json", schema, example: exampleFrom(ctx, schema, expr) });
}

function analyzeCallInHandler(
    ctx: ParseContext,
    ep: EndpointDoc,
    call: CallExpression,
    names: { reqRoots: Set<string>; resName: string | undefined; ctxName: string | undefined },
): void {
    const expr = call.getExpression();
    if (!Node.isPropertyAccessExpression(expr)) return;
    const method = expr.getName();
    const root = rootIdentifier(expr);
    const args = call.getArguments();
    const objText = expr.getExpression().getText();

    // req.get("X-Api-Key") / req.header("x") / c.req.header("x") / c.req.query("page") / c.req.param("id")
    if (names.reqRoots.has(objText)) {
        const key = literalText(args[0]);
        if (key && (method === "get" || method === "header")) addParam(ep, { name: key, in: "header", required: false, schema: { kind: "primitive", type: "string" } });
        else if (key && method === "query") addParam(ep, { name: key, in: "query", required: false, schema: { kind: "primitive", type: "string" } });
        else if (method === "json" && !ep.body) {
            // await c.req.json<T>()
            const t = call.getTypeArguments()[0];
            const schema = t ? ctx.builder.fromType(t.getType(), t) : undefined;
            if (schema && !isUseless(schema)) ep.body = { contentType: "application/json", schema, example: ctx.exampleText(schema) };
        }
        return;
    }

    const isRes = root && (root === names.resName || root === names.ctxName);
    if (!isRes) return;
    // res.status(404).json(...) / reply.code(201).send(...) / c.json(data, 201) / res.sendStatus(204)
    if (["json", "send", "jsonp", "text", "html"].includes(method)) {
        let status: string | undefined;
        for (let n: Node = expr.getExpression(); Node.isCallExpression(n) || Node.isPropertyAccessExpression(n); n = n.getExpression()) {
            if (Node.isCallExpression(n)) {
                const inner = n.getExpression();
                if (Node.isPropertyAccessExpression(inner) && ["status", "code"].includes(inner.getName())) {
                    const v = n.getArguments()[0];
                    if (v && Node.isNumericLiteral(v)) status = v.getText();
                    else if (v && Node.isPropertyAccessExpression(v)) status = httpStatusFromName(v.getName());
                }
            }
        }
        if (!status && names.ctxName && root === names.ctxName && args[1] && Node.isNumericLiteral(args[1])) status = args[1].getText();
        addTypedResponse(ctx, ep, method === "json" || method === "send" || method === "jsonp" ? args[0] : undefined, status ?? successStatus(ep));
        if (method === "text" || method === "html") {
            const r = ep.responses.find((x) => x.status === (status ?? successStatus(ep)));
            if (r) r.contentType = method === "html" ? "text/html" : "text/plain";
        }
    } else if (method === "sendStatus" || method === "status" && call.getParent() && Node.isExpressionStatement(call.getParent()!)) {
        const v = args[0];
        if (v && Node.isNumericLiteral(v)) addResponse(ep, { status: v.getText(), description: "", contentType: "application/json" });
    }
}

/** `HttpStatus.NOT_FOUND` / `StatusCodes.CREATED` → "404" / "201" */
function httpStatusFromName(name: string): string | undefined {
    const map: Record<string, string> = {
        OK: "200", CREATED: "201", ACCEPTED: "202", NO_CONTENT: "204", MOVED_PERMANENTLY: "301", FOUND: "302", NOT_MODIFIED: "304",
        BAD_REQUEST: "400", UNAUTHORIZED: "401", FORBIDDEN: "403", NOT_FOUND: "404", CONFLICT: "409", UNPROCESSABLE_ENTITY: "422",
        TOO_MANY_REQUESTS: "429", INTERNAL_SERVER_ERROR: "500", BAD_GATEWAY: "502", SERVICE_UNAVAILABLE: "503",
    };
    return map[name.toUpperCase()];
}

// ───────────────────────────── NestJS ─────────────────────────────

function decoratorArgText(dec: import("ts-morph").Decorator | undefined, key = "path"): string | undefined {
    const arg = dec?.getArguments()[0];
    if (!arg) return undefined;
    if (Node.isObjectLiteralExpression(arg)) {
        const p = arg.getProperty(key);
        return p && Node.isPropertyAssignment(p) ? literalText(p.getInitializer()) : undefined;
    }
    if (Node.isArrayLiteralExpression(arg)) return literalText(arg.getElements()[0]);
    return literalText(arg);
}

function detectNestController(ctx: ParseContext, cls: ClassDeclaration): void {
    const prefix = decoratorArgText(cls.getDecorator("Controller")) ?? "";
    const tags = decoratorArgText(cls.getDecorator("ApiTags"));
    const group = tags ?? groupName(cls.getName() ?? path.basename(cls.getSourceFile().getFilePath()));

    for (const method of cls.getMethods()) {
        const dec = method.getDecorators().find((d) => NEST_VERBS.includes(d.getName()));
        if (!dec) continue;
        const sub = decoratorArgText(dec) ?? "";
        const verb = dec.getName() === "All" ? "GET" : (dec.getName().toUpperCase() as HttpMethod);
        const routePath = joinPath(prefix, sub);
        const ep = createEndpoint(ctx, {
            method: verb as HttpMethod,
            path: routePath,
            origin: "nestjs",
            group,
            node: method,
            handler: method,
            name: method.getName(),
            docNode: method,
        });
        if (!ep) continue;
        const summary = decoratorArgText(method.getDecorator("ApiOperation"), "summary");
        if (summary) {
            ep.title = summary;
            delete ep.auto;
        }
        applyNestSecurity(ep, cls, method);
        applyNestParams(ctx, ep, method);
        applyNestResponses(ctx, ep, method);
        finish(ctx, ep, method, nestGuards(cls, method));
    }
}

/** @Public() / @ApiBearerAuth() / @ApiSecurity("x") / @UseGuards(AuthGuard) en el método o la clase. */
function applyNestSecurity(ep: EndpointDoc, cls: ClassDeclaration, method: MethodDeclaration): void {
    const decorators = [...method.getDecorators(), ...cls.getDecorators()];
    const has = (name: string) => decorators.some((d) => d.getName() === name);
    if (method.getDecorators().some((d) => /^(Public|SkipAuth|AllowAnonymous)$/.test(d.getName()))) {
        ep.security = [];
        return;
    }
    const ids: string[] = [];
    if (has("ApiBearerAuth")) ids.push("bearer");
    if (has("ApiBasicAuth")) ids.push("basic");
    for (const d of decorators.filter((x) => x.getName() === "ApiSecurity")) ids.push(literalText(d.getArguments()[0]) ?? "apiKey");
    if (!ids.length && decorators.some((d) => d.getName() === "UseGuards" && /auth|jwt/i.test(d.getText()))) ids.push("bearer");
    if (ids.length) ep.security = ids;
}

/** @UseGuards(AuthGuard, RolesGuard): se usa el método canActivate de cada guard como middleware. */
function nestGuards(cls: ClassDeclaration, method: MethodDeclaration): Node[] {
    const out: Node[] = [];
    for (const dec of [...cls.getDecorators(), ...method.getDecorators()]) {
        if (dec.getName() !== "UseGuards") continue;
        for (const arg of dec.getArguments()) {
            const decl = Node.isIdentifier(arg) ? declarationOf(arg) : undefined;
            const canActivate = decl && Node.isClassDeclaration(decl) ? decl.getMethod("canActivate") : undefined;
            if (canActivate) out.push(canActivate);
        }
    }
    return out;
}

function applyNestParams(ctx: ParseContext, ep: EndpointDoc, method: MethodDeclaration): void {
    for (const p of method.getParameters()) {
        const schema = ctx.builder.fromType(p.getType(), p);
        for (const dec of p.getDecorators()) {
            const key = literalText(dec.getArguments()[0]);
            const optional = p.isOptional() || p.hasQuestionToken();
            switch (dec.getName()) {
                case "Param":
                    if (key) addParam(ep, { name: key, in: "path", required: true, schema: isAnyLike(schema) ? { kind: "primitive", type: "string" } : schema });
                    else propertiesToParams(ctx, schema, "path").forEach((x) => addParam(ep, x));
                    break;
                case "Query":
                    if (key) addParam(ep, { name: key, in: "query", required: !optional, schema: isAnyLike(schema) ? { kind: "primitive", type: "string" } : schema });
                    else propertiesToParams(ctx, schema, "query").forEach((x) => addParam(ep, x));
                    break;
                case "Headers":
                    if (key) addParam(ep, { name: key, in: "header", required: !optional, schema: { kind: "primitive", type: "string" } });
                    break;
                case "Body":
                    if (key) addBodyProperty(ctx, ep, key, !optional);
                    else if (!isUseless(schema)) ep.body = { contentType: "application/json", schema, example: ctx.exampleText(schema) };
                    break;
                case "UploadedFile":
                case "UploadedFiles":
                    ep.body = { contentType: "multipart/form-data", schema: { kind: "object", properties: [{ name: key ?? "file", schema: { kind: "primitive", type: "string", format: "binary" }, required: true }] } };
                    break;
            }
        }
    }
}

function applyNestResponses(ctx: ParseContext, ep: EndpointDoc, method: MethodDeclaration): void {
    const httpCode = method.getDecorator("HttpCode")?.getArguments()[0];
    const status = httpCode ? (Node.isNumericLiteral(httpCode) ? httpCode.getText() : Node.isPropertyAccessExpression(httpCode) ? httpStatusFromName(httpCode.getName()) : undefined) : undefined;
    const usesRes = method.getParameters().some((p) => p.getDecorator("Res"));
    if (!usesRes) {
        const r = ctx.responseFromType(method.getReturnType(), method, status ?? successStatus(ep));
        if (r) addResponse(ep, r);
        else if (status) addResponse(ep, { status, description: "", contentType: "application/json" });
    }
    // @ApiResponse({ status: 404, description: "…", type: X }) / @ApiOkResponse / @ApiNotFoundResponse…
    const shortcuts: Record<string, string> = { ApiOkResponse: "200", ApiCreatedResponse: "201", ApiNoContentResponse: "204", ApiBadRequestResponse: "400", ApiUnauthorizedResponse: "401", ApiForbiddenResponse: "403", ApiNotFoundResponse: "404", ApiConflictResponse: "409", ApiInternalServerErrorResponse: "500" };
    for (const dec of method.getDecorators()) {
        const name = dec.getName();
        if (name !== "ApiResponse" && !shortcuts[name]) continue;
        const arg = dec.getArguments()[0];
        if (!arg || !Node.isObjectLiteralExpression(arg)) continue;
        const prop = (k: string) => {
            const p = arg.getProperty(k);
            return p && Node.isPropertyAssignment(p) ? p.getInitializer() : undefined;
        };
        const st = shortcuts[name] ?? prop("status")?.getText() ?? "200";
        const description = literalText(prop("description")) ?? "";
        const typeExpr = prop("type");
        let schema: Schema | undefined;
        if (typeExpr) {
            const isArray = Node.isArrayLiteralExpression(typeExpr);
            const inner = isArray ? typeExpr.getElements()[0] : typeExpr;
            const ref = inner && ctx.builder.resolveName(inner.getText());
            if (ref) schema = isArray ? { kind: "array", items: ref } : ref;
        }
        const existing = ep.responses.find((r) => r.status === st);
        if (existing) {
            if (description) existing.description = description;
            if (schema && !existing.schema) Object.assign(existing, { schema, example: ctx.exampleText(schema) });
        } else {
            ep.responses.push({ status: st, description, contentType: "application/json", ...(schema && { schema, example: ctx.exampleText(schema) }) });
        }
    }
}

// ───────────────────────────── Clientes HTTP ─────────────────────────────

interface ParsedUrl {
    path: string;
    query: string[];
    baseUrl?: string;
}

/** Convierte la URL de una llamada (literal, template o concatenación) en ruta + parámetros. */
function parseUrl(node: Node | undefined): ParsedUrl | undefined {
    if (!node) return undefined;
    let raw = "";
    const pieces: (string | Node)[] = [];
    if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) pieces.push(node.getLiteralText());
    else if (Node.isTemplateExpression(node)) {
        pieces.push(node.getHead().getLiteralText());
        for (const span of node.getTemplateSpans()) pieces.push(span.getExpression(), span.getLiteral().getLiteralText());
    } else if (Node.isBinaryExpression(node) && node.getOperatorToken().getKind() === SyntaxKind.PlusToken) {
        const flat: Node[] = [];
        (function walk(n: Node) {
            if (Node.isBinaryExpression(n) && n.getOperatorToken().getKind() === SyntaxKind.PlusToken) {
                walk(n.getLeft());
                walk(n.getRight());
            } else flat.push(n);
        })(node);
        for (const n of flat) pieces.push(Node.isStringLiteral(n) || Node.isNoSubstitutionTemplateLiteral(n) ? n.getLiteralText() : n);
    } else {
        const lit = literalText(node);
        if (lit === undefined) return undefined;
        pieces.push(lit);
    }

    pieces.forEach((piece, i) => {
        if (typeof piece === "string") raw += piece;
        else if (i <= 1 && raw === "" && BASE_EXPR.test(piece.getText())) raw += ""; // ${this.baseUrl}/users → /users
        else raw += `{${exprName(piece)}}`;
    });

    let baseUrl: string | undefined;
    const abs = /^(https?:\/\/[^/]+)(\/.*)?$/.exec(raw);
    if (abs) {
        baseUrl = abs[1];
        raw = abs[2] ?? "/";
    }
    if (!raw.startsWith("/")) {
        if (/^[\w-]+(\/|$)/.test(raw) && !/\s/.test(raw)) raw = `/${raw}`;
        else return undefined;
    }
    const [p, qs] = raw.split("?");
    const query = (qs ?? "")
        .split("&")
        .map((kv) => kv.split("=")[0]!)
        .filter((k) => k && !k.startsWith("{"));
    return { path: joinPath(p), query, ...(baseUrl && { baseUrl }) };
}

function exprName(node: Node): string {
    let n: Node = node;
    // encodeURIComponent(id) / String(id) / id.toString()
    while (Node.isCallExpression(n)) {
        const callee = n.getExpression();
        n = n.getArguments()[0] ?? (Node.isPropertyAccessExpression(callee) ? callee.getExpression() : callee);
    }
    if (Node.isPropertyAccessExpression(n)) return n.getName();
    if (Node.isIdentifier(n)) return n.getText();
    return "param";
}

function enclosingFunction(node: Node): FnNode | undefined {
    const fn = node.getFirstAncestor(
        (a) => Node.isFunctionDeclaration(a) || Node.isMethodDeclaration(a) || Node.isArrowFunction(a) || Node.isFunctionExpression(a),
    );
    return fn as FnNode | undefined;
}

function unwrapResponseType(type: Type): Type {
    let t = type;
    for (let i = 0; i < 4; i++) {
        const name = t.getSymbol()?.getName() ?? t.getAliasSymbol()?.getName();
        const arg = t.getTypeArguments()[0] ?? t.getAliasTypeArguments()[0];
        if (arg && name && ["Promise", "Observable", "AxiosResponse", "HttpResponse", "ApiResponse"].includes(name)) t = arg;
        else break;
    }
    return t;
}

function objectProp(obj: Node | undefined, key: string): Node | undefined {
    if (!obj || !Node.isObjectLiteralExpression(obj)) return undefined;
    const p = obj.getProperty(key);
    if (p && Node.isPropertyAssignment(p)) return p.getInitializer();
    if (p && Node.isShorthandPropertyAssignment(p)) return p.getNameNode();
    return undefined;
}

function detectClientCall(ctx: ParseContext, call: CallExpression): void {
    const expr = call.getExpression();
    const args = call.getArguments();
    let method: string | undefined;
    let urlNode: Node | undefined;
    let bodyNode: Node | undefined;
    let configNode: Node | undefined;

    if (Node.isIdentifier(expr) && ["fetch", "$fetch", "ofetch"].includes(expr.getText())) {
        // fetch(url, { method: "POST", body: JSON.stringify(data) })
        urlNode = args[0];
        configNode = args[1];
        method = literalText(objectProp(configNode, "method"))?.toLowerCase() ?? "get";
        const body = objectProp(configNode, "body");
        if (body && Node.isCallExpression(body) && body.getExpression().getText() === "JSON.stringify") bodyNode = body.getArguments()[0];
        else bodyNode = body;
    } else if (Node.isPropertyAccessExpression(expr)) {
        const verb = expr.getName().toLowerCase();
        const receiver = expr.getExpression();
        if (!VERBS.includes(verb) && verb !== "request") return;
        if (!CLIENT_RECEIVER.test(receiver.getText()) && !CLIENT_TYPE.test(safeTypeText(receiver))) return;
        if (args.length && isCallable(args[args.length - 1]) && !Node.isObjectLiteralExpression(args[args.length - 1]!)) return;
        if (verb === "request") {
            // axios.request({ method, url, data, params }) / http.request("GET", url, options)
            if (Node.isObjectLiteralExpression(args[0])) {
                configNode = args[0];
                method = literalText(objectProp(configNode, "method"))?.toLowerCase() ?? "get";
                urlNode = objectProp(configNode, "url");
                bodyNode = objectProp(configNode, "data") ?? objectProp(configNode, "body");
            } else {
                method = literalText(args[0])?.toLowerCase();
                urlNode = args[1];
                configNode = args[2];
                bodyNode = objectProp(configNode, "body");
            }
        } else {
            method = verb === "all" ? "get" : verb;
            urlNode = args[0];
            if (["post", "put", "patch"].includes(verb)) {
                bodyNode = args[1];
                configNode = args[2];
            } else {
                configNode = args[1];
                bodyNode = objectProp(configNode, "data") ?? objectProp(configNode, "body");
            }
        }
    } else {
        return;
    }
    if (!method || !VERBS.includes(method)) return;
    const url = parseUrl(urlNode);
    if (!url) return;
    const fn = enclosingFunction(call);
    if (!fn) return;

    const httpMethod = method.toUpperCase() as HttpMethod;
    const cls = fn.getFirstAncestor((a) => Node.isClassDeclaration(a)) as ClassDeclaration | undefined;
    const fnName = handlerNameOf(fn);

    // El proyecto ya define esta ruta (servidor): el cliente se agrega como "Usado en".
    const existing = ctx.findRoute(httpMethod, url.path);
    if (existing) {
        if (existing.origin !== "client" && fnName) {
            const caller = `${cls?.getName() ? `${cls.getName()}.` : ""}${fnName}()`;
            const usedIn = (existing.usedIn ??= { symbol: `${existing.method} ${existing.path}`, callers: [], file: path.basename(existing.source.file) });
            if (!usedIn.callers.includes(caller)) usedIn.callers.push(caller);
        }
        return;
    }
    const group = groupName(cls?.getName() ?? path.basename(call.getSourceFile().getFilePath()));
    const ep = createEndpoint(ctx, {
        method: httpMethod,
        path: url.path,
        origin: "client",
        group,
        node: call,
        handler: fn,
        ...(fnName && { name: fnName }),
        docNode: docNodeOf(fn) ?? fn,
        ...(url.baseUrl && { baseUrl: url.baseUrl }),
    });
    if (!ep) return;

    // Tipos de los parámetros de ruta: se toman de los parámetros de la función con el mismo nombre.
    const fnParams = new Map(fn.getParameters().map((p) => [p.getName(), p]));
    for (const param of ep.params) {
        const p = fnParams.get(param.name);
        if (p) {
            const schema = ctx.builder.fromType(p.getType(), p);
            if (!isAnyLike(schema)) param.schema = schema;
        }
    }
    for (const q of url.query) addParam(ep, { name: q, in: "query", required: false, schema: { kind: "primitive", type: "string" } });

    // Query y headers desde la configuración: { params: { page, limit }, headers: { Authorization } }
    const paramsNode = objectProp(configNode, "params") ?? objectProp(configNode, "searchParams") ?? objectProp(configNode, "query");
    if (paramsNode) {
        const schema = ctx.builder.fromType(paramsNode.getType(), paramsNode);
        propertiesToParams(ctx, schema, "query").forEach((p) => addParam(ep, p));
    }
    const headersNode = objectProp(configNode, "headers");
    if (headersNode && Node.isObjectLiteralExpression(headersNode)) {
        for (const prop of headersNode.getProperties()) {
            if (!Node.isPropertyAssignment(prop) && !Node.isShorthandPropertyAssignment(prop)) continue;
            const name = prop.getName().replace(/^["']|["']$/g, "");
            if (/^content-type$/i.test(name)) continue;
            const init = Node.isPropertyAssignment(prop) ? prop.getInitializer() : undefined;
            const example = init ? literalText(init) : undefined;
            addParam(ep, { name, in: "header", required: true, schema: { kind: "primitive", type: "string" }, ...(example && { example }) });
        }
    }

    if (bodyNode && ["POST", "PUT", "PATCH", "DELETE"].includes(httpMethod)) {
        const schema = ctx.builder.fromType(bodyNode.getType(), bodyNode);
        if (!isUseless(schema)) ep.body = { contentType: "application/json", schema, example: exampleFrom(ctx, schema, bodyNode) };
    }

    // Respuesta: genérico de la llamada (axios.get<T>) o tipo de retorno de la función.
    const generic = call.getTypeArguments()[0];
    let schema: Schema | undefined = generic ? ctx.builder.fromType(generic.getType(), generic) : undefined;
    if (isUseless(schema)) schema = ctx.builder.fromType(unwrapResponseType(fn.getReturnType()), fn);
    if (!isUseless(schema)) addResponse(ep, { status: "200", description: "", contentType: "application/json", schema: schema!, example: ctx.exampleText(schema!) });

    const usedIn = ctx.usedIn(docNodeOf(fn) ?? fn);
    if (usedIn && usedIn.symbol !== "anonymous") ep.usedIn = usedIn;
    finish(ctx, ep, fn);
}
