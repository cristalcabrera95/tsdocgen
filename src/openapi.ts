import type { DocsData, Schema } from "./types.js";

type JsonSchema = Record<string, unknown>;

function stripHtml(html: string | undefined): string | undefined {
    return html?.replace(/<[^>]+>/g, "").trim() || undefined;
}

export function toJsonSchema(schema: Schema): JsonSchema {
    switch (schema.kind) {
        case "primitive": {
            const map: Record<string, JsonSchema> = {
                string: { type: "string" },
                number: { type: "number" },
                integer: { type: "integer" },
                bigint: { type: "integer", format: "int64" },
                boolean: { type: "boolean" },
                null: { type: "null" },
            };
            const base = map[schema.type] ?? {};
            return schema.format ? { ...base, format: schema.format } : base;
        }
        case "literal":
            return { type: typeof schema.value, const: schema.value, enum: [schema.value] };
        case "enum":
            return { type: schema.values.every((v) => typeof v === "number") ? "number" : "string", enum: schema.values };
        case "array":
            return { type: "array", items: toJsonSchema(schema.items) };
        case "tuple":
            return { type: "array", prefixItems: schema.items.map(toJsonSchema), minItems: schema.items.length };
        case "union":
            return { oneOf: schema.variants.map(toJsonSchema) };
        case "ref":
            return { $ref: `#/components/schemas/${schema.name}` };
        case "object": {
            const out: JsonSchema = { type: "object" };
            if (schema.properties.length) {
                out.properties = Object.fromEntries(
                    schema.properties.map((p) => {
                        const s: JsonSchema = toJsonSchema(p.schema);
                        const description = stripHtml(p.description);
                        if (description) s.description = description;
                        if (p.example !== undefined) s.example = p.example;
                        if (p.deprecated) s.deprecated = true;
                        if (p.readonly) s.readOnly = true;
                        return [p.name, s];
                    }),
                );
                const required = schema.properties.filter((p) => p.required).map((p) => p.name);
                if (required.length) out.required = required;
            }
            if (schema.additional) out.additionalProperties = toJsonSchema(schema.additional);
            return out;
        }
    }
}

function parseExample(text: string | undefined): unknown {
    if (text === undefined) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/** Exporta la documentación como especificación OpenAPI 3.1. */
export function toOpenApi(data: DocsData): Record<string, unknown> {
    const paths: Record<string, Record<string, unknown>> = {};
    const tags = new Set<string>();

    for (const ep of data.endpoints) {
        const openapiPath = ep.path.replace(/:(\w+)/g, "{$1}");
        tags.add(ep.group);
        const operation: Record<string, unknown> = {
            operationId: ep.usedIn?.symbol && ep.usedIn.symbol !== "anonymous" ? `${ep.usedIn.symbol}_${ep.id}` : ep.id,
            summary: ep.title,
            tags: [ep.group, ...ep.tags],
        };
        if (ep.descriptionMd) operation.description = ep.descriptionMd;
        if (ep.deprecated) operation.deprecated = true;
        if (ep.security) operation.security = ep.security.map((id) => ({ [id]: [] }));
        if (ep.baseUrl && ep.baseUrl !== data.meta.baseUrl) operation.servers = [{ url: ep.baseUrl }];

        if (ep.params.length) {
            operation.parameters = ep.params.map((p) => {
                const schema = toJsonSchema(p.schema);
                if (p.pattern) schema.pattern = p.pattern;
                if (p.format) schema.format = p.format;
                if (p.default !== undefined) schema.default = p.default;
                return {
                    name: p.name,
                    in: p.in,
                    required: p.required,
                    schema,
                    ...(p.descriptionMd && { description: p.descriptionMd }),
                    ...(p.example !== undefined && { example: p.example }),
                    ...(p.deprecated && { deprecated: true }),
                };
            });
        }
        if (ep.body) {
            operation.requestBody = {
                required: true,
                ...(ep.body.description && { description: stripHtml(ep.body.description) }),
                content: {
                    [ep.body.contentType]: {
                        ...(ep.body.schema && { schema: toJsonSchema(ep.body.schema) }),
                        ...(ep.body.example !== undefined && { example: parseExample(ep.body.example) }),
                    },
                },
            };
        }
        operation.responses = Object.fromEntries(
            (ep.responses.length ? ep.responses : [{ status: "200", description: "OK", contentType: "application/json" }]).map((r) => [
                r.status,
                {
                    description: r.description || "Respuesta",
                    ...((r.schema || r.example !== undefined) && {
                        content: {
                            [r.contentType]: {
                                ...(r.schema && { schema: toJsonSchema(r.schema) }),
                                ...(r.example !== undefined && { example: parseExample(r.example) }),
                            },
                        },
                    }),
                },
            ]),
        );

        paths[openapiPath] ??= {};
        paths[openapiPath]![ep.method.toLowerCase()] = operation;
    }

    return {
        openapi: "3.1.0",
        info: {
            title: data.meta.title,
            version: data.meta.version ?? "1.0.0",
            ...(data.meta.description && { description: data.meta.description }),
        },
        ...(data.meta.baseUrl && { servers: [{ url: data.meta.baseUrl }] }),
        tags: [...tags].map((name) => ({ name })),
        paths,
        components: {
            ...(data.meta.security?.length && {
                securitySchemes: Object.fromEntries(
                    data.meta.security.map((s) => [
                        s.id,
                        s.type === "apiKey"
                            ? { type: "apiKey", in: s.in ?? "header", name: s.name ?? "X-API-Key", ...(s.description && { description: s.description }) }
                            : { type: "http", scheme: s.type, ...(s.bearerFormat && { bearerFormat: s.bearerFormat }), ...(s.description && { description: s.description }) },
                    ]),
                ),
            }),
            schemas: Object.fromEntries(
                data.models.map((m) => {
                    const schema = toJsonSchema(m.schema);
                    if (m.descriptionMd) schema.description = m.descriptionMd;
                    return [m.name, schema];
                }),
            ),
        },
    };
}
