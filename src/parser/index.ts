import path from "node:path";
import fs from "fs-extra";
import {
    type ArrowFunction,
    type ClassDeclaration,
    type FunctionDeclaration,
    type FunctionExpression,
    Node,
    type ParameterDeclaration,
    Project,
    type SourceFile,
    ts,
    type Type,
} from "ts-morph";
import type { LanguageAnalyzer } from "../analyzers.js";
import { resolveFromRoot, type TsDocGenConfig } from "../config.js";
import { normalizeMd, renderInlineMarkdown, renderMarkdown } from "../markdown.js";
import type {
    BodyDoc,
    EndpointDoc,
    FnParamDoc,
    HttpMethod,
    LinkRef,
    MemberDoc,
    ModuleDoc,
    ParamDoc,
    ParamLocation,
    ResponseDoc,
    ReturnDoc,
    Schema,
    SymbolDoc,
    UsedIn,
} from "../types.js";
import { buildEndpointFlow } from "./flows.js";
import { detectFrameworkEndpoints } from "./frameworks.js";
import { describeClass, describeFunction, describeModel, instanceName, resultName } from "./infer.js";
import {
    getTag,
    getTags,
    hasTag,
    parseExampleValue,
    parseJsDoc,
    parseParamTag,
    type ParsedJsDoc,
    splitTypeExpression,
    stripFence,
    typeExpressionToSchema,
} from "./jsdoc.js";
import { isModelDeclaration, readJsDoc, SchemaBuilder } from "./schema.js";

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const PARAM_TAGS: Record<string, ParamLocation> = {
    query: "query",
    queryparam: "query",
    path: "path",
    pathparam: "path",
    header: "header",
    cookie: "cookie",
};
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

type FunctionLike = FunctionDeclaration | ArrowFunction | FunctionExpression;

/** Analizador incluido para TypeScript y JavaScript (ESM y CommonJS). */
export const typescriptAnalyzer: LanguageAnalyzer = {
    name: "typescript",
    extensions: EXTENSIONS,
    async analyze({ config, files, warnings }) {
        const tsconfigPath = config.tsconfig ? resolveFromRoot(config, config.tsconfig) : undefined;
        const jsOptions = { allowJs: true, checkJs: false, noEmit: true };
        const project =
            tsconfigPath && (await fs.pathExists(tsconfigPath))
                ? new Project({ tsConfigFilePath: tsconfigPath, skipAddingFilesFromTsConfig: true, compilerOptions: jsOptions })
                : new Project({
                      compilerOptions: {
                          ...jsOptions,
                          strict: true,
                          target: ts.ScriptTarget.ES2022,
                          module: ts.ModuleKind.ESNext,
                          moduleResolution: ts.ModuleResolutionKind.Bundler,
                          jsx: ts.JsxEmit.Preserve,
                          experimentalDecorators: true,
                      },
                  });

        project.addSourceFilesAtPaths(files);
        project.resolveSourceFileDependencies();

        const included = new Set(files.map(normPath));
        const sourceFiles = project
            .getSourceFiles()
            .filter((sf) => included.has(normPath(sf.getFilePath())))
            .sort((a, b) => a.getFilePath().localeCompare(b.getFilePath()));

        const builder = new SchemaBuilder(project, config.root, config.reference);
        const ctx = new ParseContext(config, builder, warnings, included);

        for (const sf of sourceFiles) ctx.collectEndpoints(sf);
        if (config.frameworks) detectFrameworkEndpoints(ctx, sourceFiles);
        if (config.reference) for (const sf of sourceFiles) ctx.collectSymbols(sf);
        if (config.allModels) for (const sf of sourceFiles) ctx.collectModels(sf);

        ctx.collectInterfaceMembers();
        builder.finalizeModels();
        ctx.resolveCalls();
        ctx.buildFlows();
        ctx.linkModels();
        if (config.infer) ctx.describeModels();

        return {
            endpoints: ctx.endpoints,
            models: [...builder.models.values()],
            symbols: ctx.symbols,
            modules: config.modules ? ctx.buildModules(sourceFiles) : [],
        };
    },
};

interface CallTarget {
    ref: LinkRef;
    sink?: { calledBy?: LinkRef[] };
}

interface CallSite {
    owner: Node;
    self: LinkRef;
    sink: { calls?: LinkRef[] };
}

export class ParseContext {
    readonly endpoints: EndpointDoc[] = [];
    readonly symbols: SymbolDoc[] = [];
    /** Nodos que ya generaron un endpoint, para enlazarlos desde la referencia de clases. */
    private readonly endpointByNode = new Map<Node, string>();
    private readonly usedIds = new Set<string>();
    private readonly routes = new Set<string>();
    /** Declaraciones documentadas a las que se puede enlazar desde una llamada. */
    private readonly targets = new Map<Node, CallTarget>();
    /** Cuerpos de función cuyo contenido se recorre para construir el grafo de llamadas. */
    private readonly callSites: CallSite[] = [];
    private readonly endpointHandlers: { ep: EndpointDoc; node: Node }[] = [];
    private readonly classes: { decl: ClassDeclaration; ref: LinkRef }[] = [];
    private readonly flowSources: { ep: EndpointDoc; handler: Node | undefined; middlewares: Node[] }[] = [];

    constructor(
        readonly config: TsDocGenConfig,
        readonly builder: SchemaBuilder,
        readonly warnings: string[],
        private readonly included: Set<string>,
    ) {}

    get lang(): "es" | "en" {
        return this.config.lang;
    }

    uniqueId(base: string): string {
        let id = slugify(base) || "item";
        for (let i = 2; this.usedIds.has(id); i++) id = `${slugify(base)}-${i}`;
        this.usedIds.add(id);
        return id;
    }

    isIncluded(sf: SourceFile): boolean {
        return this.included.has(normPath(sf.getFilePath()));
    }

    hasRoute(method: string, routePath: string): boolean {
        return this.routes.has(routeKey(method, routePath));
    }

    findRoute(method: string, routePath: string): EndpointDoc | undefined {
        const key = routeKey(method, routePath);
        return this.endpoints.find((e) => routeKey(e.method, e.path) === key);
    }

    /** Registra un endpoint. `handler` es la función que lo implementa (para el grafo de llamadas). */
    addEndpoint(ep: EndpointDoc, handler?: Node, middlewares: Node[] = []): void {
        this.endpoints.push(ep);
        this.routes.add(routeKey(ep.method, ep.path));
        if (handler) this.endpointHandlers.push({ ep, node: handler });
        if (handler || middlewares.length) this.flowSources.push({ ep, handler, middlewares });
    }

    /** Enlace documentado para una declaración (función, método, clase…), si existe. */
    refFor(node: Node): LinkRef | undefined {
        return this.targets.get(node)?.ref ?? (isFunctionValue(node) ? this.targets.get(node.getParentOrThrow())?.ref : undefined);
    }

    buildFlows(): void {
        for (const { ep, handler, middlewares } of this.flowSources) {
            if (ep.origin === "client") continue;
            const flow = buildEndpointFlow(this, ep, middlewares, handler);
            if (flow) ep.flow = flow;
        }
    }

    exampleText(schema: Schema): string {
        return toExampleText(this.builder.example(schema));
    }

    location(node: Node): { file: string; line: number } {
        return { file: this.builder.relative(node.getSourceFile().getFilePath()), line: node.getStartLineNumber() };
    }

    // ───────────────────────────── Endpoints (JSDoc) ─────────────────────────────

    collectEndpoints(sf: SourceFile): void {
        sf.forEachDescendant((node) => {
            if (
                !Node.isFunctionDeclaration(node) &&
                !Node.isMethodDeclaration(node) &&
                !Node.isVariableDeclaration(node) &&
                !Node.isPropertyDeclaration(node) &&
                !Node.isPropertyAssignment(node) &&
                !Node.isPropertySignature(node) &&
                !Node.isMethodSignature(node)
            ) {
                return;
            }
            const doc = readJsDoc(node);
            if (!doc) return;
            for (const tag of getTags(doc, "endpoint", "route", "api")) {
                const endpoint = this.buildEndpoint(node, doc, tag.text, sf);
                if (!endpoint) continue;
                this.addEndpoint(endpoint, functionLike(node) ?? undefined);
                this.endpointByNode.set(node, endpoint.id);
                this.targets.set(node, { ref: { label: `${endpoint.method} ${endpoint.path}`, id: endpoint.id, kind: "endpoint" } });
            }
        });
    }

    private buildEndpoint(node: Node, doc: ParsedJsDoc, routeText: string, sf: SourceFile): EndpointDoc | undefined {
        const m = /^([A-Za-z]+)\s+(\S+)/.exec(routeText.trim());
        const method = m?.[1]?.toUpperCase() as HttpMethod | undefined;
        if (!m || !method || !METHODS.includes(method)) {
            this.warnings.push(`${this.loc(node)}: @endpoint inválido "${routeText}" (usa "@endpoint GET /ruta")`);
            return undefined;
        }
        const routePath = m[2]!;
        const classDoc = this.parentClassDoc(node);
        const fileDoc = this.fileDoc(sf);
        const inherited = (name: string) => getTag(doc, name) ?? (classDoc && getTag(classDoc, name)) ?? (fileDoc && getTag(fileDoc, name));

        // Título: @summary explícito, o la primera línea de la descripción.
        let title = getTag(doc, "summary", "title")?.text;
        let description = doc.description;
        if (!title) {
            const [first, ...rest] = description.split("\n");
            title = first?.trim() || `${method} ${routePath}`;
            description = rest.join("\n").trim();
        }
        const extra = getTag(doc, "description")?.text;
        if (extra) description = [description, extra].filter(Boolean).join("\n\n");

        const endpoint: EndpointDoc = {
            id: this.uniqueId(`${method}-${routePath}`),
            kind: "endpoint",
            title,
            method,
            path: routePath,
            group: inherited("group")?.text || inherited("tag")?.text || "Endpoints",
            order: Number(getTag(doc, "order")?.text ?? 0) || 0,
            params: [],
            responses: [],
            tags: getTags(doc, "tags").flatMap((t) => t.text.split(/[\s,]+/).filter(Boolean)),
            origin: "jsdoc",
            source: this.location(node),
        };
        if (description) {
            endpoint.descriptionMd = normalizeMd(description)!;
            endpoint.description = renderMarkdown(description)!;
        }
        if (hasTag(doc, "deprecated")) endpoint.deprecated = true;
        // @public / @noauth → sin autenticación; @security bearer apiKey → esquemas concretos
        if (hasTag(doc, "public", "noauth", "noAuth")) endpoint.security = [];
        else {
            const sec = getTag(doc, "security", "auth") ?? (classDoc && getTag(classDoc, "security", "auth")) ?? (fileDoc && getTag(fileDoc, "security", "auth"));
            if (sec) endpoint.security = sec.text.split(/[\s,]+/).filter(Boolean);
        }
        const baseUrl = inherited("baseUrl")?.text;
        if (baseUrl) endpoint.baseUrl = baseUrl.replace(/\/$/, "");

        // Parámetros
        for (const tag of doc.tags) {
            const location = PARAM_TAGS[tag.name.toLowerCase()];
            if (!location) continue;
            const param = this.buildParam(tag.text, location);
            if (param) endpoint.params.push(param);
            else this.warnings.push(`${this.loc(node)}: no se pudo leer @${tag.name} "${tag.text}"`);
        }
        // Parámetros de ruta declarados como {id} o :id sin etiqueta
        for (const name of extractPathParams(routePath)) {
            if (!endpoint.params.some((p) => p.in === "path" && p.name === name)) {
                endpoint.params.unshift({ name, in: "path", required: true, schema: { kind: "primitive", type: "string" } });
            }
        }

        // Body
        const bodyTag = getTag(doc, "body", "requestBody");
        const examples = this.collectExamples(doc);
        if (bodyTag) {
            const { type, rest } = splitTypeExpression(bodyTag.text);
            const body: BodyDoc = { contentType: getTag(doc, "contentType", "consumes")?.text || "application/json" };
            if (type) body.schema = this.typeToSchema(type);
            const desc = renderInlineMarkdown(rest.replace(/^-\s*/, ""));
            if (desc) body.description = desc;
            const example = examples.get("body") ?? examples.get("request");
            if (example !== undefined) body.example = example;
            else if (body.schema) body.example = this.exampleText(body.schema);
            endpoint.body = body;
        }

        // Respuestas
        for (const tag of getTags(doc, "response", "returns", "return")) {
            if (tag.name !== "response" && !/^\d{3}\b/.test(tag.text)) continue;
            const response = this.buildResponse(tag.text, examples, getTag(doc, "produces")?.text);
            if (response) endpoint.responses.push(response);
        }
        // Si hay ejemplos con código pero sin @response, se crea la respuesta igualmente.
        for (const [key, example] of examples) {
            if (/^\d{3}$/.test(key) && !endpoint.responses.some((r) => r.status === key)) {
                endpoint.responses.push({ status: key, description: "", contentType: "application/json", example });
            }
        }
        if (!endpoint.responses.length) {
            const fn = functionLike(node);
            const inferred = fn && this.responseFromType(fn.getReturnType(), fn);
            if (inferred) endpoint.responses.push(inferred);
        }
        endpoint.responses.sort((a, b) => a.status.localeCompare(b.status));

        const usedIn = this.usedIn(node, doc);
        if (usedIn) endpoint.usedIn = usedIn;
        return endpoint;
    }

    private buildParam(text: string, location: ParamLocation): ParamDoc | undefined {
        const parsed = parseParamTag(text);
        if (!parsed) return undefined;
        const schema: Schema = parsed.type ? this.typeToSchema(parsed.type) : { kind: "primitive", type: "string" };
        const param: ParamDoc = {
            name: parsed.name,
            in: location,
            schema,
            required: location === "path" ? true : !parsed.optional,
        };
        if (parsed.description) {
            param.descriptionMd = normalizeMd(parsed.description)!;
            param.description = renderInlineMarkdown(parsed.description)!;
        }
        const { attrs } = parsed;
        if (attrs.example !== undefined) param.example = attrs.example;
        if (attrs.pattern !== undefined) param.pattern = attrs.pattern;
        if (attrs.format !== undefined) param.format = attrs.format;
        if (attrs.default !== undefined || parsed.default !== undefined) param.default = attrs.default ?? parsed.default!;
        if ("deprecated" in attrs) param.deprecated = attrs.deprecated !== "false";
        return param;
    }

    private buildResponse(text: string, examples: Map<string, string>, produces?: string): ResponseDoc | undefined {
        const m = /^(\d{3}|default)\s*/.exec(text);
        const status = m?.[1] ?? "200";
        const afterStatus = m ? text.slice(m[0].length) : text;
        const { type, rest } = splitTypeExpression(afterStatus);
        const response: ResponseDoc = {
            status,
            description: rest.replace(/^-\s*/, "").trim(),
            contentType: produces || "application/json",
        };
        if (type) response.schema = this.typeToSchema(type);
        const example = examples.get(status);
        if (example !== undefined) response.example = example;
        else if (response.schema) response.example = this.exampleText(response.schema);
        return response;
    }

    /** `@example 200`, `@example body`, `@example request` seguidos del contenido. */
    private collectExamples(doc: ParsedJsDoc): Map<string, string> {
        const out = new Map<string, string>();
        for (const tag of getTags(doc, "example")) {
            const m = /^(\d{3}|body|request|response)\b[^\n]*\n?/.exec(tag.text);
            const key = m ? (m[1] === "response" ? "200" : m[1]!) : "200";
            const content = stripFence(m ? tag.text.slice(m[0].length) : tag.text);
            if (!content.trim()) continue;
            out.set(key, toExampleText(parseExampleValue(content)));
        }
        return out;
    }

    /** Respuesta 200 a partir de un tipo (normalmente el de retorno, `Promise<T>` se desenvuelve). */
    responseFromType(type: Type, node: Node, status = "200"): ResponseDoc | undefined {
        const schema = this.builder.fromType(type, node);
        if (schema.kind === "primitive" && ["any", "void", "unknown", "never"].includes(schema.type) && !schema.label) return undefined;
        if (schema.kind === "primitive" && schema.type === "any") return undefined;
        return { status, description: "", contentType: "application/json", schema, example: this.exampleText(schema) };
    }

    private typeToSchema(expr: string): Schema {
        return typeExpressionToSchema(expr, this.builder.resolveName);
    }

    private parentClassDoc(node: Node): ParsedJsDoc | undefined {
        const cls = node.getFirstAncestor((a) => Node.isClassDeclaration(a) || Node.isInterfaceDeclaration(a));
        if (cls) return readJsDoc(cls);
        const obj = node.getFirstAncestor((a) => Node.isVariableDeclaration(a));
        return obj && obj !== node ? readJsDoc(obj) : undefined;
    }

    /** Un bloque `@packageDocumentation`/`@module` al inicio del archivo aplica a todo el archivo. */
    fileDoc(sf: SourceFile): ParsedJsDoc | undefined {
        const text = sf.getFullText();
        const m = /^\s*(?:#![^\n]*\n\s*)?(\/\*\*[\s\S]*?\*\/)/.exec(text);
        if (!m || !/@(packageDocumentation|module|file|fileoverview)\b/.test(m[1]!)) return undefined;
        return parseJsDoc(m[1]!);
    }

    /**
     * "Usado en": busca quién llama a la función/método que documenta el endpoint.
     * Se puede sobreescribir con `@usedIn texto`.
     */
    usedIn(node: Node, doc?: ParsedJsDoc): UsedIn | undefined {
        const manual = doc && getTag(doc, "usedIn", "usedin");
        const nameNode = getNameNode(node);
        const symbol = nameNode?.getText() ?? "anonymous";
        const file = path.basename(node.getSourceFile().getFilePath());
        if (manual) return { symbol, callers: manual.text.split(/\s*,\s*/).filter(Boolean), file };
        if (!nameNode || !Node.isReferenceFindable(nameNode)) return { symbol, callers: [], file };

        const callers = new Set<string>();
        try {
            for (const ref of nameNode.findReferencesAsNodes()) {
                if (ref.getSourceFile().isInNodeModules()) continue;
                const owner = ref.getFirstAncestor(
                    (a) =>
                        Node.isFunctionDeclaration(a) ||
                        Node.isMethodDeclaration(a) ||
                        Node.isArrowFunction(a) ||
                        Node.isFunctionExpression(a) ||
                        Node.isConstructorDeclaration(a),
                );
                if (!owner || owner === node || owner.getParent() === node) continue;
                const name = callerName(owner);
                if (name && name !== symbol) callers.add(name);
            }
        } catch {
            // Algunas referencias no se pueden resolver (archivos fuera del proyecto, etc.)
        }
        return { symbol, callers: [...callers].slice(0, 8), file };
    }

    // ───────────────────────────── Referencia ─────────────────────────────

    collectSymbols(sf: SourceFile): void {
        const exported = new Map<Node, string>();
        for (const [name, decls] of sf.getExportedDeclarations()) {
            for (const exportedDecl of decls) {
                let d: Node = exportedDecl;
                // CommonJS: module.exports = { a, b: c } apunta a la declaración real.
                if (Node.isShorthandPropertyAssignment(d)) d = d.getValueSymbol()?.getDeclarations()[0] ?? d;
                else if (Node.isPropertyAssignment(d)) {
                    const init = d.getInitializer();
                    if (init && Node.isIdentifier(init)) d = init.getSymbol()?.getDeclarations()[0] ?? d;
                }
                if (d.getSourceFile() === sf && !exported.has(d)) exported.set(d, name);
            }
        }
        // Archivos sin exports (scripts): se documenta su contenido de primer nivel.
        const isScript = exported.size === 0 && !sf.getStatements().some((s) => Node.isExportAssignment(s));
        const nameFor = (node: Node, fallback: string | undefined) => {
            const n = exported.get(node);
            return n && n !== "default" ? n : fallback ?? defaultExportName(sf);
        };

        for (const stmt of sf.getStatements()) {
            if (Node.isFunctionDeclaration(stmt)) {
                if (stmt.isOverload() || this.endpointByNode.has(stmt)) continue;
                if (!exported.has(stmt) && !isScript) continue;
                if (isHidden(readJsDoc(stmt))) continue;
                this.symbols.push(this.functionDoc(stmt, nameFor(stmt, stmt.getName()), readJsDoc(stmt), sf, stmt));
            } else if (Node.isClassDeclaration(stmt)) {
                if (!exported.has(stmt) && !isScript) continue;
                if (isHidden(readJsDoc(stmt))) continue;
                // Las clases solo de datos van a Modelos.
                if (!stmt.getMethods().length && !stmt.getConstructors().length && this.config.allModels) continue;
                this.symbols.push(this.classDoc(stmt, nameFor(stmt, stmt.getName()), sf));
            } else if (Node.isVariableStatement(stmt)) {
                for (const decl of stmt.getDeclarations()) {
                    if (!exported.has(decl) && !(isScript && stmt.getDeclarationKind() === "const")) continue;
                    if (this.endpointByNode.has(decl)) continue;
                    const doc = readJsDoc(decl);
                    if (isHidden(doc)) continue;
                    const init = decl.getInitializer();
                    if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
                        this.symbols.push(this.functionDoc(init, decl.getName(), doc, sf, decl));
                    } else if (exported.has(decl)) {
                        const v = this.variableDoc(decl, doc, sf, stmt.getDeclarationKind());
                        if (v) this.symbols.push(v);
                    }
                }
            } else if (Node.isExpressionStatement(stmt)) {
                // CommonJS: exports.foo = function () {} / module.exports.foo = () => {}
                const expr = stmt.getExpression();
                if (!Node.isBinaryExpression(expr) || expr.getOperatorToken().getKind() !== ts.SyntaxKind.EqualsToken) continue;
                const left = expr.getLeft();
                const right = expr.getRight();
                if (!Node.isPropertyAccessExpression(left) || !/^(module\.)?exports\./.test(left.getText())) continue;
                if (!Node.isArrowFunction(right) && !Node.isFunctionExpression(right)) continue;
                this.symbols.push(this.functionDoc(right, left.getName(), readJsDoc(stmt), sf, stmt));
            } else if (Node.isExportAssignment(stmt)) {
                // export default () => {} / module.exports = function () {}
                const expr = stmt.getExpression();
                if (Node.isArrowFunction(expr) || Node.isFunctionExpression(expr)) {
                    this.symbols.push(this.functionDoc(expr, defaultExportName(sf), readJsDoc(stmt), sf, stmt));
                }
            }
        }
    }

    private functionDoc(fn: FunctionLike, name: string, doc: ParsedJsDoc | undefined, sf: SourceFile, anchor: Node): SymbolDoc {
        const params = this.fnParams(fn, doc);
        const returns = this.fnReturns(fn, doc);
        const isAsync = fn.isAsync();
        const generics = Node.isFunctionDeclaration(fn) ? typeParamsText(fn) : "";
        const signature = `${isAsync ? "async " : ""}function ${name}${generics}(${params.map(paramSignature).join(", ")}): ${returns.type}`;
        const docThrows = doc ? getTags(doc, "throws", "throw", "exception").map((t) => renderInlineMarkdown(t.text) ?? t.text) : [];
        const docExamples = doc ? getTags(doc, "example").map((t) => stripFence(t.text)) : [];

        const symbol: SymbolDoc = {
            id: this.uniqueId(`fn-${name}`),
            kind: "function",
            name,
            group: (doc && getTag(doc, "group", "category")?.text) || (this.lang === "es" ? "Funciones" : "Functions"),
            signature,
            params,
            returns,
            throws: docThrows.length || !this.config.infer ? docThrows : this.inferThrows(fn),
            examples: docExamples,
            members: [],
            see: doc ? getTags(doc, "see").map((t) => t.text) : [],
            isAsync,
            module: this.builder.relative(sf.getFilePath()),
            source: this.location(anchor),
        };
        this.applyCommonDoc(symbol, doc);
        if (this.config.infer) {
            if (!symbol.description) this.setAutoDescription(symbol, describeFunction(name, params, returns, isAsync, this.lang));
            if (!symbol.examples.length) {
                symbol.examples = [this.exampleCall(name, params, returns, isAsync)];
                symbol.autoExample = true;
            }
        }
        const ref: LinkRef = { label: `${name}()`, id: symbol.id, kind: "function" };
        this.registerTarget([anchor, fn], ref, symbol);
        this.callSites.push({ owner: fn, self: ref, sink: symbol });
        return symbol;
    }

    private variableDoc(
        decl: import("ts-morph").VariableDeclaration,
        doc: ParsedJsDoc | undefined,
        sf: SourceFile,
        kind: string,
    ): SymbolDoc | undefined {
        const init = decl.getInitializer();
        const type = decl.getType();
        // Instancias de librerías sin tipo (express(), Router()…) no aportan nada.
        if (init && (Node.isCallExpression(init) || Node.isNewExpression(init)) && type.isAny()) return undefined;
        const typeText = decl.getTypeNode()?.getText() ?? type.getText(decl, ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope);
        const name = decl.getName();
        let value = init?.getText();
        if (value && value.length > 600) value = value.slice(0, 600) + "\n// …";
        const symbol: SymbolDoc = {
            id: this.uniqueId(`var-${name}`),
            kind: "variable",
            name,
            group: (doc && getTag(doc, "group", "category")?.text) || (this.lang === "es" ? (kind === "const" ? "Constantes" : "Variables") : kind === "const" ? "Constants" : "Variables"),
            signature: `${kind} ${name}: ${typeText}`,
            params: [],
            returns: { type: typeText, schema: this.builder.fromType(type, decl) },
            throws: [],
            examples: doc ? getTags(doc, "example").map((t) => stripFence(t.text)) : [],
            members: [],
            see: doc ? getTags(doc, "see").map((t) => t.text) : [],
            isAsync: false,
            module: this.builder.relative(sf.getFilePath()),
            source: this.location(decl),
            ...(value && { value }),
        };
        this.applyCommonDoc(symbol, doc);
        this.registerTarget([decl], { label: name, id: symbol.id, kind: "variable" });
        return symbol;
    }

    private classDoc(cls: ClassDeclaration, name: string, sf: SourceFile): SymbolDoc {
        const doc = readJsDoc(cls);
        const id = this.uniqueId(`class-${name}`);
        const members: MemberDoc[] = [];
        const classRef: LinkRef = { label: name, id, kind: "class" };
        const memberRef = (m: string): LinkRef => ({ label: `${name}.${m}()`, id, anchor: `member-${m}`, kind: "method" });
        let ctorParams: FnParamDoc[] = [];

        for (const ctor of cls.getConstructors()) {
            if (ctor.isOverload()) continue;
            const cdoc = readJsDoc(ctor);
            const params = this.fnParams(ctor, cdoc);
            ctorParams = params;
            const member: MemberDoc = {
                name: "constructor",
                kind: "constructor",
                signature: `new ${name}(${params.map(paramSignature).join(", ")})`,
                params,
                isStatic: false,
                isAsync: false,
                visibility: "public",
                ...(cdoc?.description && { description: renderMarkdown(cdoc.description)! }),
            };
            members.push(member);
            this.callSites.push({ owner: ctor, self: { label: `new ${name}()`, id, anchor: "member-constructor", kind: "method" }, sink: member });
        }
        for (const prop of cls.getProperties()) {
            const visibility = memberVisibility(prop);
            if (!visibility || prop.getName().startsWith("#")) continue;
            const pdoc = readJsDoc(prop);
            if (isHidden(pdoc)) continue;
            const type = prop.getTypeNode()?.getText() ?? prop.getType().getText(prop);
            members.push({
                name: prop.getName(),
                kind: "property",
                signature: `${prop.isStatic() ? "static " : ""}${prop.isReadonly() ? "readonly " : ""}${prop.getName()}${prop.hasQuestionToken() ? "?" : ""}: ${type}`,
                params: [],
                isStatic: prop.isStatic(),
                isAsync: false,
                visibility,
                ...(pdoc?.description && { description: renderMarkdown(pdoc.description)! }),
                ...(pdoc && hasTag(pdoc, "deprecated") && { deprecated: true }),
            });
        }
        for (const getter of cls.getGetAccessors()) {
            const visibility = memberVisibility(getter);
            if (!visibility || getter.getName().startsWith("#")) continue;
            const gdoc = readJsDoc(getter);
            if (isHidden(gdoc)) continue;
            const returns = this.fnReturns(getter, gdoc);
            const hasSetter = !!getter.getSetAccessor();
            members.push({
                name: getter.getName(),
                kind: "getter",
                signature: `${getter.isStatic() ? "static " : ""}${hasSetter ? "" : "readonly "}${getter.getName()}: ${returns.type}`,
                params: [],
                returns,
                isStatic: getter.isStatic(),
                isAsync: false,
                visibility,
                ...(gdoc?.description && { description: renderMarkdown(gdoc.description)! }),
            });
        }
        for (const method of cls.getMethods()) {
            const visibility = memberVisibility(method);
            if (!visibility || method.isOverload() || method.getName().startsWith("#")) continue;
            const mdoc = readJsDoc(method);
            if (isHidden(mdoc)) continue;
            const params = this.fnParams(method, mdoc);
            const returns = this.fnReturns(method, mdoc);
            const endpointId = this.endpointByNode.get(method);
            let description = mdoc?.description;
            // Si el método es un endpoint, la primera línea es el título del endpoint.
            if (endpointId && description && !getTag(mdoc!, "summary", "title")) description = description.split("\n")[0];
            const docThrows = mdoc ? getTags(mdoc, "throws", "throw", "exception").map((t) => renderInlineMarkdown(t.text) ?? t.text) : [];
            const throws = docThrows.length || !this.config.infer ? docThrows : this.inferThrows(method);
            const member: MemberDoc = {
                name: method.getName(),
                kind: "method",
                signature: `${method.isStatic() ? "static " : ""}${method.isAsync() ? "async " : ""}${method.getName()}${typeParamsText(method)}(${params.map(paramSignature).join(", ")}): ${returns.type}`,
                params,
                returns,
                isStatic: method.isStatic(),
                isAsync: method.isAsync(),
                visibility,
                ...(description && { description: renderMarkdown(description)! }),
                ...(mdoc && hasTag(mdoc, "deprecated") && { deprecated: true }),
                ...(endpointId && { endpointId }),
                ...(throws.length && { throws }),
            };
            if (!member.description && this.config.infer) {
                const md = describeFunction(method.getName(), params, returns, method.isAsync(), this.lang);
                if (md) {
                    member.description = renderMarkdown(md)!;
                    member.auto = true;
                }
            }
            members.push(member);
            const ref = memberRef(method.getName());
            this.registerTarget([method], ref, member);
            this.callSites.push({ owner: method, self: ref, sink: member });
        }

        const heritage: string[] = [];
        const ext = cls.getExtends();
        if (ext) heritage.push(`extends ${ext.getText()}`);
        const impl = cls.getImplements();
        if (impl.length) heritage.push(`implements ${impl.map((i) => i.getText()).join(", ")}`);

        const symbol: SymbolDoc = {
            id,
            kind: "class",
            name,
            group: (doc && getTag(doc, "group", "category")?.text) || (this.lang === "es" ? "Clases" : "Classes"),
            signature: `${cls.isAbstract() ? "abstract " : ""}class ${name}${typeParamsText(cls)}${heritage.length ? " " + heritage.join(" ") : ""}`,
            params: [],
            throws: [],
            examples: doc ? getTags(doc, "example").map((t) => stripFence(t.text)) : [],
            members,
            see: doc ? getTags(doc, "see").map((t) => t.text) : [],
            isAsync: false,
            module: this.builder.relative(sf.getFilePath()),
            source: this.location(cls),
        };
        this.applyCommonDoc(symbol, doc);
        if (this.config.infer) {
            const methods = members.filter((m) => m.kind === "method");
            if (!symbol.description) {
                this.setAutoDescription(
                    symbol,
                    describeClass(
                        {
                            methods: methods.length,
                            properties: members.filter((m) => m.kind === "property" || m.kind === "getter").length,
                            heritage,
                            ctorParams,
                            abstract: cls.isAbstract(),
                        },
                        this.lang,
                    ),
                );
            }
            if (!symbol.examples.length && !cls.isAbstract()) {
                symbol.examples = [this.classExample(name, ctorParams, methods)];
                symbol.autoExample = true;
            }
        }
        this.registerTarget([cls], classRef, symbol);
        this.classes.push({ decl: cls, ref: classRef });
        return symbol;
    }

    private applyCommonDoc(symbol: SymbolDoc, doc: ParsedJsDoc | undefined): void {
        if (!doc) return;
        if (doc.description) {
            symbol.descriptionMd = normalizeMd(doc.description)!;
            symbol.description = renderMarkdown(doc.description)!;
        }
        if (hasTag(doc, "deprecated")) symbol.deprecated = true;
        const since = getTag(doc, "since")?.text;
        if (since) symbol.since = since;
    }

    private setAutoDescription(target: { description?: string; descriptionMd?: string; auto?: boolean }, md: string): void {
        if (!md) return;
        target.descriptionMd = md;
        target.description = renderMarkdown(md)!;
        target.auto = true;
    }

    fnParams(fn: { getParameters(): ParameterDeclaration[] }, doc: ParsedJsDoc | undefined): FnParamDoc[] {
        const docs = new Map<string, string>();
        for (const tag of doc ? getTags(doc, "param") : []) {
            const p = parseParamTag(tag.text);
            if (p) docs.set(p.name.replace(/^\.\.\./, ""), p.description);
        }
        return fn.getParameters().map((p) => {
            const name = p.getName();
            const out: FnParamDoc = {
                name: p.isRestParameter() ? `...${name}` : name,
                type: p.getTypeNode()?.getText() ?? p.getType().getText(p),
                optional: p.isOptional(),
                schema: this.builder.fromType(p.getType(), p),
            };
            const init = p.getInitializer()?.getText();
            if (init) out.default = init;
            const d = renderInlineMarkdown(docs.get(name));
            if (d) out.description = d;
            return out;
        });
    }

    fnReturns(fn: { getReturnTypeNode(): Node | undefined; getReturnType(): Type } & Node, doc: ParsedJsDoc | undefined): ReturnDoc {
        const retType = fn.getReturnType();
        const type = fn.getReturnTypeNode()?.getText() ?? retType.getText(fn, ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope);
        const tag = doc && getTag(doc, "returns", "return");
        const description = tag && !/^\d{3}\b/.test(tag.text) ? renderInlineMarkdown(splitTypeExpression(tag.text).rest) : undefined;
        const out: ReturnDoc = { type, schema: this.builder.fromType(retType, fn) };
        if (description) out.description = description;
        return out;
    }

    /** `throw new X("msg")` dentro del cuerpo → lista de excepciones. */
    private inferThrows(fn: Node): string[] {
        const out = new Set<string>();
        fn.forEachDescendant((n, traversal) => {
            // Ojo: traversal.skip() devuelve un valor y retornarlo detendría todo el recorrido.
            if (n !== fn && (Node.isFunctionDeclaration(n) || Node.isClassDeclaration(n))) {
                traversal.skip();
                return;
            }
            if (!Node.isThrowStatement(n)) return;
            const e = n.getExpression();
            // Solo errores construidos aquí; un `throw err` que relanza no aporta información.
            if (Node.isNewExpression(e) || Node.isCallExpression(e)) {
                const cls = e.getExpression().getText();
                const arg = e.getArguments()[0];
                const msg = arg && (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg)) ? arg.getLiteralText() : undefined;
                const label = Node.isCallExpression(e) ? `${cls}()` : cls;
                const name = this.builder.findDeclaration(cls) ? `[\`${label}\`](#/ref/${cls})` : `\`${label}\``;
                out.add(msg ? `${name} — ${msg}` : name);
            }
        });
        return [...out].slice(0, 10).map((md) => renderInlineMarkdown(md) ?? md);
    }

    private argList(params: FnParamDoc[]): string {
        return params
            .filter((p) => !p.optional && !p.default && !p.name.startsWith("..."))
            .map((p) =>
                p.schema?.kind === "primitive" && p.schema.classRef
                    ? instanceName(p.schema.classRef)
                    : jsLiteral(p.schema ? this.builder.example(p.schema, 0, new Set(), p.name) : null),
            )
            .join(", ");
    }

    private exampleCall(name: string, params: FnParamDoc[], returns: ReturnDoc, isAsync: boolean, receiver?: string, used = new Set<string>()): string {
        const call = `${receiver ? `${receiver}.` : ""}${name}(${this.argList(params)})`;
        const awaited = isAsync || /^Promise</.test(returns.type) ? "await " : "";
        const s = returns.schema;
        const isVoid = !s || (s.kind === "primitive" && ["void", "never"].includes(s.type));
        if (isVoid) return `${awaited}${call};`;
        let variable = resultName(name);
        for (let i = 2; used.has(variable); i++) variable = `${resultName(name)}${i}`;
        used.add(variable);
        return `const ${variable} = ${awaited}${call};`;
    }

    private classExample(name: string, ctorParams: FnParamDoc[], methods: MemberDoc[]): string {
        const inst = instanceName(name);
        const lines = [`const ${inst} = new ${name}(${this.argList(ctorParams)});`];
        const used = new Set([inst]);
        const sample = methods.filter((m) => !m.isStatic && m.visibility === "public").slice(0, 2);
        for (const m of sample) lines.push(this.exampleCall(m.name, m.params, m.returns ?? { type: "void" }, m.isAsync, inst, used));
        return lines.join("\n");
    }

    // ───────────────────────────── Modelos ─────────────────────────────

    collectModels(sf: SourceFile): void {
        for (const stmt of sf.getStatements()) {
            if (!isModelDeclaration(stmt)) continue;
            if (!stmt.isExported()) continue;
            // Las clases con métodos ya aparecen en Referencia; solo las de datos van a Modelos.
            if (Node.isClassDeclaration(stmt) && (stmt.getMethods().length || stmt.getConstructors().length) && this.config.reference) continue;
            if (isHidden(readJsDoc(stmt))) continue;
            this.builder.registerModel(stmt);
        }
    }

    /** Métodos declarados en interfaces (repositorios, servicios, contratos). */
    collectInterfaceMembers(): void {
        const done = new Set<string>();
        // Los parámetros pueden registrar modelos nuevos, así que se repite hasta estabilizar.
        for (let pass = 0; pass < 5; pass++) {
            const pending = [...this.builder.models.values()].filter((m) => !done.has(m.name));
            if (!pending.length) break;
            for (const model of pending) {
                done.add(model.name);
                const decl = this.builder.declarationOf(model.name);
                if (!decl || !Node.isInterfaceDeclaration(decl)) continue;
                const members: MemberDoc[] = [];
                for (const method of decl.getMethods()) {
                    const mdoc = readJsDoc(method);
                    if (isHidden(mdoc)) continue;
                    const params = this.fnParams(method, mdoc);
                    const returns = this.fnReturns(method, mdoc);
                    const member: MemberDoc = {
                        name: method.getName(),
                        kind: "method",
                        signature: `${method.getName()}${typeParamsText(method)}(${params.map(paramSignature).join(", ")}): ${returns.type}`,
                        params,
                        returns,
                        isStatic: false,
                        isAsync: false,
                        visibility: "public",
                        ...(mdoc?.description && { description: renderMarkdown(mdoc.description)! }),
                    };
                    if (!member.description && this.config.infer) {
                        const md = describeFunction(method.getName(), params, returns, false, this.lang);
                        if (md) {
                            member.description = renderMarkdown(md)!;
                            member.auto = true;
                        }
                    }
                    members.push(member);
                    this.registerTarget([method], { label: `${model.name}.${method.getName()}()`, id: model.id, anchor: `member-${method.getName()}`, kind: "method" }, member);
                }
                if (members.length) model.members = members;
            }
        }
    }

    describeModels(): void {
        for (const model of this.builder.models.values()) {
            if (!model.description) this.setAutoDescription(model, describeModel(model, this.lang));
        }
    }

    // ───────────────────────────── Grafo de llamadas ─────────────────────────────

    private registerTarget(nodes: Node[], ref: LinkRef, sink?: CallTarget["sink"]): void {
        for (const n of nodes) this.targets.set(n, sink ? { ref, sink } : { ref });
    }

    private resolveCallee(call: Node): CallTarget | undefined {
        if (!Node.isCallExpression(call) && !Node.isNewExpression(call)) return undefined;
        const expr = call.getExpression();
        const nameNode = Node.isPropertyAccessExpression(expr) ? expr.getNameNode() : expr;
        let sym = nameNode.getSymbol();
        if (!sym) return undefined;
        if (sym.isAlias()) sym = sym.getAliasedSymbol() ?? sym;
        const decls = sym.getDeclarations();
        for (const d of decls) {
            const t = this.targets.get(d) ?? this.targets.get(cjsStatement(d) ?? d);
            if (t) return t;
        }
        // Funciones del proyecto que no están documentadas: solo la etiqueta.
        const d = decls[0];
        if (!d || !this.isIncluded(d.getSourceFile())) return undefined;
        if (Node.isFunctionDeclaration(d) && d.getName()) return { ref: { label: `${d.getName()}()` } };
        if (Node.isMethodDeclaration(d)) {
            const cls = d.getParent();
            return { ref: { label: `${Node.isClassDeclaration(cls) ? `${cls.getName()}.` : ""}${d.getName()}()` } };
        }
        if (Node.isVariableDeclaration(d) && functionLike(d)) return { ref: { label: `${d.getName()}()` } };
        return undefined;
    }

    resolveCalls(): void {
        for (const { ep, node } of this.endpointHandlers) {
            const handlerTarget = this.targets.get(node) ?? (isFunctionValue(node) ? this.targets.get(node.getParentOrThrow()) : undefined);
            if (handlerTarget && handlerTarget.ref.id !== ep.id) ep.handler = handlerTarget.ref;
            else if (!ep.handler) {
                const name = getNameNode(node)?.getText() ?? (node.getParent() && getNameNode(node.getParent()!)?.getText());
                if (name) ep.handler = { label: `${name}()` };
            }
            this.callSites.push({ owner: node, self: { label: `${ep.method} ${ep.path}`, id: ep.id, kind: "endpoint" }, sink: ep });
        }

        for (const site of this.callSites) {
            const seen = new Set<string>();
            const calls: LinkRef[] = [];
            site.owner.forEachDescendant((n) => {
                if (!Node.isCallExpression(n) && !Node.isNewExpression(n)) return;
                let target: CallTarget | undefined;
                try {
                    target = this.resolveCallee(n);
                } catch {
                    return;
                }
                if (!target) return;
                const { ref } = target;
                if (ref.id === site.self.id && ref.anchor === site.self.anchor && ref.label === site.self.label) return;
                const key = `${ref.id ?? ""}#${ref.anchor ?? ""}#${ref.label}`;
                if (seen.has(key)) return;
                seen.add(key);
                calls.push(ref);
                if (target.sink) {
                    const list = (target.sink.calledBy ??= []);
                    if (!list.some((r) => r.id === site.self.id && r.anchor === site.self.anchor && r.label === site.self.label)) list.push(site.self);
                }
            });
            if (calls.length) site.sink.calls = calls.slice(0, 40);
        }
    }

    // ───────────────────────────── Relaciones entre modelos ─────────────────────────────

    linkModels(): void {
        const models = this.builder.models;
        for (const ep of this.endpoints) {
            const names = new Set<string>();
            const schemas = [
                ...ep.params.map((p) => p.schema),
                ...(ep.body?.schema ? [ep.body.schema] : []),
                ...ep.responses.flatMap((r) => (r.schema ? [r.schema] : [])),
            ];
            for (const s of schemas) collectRefs(s, names, this.builder, new Set());
            for (const name of names) models.get(name)?.usedBy.push(ep.id);
        }

        const addUse = (schemas: (Schema | undefined)[], ref: LinkRef) => {
            const names = new Set<string>();
            for (const s of schemas) if (s) collectRefs(s, names);
            for (const name of names) {
                const model = models.get(name);
                if (!model) continue;
                const list = (model.usedByCode ??= []);
                if (!list.some((r) => r.id === ref.id && r.anchor === ref.anchor)) list.push(ref);
            }
        };
        for (const s of this.symbols) {
            if (s.kind === "function") addUse([...s.params.map((p) => p.schema), s.returns?.schema], { label: `${s.name}()`, id: s.id, kind: "function" });
            else if (s.kind === "variable") addUse([s.returns?.schema], { label: s.name, id: s.id, kind: "variable" });
            else {
                for (const m of s.members) {
                    const label = m.kind === "constructor" ? `new ${s.name}()` : `${s.name}.${m.name}${m.kind === "method" ? "()" : ""}`;
                    addUse([...m.params.map((p) => p.schema), m.returns?.schema], { label, id: s.id, anchor: `member-${m.name}`, kind: "method" });
                }
            }
        }
        for (const model of models.values()) {
            for (const m of model.members ?? []) {
                addUse([...m.params.map((p) => p.schema), m.returns?.schema], { label: `${model.name}.${m.name}()`, id: model.id, anchor: `member-${m.name}`, kind: "method" });
            }
        }

        for (const model of models.values()) {
            const uses = new Set<string>();
            collectRefs(model.schema, uses);
            uses.delete(model.name);
            if (uses.size) model.uses = [...uses].filter((n) => models.has(n));

            const decl = this.builder.declarationOf(model.name);
            if (decl && Node.isInterfaceDeclaration(decl)) {
                const ext = decl.getExtends().map((e) => this.refByName(e.getExpression().getText(), e.getText()));
                if (ext.length) model.extends = ext;
            } else if (decl && Node.isClassDeclaration(decl)) {
                const ext = decl.getExtends();
                if (ext) model.extends = [this.refByName(ext.getExpression().getText(), ext.getText())];
            }
        }

        // Clases que implementan interfaces del proyecto (o heredan de modelos).
        for (const { decl, ref } of this.classes) {
            const parents = [...decl.getImplements(), ...(decl.getExtends() ? [decl.getExtends()!] : [])];
            for (const p of parents) {
                const model = models.get(p.getExpression().getText());
                if (!model) continue;
                const list = (model.implementedBy ??= []);
                if (!list.some((r) => r.id === ref.id)) list.push(ref);
            }
        }
    }

    private refByName(name: string, label = name): LinkRef {
        const model = this.builder.models.get(name);
        if (model) return { label, id: model.id, kind: "model" };
        const sym = this.symbols.find((s) => s.name === name && s.kind === "class");
        if (sym) return { label, id: sym.id, kind: "class" };
        return { label, kind: "external" };
    }

    // ───────────────────────────── Módulos ─────────────────────────────

    buildModules(sourceFiles: SourceFile[]): ModuleDoc[] {
        const byPath = new Map<string, ModuleDoc>();
        const modules: ModuleDoc[] = [];
        for (const sf of sourceFiles) {
            const rel = this.builder.relative(sf.getFilePath());
            const doc = this.fileDoc(sf);
            const mod: ModuleDoc = {
                id: `module-${slugify(rel)}`,
                path: rel,
                language: /\.[cm]?tsx?$/.test(rel) ? "TypeScript" : "JavaScript",
                exports: [],
                imports: [],
                importedBy: [],
                packages: [],
            };
            if (doc?.description) mod.description = renderInlineMarkdown(doc.description.split("\n\n")[0]!.replace(/\n/g, " "))!;
            byPath.set(normPath(sf.getFilePath()), mod);
            modules.push(mod);
        }

        for (const s of this.symbols) {
            byPath.get(normPath(path.join(this.config.root, s.source.file)))?.exports.push({ label: s.kind === "variable" ? s.name : s.kind === "function" ? `${s.name}()` : s.name, id: s.id, kind: s.kind });
        }
        for (const m of this.builder.models.values()) {
            if (m.source) byPath.get(normPath(path.join(this.config.root, m.source.file)))?.exports.push({ label: m.name, id: m.id, kind: "model" });
        }
        for (const e of this.endpoints) {
            byPath.get(normPath(path.join(this.config.root, e.source.file)))?.exports.push({ label: `${e.method} ${e.path}`, id: e.id, kind: "endpoint" });
        }

        for (const sf of sourceFiles) {
            const mod = byPath.get(normPath(sf.getFilePath()))!;
            const specs: { spec: string; target?: SourceFile }[] = [];
            for (const imp of sf.getImportDeclarations()) specs.push({ spec: imp.getModuleSpecifierValue(), target: imp.getModuleSpecifierSourceFile() });
            for (const exp of sf.getExportDeclarations()) {
                const spec = exp.getModuleSpecifierValue();
                if (spec) specs.push({ spec, target: exp.getModuleSpecifierSourceFile() });
            }
            // require("x") e import("x")
            sf.forEachDescendant((n) => {
                if (!Node.isCallExpression(n)) return;
                const callee = n.getExpression().getText();
                if (callee !== "require" && callee !== "import") return;
                const arg = n.getArguments()[0];
                if (arg && (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg))) specs.push({ spec: arg.getLiteralText() });
            });

            for (const { spec, target } of specs) {
                let targetPath = target ? normPath(target.getFilePath()) : undefined;
                if (!targetPath && spec.startsWith(".")) targetPath = resolveRelative(path.dirname(sf.getFilePath()), spec, byPath);
                const targetMod = targetPath ? byPath.get(targetPath) : undefined;
                if (targetMod) {
                    if (targetMod !== mod && !mod.imports.includes(targetMod.id)) {
                        mod.imports.push(targetMod.id);
                        targetMod.importedBy.push(mod.id);
                    }
                } else if (!spec.startsWith(".") && !path.isAbsolute(spec)) {
                    const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]!;
                    if (!mod.packages.includes(pkg)) mod.packages.push(pkg);
                }
            }
        }
        return modules;
    }

    private loc(node: Node): string {
        const l = this.location(node);
        return `${l.file}:${l.line}`;
    }
}

// ───────────────────────────── Helpers ─────────────────────────────

function normPath(p: string): string {
    return path.normalize(p).toLowerCase();
}

function routeKey(method: string, routePath: string): string {
    return `${method.toUpperCase()} ${routePath.replace(/\{(\w+)\}/g, ":$1").replace(/\/+$/, "") || "/"}`;
}

/** `exports.foo = function () {}`: la declaración es `exports.foo`, el destino registrado es la sentencia. */
function cjsStatement(node: Node): Node | undefined {
    if (!Node.isPropertyAccessExpression(node)) return undefined;
    const bin = node.getParent();
    return bin && Node.isBinaryExpression(bin) ? bin.getParent() : undefined;
}

function isFunctionValue(node: Node): boolean {
    return Node.isArrowFunction(node) || Node.isFunctionExpression(node);
}

function isHidden(doc: ParsedJsDoc | undefined): boolean {
    return !!doc && hasTag(doc, "internal", "ignore", "hidden", "private");
}

function defaultExportName(sf: SourceFile): string {
    const base = path.basename(sf.getFilePath()).replace(/\.[^.]+$/, "");
    const name = (base === "index" ? path.basename(path.dirname(sf.getFilePath())) : base).replace(/[-_.](\w)/g, (_, c: string) => c.toUpperCase());
    return /^[A-Za-z_$]/.test(name) ? name : `_${name}`;
}

function resolveRelative(dir: string, spec: string, known: Map<string, unknown>): string | undefined {
    const base = path.resolve(dir, spec);
    const stripped = base.replace(/\.(js|jsx|mjs|cjs)$/, "");
    const candidates = [base, ...EXTENSIONS.map((e) => stripped + e), ...EXTENSIONS.map((e) => path.join(base, "index" + e))];
    return candidates.map(normPath).find((c) => known.has(c));
}

/** Recolecta los nombres de modelos referenciados. Con `builder` sigue las referencias recursivamente. */
function collectRefs(schema: Schema, out: Set<string>, builder?: SchemaBuilder, seen?: Set<string>): void {
    switch (schema.kind) {
        case "ref":
            out.add(schema.name);
            if (builder && seen && !seen.has(schema.name)) {
                seen.add(schema.name);
                const model = builder.models.get(schema.name);
                if (model) collectRefs(model.schema, out, builder, seen);
            }
            break;
        case "array":
            collectRefs(schema.items, out, builder, seen);
            break;
        case "tuple":
            schema.items.forEach((i) => collectRefs(i, out, builder, seen));
            break;
        case "union":
            schema.variants.forEach((v) => collectRefs(v, out, builder, seen));
            break;
        case "object":
            schema.properties.forEach((p) => collectRefs(p.schema, out, builder, seen));
            if (schema.additional) collectRefs(schema.additional, out, builder, seen);
            break;
    }
}

export function extractPathParams(route: string): string[] {
    const out: string[] = [];
    for (const m of route.matchAll(/\{(\w+)\}|:(\w+)/g)) out.push((m[1] ?? m[2])!);
    return out;
}

export function functionLike(node: Node): FunctionLike | import("ts-morph").MethodDeclaration | undefined {
    if (Node.isFunctionDeclaration(node) || Node.isMethodDeclaration(node) || Node.isArrowFunction(node) || Node.isFunctionExpression(node)) return node;
    if (Node.isVariableDeclaration(node) || Node.isPropertyDeclaration(node) || Node.isPropertyAssignment(node)) {
        const init = node.getInitializer();
        if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) return init;
    }
    return undefined;
}

function getNameNode(node: Node): Node | undefined {
    if (
        Node.isFunctionDeclaration(node) ||
        Node.isMethodDeclaration(node) ||
        Node.isVariableDeclaration(node) ||
        Node.isPropertyDeclaration(node) ||
        Node.isPropertyAssignment(node) ||
        Node.isPropertySignature(node) ||
        Node.isMethodSignature(node)
    ) {
        return node.getNameNode();
    }
    return undefined;
}

function callerName(owner: Node): string | undefined {
    if (Node.isFunctionDeclaration(owner) || Node.isMethodDeclaration(owner)) return `${owner.getName()}()`;
    if (Node.isConstructorDeclaration(owner)) {
        const cls = owner.getParent();
        return Node.isClassDeclaration(cls) ? `new ${cls.getName()}()` : "constructor()";
    }
    const parent = owner.getParent();
    if (parent && (Node.isVariableDeclaration(parent) || Node.isPropertyAssignment(parent) || Node.isPropertyDeclaration(parent))) {
        return `${parent.getName()}()`;
    }
    // Callback anónimo: se sube al siguiente nivel con nombre
    const outer = parent?.getFirstAncestor(
        (a) => Node.isFunctionDeclaration(a) || Node.isMethodDeclaration(a) || Node.isVariableDeclaration(a),
    );
    return outer ? callerName(outer) ?? (Node.isVariableDeclaration(outer) ? `${outer.getName()}()` : undefined) : undefined;
}

function memberVisibility(member: { hasModifier(kind: ts.SyntaxKind): boolean }): "public" | "protected" | undefined {
    if (member.hasModifier(ts.SyntaxKind.PrivateKeyword)) return undefined;
    if (member.hasModifier(ts.SyntaxKind.ProtectedKeyword)) return "protected";
    return "public";
}

function typeParamsText(node: { getTypeParameters(): { getText(): string }[] }): string {
    const tps = node.getTypeParameters();
    return tps.length ? `<${tps.map((t) => t.getText()).join(", ")}>` : "";
}

function paramSignature(p: FnParamDoc): string {
    return `${p.name}${p.optional && !p.default ? "?" : ""}: ${p.type}${p.default ? ` = ${p.default}` : ""}`;
}

function jsLiteral(value: unknown): string {
    const json = JSON.stringify(value ?? null, null, 2);
    // Claves sin comillas cuando son identificadores válidos, como se escribiría a mano.
    return json.replace(/^(\s*)"([A-Za-z_$][\w$]*)":/gm, "$1$2:");
}

export function toExampleText(value: unknown): string {
    return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

export function slugify(s: string): string {
    return s
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}
