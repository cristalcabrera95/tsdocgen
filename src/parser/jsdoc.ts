import type { Schema } from "../types.js";

export interface RawTag {
    name: string;
    text: string;
}

export interface ParsedJsDoc {
    description: string;
    tags: RawTag[];
}

/**
 * Parser propio de bloques JSDoc. Se usa en lugar del de TypeScript porque
 * conserva exactamente la indentación (importante para los ejemplos JSON y el
 * markdown) y trata cualquier etiqueta desconocida como texto libre.
 */
export function parseJsDoc(raw: string): ParsedJsDoc {
    const body = raw.replace(/^\s*\/\*\*/, "").replace(/\*\/\s*$/, "");
    const lines = body.split(/\r?\n/).map((l) => l.replace(/^\s*\*(?!\/) ?/, ""));

    const descLines: string[] = [];
    const tags: { name: string; lines: string[] }[] = [];
    let inFence = false;

    for (const line of lines) {
        if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
        const m = !inFence ? /^\s*@([\w-]+)\s?(.*)$/.exec(line) : null;
        if (m) {
            tags.push({ name: m[1]!, lines: [m[2] ?? ""] });
        } else if (tags.length) {
            tags[tags.length - 1]!.lines.push(line);
        } else {
            descLines.push(line);
        }
    }

    return {
        description: trimBlock(descLines.join("\n")),
        tags: tags.map((t) => ({ name: t.name, text: dedent(trimBlock(t.lines.join("\n"))) })),
    };
}

function trimBlock(s: string): string {
    return s.replace(/^\s*\n/, "").replace(/\s+$/, "");
}

export function dedent(s: string): string {
    const lines = s.split("\n");
    if (lines.length < 2) return s.trim();
    // La primera línea va pegada a la etiqueta, la indentación se calcula con el resto.
    const rest = lines.slice(1).filter((l) => l.trim());
    const indent = rest.length ? Math.min(...rest.map((l) => /^ */.exec(l)![0].length)) : 0;
    return [lines[0]!.trim(), ...lines.slice(1).map((l) => l.slice(indent))].join("\n").trim();
}

export function getTags(doc: ParsedJsDoc, ...names: string[]): RawTag[] {
    return doc.tags.filter((t) => names.includes(t.name));
}

export function getTag(doc: ParsedJsDoc, ...names: string[]): RawTag | undefined {
    return doc.tags.find((t) => names.includes(t.name));
}

export function hasTag(doc: ParsedJsDoc, ...names: string[]): boolean {
    return doc.tags.some((t) => names.includes(t.name));
}

/** Separa `{tipo}` al inicio respetando llaves anidadas. */
export function splitTypeExpression(text: string): { type?: string; rest: string } {
    const s = text.trimStart();
    if (!s.startsWith("{")) return { rest: s };
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === "{") depth++;
        else if (s[i] === "}" && --depth === 0) return { type: s.slice(1, i).trim(), rest: s.slice(i + 1).trimStart() };
    }
    return { rest: s };
}

export interface ParsedParamTag {
    type?: string;
    name: string;
    optional: boolean;
    default?: string;
    attrs: Record<string, string>;
    description: string;
}

const ATTR_RE = /^([a-zA-Z]+)=("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\S+)\s*/;

/**
 * Parsea etiquetas con la forma:
 *   `@query {string} [name=default] pattern=^\d+$ example=42 - Descripción`
 */
export function parseParamTag(text: string): ParsedParamTag | undefined {
    const { type, rest: afterType } = splitTypeExpression(text);
    const nameMatch = /^(\[[^\]]+\]|[^\s]+)\s*/.exec(afterType);
    if (!nameMatch) return undefined;

    let rawName = nameMatch[1]!;
    let rest = afterType.slice(nameMatch[0].length);
    let optional = false;
    let def: string | undefined;

    if (rawName.startsWith("[")) {
        optional = true;
        rawName = rawName.slice(1, -1);
        const eq = rawName.indexOf("=");
        if (eq >= 0) {
            def = rawName.slice(eq + 1).trim();
            rawName = rawName.slice(0, eq).trim();
        }
    }
    if (rawName.endsWith("?")) {
        optional = true;
        rawName = rawName.slice(0, -1);
    }

    const attrs: Record<string, string> = {};
    let m: RegExpExecArray | null;
    while ((m = ATTR_RE.exec(rest))) {
        let value = m[2]!;
        if (/^["'].*["']$/.test(value)) value = value.slice(1, -1).replace(/\\(.)/g, "$1");
        attrs[m[1]!.toLowerCase()] = value;
        rest = rest.slice(m[0].length);
    }
    if ("required" in attrs) optional = attrs.required === "false";
    if ("optional" in attrs) optional = attrs.optional !== "false";

    return {
        ...(type !== undefined && { type }),
        name: rawName,
        optional,
        ...(def !== undefined && { default: def }),
        attrs,
        description: rest.replace(/^-\s*/, "").trim(),
    };
}

/** Divide un string por un separador ignorando lo que está dentro de <>, (), [], {} o comillas. */
export function splitTopLevel(s: string, sep: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let quote: string | null = null;
    let cur = "";
    for (const ch of s) {
        if (quote) {
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'" || ch === "`") quote = ch;
        else if ("<([{".includes(ch)) depth++;
        else if (">)]}".includes(ch)) depth--;
        else if (ch === sep && depth === 0) {
            out.push(cur);
            cur = "";
            continue;
        }
        cur += ch;
    }
    out.push(cur);
    return out.map((p) => p.trim()).filter(Boolean);
}

const PRIMITIVES: Record<string, Schema> = {
    string: { kind: "primitive", type: "string" },
    number: { kind: "primitive", type: "number" },
    integer: { kind: "primitive", type: "integer" },
    int: { kind: "primitive", type: "integer" },
    float: { kind: "primitive", type: "number", format: "float" },
    boolean: { kind: "primitive", type: "boolean" },
    bool: { kind: "primitive", type: "boolean" },
    null: { kind: "primitive", type: "null" },
    any: { kind: "primitive", type: "any" },
    unknown: { kind: "primitive", type: "unknown" },
    object: { kind: "object", properties: [] },
    date: { kind: "primitive", type: "string", format: "date-time" },
    Date: { kind: "primitive", type: "string", format: "date-time" },
    uuid: { kind: "primitive", type: "string", format: "uuid" },
    email: { kind: "primitive", type: "string", format: "email" },
};

/**
 * Convierte una expresión de tipo escrita en una etiqueta JSDoc
 * (`string`, `"a" | "b"`, `Unit[]`, `Array<Unit>`) en un Schema.
 * `resolveName` se encarga de los nombres de modelos del proyecto.
 */
export function typeExpressionToSchema(expr: string, resolveName: (name: string) => Schema | undefined): Schema {
    const parts = splitTopLevel(expr.trim(), "|");
    if (parts.length > 1) {
        const variants = parts.map((p) => typeExpressionToSchema(p, resolveName));
        if (variants.every((v) => v.kind === "literal" && typeof v.value !== "boolean")) {
            return { kind: "enum", values: variants.map((v) => (v as { value: string | number }).value) };
        }
        return { kind: "union", variants };
    }

    const t = parts[0] ?? "any";
    const lit = /^(["'`])(.*)\1$/.exec(t);
    if (lit) return { kind: "literal", value: lit[2]! };
    if (/^-?\d+(\.\d+)?$/.test(t)) return { kind: "literal", value: Number(t) };
    if (t === "true" || t === "false") return { kind: "literal", value: t === "true" };
    if (t.endsWith("[]")) return { kind: "array", items: typeExpressionToSchema(t.slice(0, -2), resolveName) };
    if (t.startsWith("(") && t.endsWith(")")) return typeExpressionToSchema(t.slice(1, -1), resolveName);

    const generic = /^(Array|ReadonlyArray|Promise)<(.+)>$/.exec(t);
    if (generic) {
        const inner = typeExpressionToSchema(generic[2]!, resolveName);
        return generic[1] === "Promise" ? inner : { kind: "array", items: inner };
    }
    const record = /^Record<\s*[^,]+,(.+)>$/.exec(t);
    if (record) return { kind: "object", properties: [], additional: typeExpressionToSchema(record[1]!, resolveName) };

    const primitive = PRIMITIVES[t];
    if (primitive) return primitive;
    return resolveName(t) ?? { kind: "primitive", type: "any", label: t };
}

/** Intenta parsear un ejemplo como JSON; si no se puede devuelve el texto tal cual. */
export function parseExampleValue(text: string): unknown {
    const s = text.trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "");
    try {
        return JSON.parse(s);
    } catch {
        return s;
    }
}

export function stripFence(text: string): string {
    return text.trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "");
}
