import path from "node:path";
import { Node, type Project, type Symbol as TsSymbol, ts, type Type } from "ts-morph";
import type { ModelDoc, Property, Schema } from "../types.js";
import { normalizeMd, renderInlineMarkdown, renderMarkdown } from "../markdown.js";
import { getTag, hasTag, parseExampleValue, parseJsDoc, type ParsedJsDoc } from "./jsdoc.js";

type ModelDeclaration =
    | import("ts-morph").InterfaceDeclaration
    | import("ts-morph").TypeAliasDeclaration
    | import("ts-morph").EnumDeclaration
    | import("ts-morph").ClassDeclaration;

const MAX_DEPTH = 10;
const MAX_DEFINITION_LENGTH = 6000;

export function readJsDoc(node: Node): ParsedJsDoc | undefined {
    const target = Node.isVariableDeclaration(node) ? node.getVariableStatement() ?? node : node;
    if (!Node.isJSDocable(target)) return undefined;
    const docs = target.getJsDocs();
    const last = docs[docs.length - 1];
    return last ? parseJsDoc(last.getText()) : undefined;
}

export function isModelDeclaration(node: Node): node is ModelDeclaration {
    return (
        Node.isInterfaceDeclaration(node) ||
        Node.isTypeAliasDeclaration(node) ||
        Node.isEnumDeclaration(node) ||
        Node.isClassDeclaration(node)
    );
}

export class SchemaBuilder {
    readonly models = new Map<string, ModelDoc>();
    private readonly declarations = new Map<string, ModelDeclaration>();
    private readonly exampleCache = new Map<string, unknown>();

    constructor(
        private readonly project: Project,
        private readonly root: string,
        /** Las clases con comportamiento se documentan en Referencia, no como modelos. */
        private readonly classesAsReference = true,
    ) {}

    isBehaviorClass(decl: Node): boolean {
        return this.classesAsReference && Node.isClassDeclaration(decl) && (decl.getMethods().length > 0 || decl.getConstructors().length > 0);
    }

    relative(file: string): string {
        return path.relative(this.root, file).replace(/\\/g, "/");
    }

    /** Busca una interfaz/tipo/enum/clase por nombre en todo el proyecto. */
    findDeclaration(name: string): ModelDeclaration | undefined {
        if (this.declarations.has(name)) return this.declarations.get(name);
        for (const sf of this.project.getSourceFiles()) {
            if (sf.isDeclarationFile() || sf.isInNodeModules()) continue;
            const decl = sf.getInterface(name) ?? sf.getTypeAlias(name) ?? sf.getEnum(name) ?? sf.getClass(name);
            if (decl) return decl;
        }
        return undefined;
    }

    declarationOf(name: string): ModelDeclaration | undefined {
        return this.declarations.get(name);
    }

    /** Resuelve un nombre usado en una etiqueta JSDoc a una referencia de modelo. */
    resolveName = (name: string): Schema | undefined => {
        const decl = this.findDeclaration(name);
        if (!decl) return undefined;
        this.registerModel(decl);
        return { kind: "ref", name };
    };

    registerModel(decl: ModelDeclaration): string | undefined {
        const name = decl.getName();
        if (!name) return undefined;
        if (this.models.has(name)) return name;
        this.declarations.set(name, decl);

        const doc = readJsDoc(decl);
        const model: ModelDoc = {
            id: `model-${name}`,
            kind: "model",
            name,
            modelKind: Node.isInterfaceDeclaration(decl)
                ? "interface"
                : Node.isEnumDeclaration(decl)
                  ? "enum"
                  : Node.isClassDeclaration(decl)
                    ? "class"
                    : "type",
            schema: { kind: "object", properties: [] },
            usedBy: [],
            source: { file: this.relative(decl.getSourceFile().getFilePath()), line: decl.getStartLineNumber() },
        };
        if (doc?.description) {
            model.descriptionMd = normalizeMd(doc.description)!;
            model.description = renderMarkdown(doc.description)!;
        }
        if (doc && hasTag(doc, "deprecated")) model.deprecated = true;

        let text = decl.getText();
        if (text.length > MAX_DEFINITION_LENGTH) text = text.slice(0, MAX_DEFINITION_LENGTH) + "\n// …";
        model.definition = text;

        // Se registra antes de calcular el schema para cortar ciclos (A -> B -> A).
        this.models.set(name, model);
        model.schema = Node.isEnumDeclaration(decl) ? this.enumSchema(decl) : this.fromType(decl.getType(), decl, 0, true);

        const exampleTag = doc && getTag(doc, "example");
        if (exampleTag) this.exampleCache.set(name, parseExampleValue(exampleTag.text));
        return name;
    }

    private enumSchema(decl: import("ts-morph").EnumDeclaration): Schema {
        const values = decl.getMembers().map((m) => {
            const v = m.getValue();
            return v === undefined ? m.getName() : v;
        });
        return { kind: "enum", values };
    }

    private isProjectDeclaration(node: Node | undefined): node is ModelDeclaration {
        if (!node || !isModelDeclaration(node)) return false;
        const sf = node.getSourceFile();
        return !sf.isInNodeModules() && !sf.isDeclarationFile();
    }

    /** Si el tipo corresponde a un modelo con nombre del proyecto devuelve su declaración. */
    private namedDeclaration(type: Type): ModelDeclaration | undefined {
        const alias = type.getAliasSymbol();
        if (alias) {
            if (type.getAliasTypeArguments().length) return undefined;
            const decl = alias.getDeclarations()[0];
            if (this.isProjectDeclaration(decl)) return decl;
        }
        const sym = type.getSymbol();
        if (!sym || type.getTypeArguments().length) return undefined;
        const decl = sym.getDeclarations()[0];
        return this.isProjectDeclaration(decl) ? decl : undefined;
    }

    fromType(type: Type, node: Node, depth = 0, skipRef = false): Schema {
        if (depth > MAX_DEPTH) return { kind: "primitive", type: "any" };

        if (!skipRef && !type.isLiteral() && !type.isEnumLiteral()) {
            const decl = this.namedDeclaration(type);
            if (decl && this.isBehaviorClass(decl)) {
                const name = decl.getName()!;
                return { kind: "primitive", type: "any", label: name, classRef: name };
            }
            if (decl) {
                const name = this.registerModel(decl);
                if (name) return { kind: "ref", name };
            }
        }

        if (type.isAny()) return { kind: "primitive", type: "any" };
        if (type.isUnknown()) return { kind: "primitive", type: "unknown" };
        if (type.isNever()) return { kind: "primitive", type: "never" };
        if (type.isVoid()) return { kind: "primitive", type: "void" };
        if (type.isNull()) return { kind: "primitive", type: "null" };
        if (type.isUndefined()) return { kind: "primitive", type: "void" };
        if (type.isBoolean()) return { kind: "primitive", type: "boolean" };
        if (type.isString() || type.isTemplateLiteral()) return { kind: "primitive", type: "string" };
        if (type.isNumber()) return { kind: "primitive", type: "number" };
        if (type.isBigInt()) return { kind: "primitive", type: "bigint" };
        if (type.isBooleanLiteral()) return { kind: "literal", value: type.getText() === "true" };
        if (type.isStringLiteral() || type.isNumberLiteral() || type.isEnumLiteral()) {
            const value = type.getLiteralValue();
            if (typeof value === "string" || typeof value === "number") return { kind: "literal", value };
        }

        if (type.isArray() || type.isReadonlyArray()) {
            const el = type.getArrayElementType();
            return { kind: "array", items: el ? this.fromType(el, node, depth + 1) : { kind: "primitive", type: "any" } };
        }
        if (type.isTuple()) {
            return { kind: "tuple", items: type.getTupleElements().map((t) => this.fromType(t, node, depth + 1)) };
        }

        if (type.isUnion()) return this.unionSchema(type.getUnionTypes(), node, depth);

        if (type.isEnum()) {
            const decl = type.getSymbol()?.getDeclarations()[0];
            if (decl && Node.isEnumDeclaration(decl)) return this.enumSchema(decl);
        }

        const symbolName = type.getSymbol()?.getName();
        if (symbolName === "Date") return { kind: "primitive", type: "string", format: "date-time" };
        if (symbolName === "Promise" || symbolName === "PromiseLike" || symbolName === "Observable") {
            const inner = type.getTypeArguments()[0];
            return inner ? this.fromType(inner, node, depth + 1) : { kind: "primitive", type: "any" };
        }
        if ((symbolName === "Map" || symbolName === "Set") && type.getTypeArguments().length) {
            const args = type.getTypeArguments();
            const value = this.fromType(args[args.length - 1]!, node, depth + 1);
            return symbolName === "Set" ? { kind: "array", items: value } : { kind: "object", properties: [], additional: value };
        }

        // Interfaces y clases de librerías (Express Request, HTMLElement, Buffer…) no se expanden.
        const libDecl = type.getSymbol()?.getDeclarations()[0];
        if (libDecl && (Node.isInterfaceDeclaration(libDecl) || Node.isClassDeclaration(libDecl)) && !this.isProjectDeclaration(libDecl)) {
            return { kind: "primitive", type: "any", label: type.getText(node, ts.TypeFormatFlags.NoTruncation) };
        }

        if (type.getCallSignatures().length) {
            return { kind: "primitive", type: "function", label: type.getText(node, ts.TypeFormatFlags.NoTruncation) };
        }

        if (type.isObject() || type.isIntersection()) return this.objectSchema(type, node, depth);

        return { kind: "primitive", type: "any", label: type.getText(node) };
    }

    private unionSchema(types: Type[], node: Node, depth: number): Schema {
        let members = types.filter((t) => !t.isUndefined());
        const hasTrue = members.some((t) => t.isBooleanLiteral() && t.getText() === "true");
        const hasFalse = members.some((t) => t.isBooleanLiteral() && t.getText() === "false");

        const variants: Schema[] = [];
        if (hasTrue && hasFalse) {
            members = members.filter((t) => !t.isBooleanLiteral());
            variants.push({ kind: "primitive", type: "boolean" });
        }
        const literals = members.filter((t) => t.isStringLiteral() || t.isNumberLiteral() || t.isEnumLiteral());
        const others = members.filter((t) => !literals.includes(t));

        if (literals.length && !others.length && !variants.length) {
            // Unión de literales de un mismo enum -> referencia al enum
            const parentEnum = literals[0]!.isEnumLiteral() ? enumOfLiteral(literals[0]!) : undefined;
            if (parentEnum && this.isProjectDeclaration(parentEnum)) {
                const name = this.registerModel(parentEnum);
                if (name) return { kind: "ref", name };
            }
            const values = literals.map((t) => t.getLiteralValue()).filter((v): v is string | number => v !== undefined && typeof v !== "object");
            return values.length === 1 ? { kind: "literal", value: values[0]! } : { kind: "enum", values };
        }

        if (literals.length) {
            const values = literals.map((t) => t.getLiteralValue()).filter((v): v is string | number => v !== undefined && typeof v !== "object");
            variants.push(values.length === 1 ? { kind: "literal", value: values[0]! } : { kind: "enum", values });
        }
        for (const t of others) variants.push(this.fromType(t, node, depth + 1));
        return variants.length === 1 ? variants[0]! : { kind: "union", variants };
    }

    private objectSchema(type: Type, node: Node, depth: number): Schema {
        const properties: Property[] = [];
        for (const prop of type.getProperties()) {
            const p = this.property(prop, node, depth);
            if (p) properties.push(p);
        }
        const schema: Schema = { kind: "object", properties };
        const indexType = type.getStringIndexType() ?? type.getNumberIndexType();
        if (indexType) schema.additional = this.fromType(indexType, node, depth + 1);
        return schema;
    }

    private property(prop: TsSymbol, node: Node, depth: number): Property | undefined {
        const decl = prop.getValueDeclaration() ?? prop.getDeclarations()[0];
        if (decl && Node.isMethodDeclaration(decl)) return undefined;
        if (decl && (Node.isPropertyDeclaration(decl) || Node.isGetAccessorDeclaration(decl))) {
            if (decl.hasModifier(ts.SyntaxKind.PrivateKeyword) || decl.hasModifier(ts.SyntaxKind.ProtectedKeyword)) return undefined;
            if (Node.isPropertyDeclaration(decl) && decl.isStatic()) return undefined;
        }
        if (prop.getName().startsWith("#")) return undefined;

        const propType = prop.getTypeAtLocation(decl ?? node);
        const out: Property = {
            name: prop.getName(),
            schema: this.declaredRef(decl) ?? this.fromType(propType, decl ?? node, depth + 1),
            required: !prop.hasFlags(ts.SymbolFlags.Optional),
        };
        if (out.schema.kind === "primitive" && out.schema.type === "function") return undefined;

        if (decl && (Node.isPropertySignature(decl) || Node.isPropertyDeclaration(decl))) {
            if (decl.isReadonly()) out.readonly = true;
        }
        const doc = decl ? readJsDoc(decl) : undefined;
        if (doc) {
            const desc = renderInlineMarkdown(doc.description.replace(/\n+/g, " "));
            if (desc) out.description = desc;
            const ex = getTag(doc, "example");
            if (ex) out.example = parseExampleValue(ex.text);
            const def = getTag(doc, "default", "defaultValue");
            if (def) out.default = def.text;
            if (hasTag(doc, "deprecated")) out.deprecated = true;
        }
        return out;
    }

    /**
     * En propiedades opcionales TypeScript pierde el alias (`Status | undefined`),
     * así que se mira el tipo escrito para conservar la referencia al modelo.
     */
    private declaredRef(decl: Node | undefined): Schema | undefined {
        if (!decl || !(Node.isPropertySignature(decl) || Node.isPropertyDeclaration(decl))) return undefined;
        const typeNode = decl.getTypeNode();
        if (!typeNode || !Node.isTypeReference(typeNode) || typeNode.getTypeArguments().length) return undefined;
        const target = typeNode.getTypeName().getSymbol()?.getAliasedSymbol() ?? typeNode.getTypeName().getSymbol();
        const declaration = target?.getDeclarations()[0];
        if (!this.isProjectDeclaration(declaration) || this.isBehaviorClass(declaration)) return undefined;
        const name = this.registerModel(declaration);
        return name ? { kind: "ref", name } : undefined;
    }

    /** Genera un valor de ejemplo a partir de un schema. */
    example(schema: Schema, depth = 0, visiting = new Set<string>(), hint?: string): unknown {
        if (depth > 8) return null;
        switch (schema.kind) {
            case "primitive":
                switch (schema.type) {
                    case "string":
                        if (schema.format === "date-time") return "2026-01-01T12:00:00Z";
                        if (schema.format === "uuid") return "3fa85f64-5717-4562-b3fc-2c963f66afa6";
                        if (schema.format === "email") return "user@example.com";
                        return stringByName(hint);
                    case "number":
                    case "integer":
                    case "bigint":
                        return numberByName(hint);
                    case "boolean":
                        return true;
                    case "null":
                        return null;
                    default: {
                        // Sin tipo (JavaScript): se adivina por el nombre.
                        if (hint && (schema.type === "any" || schema.type === "unknown") && !schema.label) {
                            const n = numberByName(hint);
                            if (n !== 0) return n;
                            const s = stringByName(hint);
                            if (s !== "string") return s;
                        }
                        return {};
                    }
                }
            case "literal":
                return schema.value;
            case "enum":
                return schema.values[0] ?? null;
            case "array":
                return [this.example(schema.items, depth + 1, visiting, hint && singular(hint))];
            case "tuple":
                return schema.items.map((i) => this.example(i, depth + 1, visiting));
            case "union": {
                // En `string | LoginResult` el ejemplo útil es el que tiene estructura.
                const first =
                    schema.variants.find((v) => v.kind === "ref" || v.kind === "object" || v.kind === "array") ??
                    schema.variants.find((v) => !(v.kind === "primitive" && v.type === "null")) ??
                    schema.variants[0];
                return first ? this.example(first, depth, visiting, hint) : null;
            }
            case "ref":
                return this.modelExample(schema.name, depth, visiting);
            case "object": {
                const obj: Record<string, unknown> = {};
                for (const p of schema.properties) {
                    obj[p.name] = p.example !== undefined ? p.example : this.example(p.schema, depth + 1, visiting, p.name);
                }
                if (!schema.properties.length && schema.additional) {
                    obj["key"] = this.example(schema.additional, depth + 1, visiting);
                }
                return obj;
            }
        }
    }

    modelExample(name: string, depth = 0, visiting = new Set<string>()): unknown {
        if (this.exampleCache.has(name)) return this.exampleCache.get(name);
        const model = this.models.get(name);
        if (!model || visiting.has(name)) return model?.schema.kind === "object" ? {} : null;
        visiting.add(name);
        const value = this.example(model.schema, depth + 1, visiting);
        visiting.delete(name);
        if (depth === 0) this.exampleCache.set(name, value);
        return value;
    }

    finalizeModels(): void {
        for (const model of this.models.values()) {
            const value = this.modelExample(model.name);
            model.example = typeof value === "string" ? value : JSON.stringify(value, null, 2);
        }
    }
}

/**
 * Valores de ejemplo plausibles según el nombre de la propiedad, para que los
 * ejemplos generados sin comentarios se parezcan a datos reales.
 */
function stringByName(name = ""): string {
    const n = name.toLowerCase();
    const rules: [RegExp, string][] = [
        [/e?mail/, "user@example.com"],
        [/(url|link|href|website|uri)$/, "https://example.com"],
        [/(uuid|guid)/, "3fa85f64-5717-4562-b3fc-2c963f66afa6"],
        [/(phone|tel|mobile)/, "+52 33 1234 5678"],
        [/(date|time|at)$/, "2026-01-01T12:00:00Z"],
        [/^first_?name$/, "Ana"],
        [/^last_?name$/, "García"],
        [/(user_?name|login|nick)/, "ana.garcia"],
        [/(full_?name|^name$|^nm$|^nombre$)/, "Ana García"],
        [/name$/, "Ejemplo"],
        [/title/, "Título de ejemplo"],
        [/(description|desc|summary|comment|notes?|message|msg|text|body|content)$/, "Lorem ipsum dolor sit amet"],
        [/(password|passwd|secret|pwd)/, "********"],
        [/(token|sid|session|api_?key|key|hash|signature)$/, "4f3a9c2b8e1d7a6f5c4b3a2918e7d6c5"],
        [/(status|state)$/, "active"],
        [/(type|kind|category|role)$/, "default"],
        [/colou?r/, "#ff7a1a"],
        [/country/, "MX"],
        [/(currency)/, "MXN"],
        [/(lang|locale|language)/, "es-MX"],
        [/city/, "Guadalajara"],
        [/(address|street)/, "Av. Juárez 123"],
        [/(zip|postal)/, "44100"],
        [/(slug)$/, "ejemplo-de-slug"],
        [/(path|file)$/, "/ruta/al/archivo"],
        [/(^ip$|^host$|_ip$|ip_?address|hostname)/, "192.168.0.1"],
        [/(code|sku|ref)$/, "ABC-123"],
        [/(id)$/, "a1b2c3d4"],
    ];
    for (const [re, value] of rules) if (re.test(n)) return value;
    return "string";
}

function numberByName(name = ""): number {
    const n = name.toLowerCase();
    const rules: [RegExp, number][] = [
        [/(^id$|_id$|id$)/, 1024],
        [/(^lat|latitude|^y$)/, 20.6597],
        [/(^lng|^lon|longitude|^x$)/, -103.3496],
        [/(timestamp|^tm$|^t$|at$|time$)/, 1767268800],
        [/(price|amount|total|cost|balance|salary|fee)/, 99.9],
        [/(count|qty|quantity|total|size|length|items)/, 3],
        [/(page)$/, 1],
        [/(limit|per_?page|page_?size)/, 20],
        [/(offset|skip)/, 0],
        [/(age)$/, 30],
        [/(year)$/, 2026],
        [/(month)$/, 6],
        [/(day)$/, 15],
        [/(percent|ratio|rate)/, 0.15],
        [/(speed|velocity)/, 42],
        [/(score|rating)/, 4.5],
        [/(port)$/, 8080],
    ];
    for (const [re, value] of rules) if (re.test(n)) return value;
    return 0;
}

function singular(name: string): string {
    return name.replace(/ies$/, "y").replace(/s$/, "");
}

function enumOfLiteral(type: Type): ModelDeclaration | undefined {
    const decl = type.getSymbol()?.getDeclarations()[0];
    const parent = decl?.getParent();
    return parent && Node.isEnumDeclaration(parent) ? parent : undefined;
}
