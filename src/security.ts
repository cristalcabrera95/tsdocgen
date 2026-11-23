import type { AuthConfig, TsDocGenConfig } from "./config.js";
import type { AuthFlow, DocsData, EndpointDoc, ModelDoc, ParamDoc, Schema, SecurityScheme, TokenIssue } from "./types.js";

/**
 * Autenticación: combina lo declarado en la configuración con lo que se deduce de los
 * endpoints (headers `Authorization` / `X-API-Key`, parámetros `api_key`, `@security`…).
 * Los parámetros que corresponden a un esquema se quitan del endpoint porque el sitio
 * los rellena desde el panel de autenticación.
 */
export function applySecurity(data: DocsData, config: TsDocGenConfig): void {
    if (config.auth === false) {
        for (const ep of data.endpoints) delete ep.security;
        return;
    }
    const configured = config.auth ? (Array.isArray(config.auth) ? config.auth : [config.auth]) : [];
    const schemes: SecurityScheme[] = configured.map(normalize);
    const byId = new Map(schemes.map((s) => [s.id, s]));
    const detect = !configured.length;

    const ensure = (scheme: SecurityScheme): SecurityScheme => {
        const existing = byId.get(scheme.id) ?? schemes.find((s) => sameScheme(s, scheme));
        if (existing) return existing;
        schemes.push(scheme);
        byId.set(scheme.id, scheme);
        return scheme;
    };

    for (const ep of data.endpoints) {
        const used = new Set<string>();
        // Esquemas pedidos explícitamente (@security bearer, @ApiBearerAuth…)
        for (const id of ep.security ?? []) {
            const scheme = byId.get(id) ?? (detect || ["bearer", "basic", "apiKey"].includes(id) ? ensure(fromId(id)) : undefined);
            if (scheme) used.add(scheme.id);
        }
        // Parámetros que en realidad son credenciales
        ep.params = ep.params.filter((p) => {
            const match = schemes.find((s) => matchesParam(s, p)) ?? (detect ? detectFromParam(p) : undefined);
            if (!match) return true;
            const scheme = ensure(match);
            used.add(scheme.id);
            if (!scheme.description && p.description) scheme.description = p.descriptionMd ?? p.description;
            return false;
        });
        const isPublic = Array.isArray(ep.security) && ep.security.length === 0;
        if (isPublic) continue;
        // Con autenticación configurada, por defecto aplica a todos los endpoints.
        if (!used.size && configured.length) schemes.forEach((s) => used.add(s.id));
        if (used.size) ep.security = [...used];
        else delete ep.security;
    }

    if (schemes.length) data.meta.security = schemes;
}

function normalize(auth: AuthConfig): SecurityScheme {
    const s: SecurityScheme = { id: auth.id ?? (auth.type === "apiKey" ? "apiKey" : auth.type), type: auth.type };
    if (auth.type === "apiKey") {
        s.in = auth.in ?? "header";
        s.name = auth.name ?? (s.in === "header" ? "X-API-Key" : "api_key");
    }
    if (auth.bearerFormat) s.bearerFormat = auth.bearerFormat;
    if (auth.description) s.description = auth.description;
    return s;
}

function fromId(id: string): SecurityScheme {
    if (id === "basic") return { id, type: "basic", detected: true };
    if (/key/i.test(id)) return { id, type: "apiKey", in: "header", name: "X-API-Key", detected: true };
    return { id, type: "bearer", detected: true };
}

function sameScheme(a: SecurityScheme, b: SecurityScheme): boolean {
    if (a.type !== b.type) return false;
    if (a.type !== "apiKey") return true;
    return a.in === b.in && a.name?.toLowerCase() === b.name?.toLowerCase();
}

function matchesParam(s: SecurityScheme, p: ParamDoc): boolean {
    if (s.type === "apiKey") return p.in === s.in && p.name.toLowerCase() === s.name?.toLowerCase();
    return p.in === "header" && p.name.toLowerCase() === "authorization";
}

const KEY_HEADER = /^(x-)?(api[-_]?key|auth[-_]?token|access[-_]?token|token|app[-_]?key|client[-_]?key|subscription[-_]?key)$/i;
const KEY_QUERY = /^(api[-_]?key|apikey|access[-_]?token|token|key|auth)$/i;

function detectFromParam(p: ParamDoc): SecurityScheme | undefined {
    const name = p.name;
    if (p.in === "header" && name.toLowerCase() === "authorization") {
        const example = String(p.example ?? "");
        if (/^basic\b/i.test(example)) return { id: "basic", type: "basic", detected: true };
        // El servidor usa el valor tal cual (sin "Bearer "): se envía como clave en el header.
        if (p.format === "raw") return { id: "token", type: "apiKey", in: "header", name, detected: true };
        return { id: "bearer", type: "bearer", detected: true };
    }
    if (p.in === "header" && KEY_HEADER.test(name)) return { id: "apiKey", type: "apiKey", in: "header", name, detected: true };
    if (p.in === "query" && KEY_QUERY.test(name)) return { id: `apiKey_${name}`, type: "apiKey", in: "query", name, detected: true };
    if (p.in === "cookie" && /(session|token|sid)/i.test(name)) return { id: `cookie_${name}`, type: "apiKey", in: "cookie", name, detected: true };
    return undefined;
}

/** Útil para analizadores: marca un endpoint como público o con esquemas concretos. */
export function setEndpointSecurity(ep: EndpointDoc, ids: string[] | "public"): void {
    ep.security = ids === "public" ? [] : [...new Set([...(ep.security ?? []), ...ids])];
}

const TOKEN_FIELD = /^(access_?token|token|jwt|id_?token|auth_?token|session_?token|bearer|sid|session_?id|api_?key)$/i;
const LOGIN_PATH = /(login|log-in|signin|sign-in|authenticate|auth\/token|oauth\/token|\/token$|session)/i;

/**
 * Flujo de autenticación: qué endpoint entrega el token (login) y qué endpoints lo piden.
 * El emisor se reconoce por `jwt.sign` en su flujo o, si no hay código analizable, por una
 * ruta tipo /login que responde con un campo `token` / `accessToken`.
 */
export function buildAuthFlow(data: DocsData): void {
    const schemes = (data.meta.security ?? []).filter((s) => s.type === "bearer" || s.type === "apiKey");
    if (!schemes.length) return;
    const ids = new Set(schemes.map((s) => s.id));
    const protectedEps = data.endpoints.filter((e) => e.security?.some((id) => ids.has(id)));
    if (!protectedEps.length) return;

    const models = new Map(data.models.map((m) => [m.name, m]));
    const issuers: AuthFlow["issuers"] = [];
    for (const ep of data.endpoints) {
        if (ep.security?.length || ep.origin === "client") continue;
        const success = ep.responses.filter((r) => /^2/.test(r.status));
        const field = success.map((r) => (r.schema ? tokenField(r.schema, models) : undefined)).find(Boolean);
        if (!ep.issuesToken && !(field && LOGIN_PATH.test(ep.path))) continue;
        const issue: TokenIssue = { ...(ep.issuesToken ?? {}) };
        if (field) issue.field = field;
        ep.issuesToken = issue;
        issuers.push({ endpointId: ep.id, ...issue });
    }
    if (!issuers.length) return;
    data.authFlow = {
        issuers,
        schemes: [...new Set(protectedEps.flatMap((e) => e.security ?? []).filter((id) => ids.has(id)))],
        protected: protectedEps.map((e) => e.id),
        public: data.endpoints.filter((e) => !e.security?.length && e.origin !== "client" && !issuers.some((i) => i.endpointId === e.id)).map((e) => e.id),
    };
}

/** Busca el campo del token en la respuesta (sigue referencias, uniones y un nivel de anidación). */
function tokenField(schema: Schema, models: Map<string, ModelDoc>, depth = 0, seen = new Set<string>()): string | undefined {
    if (depth > 3) return undefined;
    switch (schema.kind) {
        case "ref": {
            if (seen.has(schema.name)) return undefined;
            const m = models.get(schema.name);
            return m ? tokenField(m.schema, models, depth, new Set(seen).add(schema.name)) : undefined;
        }
        case "union":
            for (const v of schema.variants) {
                const f = tokenField(v, models, depth, seen);
                if (f) return f;
            }
            return undefined;
        case "object": {
            const direct = schema.properties.find((p) => TOKEN_FIELD.test(p.name) && isStringLike(p.schema));
            if (direct) return direct.name;
            for (const p of schema.properties) {
                const inner = tokenField(p.schema, models, depth + 1, seen);
                if (inner) return `${p.name}.${inner}`;
            }
            return undefined;
        }
        default:
            return undefined;
    }
}

function isStringLike(schema: Schema): boolean {
    return (schema.kind === "primitive" && (schema.type === "string" || schema.type === "any")) || schema.kind === "union";
}
