/* ==========================================================================
   tsdocgen — aplicación del sitio de documentación (sin dependencias)
   ========================================================================== */
(function () {
    "use strict";

    const DATA = window.__TSDOCGEN__;
    const app = document.getElementById("app");
    if (!DATA) {
        app.innerHTML = '<div class="empty-state"><h2>No se encontraron datos</h2><p>Falta assets/docs-data.js</p></div>';
        return;
    }

    // ───────────────────────────── i18n ─────────────────────────────

    const I18N = {
        en: {
            search: "Search", searchPlaceholder: "Search endpoints, models, functions…", noResults: "No results for",
            navigate: "navigate", select: "select", close: "close",
            introduction: "Introduction", reference: "Reference",
            copyMarkdown: "Copy as Markdown", testRequest: "Test Request", openClient: "Open API Client", apiClient: "API Client",
            showSchema: "Show Schema", copied: "Copied to clipboard", copy: "Copy",
            pathParams: "Path Parameters", queryParams: "Query Parameters", headers: "Headers", cookies: "Cookies",
            body: "Request Body", responses: "Responses", required: "required", optional: "optional",
            readonly: "read-only", deprecated: "deprecated", pattern: "Pattern", example: "Example", default: "Default",
            showChild: "Show child attributes", hideChild: "Hide child attributes", usedIn: "Used in:", within: "within",
            noExample: "No example available", noSchema: "No schema documented",
            properties: "Properties", values: "Values", usedBy: "Used by", typescript: "TypeScript",
            parameters: "Parameters", returns: "Returns", throws: "Throws", seeAlso: "See also", since: "Since",
            signature: "Signature", constructorT: "Constructor", methods: "Methods", members: "Properties",
            viewEndpoint: "View endpoint", source: "Source", previous: "Previous", next: "Next",
            exploreApi: "Explore the API", downloadOpenapi: "Download OpenAPI", baseUrl: "Base URL",
            endpoints: "Endpoints", models: "Models", functions: "Functions & classes", groups: "Groups",
            generatedBy: "Generated with", notFound: "Page not found", notFoundText: "The page you are looking for does not exist.",
            goHome: "Go to introduction", theme: "Toggle theme", menu: "Menu",
            send: "Send", params: "Params", response: "Response", sending: "Sending request…",
            clientEmpty: "Send a request to see the response here", requestFailed: "Request failed",
            corsHint: "The browser blocked the request or the server is unreachable. Check the URL and that the API allows CORS from this origin.",
            addParam: "Add", time: "time", size: "size", resetValues: "Reset", bodyLabel: "Body",
            arrayOf: "Array of", oneOf: "One of", anyValue: "Any value",
            items: "items", status: "Status",
            relations: "Relationships", calls: "Calls", calledBy: "Called by", noCalls: "Does not call other project functions",
            notCalled: "Not called from the project", implementedBy: "Implemented by", handler: "Handler", extendsT: "Extends",
            usesModels: "References", usedInCode: "Used in code", auto: "auto", type: "Type", value: "Value",
            autoHint: "Generated automatically from the code (names and types). Add a JSDoc comment to replace it.",
            exampleAuto: "Generated example", modules: "Modules", imports: "Imports", importedBy: "Imported by", packages: "Packages",
            exportsT: "Exports", files: "files", modulesIntro: "Project files, what each one exports and how they depend on each other.",
            origin_express: "Express", origin_fastify: "Fastify", origin_nestjs: "NestJS", origin_client: "HTTP client", origin_jsdoc: "JSDoc",
            detectedFrom: "Detected from", nothing: "None",
            auth: "Authentication", authorization: "Authorization", authSaved: "Saved only in this browser; it is sent with the test requests and shown in the code examples.",
            token: "Token", username: "Username", password: "Password", apiKey: "API key", bearerToken: "Bearer token", basicAuth: "Basic auth",
            showSecret: "Show", hideSecret: "Hide", clear: "Clear", configured: "configured", notConfigured: "not configured",
            authIntro: "Enter your credentials once: they are used by the API client and the code examples of every endpoint that requires them.",
            authDetected: "Detected from the code", publicEndpoint: "public", authIn: "in",
            afTitle: "How to authenticate", afIntro: "Deduced from the code: which endpoint issues the token and which endpoints require it.",
            afStep1: "Log in", afStep2: "Receive the token", afStep3: "Send it in each request", afSend: "Send", afTry: "Try login",
            afField: "response field", afExpires: "expires in", afExpiresSentence: "Expires in", afClaims: "contains", afProtected: "{n} protected endpoints", afPublic: "Public:",
            afIssuer: "This endpoint issues the token (field `{field}` of the response) used by {n} endpoints.",
            afIssuerHint: "Try it in the API client and save the token with one click.", afNoToken: "No token? Get it with",
            afReceived: "Token received in `{field}`", afSaved: "Token saved: it will be sent automatically", afUse: "Use this token",
            afSavedToast: "Token saved for {n} endpoints",
            flow: "Request flow", flowHint: "Path of the request deduced from the code: it shows every possible branch, not a specific execution.",
            dependsOn: "Depends on", viewQuery: "View query", throwsShort: "throws",
            flow_client: "client", flow_middleware: "middleware", flow_handler: "handler", flow_function: "function", flow_database: "database",
            flow_http: "external API", flow_mail: "email", flow_file: "files", flow_token: "token", flow_response: "response",
        },
        es: {
            search: "Buscar", searchPlaceholder: "Buscar endpoints, modelos, funciones…", noResults: "Sin resultados para",
            navigate: "navegar", select: "abrir", close: "cerrar",
            introduction: "Introducción", reference: "Referencia",
            copyMarkdown: "Copiar como Markdown", testRequest: "Probar petición", openClient: "Abrir cliente API", apiClient: "Cliente API",
            showSchema: "Ver esquema", copied: "Copiado al portapapeles", copy: "Copiar",
            pathParams: "Parámetros de ruta", queryParams: "Parámetros de consulta", headers: "Cabeceras", cookies: "Cookies",
            body: "Cuerpo de la petición", responses: "Respuestas", required: "requerido", optional: "opcional",
            readonly: "solo lectura", deprecated: "obsoleto", pattern: "Patrón", example: "Ejemplo", default: "Por defecto",
            showChild: "Ver atributos hijos", hideChild: "Ocultar atributos hijos", usedIn: "Usado en:", within: "dentro de",
            noExample: "No hay ejemplo disponible", noSchema: "Sin esquema documentado",
            properties: "Propiedades", values: "Valores", usedBy: "Usado por", typescript: "TypeScript",
            parameters: "Parámetros", returns: "Retorna", throws: "Lanza", seeAlso: "Ver también", since: "Desde",
            signature: "Firma", constructorT: "Constructor", methods: "Métodos", members: "Propiedades",
            viewEndpoint: "Ver endpoint", source: "Código fuente", previous: "Anterior", next: "Siguiente",
            exploreApi: "Explorar la API", downloadOpenapi: "Descargar OpenAPI", baseUrl: "URL base",
            endpoints: "Endpoints", models: "Modelos", functions: "Funciones y clases", groups: "Grupos",
            generatedBy: "Generado con", notFound: "Página no encontrada", notFoundText: "La página que buscas no existe.",
            goHome: "Ir a la introducción", theme: "Cambiar tema", menu: "Menú",
            send: "Enviar", params: "Parámetros", response: "Respuesta", sending: "Enviando petición…",
            clientEmpty: "Envía una petición para ver la respuesta aquí", requestFailed: "La petición falló",
            corsHint: "El navegador bloqueó la petición o el servidor no responde. Revisa la URL y que la API permita CORS desde este origen.",
            addParam: "Agregar", time: "tiempo", size: "tamaño", resetValues: "Restablecer", bodyLabel: "Body",
            arrayOf: "Arreglo de", oneOf: "Uno de", anyValue: "Cualquier valor",
            items: "elementos", status: "Estado",
            relations: "Relaciones", calls: "Llama a", calledBy: "Llamado por", noCalls: "No llama a otras funciones del proyecto",
            notCalled: "No se llama desde el proyecto", implementedBy: "Implementado por", handler: "Implementado en", extendsT: "Extiende",
            usesModels: "Referencia a", usedInCode: "Usado en el código", auto: "auto", type: "Tipo", value: "Valor",
            autoHint: "Generado automáticamente a partir del código (nombres y tipos). Agrega un comentario JSDoc para reemplazarlo.",
            exampleAuto: "Ejemplo generado", modules: "Módulos", imports: "Importa", importedBy: "Importado por", packages: "Paquetes",
            exportsT: "Exporta", files: "archivos", modulesIntro: "Archivos del proyecto, qué exporta cada uno y cómo dependen entre sí.",
            origin_express: "Express", origin_fastify: "Fastify", origin_nestjs: "NestJS", origin_client: "Cliente HTTP", origin_jsdoc: "JSDoc",
            detectedFrom: "Detectado en", nothing: "Ninguno",
            auth: "Autenticación", authorization: "Autorización", authSaved: "Se guarda solo en este navegador; se envía en las peticiones de prueba y aparece en los ejemplos de código.",
            token: "Token", username: "Usuario", password: "Contraseña", apiKey: "API key", bearerToken: "Bearer token", basicAuth: "Basic auth",
            showSecret: "Mostrar", hideSecret: "Ocultar", clear: "Borrar", configured: "configurada", notConfigured: "sin configurar",
            authIntro: "Escribe tus credenciales una vez: las usan el cliente API y los ejemplos de código de todos los endpoints que las requieren.",
            authDetected: "Detectado en el código", publicEndpoint: "público", authIn: "en",
            afTitle: "Cómo autenticarse", afIntro: "Deducido del código: qué endpoint entrega el token y qué endpoints lo piden.",
            afStep1: "Inicia sesión", afStep2: "Recibe el token", afStep3: "Envíalo en cada petición", afSend: "Envía", afTry: "Probar login",
            afField: "campo de la respuesta", afExpires: "expira en", afExpiresSentence: "Expira en", afClaims: "contiene", afProtected: "{n} endpoints protegidos", afPublic: "Públicos:",
            afIssuer: "Este endpoint entrega el token (campo `{field}` de la respuesta) que usan {n} endpoints.",
            afIssuerHint: "Pruébalo en el cliente API y guarda el token con un clic.", afNoToken: "¿No tienes token? Obtenlo con",
            afReceived: "Token recibido en `{field}`", afSaved: "Token guardado: se enviará automáticamente", afUse: "Usar este token",
            afSavedToast: "Token guardado para {n} endpoints",
            flow: "Flujo de la petición", flowHint: "Recorrido deducido del código: muestra todas las ramas posibles, no una ejecución concreta.",
            dependsOn: "Depende de", viewQuery: "Ver consulta", throwsShort: "lanza",
            flow_client: "cliente", flow_middleware: "middleware", flow_handler: "controlador", flow_function: "función", flow_database: "base de datos",
            flow_http: "API externa", flow_mail: "correo", flow_file: "archivos", flow_token: "token", flow_response: "respuesta",
        },
    };
    const LANG = DATA.meta.lang === "es" ? "es" : "en";
    const t = (k) => I18N[LANG][k] ?? I18N.en[k] ?? k;
    /** En la documentación protegida, openapi.json viaja cifrado y gate.js lo expone como blob. */
    const OPENAPI_HREF = window.__TSDOCGEN_OPENAPI_URL__ || "openapi.json";

    // ───────────────────────────── Utilidades ─────────────────────────────

    const esc = (s) =>
        String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const stripHtml = (html) => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const normChar = (c) => c.normalize("NFD")[0].toLowerCase();
    const norm = (s) => Array.from(String(s ?? "")).map(normChar).join("");

    const store = {
        get(key, fallback) {
            try {
                const v = localStorage.getItem("tsdocgen:" + key);
                return v === null ? fallback : JSON.parse(v);
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem("tsdocgen:" + key, JSON.stringify(value));
            } catch {
                /* almacenamiento no disponible */
            }
        },
    };

    const ICONS = {
        search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
        chevron: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
        chevronDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
        copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
        check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
        play: '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
        sun: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
        moon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
        menu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
        x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
        plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        external: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>',
        download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14"/></svg>',
        arrowRight: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
        arrowLeft: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
        send: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"/></svg>',
        terminal: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 17 6-6-6-6M12 19h8"/></svg>',
        lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
        eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
        key: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M16 7l3 3M18 5l2 2"/></svg>',
        sparkle: '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9z"/></svg>',
        enter: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 10 4 15l5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>',
    };

    // ───────────────────────────── Índices ─────────────────────────────

    DATA.modules = DATA.modules || [];
    const byId = new Map();
    [...DATA.endpoints, ...DATA.models, ...DATA.symbols].forEach((x) => byId.set(x.id, x));
    const modulesById = new Map(DATA.modules.map((m) => [m.id, m]));
    const modelsByName = new Map(DATA.models.map((m) => [m.name, m]));
    const symbolsByName = new Map(DATA.symbols.map((s) => [s.name, s]));
    const navOrder = DATA.nav.flatMap((g) => g.items);
    const groupOf = new Map();
    DATA.nav.forEach((g, gi) => g.items.forEach((i) => groupOf.set(i.id, gi)));

    const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
    const modKey = isMac ? "⌘" : "Ctrl";

    // ───────────────────────────── Resaltado de sintaxis ─────────────────────────────

    const kw = (words) => new RegExp("\\b(?:" + words.split(" ").join("|") + ")\\b", "y");
    const STR_D = /"(?:\\.|[^"\\\n])*"/y;
    const STR_S = /'(?:\\.|[^'\\\n])*'/y;
    const NUM = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    const FN = /[A-Za-z_$][\w$]*(?=\s*\()/y;

    const RULES = {
        json: [
            ["t-key", /"(?:\\.|[^"\\])*"(?=\s*:)/y],
            ["t-str", /"(?:\\.|[^"\\])*"/y],
            ["t-num", NUM],
            ["t-bool", kw("true false null")],
            ["t-punct", /[{}[\],:]/y],
        ],
        shell: [
            ["t-com", /#.*/y],
            ["t-str", /'[^']*'/y],
            ["t-str", STR_D],
            ["t-cmd", kw("curl")],
            ["t-attr", /--?[A-Za-z][\w-]*/y],
        ],
        js: [
            ["t-com", /\/\/.*|\/\*[\s\S]*?\*\//y],
            ["t-str", STR_S], ["t-str", STR_D], ["t-str", /`(?:\\.|[^`\\])*`/y],
            ["t-kw", kw("import from export const let var await async function return new if else for of in while class extends interface type implements public private protected readonly static throw try catch finally typeof keyof as default switch case break")],
            ["t-bool", kw("true false null undefined this")],
            ["t-num", NUM],
            ["t-fn", FN],
            ["t-type", /\b[A-Z][\w$]*/y],
        ],
        python: [
            ["t-com", /#.*/y],
            ["t-str", STR_D], ["t-str", STR_S],
            ["t-kw", kw("import from as def return if else elif for in while class with try except finally raise lambda not and or is")],
            ["t-bool", kw("True False None")],
            ["t-num", NUM],
            ["t-fn", FN],
        ],
        php: [
            ["t-com", /\/\/.*|#.*/y],
            ["t-kw", /<\?php/y],
            ["t-str", STR_S], ["t-str", STR_D],
            ["t-attr", /\$[A-Za-z_]\w*/y],
            ["t-kw", kw("echo return true false null array new")],
            ["t-type", /\b[A-Z][A-Z0-9_]+\b/y],
            ["t-num", NUM],
            ["t-fn", FN],
        ],
        go: [
            ["t-com", /\/\/.*/y],
            ["t-str", STR_D], ["t-str", /`[^`]*`/y],
            ["t-kw", kw("package import func var const return defer if else for range go struct type map nil")],
            ["t-num", NUM],
            ["t-fn", FN],
            ["t-type", /\b[A-Z][\w]*/y],
        ],
    };
    RULES.sql = [
        ["t-com", /--.*|\/\*[\s\S]*?\*\//y],
        ["t-str", STR_S],
        ["t-attr", /@[A-Za-z_]\w*/y],
        ["t-kw", new RegExp("\\b(?:" + "select from where and or not in is null as on join left right inner outer full cross insert into values update set delete merge using when matched then else end case group by order having limit top offset fetch next rows only distinct union all exists between like with exec execute call create alter drop table index view procedure returns declare begin commit rollback asc desc cast convert isnull coalesce count sum avg min max over partition".split(" ").join("|") + ")\\b", "iy")],
        ["t-num", NUM],
        ["t-fn", FN],
    ];
    RULES.ts = RULES.js;
    RULES.typescript = RULES.js;
    RULES.javascript = RULES.js;
    RULES.bash = RULES.shell;
    RULES.sh = RULES.shell;
    RULES.py = RULES.python;

    const FALLBACK = /[A-Za-z_$][\w$]*|\s+|[\s\S]/y;

    /** Resalta código; los tokens multilínea se cierran/abren en cada salto para poder numerar líneas. */
    function highlight(code, lang) {
        const rules = RULES[lang] || [];
        let out = "";
        let i = 0;
        while (i < code.length) {
            let matched = false;
            for (const [cls, re] of rules) {
                re.lastIndex = i;
                const m = re.exec(code);
                if (m && m[0].length) {
                    out += '<span class="' + cls + '">' + esc(m[0]).split("\n").join('</span>\n<span class="' + cls + '">') + "</span>";
                    i += m[0].length;
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                FALLBACK.lastIndex = i;
                const m = FALLBACK.exec(code);
                out += esc(m[0]);
                i += m[0].length;
            }
        }
        return out;
    }

    function codeBlock(code, lang, { numbered = false } = {}) {
        const html = highlight(code, lang);
        if (!numbered) return '<pre class="code"><code>' + html + "</code></pre>";
        const lines = html.split("\n").map((l) => '<span class="ln">' + (l || " ") + "</span>");
        return '<pre class="code numbered"><code>' + lines.join("") + "</code></pre>";
    }

    function prettyJson(text) {
        if (text == null) return { text: "", lang: "" };
        try {
            return { text: JSON.stringify(JSON.parse(text), null, 2), lang: "json" };
        } catch {
            return { text: String(text), lang: "" };
        }
    }

    // ───────────────────────────── Copiar ─────────────────────────────

    const copyRegistry = new Map();
    let copySeq = 0;
    function copyable(text) {
        const key = "c" + ++copySeq;
        copyRegistry.set(key, text);
        return key;
    }
    function copyBtn(text, { label = false, cls = "" } = {}) {
        return (
            '<button class="btn sm ' + (label ? "" : "icon ") + cls + '" data-action="copy" data-copy="' + copyable(text) + '" title="' + esc(t("copy")) + '" aria-label="' + esc(t("copy")) + '">' +
            ICONS.copy + (label ? "<span>" + esc(label) + "</span>" : "") + "</button>"
        );
    }
    async function copyText(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
        }
        toast(t("copied"));
        if (btn) {
            const original = btn.innerHTML;
            btn.classList.add("copied");
            btn.innerHTML = ICONS.check + (btn.querySelector("span") ? "<span>" + esc(btn.querySelector("span").textContent) + "</span>" : "");
            setTimeout(() => {
                btn.classList.remove("copied");
                btn.innerHTML = original;
            }, 1400);
        }
    }

    let toastHost;
    function toast(message) {
        if (!toastHost) {
            toastHost = document.createElement("div");
            toastHost.className = "toast-host";
            document.body.appendChild(toastHost);
        }
        const el = document.createElement("div");
        el.className = "toast";
        el.innerHTML = ICONS.check + "<span>" + esc(message) + "</span>";
        toastHost.appendChild(el);
        setTimeout(() => el.remove(), 1800);
    }

    // ───────────────────────────── Schemas ─────────────────────────────

    function resolve(schema, seen) {
        let s = schema;
        let guard = 0;
        while (s && s.kind === "ref" && guard++ < 10) {
            const m = modelsByName.get(s.name);
            if (!m) return { kind: "primitive", type: "any", label: s.name };
            if (seen) {
                if (seen.has(s.name)) return null;
                seen = new Set(seen).add(s.name);
            }
            s = m.schema;
        }
        return s;
    }

    function typeLabel(schema, html = true) {
        if (!schema) return "any";
        switch (schema.kind) {
            case "primitive": {
                const cls = schema.classRef && symbolsByName.get(schema.classRef);
                if (cls && html) return '<a href="#/' + esc(cls.id) + '">' + esc(schema.classRef) + "</a>";
                const base = esc(schema.label || schema.type);
                return schema.format ? base + (html ? '<span class="param-flag">&lt;' + esc(schema.format) + "&gt;</span>" : "<" + schema.format + ">") : base;
            }
            case "literal":
                return "enum";
            case "enum":
                return "enum";
            case "array": {
                const inner = typeLabel(schema.items, html);
                return (schema.items.kind === "union" ? "(" + inner + ")" : inner) + "[]";
            }
            case "tuple":
                return "[" + schema.items.map((i) => typeLabel(i, html)).join(", ") + "]";
            case "object":
                return schema.additional && !schema.properties.length ? "Record&lt;string, " + typeLabel(schema.additional, html) + "&gt;" : "object";
            case "union":
                return schema.variants.map((v) => typeLabel(v, html)).join(" | ");
            case "ref": {
                const m = modelsByName.get(schema.name);
                if (!html || !m) return esc(schema.name);
                return '<a href="#/' + esc(m.id) + '">' + esc(schema.name) + "</a>";
            }
        }
        return "any";
    }

    const typeText = (schema) => typeLabel(schema, false).replace(/&lt;/g, "<").replace(/&gt;/g, ">");

    /** Devuelve el objeto con propiedades "dentro" del schema (sigue refs, arrays y uniones). */
    function childObject(schema, seen) {
        const s = resolve(schema, seen);
        if (!s) return null;
        if (s.kind === "object" && s.properties.length) return s;
        if (s.kind === "array") return childObject(s.items, seen);
        if (s.kind === "union") {
            for (const v of s.variants) {
                const c = childObject(v, seen);
                if (c) return c;
            }
        }
        return null;
    }

    function refsOf(schema) {
        const out = new Set();
        (function walk(s) {
            if (!s) return;
            if (s.kind === "ref") out.add(s.name);
            else if (s.kind === "array") walk(s.items);
            else if (s.kind === "union") s.variants.forEach(walk);
        })(schema);
        return out;
    }

    // ───────────────────────────── Relaciones ─────────────────────────────

    const KIND_ICON = { endpoint: "→", model: "{ }", function: "ƒ", class: "C", variable: "c", method: "ƒ", module: "▤", external: "◆" };

    function refHref(ref) {
        if (!ref.id) return null;
        return "#/" + ref.id + (ref.anchor ? "/" + ref.anchor : "");
    }

    /** Enlace compacto a otro elemento (o solo etiqueta si no está documentado). */
    function chip(ref) {
        const href = refHref(ref);
        let icon = KIND_ICON[ref.kind] || "ƒ";
        let cls = "chip k-" + (ref.kind || "plain");
        if (ref.kind === "endpoint") {
            const ep = byId.get(ref.id);
            if (ep) {
                icon = ep.method;
                cls += " m-" + ep.method.toLowerCase();
            }
        }
        const inner = '<span class="chip-icon">' + esc(icon) + '</span><span class="chip-label">' + esc(ref.label) + "</span>";
        return href ? '<a class="' + cls + '" href="' + esc(href) + '">' + inner + "</a>" : '<span class="' + cls + ' plain">' + inner + "</span>";
    }

    const chips = (refs) => '<div class="chips">' + refs.map(chip).join("") + "</div>";

    function autoBadge() {
        return '<span class="badge auto" title="' + esc(t("autoHint")) + '">' + ICONS.sparkle + esc(t("auto")) + "</span>";
    }

    /** Diagrama "llamado por → este → llama a". */
    function flowHtml(selfLabel, calledBy, calls) {
        calledBy = calledBy || [];
        calls = calls || [];
        if (!calledBy.length && !calls.length) return "";
        const col = (refs, empty, side) =>
            '<div class="flow-col flow-' + side + '">' + (refs.length ? refs.map(chip).join("") : '<span class="flow-empty">' + esc(empty) + "</span>") + "</div>";
        return (
            '<div class="flow"><div class="flow-head"><span>' + esc(t("calledBy")) + "</span><span></span><span>" + esc(t("calls")) + "</span></div>" +
            '<div class="flow-body">' + col(calledBy, t("notCalled"), "in") +
            '<div class="flow-center"><span class="flow-line"></span><span class="flow-node">' + esc(selfLabel) + '</span><span class="flow-line"></span></div>' +
            col(calls, t("noCalls"), "out") + "</div></div>"
        );
    }

    function relationsSection(selfLabel, calledBy, calls) {
        const flow = flowHtml(selfLabel, calledBy, calls);
        return flow ? '<section class="section"><h2 class="section-title">' + esc(t("relations")) + "</h2>" + flow + "</section>" : "";
    }

    function linkSection(title, refs) {
        if (!refs || !refs.length) return "";
        return '<section class="section"><h2 class="section-title">' + esc(title) + '<span class="meta">' + refs.length + "</span></h2>" + chips(refs) + "</section>";
    }

    function popover(label, value) {
        return (
            '<span class="pop" tabindex="0"><span class="pop-trigger">' + esc(label) + '</span><span class="pop-body"><span class="pop-label">' +
            esc(label) + "</span>" + esc(value) + "</span></span>"
        );
    }

    /**
     * Fila de parámetro / propiedad. `field` acepta tanto ParamDoc como Property.
     */
    function fieldRow(field, depth, seen) {
        const s = resolve(field.schema, new Set()) || field.schema;
        const parts = [];
        parts.push('<span class="param-name' + (field.deprecated ? " deprecated" : "") + '">' + esc(field.name) + "</span>");
        parts.push('<span class="param-type">' + (field.typeHtml ?? typeLabel(field.schema)) + "</span>");
        if (s && s.kind === "literal") parts.push('<span class="param-const">const: <code>' + esc(s.value) + "</code></span>");
        if (field.required) parts.push('<span class="param-required">' + esc(t("required")) + "</span>");
        if (field.readonly) parts.push('<span class="param-flag">' + esc(t("readonly")) + "</span>");
        if (field.deprecated) parts.push('<span class="badge warn">' + esc(t("deprecated")) + "</span>");
        if (field.pattern) parts.push(popover(t("pattern"), field.pattern));
        if (field.format) parts.push('<span class="param-flag">&lt;' + esc(field.format) + "&gt;</span>");
        if (field.default !== undefined) parts.push(popover(t("default"), field.default));
        const example =
            field.example !== undefined
                ? typeof field.example === "string"
                    ? field.example
                    : JSON.stringify(field.example)
                : s && s.kind === "literal"
                  ? String(s.value)
                  : undefined;
        if (example !== undefined) parts.push(popover(t("example"), example));

        let html = '<div class="param"><div class="param-head">' + parts.join("") + "</div>";
        if (field.description) html += '<div class="param-desc">' + field.description + "</div>";
        if (s && s.kind === "enum" && s.values.length) {
            html += '<div class="enum-values">' + s.values.map((v) => "<code>" + esc(typeof v === "string" ? v : String(v)) + "</code>").join("") + "</div>";
        }

        const nextSeen = new Set(seen);
        refsOf(field.schema).forEach((r) => nextSeen.add(r));
        const child = depth < 6 ? childObject(field.schema, seen) : null;
        if (child) {
            html +=
                '<details class="child"><summary><span class="plus">' + ICONS.plus + "</span><span>" + esc(t("showChild")) + "</span></summary>" +
                '<div class="child-body">' + child.properties.map((p) => fieldRow(p, depth + 1, nextSeen)).join("") + "</div></details>";
        }
        return html + "</div>";
    }

    /** Lista de propiedades de un schema completo (body, respuesta, modelo). */
    function schemaBlock(schema, seen = new Set()) {
        if (!schema) return '<div class="no-schema">' + esc(t("noSchema")) + "</div>";
        refsOf(schema).forEach((r) => seen.add(r));
        const s = resolve(schema, new Set());
        let prefix = "";
        if (s && s.kind === "array") prefix = '<p class="section-desc">' + esc(t("arrayOf")) + ' <span class="param-type">' + typeLabel(s.items) + "</span></p>";
        const obj = childObject(schema, new Set());
        if (obj) {
            let html = prefix + '<div class="params-list">' + obj.properties.map((p) => fieldRow(p, 0, seen)).join("") + "</div>";
            if (obj.additional) html += '<p class="section-desc">+ <code class="inline-code">[key: string]</code>: <span class="param-type">' + typeLabel(obj.additional) + "</span></p>";
            return html;
        }
        if (s && s.kind === "enum") {
            return '<div class="enum-values" style="margin-top:14px">' + s.values.map((v) => "<code>" + esc(v) + "</code>").join("") + "</div>";
        }
        if (s && s.kind === "union") {
            return '<p class="section-desc">' + esc(t("oneOf")) + ': <span class="param-type">' + s.variants.map((v) => typeLabel(v)).join(" | ") + "</span></p>";
        }
        return '<p class="section-desc"><span class="param-type">' + typeLabel(schema) + "</span></p>";
    }

    // ───────────────────────────── Flujo de la petición ─────────────────────────────

    const FLOW_ICONS = {
        client: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
        middleware: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/></svg>',
        handler: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
        function: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h-2a3 3 0 0 0-3 3v10a3 3 0 0 1-3 3H6M7 11h8"/></svg>',
        database: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
        http: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
        mail: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
        file: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/></svg>',
        token: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M16 7l3 3M18 5l2 2"/></svg>',
        response: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    };

    function flowExitHtml(x) {
        const isThrow = x.status === "throw";
        const cls = isThrow ? "s-t" : "s-" + x.status.charAt(0);
        return (
            '<div class="fc-exit ' + cls + '"><span class="fc-exit-arrow">↳</span><span class="status-code ' + cls + '">' + esc(isThrow ? t("throwsShort") : x.status) + "</span>" +
            (x.label ? '<span class="fc-exit-label">' + esc(x.label) + "</span>" : "") + "</div>"
        );
    }

    function flowStepHtml(s) {
        const href = s.ref && refHref(s.ref);
        const title = href ? '<a class="fc-title" href="' + esc(href) + '">' + esc(s.label) + "</a>" : '<span class="fc-title">' + esc(s.label) + "</span>";
        const kindLabel = t("flow_" + s.kind);
        let html =
            '<li class="fc-step k-' + esc(s.kind) + '"><div class="fc-node"><span class="fc-icon">' + (FLOW_ICONS[s.kind] || FLOW_ICONS.function) + '</span><div class="fc-main">' +
            '<div class="fc-head">' + title + '<span class="fc-kind">' + esc(kindLabel) + "</span></div>" +
            (s.detail ? '<div class="fc-detail">' + esc(s.detail) + "</div>" : "") +
            (s.tables && s.tables.length ? '<div class="fc-tables">' + s.tables.map((tb) => "<code>" + esc(tb) + "</code>").join("") + "</div>" : "") +
            (s.code ? '<details class="fc-code"><summary>' + esc(t("viewQuery")) + "</summary>" + codeBlock(s.code, "sql") + "</details>" : "") +
            "</div></div>";
        if (s.exits && s.exits.length) html += '<div class="fc-exits">' + s.exits.map(flowExitHtml).join("") + "</div>";
        if (s.children && s.children.length) html += '<ol class="fc-children">' + s.children.map(flowStepHtml).join("") + "</ol>";
        return html + "</li>";
    }

    function flowSectionHtml(ep) {
        const flow = ep.flow;
        if (!flow || !flow.steps.length) return "";
        const ext = flow.externals.length
            ? '<div class="fc-deps"><span class="fc-deps-label">' + esc(t("dependsOn")) + "</span>" +
              flow.externals.map((e) =>
                  '<span class="fc-dep k-' + esc(e.kind) + '">' + (FLOW_ICONS[e.kind] || "") + "<strong>" + esc(e.label) + "</strong>" +
                  (e.tables && e.tables.length ? '<span class="fc-dep-tables">' + esc(e.tables.join(", ")) + "</span>" : "") + "</span>",
              ).join("") + "</div>"
            : "";
        return (
            '<section class="section"><h2 class="section-title">' + esc(t("flow")) + autoBadge() + "</h2>" +
            '<p class="section-desc">' + esc(t("flowHint")) + "</p>" + ext +
            '<ol class="flowchart">' + flow.steps.map(flowStepHtml).join("") + "</ol></section>"
        );
    }

    function flowMarkdown(steps, depth = 0) {
        const lines = [];
        for (const s of steps) {
            const pad = "  ".repeat(depth);
            lines.push(pad + "- **" + t("flow_" + s.kind) + "**: `" + s.label + "`" + (s.detail ? " — " + s.detail : ""));
            for (const x of s.exits || []) lines.push(pad + "  - ↳ " + (x.status === "throw" ? t("throwsShort") : x.status) + (x.label ? " " + x.label : ""));
            if (s.children) lines.push(...flowMarkdown(s.children, depth + 1));
        }
        return lines;
    }

    // ───────────────────────────── Autenticación ─────────────────────────────

    const SCHEMES = new Map((DATA.meta.security || []).map((s) => [s.id, s]));
    /** Credenciales escritas por el usuario; solo viven en el localStorage de su navegador. */
    let authValues = store.get("auth", {});

    const schemesOf = (ep) => (ep && ep.security ? ep.security.map((id) => SCHEMES.get(id)).filter(Boolean) : []);
    const authValue = (id, field = "value") => (authValues[id] && authValues[id][field]) || "";

    function schemeTitle(s) {
        if (s.type === "apiKey" && /^authorization$/i.test(s.name || "")) return t("token");
        return s.type === "bearer" ? t("bearerToken") : s.type === "basic" ? t("basicAuth") : t("apiKey");
    }

    function schemeWhere(s) {
        if (s.type === "apiKey") return s.in + " · " + s.name;
        return "header · Authorization";
    }

    function isConfigured(s) {
        return s.type === "basic" ? !!(authValue(s.id, "user") || authValue(s.id, "pass")) : !!authValue(s.id);
    }

    function base64(text) {
        try {
            return btoa(unescape(encodeURIComponent(text)));
        } catch {
            return "";
        }
    }

    /**
     * Headers, query y cookies que añade la autenticación. Sin valor se usa un marcador
     * (`<token>`) para que los ejemplos de código muestren dónde va la credencial.
     */
    function authParts(ep, { placeholders = true } = {}) {
        const out = { headers: [], query: [], cookies: [] };
        for (const s of schemesOf(ep)) {
            if (s.type === "bearer") {
                const v = authValue(s.id) || (placeholders ? "<token>" : "");
                if (v) out.headers.push(["Authorization", "Bearer " + v]);
            } else if (s.type === "basic") {
                const user = authValue(s.id, "user");
                const pass = authValue(s.id, "pass");
                const v = user || pass ? base64(user + ":" + pass) : placeholders ? "<base64(usuario:contraseña)>" : "";
                if (v) out.headers.push(["Authorization", "Basic " + v]);
            } else {
                const isToken = /^authorization$/i.test(s.name || "");
                const v = authValue(s.id) || (placeholders ? (isToken ? "<token>" : "<" + (s.name || "api-key").toLowerCase() + ">") : "");
                if (!v) continue;
                if (s.in === "query") out.query.push([s.name, v]);
                else if (s.in === "cookie") out.cookies.push([s.name, v]);
                else out.headers.push([s.name, v]);
            }
        }
        return out;
    }

    function secretInput(id, field, placeholder, autocomplete) {
        const v = authValue(id, field);
        return (
            '<div class="secret-input"><input type="' + (field === "user" ? "text" : "password") + '" data-auth="' + esc(id) + '" data-field="' + field + '" value="' + esc(v) +
            '" placeholder="' + esc(placeholder) + '" autocomplete="' + autocomplete + '" spellcheck="false">' +
            (field === "user" ? "" : '<button type="button" class="secret-toggle" data-action="toggle-secret" title="' + esc(t("showSecret")) + '" aria-label="' + esc(t("showSecret")) + '">' + ICONS.eye + "</button>") +
            "</div>"
        );
    }

    /** Formulario para escribir las credenciales de uno o varios esquemas. */
    function authFormHtml(schemes, { compact = false } = {}) {
        if (!schemes.length) return "";
        let html = '<div class="auth-box' + (compact ? " compact" : "") + '">';
        for (const s of schemes) {
            html +=
                '<div class="auth-row" data-scheme="' + esc(s.id) + '"><div class="auth-label"><span class="auth-icon">' + ICONS.lock + '</span><span class="auth-name">' + esc(schemeTitle(s)) + "</span>" +
                '<code class="auth-where">' + esc(schemeWhere(s)) + "</code>" +
                '<span class="auth-status' + (isConfigured(s) ? " ok" : "") + '">' + esc(isConfigured(s) ? t("configured") : t("notConfigured")) + "</span></div>" +
                (s.description ? '<div class="auth-desc">' + esc(s.description) + "</div>" : "") +
                '<div class="auth-fields">' +
                (s.type === "basic"
                    ? secretInput(s.id, "user", t("username"), "username") + secretInput(s.id, "pass", t("password"), "current-password")
                    : secretInput(s.id, "value", s.type === "bearer" || /^authorization$/i.test(s.name || "") ? t("token") : s.name || t("apiKey"), "off")) +
                '<button type="button" class="btn sm ghost" data-action="clear-auth" data-id="' + esc(s.id) + '">' + esc(t("clear")) + "</button></div></div>";
        }
        return html + '<p class="hint auth-hint">' + esc(t("authSaved")) + "</p></div>";
    }

    function authSectionHtml(ep) {
        const schemes = schemesOf(ep);
        if (!schemes.length) return "";
        return '<section class="section"><h2 class="section-title">' + esc(t("authorization")) + "</h2>" + tokenSourceHtml(ep) + authFormHtml(schemes) + "</section>";
    }

    /** Refresca lo que depende de las credenciales sin perder el foco del input. */
    function syncAuth(id) {
        $('.auth-row[data-scheme="' + CSS.escape(id) + '"] .auth-status').forEach((el) => {
            const s = SCHEMES.get(id);
            const ok = s && isConfigured(s);
            el.classList.toggle("ok", !!ok);
            el.textContent = ok ? t("configured") : t("notConfigured");
        });
        const ep = byId.get(currentId);
        const card = $("#req-card");
        if (ep && ep.kind === "endpoint" && card) card.outerHTML = requestCardHtml(ep);
    }

    // ───────────────────────────── Flujo de autenticación (login → token) ─────────────────────────────

    const AUTH_FLOW = DATA.authFlow || null;
    const issuerOf = (epId) => (AUTH_FLOW ? AUTH_FLOW.issuers.find((i) => i.endpointId === epId) : null);
    const mainIssuer = () => (AUTH_FLOW ? AUTH_FLOW.issuers.map((i) => ({ issue: i, ep: byId.get(i.endpointId) })).find((x) => x.ep) : null);

    /** `token` / `data.accessToken` dentro de una respuesta JSON. */
    function readPath(obj, path) {
        return String(path || "")
            .split(".")
            .reduce((v, k) => (v && typeof v === "object" ? v[k] : undefined), obj);
    }

    /** Escapa y convierte `texto` en <code>texto</code>. */
    const codeTicks = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");

    function epChip(ep) {
        return chip({ label: ep.method + " " + ep.path, id: ep.id, kind: "endpoint" });
    }

    /** Cómo se envía el token: "Authorization: Bearer <token>" o el header/parámetro del esquema. */
    function tokenUsage() {
        const s = AUTH_FLOW && SCHEMES.get(AUTH_FLOW.schemes[0]);
        if (!s) return "";
        if (s.type === "bearer") return "Authorization: Bearer <token>";
        if (s.in === "query") return "?" + s.name + "=<token>";
        if (s.in === "cookie") return "Cookie: " + s.name + "=<token>";
        return s.name + ": <token>";
    }

    function bodyFields(ep) {
        if (!ep.body || !ep.body.schema) return [];
        const obj = childObject(ep.body.schema, new Set());
        return obj ? obj.properties.map((p) => p.name) : [];
    }

    function authFlowHtml() {
        const main = mainIssuer();
        if (!main) return "";
        const { issue, ep } = main;
        const fields = bodyFields(ep);
        const prot = AUTH_FLOW.protected.map((id) => byId.get(id)).filter(Boolean);
        const pub = AUTH_FLOW.public.map((id) => byId.get(id)).filter(Boolean);
        const step = (n, title, body) =>
            '<div class="af-step"><div class="af-num">' + n + '</div><div class="af-body"><div class="af-title">' + esc(title) + "</div>" + body + "</div></div>";

        const s1 =
            epChip(ep) +
            (fields.length ? '<div class="af-line">' + esc(t("afSend")) + " " + fields.map((f) => "<code>" + esc(f) + "</code>").join(" ") + "</div>" : "") +
            '<button class="btn sm af-try" data-action="test" data-id="' + esc(ep.id) + '">' + ICONS.play + "<span>" + esc(t("afTry")) + "</span></button>";
        const s2 =
            '<div class="af-line">' + esc(t("afField")) + " <code>" + esc(issue.field || "token") + "</code></div>" +
            (issue.via ? '<div class="af-meta">' + esc(issue.via) + (issue.expiresIn ? " · " + esc(t("afExpires")) + " " + esc(issue.expiresIn) : "") + "</div>" : "") +
            (issue.claims && issue.claims.length ? '<div class="af-meta">' + esc(t("afClaims")) + " " + issue.claims.map((c) => "<code>" + esc(c) + "</code>").join(" ") + "</div>" : "");
        const s3 =
            '<div class="af-line"><code class="af-usage">' + esc(tokenUsage()) + "</code></div>" +
            '<details class="af-list"><summary>' + esc(t("afProtected").replace("{n}", prot.length)) + "</summary>" + chips(prot.map((e) => ({ label: e.method + " " + e.path, id: e.id, kind: "endpoint" }))) + "</details>" +
            (pub.length ? '<div class="af-meta">' + esc(t("afPublic")) + " " + pub.map((e) => "<code>" + esc(e.method + " " + e.path) + "</code>").join(" ") + "</div>" : "");

        return (
            '<div class="section"><h2 class="section-title">' + esc(t("afTitle")) + autoBadge() + '</h2><p class="section-desc">' + esc(t("afIntro")) + "</p>" +
            '<div class="auth-flow">' + step(1, t("afStep1"), s1) + '<div class="af-arrow">' + ICONS.arrowRight + "</div>" + step(2, t("afStep2"), s2) +
            '<div class="af-arrow">' + ICONS.arrowRight + "</div>" + step(3, t("afStep3"), s3) + "</div></div>"
        );
    }

    /** Aviso en la página del login. */
    function issuerCalloutHtml(ep) {
        const issue = issuerOf(ep.id);
        if (!issue) return "";
        return (
            '<div class="callout token-callout"><span class="callout-icon">' + ICONS.key + "</span><div>" +
            codeTicks(t("afIssuer").replace("{field}", issue.field || "token").replace("{n}", AUTH_FLOW.protected.length)) +
            (issue.expiresIn ? " " + esc(t("afExpiresSentence")) + " <strong>" + esc(issue.expiresIn) + "</strong>." : "") +
            '<div class="callout-hint">' + esc(t("afIssuerHint")) + "</div></div></div>"
        );
    }

    /** "¿No tienes token? Obtenlo con POST /auth/login" en los endpoints protegidos. */
    function tokenSourceHtml(ep, { inClient = false } = {}) {
        if (!AUTH_FLOW || !AUTH_FLOW.protected.includes(ep.id)) return "";
        const main = mainIssuer();
        if (!main) return "";
        return (
            '<p class="token-source">' + ICONS.key + "<span>" + esc(t("afNoToken")) + " </span>" +
            (inClient
                ? '<button class="link-btn" data-action="client-switch" data-id="' + esc(main.ep.id) + '">' + esc(main.ep.method + " " + main.ep.path) + "</button>"
                : epChip(main.ep)) +
            "<span> (" + esc(t("afField")) + " <code>" + esc(main.issue.field || "token") + "</code>)</span></p>"
        );
    }

    /** Si la respuesta del login trae el token, ofrece guardarlo para el resto de endpoints. */
    function tokenBannerHtml() {
        const issue = issuerOf(client.epId);
        const r = client.response;
        if (!issue || !r || r.error || !/^2/.test(String(r.status))) return "";
        let token;
        try {
            token = readPath(JSON.parse(r.body), issue.field || "token");
        } catch {
            return "";
        }
        if (typeof token !== "string" || !token) return "";
        client.receivedToken = token.replace(/^Bearer\s+/i, "");
        const saved = AUTH_FLOW.schemes.every((id) => authValue(id) === client.receivedToken);
        return (
            '<div class="token-banner' + (saved ? " saved" : "") + '">' + ICONS.key + "<span>" + codeTicks(t(saved ? "afSaved" : "afReceived").replace("{field}", issue.field || "token")) + "</span>" +
            (saved ? "" : '<button class="btn sm accent" data-action="use-token">' + esc(t("afUse")) + "</button>") + "</div>"
        );
    }

    function useReceivedToken() {
        const token = client.receivedToken;
        if (!token || !AUTH_FLOW) return;
        for (const id of AUTH_FLOW.schemes) {
            authValues[id] = { ...(authValues[id] || {}), value: token };
            $('[data-auth="' + CSS.escape(id) + '"][data-field="value"]').forEach((i) => (i.value = token));
            syncAuth(id);
        }
        store.set("auth", authValues);
        toast(t("afSavedToast").replace("{n}", AUTH_FLOW.protected.length));
        repaintClientResponse();
    }

    // ───────────────────────────── Peticiones / snippets ─────────────────────────────

    const SNIPPET_LANGS = [
        { id: "curl", label: "Shell cURL", hl: "shell", color: "#89e051" },
        { id: "fetch", label: "JavaScript fetch", hl: "js", color: "#f1e05a" },
        { id: "axios", label: "Node.js Axios", hl: "js", color: "#7c5cff" },
        { id: "python", label: "Python requests", hl: "python", color: "#3572A5" },
        { id: "php", label: "PHP cURL", hl: "php", color: "#777bb4" },
        { id: "go", label: "Go net/http", hl: "go", color: "#00ADD8" },
    ];
    let snippetLang = store.get("lang", "curl");
    if (!SNIPPET_LANGS.some((l) => l.id === snippetLang)) snippetLang = "curl";

    const baseUrlFor = (ep) => store.get("base:" + (ep.baseUrl || DATA.meta.baseUrl || ""), null) ?? (ep.baseUrl || DATA.meta.baseUrl || "");

    function exampleValue(p) {
        if (p.example !== undefined) return String(p.example);
        if (p.default !== undefined) return String(p.default);
        const s = resolve(p.schema, new Set());
        if (s && s.kind === "literal") return String(s.value);
        if (s && s.kind === "enum" && s.values.length) return String(s.values[0]);
        return "";
    }

    const isPlaceholder = (v) => /^<[^>]+>$/.test(v) || /^\{\{.*\}\}$/.test(v);
    const enc = (v) => (isPlaceholder(v) ? v : encodeURIComponent(v));

    /** Construye la petición de ejemplo (o con los valores del cliente si se pasan). */
    function buildRequest(ep, values, { redact = false } = {}) {
        const pick = (p) => {
            if (values) return values[p.in + ":" + p.name];
            const v = exampleValue(p);
            if (v) return v;
            return p.required ? "<" + p.name + ">" : undefined;
        };
        let path = ep.path;
        const query = [];
        const headers = [];
        for (const p of ep.params) {
            const v = pick(p);
            if (v === undefined || (values && v === "")) continue;
            if (p.in === "path") path = path.replace("{" + p.name + "}", enc(v)).replace(":" + p.name, enc(v));
            else if (p.in === "query") query.push([p.name, v]);
            else if (p.in === "header") headers.push([p.name, v]);
            else if (p.in === "cookie") headers.push(["Cookie", p.name + "=" + v]);
        }
        // Credenciales del panel de autenticación (o marcadores si no hay / se van a compartir).
        const saved = authValues;
        if (redact) authValues = {};
        const auth = authParts(ep);
        authValues = saved;
        headers.push(...auth.headers);
        query.push(...auth.query);
        auth.cookies.forEach(([k, v]) => headers.push(["Cookie", k + "=" + v]));
        let body = null;
        if (ep.body) {
            body = ep.body.example ?? "";
            if (!headers.some(([k]) => k.toLowerCase() === "content-type")) headers.unshift(["Content-Type", ep.body.contentType]);
        }
        const base = baseUrlFor(ep);
        const qs = query.map(([k, v]) => encodeURIComponent(k) + "=" + enc(v)).join("&");
        return { method: ep.method, base, path, query, headers, body, contentType: ep.body?.contentType, url: base + path + (qs ? "?" + qs : "") };
    }

    const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
    const jsStr = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n") + "'";
    const jsKey = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : jsStr(k));
    const indent = (text, n) => text.split("\n").map((l, i) => (i === 0 ? l : " ".repeat(n) + l)).join("\n");
    const parseBody = (body) => {
        try {
            return { ok: true, value: JSON.parse(body) };
        } catch {
            return { ok: false };
        }
    };
    const jsObj = (entries, n) => "{\n" + entries.map(([k, v]) => " ".repeat(n + 2) + jsKey(k) + ": " + jsStr(v)).join(",\n") + "\n" + " ".repeat(n) + "}";

    function pyRepr(v, n = 0) {
        const pad = " ".repeat(n + 4);
        if (v === null) return "None";
        if (v === true) return "True";
        if (v === false) return "False";
        if (typeof v === "number") return String(v);
        if (typeof v === "string") return JSON.stringify(v);
        if (Array.isArray(v)) return v.length ? "[\n" + v.map((x) => pad + pyRepr(x, n + 4)).join(",\n") + "\n" + " ".repeat(n) + "]" : "[]";
        const keys = Object.keys(v);
        return keys.length ? "{\n" + keys.map((k) => pad + JSON.stringify(k) + ": " + pyRepr(v[k], n + 4)).join(",\n") + "\n" + " ".repeat(n) + "}" : "{}";
    }

    const GENERATORS = {
        curl(r) {
            const lines = ["curl " + shq(r.url)];
            if (r.method !== "GET") lines.push("  --request " + r.method);
            r.headers.forEach(([k, v]) => lines.push("  --header " + shq(k + ": " + v)));
            if (r.body != null && r.body !== "") lines.push("  --data " + shq(r.body));
            return lines.join(" \\\n");
        },
        fetch(r) {
            const opts = [];
            if (r.method !== "GET") opts.push("  method: " + jsStr(r.method));
            if (r.headers.length) opts.push("  headers: " + jsObj(r.headers, 2));
            if (r.body != null && r.body !== "") {
                const b = parseBody(r.body);
                opts.push("  body: " + (b.ok ? "JSON.stringify(" + indent(JSON.stringify(b.value, null, 2), 2) + ")" : jsStr(r.body)));
            }
            return (
                "const response = await fetch(" + jsStr(r.url) + (opts.length ? ", {\n" + opts.join(",\n") + "\n}" : "") + ");\n\n" +
                "const data = await response.json();\nconsole.log(data);"
            );
        },
        axios(r) {
            const opts = ["  method: " + jsStr(r.method), "  url: " + jsStr(r.base + r.path)];
            if (r.query.length) opts.push("  params: " + jsObj(r.query, 2));
            if (r.headers.length) opts.push("  headers: " + jsObj(r.headers, 2));
            if (r.body != null && r.body !== "") {
                const b = parseBody(r.body);
                opts.push("  data: " + (b.ok ? indent(JSON.stringify(b.value, null, 2), 2) : jsStr(r.body)));
            }
            return "import axios from 'axios';\n\nconst { data } = await axios.request({\n" + opts.join(",\n") + "\n});\n\nconsole.log(data);";
        },
        python(r) {
            const out = ["import requests", "", 'url = "' + r.base + r.path + '"', ""];
            const args = [];
            if (r.query.length) {
                out.push("params = " + pyRepr(Object.fromEntries(r.query)));
                args.push("params=params");
            }
            if (r.headers.length) {
                out.push("headers = " + pyRepr(Object.fromEntries(r.headers)));
                args.push("headers=headers");
            }
            if (r.body != null && r.body !== "") {
                const b = parseBody(r.body);
                if (b.ok) {
                    out.push("payload = " + pyRepr(b.value));
                    args.push("json=payload");
                } else {
                    out.push("payload = " + JSON.stringify(r.body));
                    args.push("data=payload");
                }
            }
            if (args.length) out.push("");
            out.push('response = requests.request("' + r.method + '", url' + (args.length ? ", " + args.join(", ") : "") + ")", "", "print(response.json())");
            return out.join("\n");
        },
        php(r) {
            const opts = [
                "    CURLOPT_URL => " + jsStr(r.url) + ",",
                "    CURLOPT_RETURNTRANSFER => true,",
                "    CURLOPT_CUSTOMREQUEST => '" + r.method + "',",
            ];
            if (r.headers.length) opts.push("    CURLOPT_HTTPHEADER => [\n" + r.headers.map(([k, v]) => "        " + jsStr(k + ": " + v) + ",").join("\n") + "\n    ],");
            if (r.body != null && r.body !== "") {
                const b = parseBody(r.body);
                opts.push("    CURLOPT_POSTFIELDS => " + jsStr(b.ok ? JSON.stringify(b.value) : r.body) + ",");
            }
            return "<?php\n\n$curl = curl_init();\n\ncurl_setopt_array($curl, [\n" + opts.join("\n") + "\n]);\n\n$response = curl_exec($curl);\ncurl_close($curl);\n\necho $response;";
        },
        go(r) {
            const hasBody = r.body != null && r.body !== "";
            const imports = ['"fmt"', '"io"', '"net/http"'].concat(hasBody ? ['"strings"'] : []);
            const lines = ["package main", "", "import (", ...imports.map((i) => "\t" + i), ")", "", "func main() {"];
            if (hasBody) {
                const b = parseBody(r.body);
                lines.push("\tpayload := strings.NewReader(`" + (b.ok ? JSON.stringify(b.value, null, 2) : r.body).replace(/`/g, "'") + "`)", "");
            }
            lines.push("\treq, _ := http.NewRequest(" + JSON.stringify(r.method) + ", " + JSON.stringify(r.url) + ", " + (hasBody ? "payload" : "nil") + ")");
            if (r.headers.length) {
                lines.push("");
                r.headers.forEach(([k, v]) => lines.push("\treq.Header.Add(" + JSON.stringify(k) + ", " + JSON.stringify(v) + ")"));
            }
            lines.push(
                "",
                "\tres, _ := http.DefaultClient.Do(req)",
                "\tdefer res.Body.Close()",
                "",
                "\tbody, _ := io.ReadAll(res.Body)",
                "\tfmt.Println(string(body))",
                "}",
            );
            return lines.join("\n");
        },
    };

    // ───────────────────────────── Markdown export ─────────────────────────────

    function endpointMarkdown(ep) {
        const L = ["# " + ep.title, "", "`" + ep.method + " " + ep.path + "`", ""];
        if (ep.deprecated) L.push("> **Deprecated**", "");
        if (ep.descriptionMd) L.push(ep.descriptionMd, "");
        if (ep.usedIn) {
            L.push("**" + t("usedIn") + "** " + ep.usedIn.callers.map((c) => "`" + c + "`").concat("`" + ep.usedIn.symbol + "()`").join(" → ") + " " + t("within") + " `" + ep.usedIn.file + "`", "");
        }
        const sections = [["path", t("pathParams")], ["query", t("queryParams")], ["header", t("headers")], ["cookie", t("cookies")]];
        for (const [loc, title] of sections) {
            const ps = ep.params.filter((p) => p.in === loc);
            if (!ps.length) continue;
            L.push("## " + title, "", "| Name | Type | Required | Description |", "| --- | --- | --- | --- |");
            ps.forEach((p) => L.push("| `" + p.name + "` | " + typeText(p.schema) + " | " + (p.required ? "✓" : "") + " | " + (p.descriptionMd || "").replace(/\n/g, " ").replace(/\|/g, "\\|") + " |"));
            L.push("");
        }
        if (ep.body) {
            L.push("## " + t("body"), "", "`" + ep.body.contentType + "`" + (ep.body.schema ? " — " + typeText(ep.body.schema) : ""), "");
            if (ep.body.example) L.push("```json", prettyJson(ep.body.example).text, "```", "");
        }
        if (ep.responses.length) {
            L.push("## " + t("responses"), "");
            ep.responses.forEach((r) => {
                L.push("### " + r.status + (r.description ? " — " + r.description : ""), "");
                if (r.schema) L.push("Schema: `" + typeText(r.schema) + "`", "");
                if (r.example) {
                    const pj = prettyJson(r.example);
                    L.push("```" + pj.lang, pj.text, "```", "");
                }
            });
        }
        if (ep.flow) L.push("## " + t("flow"), "", ...flowMarkdown(ep.flow.steps), "");
        L.push("## cURL", "", "```bash", GENERATORS.curl(buildRequest(ep, undefined, { redact: true })), "```", "");
        return L.join("\n");
    }

    // ───────────────────────────── Layout ─────────────────────────────

    function brandHtml() {
        const logo = DATA.meta.logo
            ? '<img src="' + esc(DATA.meta.logo) + '" alt="">'
            : esc((DATA.meta.title || "D").trim().charAt(0).toUpperCase());
        return (
            '<a class="brand" href="#/"><span class="brand-logo">' + logo + '</span><span class="brand-text"><span class="brand-title">' +
            esc(DATA.meta.title) + "</span>" + (DATA.meta.version ? '<span class="brand-version">v' + esc(DATA.meta.version) + "</span>" : "") + "</span></a>"
        );
    }

    function navItemHtml(item) {
        const right =
            item.kind === "endpoint"
                ? '<span class="method-badge m-' + item.method.toLowerCase() + '">' + esc(item.method) + "</span>"
                : item.kind === "model"
                  ? ""
                  : '<span class="nav-kind">' + (item.kind === "class" ? "class" : item.kind === "variable" ? "const" : "fn") + "</span>";
        return (
            '<a class="nav-item' + (item.deprecated ? " deprecated" : "") + '" href="#/' + esc(item.id) + '" data-id="' + esc(item.id) + '"><span class="nav-item-label">' +
            esc(item.title) + "</span>" + right + "</a>"
        );
    }

    function sidebarHtml() {
        let html = '<a class="nav-link" href="#/" data-id="intro">' + esc(t("introduction")) + "</a>";
        if (DATA.modules.length > 1) html += '<a class="nav-link" href="#/modules" data-id="modules"><span>' + esc(t("modules")) + '</span><span class="nav-count">' + DATA.modules.length + "</span></a>";
        let refLabelShown = false;
        const hasEndpoints = DATA.endpoints.length > 0;
        DATA.nav.forEach((g, gi) => {
            if (g.kind === "reference" && hasEndpoints && !refLabelShown) {
                html += '<div class="nav-section-label">' + esc(t("reference")) + "</div>";
                refLabelShown = true;
            }
            html +=
                '<div class="nav-group" data-group="' + gi + '"><button class="nav-group-btn" data-action="toggle-group" aria-expanded="false"><span>' + esc(g.name) +
                '</span><span class="chev">' + ICONS.chevron + '</span></button><div class="nav-items"><div class="nav-items-inner">' +
                g.items.map(navItemHtml).join("") + "</div></div></div>";
        });
        return html;
    }

    function themeIcon() {
        return document.documentElement.dataset.theme === "light" ? ICONS.moon : ICONS.sun;
    }

    function renderShell() {
        app.innerHTML =
            '<div class="layout" id="layout">' +
            '<aside class="sidebar" id="sidebar">' +
            '<div class="sb-head">' + brandHtml() +
            '<button class="search-btn" data-action="search">' + ICONS.search + "<span>" + esc(t("search")) + "</span><kbd>" + modKey + " K</kbd></button></div>" +
            '<nav class="sb-nav" id="nav">' + sidebarHtml() + "</nav>" +
            '<div class="sb-foot">' +
            (DATA.endpoints.length ? '<button class="btn" data-action="client">' + ICONS.external + "<span>" + esc(t("openClient")) + "</span></button>" : "") +
            '<button class="btn icon" data-action="theme" title="' + esc(t("theme")) + '" aria-label="' + esc(t("theme")) + '" id="theme-btn">' + themeIcon() + "</button>" +
            "</div></aside>" +
            '<div class="scrim" data-action="close-nav"></div>' +
            '<div class="main">' +
            '<header class="topbar"><button class="btn icon ghost" data-action="open-nav" aria-label="' + esc(t("menu")) + '">' + ICONS.menu + "</button>" +
            '<span class="topbar-title">' + esc(DATA.meta.title) + "</span>" +
            '<button class="btn icon ghost" data-action="search" aria-label="' + esc(t("search")) + '">' + ICONS.search + "</button></header>" +
            '<main class="content" id="content"></main>' +
            '<footer class="footer"><span>' + esc(t("generatedBy")) + ' <a href="https://www.npmjs.com/package/tsdocgen" target="_blank" rel="noopener">' + esc(DATA.meta.generator) + "</a> · " +
            esc(new Date(DATA.meta.generatedAt).toLocaleString(LANG)) + "</span>" +
            '<a href="' + esc(OPENAPI_HREF) + '" download="openapi.json">openapi.json</a></footer>' +
            "</div></div>";
    }

    const openGroups = new Set();

    function syncSidebar(activeId) {
        $$(".nav-item, .nav-link", $("#nav")).forEach((a) => a.classList.toggle("active", a.dataset.id === activeId));
        const gi = groupOf.get(activeId);
        if (gi !== undefined) openGroups.add(gi);
        $$(".nav-group").forEach((g) => {
            const open = openGroups.has(Number(g.dataset.group));
            g.classList.toggle("open", open);
            g.querySelector(".nav-group-btn").setAttribute("aria-expanded", String(open));
        });
        const active = $(".nav-item.active");
        if (active) {
            const nav = $("#nav");
            const r = active.getBoundingClientRect();
            const nr = nav.getBoundingClientRect();
            if (r.top < nr.top || r.bottom > nr.bottom) setTimeout(() => active.scrollIntoView({ block: "center" }), 260);
        }
    }

    // ───────────────────────────── Páginas ─────────────────────────────

    function pagerHtml(id) {
        const idx = id === "intro" ? -1 : navOrder.findIndex((i) => i.id === id);
        const prev = idx > 0 ? navOrder[idx - 1] : idx === 0 ? { id: "", title: t("introduction") } : null;
        const next = navOrder[idx + 1];
        if (!prev && !next) return "";
        return (
            '<nav class="pager">' +
            (prev ? '<a href="#/' + esc(prev.id) + '"><span class="label">← ' + esc(t("previous")) + '</span><span class="title">' + esc(prev.title) + "</span></a>" : "") +
            (next ? '<a class="next" href="#/' + esc(next.id) + '"><span class="label">' + esc(t("next")) + ' →</span><span class="title">' + esc(next.title) + "</span></a>" : "") +
            "</nav>"
        );
    }

    function pathHtml(path) {
        return esc(path).replace(/(\{\w+\}|:\w+)/g, '<span class="param-seg">$1</span>');
    }

    function sourceHtml(source) {
        return source ? '<span class="source-link" title="' + esc(t("source")) + '">' + esc(source.file) + ":" + source.line + "</span>" : "";
    }

    // ── Introducción ──
    function renderIntro() {
        const meta = DATA.meta;
        const firstEndpoint = DATA.endpoints[0];
        const counts = {};
        DATA.endpoints.forEach((e) => (counts[e.method] = (counts[e.method] || 0) + 1));
        const total = DATA.endpoints.length || 1;
        const bar = Object.entries(counts)
            .map(([m, c]) => '<span style="width:' + (c / total) * 100 + "%;background:var(--" + m.toLowerCase() + ')" title="' + m + ": " + c + '"></span>')
            .join("");
        const endpointGroups = DATA.nav.filter((g) => g.kind === "endpoints");

        let html = '<div class="page intro">';
        html +=
            '<section class="hero">' +
            (meta.version ? '<span class="badge kind">v' + esc(meta.version) + "</span>" : "") +
            "<h1>" + esc(meta.title) + "</h1>" +
            (meta.description ? "<p>" + esc(meta.description) + "</p>" : "") +
            (meta.baseUrl ? '<div class="base-url"><span>' + esc(t("baseUrl")) + "</span><code>" + esc(meta.baseUrl) + "</code>" + copyBtn(meta.baseUrl) + "</div>" : "") +
            '<div class="hero-actions">' +
            (firstEndpoint ? '<a class="btn accent" href="#/' + esc(firstEndpoint.id) + '">' + esc(t("exploreApi")) + ICONS.arrowRight + "</a>" : "") +
            (DATA.endpoints.length ? '<button class="btn" data-action="client">' + ICONS.terminal + esc(t("openClient")) + "</button>" : "") +
            (DATA.endpoints.length ? '<a class="btn" href="' + esc(OPENAPI_HREF) + '" download="openapi.json">' + ICONS.download + esc(t("downloadOpenapi")) + "</a>" : "") +
            "</div></section>";

        html += '<div class="stats">';
        if (DATA.endpoints.length) html += '<div class="stat"><div class="stat-value">' + DATA.endpoints.length + '</div><div class="stat-label">' + esc(t("endpoints")) + '</div><div class="stat-bar">' + bar + "</div></div>";
        if (endpointGroups.length) html += '<div class="stat"><div class="stat-value">' + endpointGroups.length + '</div><div class="stat-label">' + esc(t("groups")) + "</div></div>";
        if (DATA.models.length) html += '<div class="stat"><div class="stat-value">' + DATA.models.length + '</div><div class="stat-label">' + esc(t("models")) + "</div></div>";
        if (DATA.symbols.length) html += '<div class="stat"><div class="stat-value">' + DATA.symbols.length + '</div><div class="stat-label">' + esc(t("functions")) + "</div></div>";
        if (DATA.modules.length > 1) html += '<a class="stat stat-link" href="#/modules"><div class="stat-value">' + DATA.modules.length + '</div><div class="stat-label">' + esc(t("modules")) + "</div></a>";
        html += "</div>";

        html += authFlowHtml();
        if (SCHEMES.size) {
            html +=
                '<div class="section"><h2 class="section-title">' + esc(t("auth")) + '</h2><p class="section-desc">' + esc(t("authIntro")) + "</p>" +
                authFormHtml([...SCHEMES.values()]) + "</div>";
        }
        if (DATA.intro) html += '<div class="section"><div class="prose">' + DATA.intro + "</div></div>";

        if (DATA.nav.length) {
            html += '<div class="section"><h2 class="section-title">' + esc(t("groups")) + '</h2><div class="group-grid">';
            DATA.nav.forEach((g) => {
                const first = g.items[0];
                const methods = [...new Set(g.items.filter((i) => i.method).map((i) => i.method))];
                html +=
                    '<a class="group-card" href="#/' + esc(first.id) + '"><div class="group-card-head"><span class="group-card-title">' + esc(g.name) +
                    '</span><span class="group-card-count">' + g.items.length + "</span></div>" +
                    (methods.length ? '<div class="group-card-methods">' + methods.map((m) => '<span class="method-pill m-' + m.toLowerCase() + '">' + m + "</span>").join("") + "</div>" : "") +
                    "<ul>" + g.items.slice(0, 4).map((i) => "<li>" + (i.method ? '<span class="method-badge m-' + i.method.toLowerCase() + '">' + i.method + "</span>" : "") + esc(i.title) + "</li>").join("") +
                    (g.items.length > 4 ? "<li>+ " + (g.items.length - 4) + "…</li>" : "") + "</ul></a>";
            });
            html += "</div></div>";
        }
        html += pagerHtml("intro") + "</div>";
        return html;
    }

    // ── Endpoint ──
    const pageState = { respTab: 0, showSchema: store.get("showSchema", false) };

    function usedInHtml(u) {
        const chain = u.callers.map((c) => "<code>" + esc(c) + "</code>");
        chain.push("<code>" + esc(u.symbol) + (/^[w$.]+$/.test(u.symbol) ? "()" : "") + "</code>");
        return (
            '<p class="used-in"><strong>' + esc(t("usedIn")) + "</strong> " + chain.join(' <span class="arrow">→</span> ') + " " +
            esc(t("within")) + " <code class=\"inline-code\">" + esc(u.file) + "</code></p>"
        );
    }

    function requestCardHtml(ep) {
        const lang = SNIPPET_LANGS.find((l) => l.id === snippetLang);
        const code = GENERATORS[lang.id](buildRequest(ep));
        return (
            '<div class="card req-card" id="req-card">' +
            '<div class="card-head"><div class="card-head-title"><span class="method m-' + ep.method.toLowerCase() + '">' + ep.method + '</span><span class="path" title="' + esc(ep.path) + '">' + esc(ep.path) + "</span></div>" +
            '<div class="dropdown" id="lang-dd"><button class="dropdown-btn" data-action="toggle-dd">' + esc(lang.label) + ICONS.chevronDown + "</button>" +
            '<div class="dropdown-menu">' +
            SNIPPET_LANGS.map(
                (l) =>
                    '<button class="dropdown-item' + (l.id === lang.id ? " active" : "") + '" data-action="set-lang" data-lang="' + l.id + '"><span class="lang-dot" style="background:' + l.color + '"></span>' +
                    esc(l.label) + (l.id === lang.id ? '<span class="check">' + ICONS.check + "</span>" : "") + "</button>",
            ).join("") +
            "</div></div></div>" +
            '<div class="code-wrap"><div class="code-scroll">' + codeBlock(code, lang.hl, { numbered: true }) + "</div>" + copyBtn(code, { cls: "copy-float" }) + "</div>" +
            '<div class="card-foot"><button class="btn primary sm" data-action="test" data-id="' + esc(ep.id) + '">' + ICONS.play + "<span>" + esc(t("testRequest")) + "</span></button></div>" +
            "</div>"
        );
    }

    function responseCardHtml(ep) {
        if (!ep.responses.length) return "";
        const idx = Math.min(pageState.respTab, ep.responses.length - 1);
        const r = ep.responses[idx];
        let body;
        if (pageState.showSchema) {
            body = '<div class="schema-view">' + (r.schema ? schemaBlock(r.schema) : '<div class="no-schema">' + esc(t("noSchema")) + "</div>") + "</div>";
        } else if (r.example) {
            const pj = prettyJson(r.example);
            body =
                '<div class="code-tools"><span class="lang">' + esc(pj.lang ? "JSON" : r.contentType) + "</span>" + copyBtn(pj.text) + "</div>" +
                codeBlock(pj.text, pj.lang);
        } else {
            body = '<div class="no-schema" style="padding:16px">' + esc(t("noExample")) + "</div>";
        }
        return (
            '<div class="card resp-card" id="resp-card">' +
            '<div class="card-head"><div class="tabs">' +
            ep.responses.map((x, i) => '<button class="tab' + (i === idx ? " active" : "") + '" data-action="resp-tab" data-index="' + i + '">' + esc(x.status) + "</button>").join("") +
            '</div><label class="switch">' + esc(t("showSchema")) + '<input type="checkbox" data-action="toggle-schema"' + (pageState.showSchema ? " checked" : "") + '><span class="switch-track"></span></label></div>' +
            '<div class="card-body">' + body + "</div>" +
            (r.description ? '<div class="card-foot desc">' + esc(r.description) + "</div>" : "") +
            "</div>"
        );
    }

    function paramSection(ep, loc, title) {
        const ps = ep.params.filter((p) => p.in === loc);
        if (!ps.length) return "";
        return '<section class="section"><h2 class="section-title">' + esc(title) + '</h2><div class="params-list">' + ps.map((p) => fieldRow(p, 0, new Set())).join("") + "</div></section>";
    }

    function renderEndpoint(ep) {
        pageState.respTab = 0;
        let main = '<div class="ep-main">';
        main +=
            '<div class="page-eyebrow"><span>' + esc(ep.group) + "</span>" +
            (ep.origin && ep.origin !== "jsdoc" ? '<span class="badge origin" title="' + esc(t("detectedFrom")) + " " + esc(t("origin_" + ep.origin)) + '">' + esc(t("origin_" + ep.origin)) + "</span>" : "") +
            (ep.tags || []).map((tg) => '<span class="badge">' + esc(tg) + "</span>").join("") + "</div>";
        main +=
            '<div class="page-head"><h1 class="page-title">' + esc(ep.title) + "</h1>" + (ep.auto ? autoBadge() : "") +
            (ep.deprecated ? '<span class="badge warn">' + esc(t("deprecated")) + "</span>" : "") + "</div>";
        main +=
            '<div class="endpoint-line"><span class="method-pill m-' + ep.method.toLowerCase() + '">' + ep.method + '</span><span class="path">' + pathHtml(ep.path) + "</span>" +
            (schemesOf(ep).length ? '<span class="lock-badge" title="' + esc(t("authorization")) + ": " + esc(schemesOf(ep).map(schemeTitle).join(", ")) + '">' + ICONS.lock + "</span>" : "") +
            copyBtn(ep.path) + "</div>";
        if (ep.description) main += '<div class="prose">' + ep.description + "</div>";
        if (ep.usedIn && (ep.usedIn.callers.length || ep.origin === "jsdoc" || !ep.origin)) main += usedInHtml(ep.usedIn);
        main += issuerCalloutHtml(ep);
        if (ep.handler || (ep.calls && ep.calls.length)) {
            main += '<div class="ep-rel">';
            if (ep.handler) main += '<div class="ep-rel-row"><span class="ep-rel-label">' + esc(t("handler")) + "</span>" + chip(ep.handler) + "</div>";
            if (ep.calls && ep.calls.length) main += '<div class="ep-rel-row"><span class="ep-rel-label">' + esc(t("calls")) + "</span>" + chips(ep.calls) + "</div>";
            main += "</div>";
        }

        main += flowSectionHtml(ep);
        main += authSectionHtml(ep);
        main += paramSection(ep, "path", t("pathParams"));
        main += paramSection(ep, "query", t("queryParams"));
        main += paramSection(ep, "header", t("headers"));
        main += paramSection(ep, "cookie", t("cookies"));

        if (ep.body) {
            main +=
                '<section class="section"><h2 class="section-title">' + esc(t("body")) + '<span class="meta">' + esc(ep.body.contentType) + "</span></h2>" +
                (ep.body.description ? '<p class="section-desc">' + ep.body.description + "</p>" : "") +
                (ep.body.schema ? schemaBlock(ep.body.schema) : "") + "</section>";
        }

        if (ep.responses.length) {
            main += '<section class="section"><h2 class="section-title">' + esc(t("responses")) + '</h2><div class="resp-list">';
            ep.responses.forEach((r) => {
                const cls = r.status === "default" ? "s-d" : "s-" + r.status.charAt(0);
                main +=
                    '<details class="resp-item"><summary><span class="plus">' + ICONS.plus + '</span><span class="status-code ' + cls + '">' + esc(r.status) + "</span><span>" +
                    esc(r.description) + '</span></summary><div class="resp-body"><span class="resp-ct">' + esc(r.contentType) + "</span>" +
                    (r.schema ? schemaBlock(r.schema) : '<div class="no-schema">' + esc(t("noSchema")) + "</div>") + "</div></details>";
            });
            main += "</div></section>";
        }
        main += '<p style="margin-top:28px">' + sourceHtml(ep.source) + "</p>";
        main += "</div>";

        const side =
            '<aside class="ep-side"><div class="ep-side-actions"><button class="btn sm" data-action="copy-md" data-id="' + esc(ep.id) + '">' + ICONS.copy +
            "<span>" + esc(t("copyMarkdown")) + "</span></button></div>" + requestCardHtml(ep) + responseCardHtml(ep) + "</aside>";

        return '<div class="page endpoint"><div class="ep-grid">' + main + side + "</div>" + pagerHtml(ep.id) + "</div>";
    }

    // ── Modelo ──
    const modelTab = { value: "example" };

    function modelSideHtml(m) {
        const hasProps = !(m.members && m.members.length && m.schema.kind === "object" && !m.schema.properties.length);
        const tab = (modelTab.value === "ts" || !hasProps) && m.definition ? "ts" : "example";
        const content = tab === "ts" ? m.definition : prettyJson(m.example).text;
        const lang = tab === "ts" ? "ts" : prettyJson(m.example).lang;
        return (
            '<div class="card resp-card" id="model-card"><div class="card-head"><div class="tabs">' +
            (hasProps ? '<button class="tab sans' + (tab === "example" ? " active" : "") + '" data-action="model-tab" data-tab="example">' + esc(t("example")) + "</button>" : "") +
            (m.definition ? '<button class="tab sans' + (tab === "ts" ? " active" : "") + '" data-action="model-tab" data-tab="ts">' + esc(t("typescript")) + "</button>" : "") +
            "</div>" + copyBtn(content || "") + '</div><div class="card-body">' + codeBlock(content || "", lang, { numbered: tab === "ts" }) + "</div></div>"
        );
    }

    function renderModel(m) {
        let main = '<div class="ep-main">';
        main += '<div class="page-eyebrow"><span>' + esc(t("models")) + '</span><span class="badge kind">' + esc(m.modelKind) + "</span></div>";
        main +=
            '<div class="page-head"><h1 class="page-title">' + esc(m.name) + "</h1>" + (m.auto ? autoBadge() : "") +
            (m.deprecated ? '<span class="badge warn">' + esc(t("deprecated")) + "</span>" : "") + "</div>";
        if (m.description) main += '<div class="prose">' + m.description + "</div>";
        if (m.extends && m.extends.length) main += '<p class="used-in"><strong>' + esc(t("extendsT")) + "</strong> " + chips(m.extends) + "</p>";

        const isEnum = m.schema.kind === "enum";
        const onlyMethods = m.members && m.members.length && m.schema.kind === "object" && !m.schema.properties.length;
        if (!onlyMethods) main += '<section class="section"><h2 class="section-title">' + esc(isEnum ? t("values") : t("properties")) + "</h2>" + schemaBlock(m.schema, new Set([m.name])) + "</section>";
        if (m.members && m.members.length) {
            main += '<section class="section"><h2 class="section-title">' + esc(t("methods")) + '<span class="meta">' + m.members.length + "</span></h2>" + m.members.map(memberHtml).join("") + "</section>";
        }
        main += linkSection(t("implementedBy"), m.implementedBy);
        if (m.usedBy.length) {
            main += '<section class="section"><h2 class="section-title">' + esc(t("usedBy")) + '<span class="meta">' + m.usedBy.length + '</span></h2><div class="link-list">';
            m.usedBy.forEach((id) => {
                const ep = byId.get(id);
                if (ep) main += '<a class="link-row" href="#/' + esc(ep.id) + '"><span class="method-pill m-' + ep.method.toLowerCase() + '">' + ep.method + "</span><span>" + esc(ep.title) + '</span><span class="path">' + esc(ep.path) + "</span></a>";
            });
            main += "</div></section>";
        }
        main += linkSection(t("usedInCode"), m.usedByCode);
        main += linkSection(
            t("usesModels"),
            (m.uses || []).map((n) => ({ label: n, id: modelsByName.get(n)?.id, kind: "model" })),
        );
        main += '<p style="margin-top:28px">' + sourceHtml(m.source) + "</p></div>";
        return '<div class="page model"><div class="ep-grid">' + main + '<aside class="ep-side"><div class="ep-side-actions"></div>' + modelSideHtml(m) + "</aside></div>" + pagerHtml(m.id) + "</div>";
    }

    // ── Función / Clase / Constante ──

    /** Tipo de un parámetro: enlazado si apunta a un modelo, tal cual está escrito si no. */
    function fnTypeHtml(typeText, schema) {
        if (!schema) return esc(typeText);
        const label = typeLabel(schema);
        const plain = typeLabel(schema, false);
        if (plain === "object" || plain === "any" || plain === "unknown" || plain === "function") return esc(typeText);
        const wrapper = /^(Promise|Observable|PromiseLike)</.exec(typeText || "");
        return wrapper ? esc(wrapper[1]) + "&lt;" + label + "&gt;" : label;
    }

    function fnParamRow(p) {
        return fieldRow(
            {
                name: p.name,
                schema: p.schema || { kind: "primitive", type: "any", label: p.type },
                typeHtml: fnTypeHtml(p.type, p.schema),
                required: !p.optional,
                description: p.description,
                default: p.default,
            },
            0,
            new Set(),
        );
    }

    function returnsHtml(ret) {
        const field = {
            name: "",
            schema: ret.schema || { kind: "primitive", type: "any", label: ret.type },
            typeHtml: fnTypeHtml(ret.type, ret.schema),
            required: false,
            description: ret.description,
        };
        return '<div class="params-list returns">' + fieldRow(field, 0, new Set()) + "</div>";
    }

    const hasChild = (schema) => !!(schema && childObject(schema, new Set()));

    function memberRelHtml(label, refs) {
        return refs && refs.length ? '<div class="member-rel"><span class="member-rel-label">' + esc(label) + "</span>" + chips(refs) + "</div>" : "";
    }

    function memberHtml(mb) {
        let html = '<div class="member" id="member-' + esc(mb.name) + '"><div class="member-head"><span class="member-name">' + esc(mb.name) + "</span>";
        if (mb.isStatic) html += '<span class="badge">static</span>';
        if (mb.isAsync) html += '<span class="badge">async</span>';
        if (mb.visibility === "protected") html += '<span class="badge">protected</span>';
        if (mb.deprecated) html += '<span class="badge warn">' + esc(t("deprecated")) + "</span>";
        if (mb.auto) html += autoBadge();
        if (mb.endpointId) {
            const ep = byId.get(mb.endpointId);
            if (ep) html += '<a class="badge" href="#/' + esc(ep.id) + '"><span class="m-' + ep.method.toLowerCase() + '">' + ep.method + "</span> " + esc(t("viewEndpoint")) + " →</a>";
        }
        html += "</div>";
        if (mb.description) html += '<div class="prose member-desc">' + mb.description + "</div>";
        html += '<pre class="sig"><code>' + highlight(mb.signature, "ts") + "</code></pre>";
        if (mb.params.length && mb.params.some((p) => p.description || hasChild(p.schema))) html += '<div class="params-mini">' + mb.params.map(fnParamRow).join("") + "</div>";
        if (mb.kind === "method" && mb.returns && hasChild(mb.returns.schema)) {
            html += '<div class="member-returns"><span class="member-rel-label">' + esc(t("returns")) + "</span>" + returnsHtml(mb.returns) + "</div>";
        }
        html += memberRelHtml(t("calls"), mb.calls);
        html += memberRelHtml(t("calledBy"), mb.calledBy);
        if (mb.throws && mb.throws.length) html += '<div class="member-rel"><span class="member-rel-label">' + esc(t("throws")) + '</span><span class="member-throws">' + mb.throws.join(", ") + "</span></div>";
        return html + "</div>";
    }

    function uniqRefs(refs) {
        const seen = new Set();
        return refs.filter((r) => {
            const k = (r.id || "") + "#" + (r.anchor || "") + "#" + r.label;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }

    function renderSymbol(s) {
        const kindLabel = s.kind === "variable" ? "const" : s.kind;
        let main = '<div class="ep-main">';
        main +=
            '<div class="page-eyebrow"><span>' + esc(s.group) + '</span><span class="badge kind">' + kindLabel + "</span>" + (s.isAsync ? '<span class="badge kind">async</span>' : "") +
            (s.since ? '<span class="badge">' + esc(t("since")) + " " + esc(s.since) + "</span>" : "") + "</div>";
        main +=
            '<div class="page-head"><h1 class="page-title">' + esc(s.name) + (s.kind === "function" ? "()" : "") + "</h1>" + (s.auto ? autoBadge() : "") +
            (s.deprecated ? '<span class="badge warn">' + esc(t("deprecated")) + "</span>" : "") + "</div>";
        if (s.description) main += '<div class="prose">' + s.description + "</div>";

        if (s.kind === "function") {
            if (s.params.length) main += '<section class="section"><h2 class="section-title">' + esc(t("parameters")) + '</h2><div class="params-list">' + s.params.map(fnParamRow).join("") + "</div></section>";
            if (s.returns) main += '<section class="section"><h2 class="section-title">' + esc(t("returns")) + "</h2>" + returnsHtml(s.returns) + "</section>";
            main += relationsSection(s.name + "()", s.calledBy, s.calls);
        } else if (s.kind === "variable") {
            if (s.returns) main += '<section class="section"><h2 class="section-title">' + esc(t("type")) + "</h2>" + returnsHtml(s.returns) + "</section>";
        } else {
            const groups = [
                ["constructor", t("constructorT")],
                ["property", t("members")],
                ["getter", t("members")],
                ["method", t("methods")],
            ];
            const done = new Set();
            for (const [kind, title] of groups) {
                if (done.has(title)) continue;
                const members = s.members.filter((m) => m.kind === kind || (title === t("members") && (m.kind === "property" || m.kind === "getter")));
                if (!members.length) continue;
                done.add(title);
                main += '<section class="section"><h2 class="section-title">' + esc(title) + '<span class="meta">' + members.length + "</span></h2>" + members.map(memberHtml).join("") + "</section>";
            }
            // Relaciones de la clase con el resto del proyecto (sin contar llamadas internas).
            const outside = (r) => r.id !== s.id;
            const calledBy = uniqRefs([...(s.calledBy || []), ...s.members.flatMap((m) => m.calledBy || [])].filter(outside));
            const calls = uniqRefs(s.members.flatMap((m) => m.calls || []).filter(outside));
            main += relationsSection(s.name, calledBy, calls);
        }
        if (s.throws.length) main += '<section class="section"><h2 class="section-title">' + esc(t("throws")) + '</h2><ul class="prose">' + s.throws.map((x) => "<li>" + x + "</li>").join("") + "</ul></section>";
        if (s.see.length) main += '<section class="section"><h2 class="section-title">' + esc(t("seeAlso")) + '</h2><ul class="prose">' + s.see.map((x) => "<li>" + linkify(x) + "</li>").join("") + "</ul></section>";
        main += '<p style="margin-top:28px">' + sourceHtml(s.source) + "</p></div>";

        let side = '<aside class="ep-side"><div class="ep-side-actions"></div>';
        side +=
            '<div class="card"><div class="card-head"><span class="card-label">' + esc(t("signature")) + "</span>" + copyBtn(s.signature) + '</div><div class="code-wrap"><div class="code-scroll">' +
            codeBlock(s.signature, "ts") + "</div></div></div>";
        if (s.value !== undefined) {
            side +=
                '<div class="card"><div class="card-head"><span class="card-label">' + esc(t("value")) + "</span>" + copyBtn(s.value) + '</div><div class="code-wrap"><div class="code-scroll">' +
                codeBlock(s.value, "ts", { numbered: s.value.includes("\n") }) + "</div></div></div>";
        }
        s.examples.forEach((ex, i) => {
            const label = s.autoExample ? t("exampleAuto") : t("example") + (s.examples.length > 1 ? " " + (i + 1) : "");
            side +=
                '<div class="card"><div class="card-head"><span class="card-label">' + esc(label) + (s.autoExample ? " " + autoBadge() : "") + "</span>" + copyBtn(ex) +
                '</div><div class="code-wrap"><div class="code-scroll">' + codeBlock(ex, "ts", { numbered: true }) + "</div></div></div>";
        });
        side += "</aside>";
        return '<div class="page symbol"><div class="ep-grid">' + main + side + "</div>" + pagerHtml(s.id) + "</div>";
    }

    // ── Módulos ──
    function moduleRef(id) {
        const m = modulesById.get(id);
        return { label: m ? m.path : id, id: "modules", anchor: id, kind: "module" };
    }

    function renderModules() {
        let html = '<div class="page modules">';
        html += '<div class="page-eyebrow"><span>' + esc(t("reference")) + "</span></div>";
        html += '<div class="page-head"><h1 class="page-title">' + esc(t("modules")) + '</h1><span class="badge kind">' + DATA.modules.length + " " + esc(t("files")) + "</span></div>";
        html += '<p class="section-desc">' + esc(t("modulesIntro")) + "</p>";
        html += '<div class="module-grid">';
        for (const m of DATA.modules) {
            const row = (label, content) => (content ? '<div class="module-row"><span class="module-row-label">' + esc(label) + "</span>" + content + "</div>" : "");
            html +=
                '<article class="module-card" id="' + esc(m.id) + '">' +
                '<div class="module-head"><span class="lang-dot" style="background:' + (m.language === "TypeScript" ? "#3178c6" : "#f1e05a") + '"></span><span class="module-path">' + esc(m.path) + "</span>" +
                '<span class="badge kind">' + esc(m.language === "TypeScript" ? "TS" : "JS") + "</span></div>" +
                (m.description ? '<p class="module-desc">' + m.description + "</p>" : "") +
                row(t("exportsT"), m.exports.length ? chips(m.exports) : "") +
                row(t("imports"), m.imports.length ? chips(m.imports.map(moduleRef)) : "") +
                row(t("importedBy"), m.importedBy.length ? chips(m.importedBy.map(moduleRef)) : "") +
                row(t("packages"), m.packages.length ? chips(m.packages.map((p) => ({ label: p, kind: "external" }))) : "") +
                "</article>";
        }
        return html + "</div></div>";
    }

    function linkify(text) {
        const target = String(text).trim().split(/\s+/)[0];
        if (/^https?:\/\//.test(target)) return '<a href="' + esc(target) + '" target="_blank" rel="noopener">' + esc(text) + "</a>";
        const ref = resolveRef(target.replace(/[{}@]|link\s*/g, ""));
        return ref ? '<a href="#/' + esc(ref) + '"><code>' + esc(text) + "</code></a>" : esc(text);
    }

    function renderNotFound() {
        return '<div class="page empty-state"><h2>' + esc(t("notFound")) + "</h2><p>" + esc(t("notFoundText")) + '</p><p><a class="btn" href="#/">' + esc(t("goHome")) + "</a></p></div>";
    }

    // ───────────────────────────── Router ─────────────────────────────

    function resolveRef(name) {
        if (byId.has(name)) return name;
        const clean = name.replace(/\(\)$/, "").split(/[.#]/);
        const head = clean[0];
        if (modelsByName.has(head)) return modelsByName.get(head).id;
        if (symbolsByName.has(head)) return symbolsByName.get(head).id;
        const ep = DATA.endpoints.find((e) => e.usedIn && e.usedIn.symbol === (clean[1] || head));
        return ep ? ep.id : null;
    }

    let currentId = null;

    function route() {
        const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
        if (hash.startsWith("ref/")) {
            const target = resolveRef(hash.slice(4));
            location.replace("#/" + (target || ""));
            return;
        }
        // #/<id>/<ancla>: el ancla apunta a un miembro o a un módulo dentro de la página.
        const slash = hash.indexOf("/");
        const id = (slash >= 0 ? hash.slice(0, slash) : hash) || "intro";
        const anchor = slash >= 0 ? hash.slice(slash + 1) : "";
        const item = id === "intro" || id === "modules" ? null : byId.get(id);
        copyRegistry.clear();

        const content = $("#content");
        if (id === "intro") content.innerHTML = renderIntro();
        else if (id === "modules") content.innerHTML = renderModules();
        else if (!item) content.innerHTML = renderNotFound();
        else if (item.kind === "endpoint") content.innerHTML = renderEndpoint(item);
        else if (item.kind === "model") content.innerHTML = renderModel(item);
        else content.innerHTML = renderSymbol(item);

        document.title = (item ? (item.title || item.name) + " · " : id === "modules" ? t("modules") + " · " : "") + DATA.meta.title;
        if (currentId !== id) window.scrollTo(0, 0);
        currentId = id;
        if (anchor) {
            const el = document.getElementById(anchor);
            if (el) {
                el.scrollIntoView({ block: "start" });
                el.classList.remove("flash");
                void el.offsetWidth;
                el.classList.add("flash");
            }
        }
        syncSidebar(id);
        $("#layout").classList.remove("nav-open");
        $$("#content pre code").forEach((el) => {
            const cls = Array.from(el.classList).find((c) => c.startsWith("language-"));
            if (cls && !el.dataset.hl) {
                el.dataset.hl = "1";
                el.innerHTML = highlight(el.textContent, cls.slice(9));
            }
        });
    }

    // ───────────────────────────── Búsqueda ─────────────────────────────

    const SEARCH_INDEX = [
        ...DATA.endpoints.map((e) => ({
            id: e.id, type: "endpoint", title: e.title, sub: e.method + " " + e.path, group: e.group, method: e.method,
            text: norm([e.title, e.path, e.group, stripHtml(e.description), e.params.map((p) => p.name).join(" "), e.usedIn?.symbol].join(" ")),
        })),
        ...DATA.models.map((m) => ({ id: m.id, type: "model", title: m.name, sub: m.modelKind, group: t("models"), text: norm([m.name, stripHtml(m.description)].join(" ")) })),
        ...DATA.symbols.map((s) => ({ id: s.id, type: s.kind, title: s.name, sub: s.signature, group: s.group, text: norm([s.name, s.signature, stripHtml(s.description)].join(" ")) })),
        ...DATA.modules.map((m) => ({
            id: "modules/" + m.id, type: "module", title: m.path, sub: m.exports.map((e) => e.label).join(", "), group: t("modules"),
            text: norm([m.path, m.exports.map((e) => e.label).join(" "), m.packages.join(" ")].join(" ")),
        })),
    ];

    function searchItems(q) {
        const nq = norm(q.trim());
        if (!nq) return SEARCH_INDEX.slice(0, 14);
        const terms = nq.split(/\s+/);
        return SEARCH_INDEX.map((it) => {
            if (!terms.every((term) => it.text.includes(term))) return null;
            const nt = norm(it.title);
            const score = (nt.startsWith(nq) ? 100 : nt.includes(nq) ? 60 : 0) + (norm(it.sub).includes(nq) ? 25 : 0) + (it.type === "endpoint" ? 5 : 0);
            return { it, score };
        })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score)
            .slice(0, 40)
            .map((x) => x.it);
    }

    function markMatch(title, q) {
        const nq = norm(q.trim());
        const i = nq ? norm(title).indexOf(nq) : -1;
        if (i < 0) return esc(title);
        return esc(title.slice(0, i)) + "<mark>" + esc(title.slice(i, i + nq.length)) + "</mark>" + esc(title.slice(i + nq.length));
    }

    function openSearch() {
        if ($("#search-modal")) return;
        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.id = "search-modal";
        backdrop.innerHTML =
            '<div class="modal" role="dialog" aria-modal="true"><div class="search-input-row">' + ICONS.search +
            '<input class="search-input" placeholder="' + esc(t("searchPlaceholder")) + '" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>' +
            '<div class="search-results"></div><div class="search-foot"><span><kbd>↑</kbd><kbd>↓</kbd> ' + esc(t("navigate")) + "</span><span><kbd>" + ICONS.enter + "</kbd> " +
            esc(t("select")) + "</span><span><kbd>Esc</kbd> " + esc(t("close")) + "</span></div></div>";
        document.body.appendChild(backdrop);

        const input = $(".search-input", backdrop);
        const results = $(".search-results", backdrop);
        let items = [];
        let active = 0;

        const paint = () => {
            const q = input.value;
            items = searchItems(q);
            active = Math.min(active, Math.max(items.length - 1, 0));
            if (!items.length) {
                results.innerHTML = '<div class="search-empty">' + esc(t("noResults")) + " “" + esc(q) + "”</div>";
                return;
            }
            let html = "";
            let lastGroup = null;
            items.forEach((it, i) => {
                if (it.group !== lastGroup) {
                    html += '<div class="search-group-label">' + esc(it.group) + "</div>";
                    lastGroup = it.group;
                }
                const icon = it.method
                    ? '<span class="search-item-icon m-' + it.method.toLowerCase() + '">' + it.method + "</span>"
                    : '<span class="search-item-icon" style="color:var(--tok-type)">' + (it.type === "model" ? "{ }" : it.type === "class" ? "class" : it.type === "variable" ? "const" : it.type === "module" ? "file" : "fn") + "</span>";
                html +=
                    '<div class="search-item' + (i === active ? " active" : "") + '" data-index="' + i + '">' + icon + '<div class="search-item-main"><div class="search-item-title">' +
                    markMatch(it.title, q) + '</div><div class="search-item-sub">' + esc(it.sub) + "</div></div></div>";
            });
            results.innerHTML = html;
            const el = $(".search-item.active", results);
            if (el) el.scrollIntoView({ block: "nearest" });
        };

        const choose = (i) => {
            const it = items[i];
            if (!it) return;
            closeSearch();
            location.hash = "#/" + it.id;
        };

        input.addEventListener("input", () => {
            active = 0;
            paint();
        });
        input.addEventListener("keydown", (e) => {
            if (e.key === "ArrowDown") {
                e.preventDefault();
                active = (active + 1) % Math.max(items.length, 1);
                paint();
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                active = (active - 1 + items.length) % Math.max(items.length, 1);
                paint();
            } else if (e.key === "Enter") {
                e.preventDefault();
                choose(active);
            }
        });
        results.addEventListener("mousemove", (e) => {
            const el = e.target.closest(".search-item");
            if (el && Number(el.dataset.index) !== active) {
                active = Number(el.dataset.index);
                $$(".search-item", results).forEach((x) => x.classList.toggle("active", Number(x.dataset.index) === active));
            }
        });
        results.addEventListener("click", (e) => {
            const el = e.target.closest(".search-item");
            if (el) choose(Number(el.dataset.index));
        });
        backdrop.addEventListener("mousedown", (e) => {
            if (e.target === backdrop) closeSearch();
        });
        paint();
        input.focus();
    }

    function closeSearch() {
        const m = $("#search-modal");
        if (m) m.remove();
    }

    // ───────────────────────────── Cliente API ─────────────────────────────

    const client = { epId: null, response: null, loading: false, respTab: "body", controller: null };
    let rememberedValues = store.get("values", {});

    function clientState(ep) {
        const values = {};
        ep.params.forEach((p) => {
            const key = p.in + ":" + p.name;
            values[key] = rememberedValues[key] ?? exampleValue(p);
        });
        return values;
    }

    function openClient(epId) {
        const ep = byId.get(epId) || DATA.endpoints.find((e) => e.id === currentId) || DATA.endpoints[0];
        if (!ep) return;
        closeClient();
        client.epId = ep.id;
        client.response = null;
        client.respTab = "body";

        const backdrop = document.createElement("div");
        backdrop.className = "modal-backdrop";
        backdrop.id = "client-modal";
        backdrop.style.paddingTop = "6vh";
        backdrop.innerHTML = '<div class="modal client" role="dialog" aria-modal="true"></div>';
        document.body.appendChild(backdrop);
        backdrop.addEventListener("mousedown", (e) => {
            if (e.target === backdrop) closeClient();
        });
        paintClient();
    }

    function closeClient() {
        if (client.controller) client.controller.abort();
        const m = $("#client-modal");
        if (m) m.remove();
    }

    function kvRows(ep, values, loc) {
        const ps = ep.params.filter((p) => p.in === loc);
        if (!ps.length) return "";
        const title = { path: t("pathParams"), query: t("queryParams"), header: t("headers"), cookie: t("cookies") }[loc];
        return (
            '<div class="kv-section"><div class="kv-section-title">' + esc(title) + '</div><table class="kv-table"><tbody>' +
            ps.map((p) => {
                const key = p.in + ":" + p.name;
                const v = values[key] ?? "";
                return (
                    '<tr><td><input type="checkbox" data-kv-enable="' + esc(key) + '"' + (p.required || v ? " checked" : "") + (p.in === "path" ? " disabled" : "") + '></td>' +
                    '<td class="kv-name" style="width:34%">' + esc(p.name) + (p.required ? '<span class="req">*</span>' : "") + "</td>" +
                    '<td><input type="text" data-kv="' + esc(key) + '" value="' + esc(v) + '" placeholder="' + esc(typeText(p.schema)) + '"></td></tr>'
                );
            }).join("") +
            "</tbody></table></div>"
        );
    }

    function paintClient() {
        const ep = byId.get(client.epId);
        const modal = $("#client-modal .modal");
        if (!ep || !modal) return;
        const values = clientState(ep);
        const base = baseUrlFor(ep);

        const options = DATA.nav
            .filter((g) => g.kind === "endpoints")
            .map((g) => '<optgroup label="' + esc(g.name) + '">' + g.items.map((i) => '<option value="' + esc(i.id) + '"' + (i.id === ep.id ? " selected" : "") + ">" + esc(i.method + "  " + i.title) + "</option>").join("") + "</optgroup>")
            .join("");

        modal.innerHTML =
            '<div class="client-head"><span class="title">' + ICONS.terminal + esc(t("apiClient")) + '</span><span class="spacer"></span>' +
            '<select class="client-endpoint-select" data-client="endpoint">' + options + "</select>" +
            '<button class="btn icon ghost" data-action="close-client" aria-label="' + esc(t("close")) + '">' + ICONS.x + "</button></div>" +
            '<div class="client-url"><div class="client-url-box"><select class="client-method m-' + ep.method.toLowerCase() + '" data-client="method">' +
            ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => "<option" + (m === ep.method ? " selected" : "") + ">" + m + "</option>").join("") +
            '</select><input class="client-url-input" data-client="url" value="' + esc(base + ep.path) + '" spellcheck="false"></div>' +
            '<button class="btn accent" data-action="send">' + ICONS.play + "<span>" + esc(t("send")) + "</span></button></div>" +
            '<div class="client-body"><div class="client-pane"><div class="card-head"><span class="card-label">' + esc(t("params")) + "</span>" +
            '<button class="btn sm ghost" data-action="reset-values">' + esc(t("resetValues")) + "</button></div>" +
            '<div class="client-pane-body">' +
            (schemesOf(ep).length ? '<div class="kv-section"><div class="kv-section-title">' + esc(t("auth")) + "</div>" + tokenSourceHtml(ep, { inClient: true }) + authFormHtml(schemesOf(ep), { compact: true }) + "</div>" : "") +
            kvRows(ep, values, "path") + kvRows(ep, values, "query") + kvRows(ep, values, "header") + kvRows(ep, values, "cookie") +
            (ep.body ? '<div class="kv-section"><div class="kv-section-title">' + esc(t("bodyLabel")) + '<span class="hint">' + esc(ep.body.contentType) + '</span></div><textarea class="client-textarea" data-client="body" spellcheck="false">' + esc(prettyJson(ep.body.example).text) + "</textarea></div>" : "") +
            (!ep.params.length && !ep.body ? '<p class="hint">—</p>' : "") +
            '</div></div><div class="client-pane" id="client-response">' + clientResponseHtml() + "</div></div>";

        const urlInput = $('[data-client="url"]', modal);
        urlInput.addEventListener("change", () => {
            // Si se edita la URL base se recuerda para todos los endpoints con esa base
            const v = urlInput.value;
            if (v.endsWith(ep.path)) store.set("base:" + (ep.baseUrl || DATA.meta.baseUrl || ""), v.slice(0, v.length - ep.path.length));
        });
        $('[data-client="endpoint"]', modal).addEventListener("change", (e) => {
            client.epId = e.target.value;
            client.response = null;
            paintClient();
        });
        $('[data-client="method"]', modal).addEventListener("change", (e) => {
            e.target.className = "client-method m-" + e.target.value.toLowerCase();
        });
        $$("[data-kv]", modal).forEach((input) =>
            input.addEventListener("input", () => {
                rememberedValues[input.dataset.kv] = input.value;
                store.set("values", rememberedValues);
                const cb = $('[data-kv-enable="' + CSS.escape(input.dataset.kv) + '"]', modal);
                if (cb && input.value && !cb.disabled) cb.checked = true;
            }),
        );
    }

    function formatBytes(n) {
        return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB";
    }

    function clientResponseHtml() {
        const r = client.response;
        let head = '<div class="card-head"><div class="tabs">' +
            '<button class="tab sans' + (client.respTab === "body" ? " active" : "") + '" data-action="client-tab" data-tab="body">' + esc(t("response")) + "</button>" +
            '<button class="tab sans' + (client.respTab === "headers" ? " active" : "") + '" data-action="client-tab" data-tab="headers">' + esc(t("headers")) + "</button></div>";
        if (r && !r.error) {
            const cls = "s-" + String(r.status).charAt(0);
            head += '<div class="resp-meta"><span class="status-pill ' + cls + '">' + r.status + " " + esc(r.statusText) + "</span><span>" + r.time + " ms</span><span>" + formatBytes(r.size) + "</span>" + copyBtn(r.body) + "</div>";
        }
        head += "</div>";

        let body;
        if (client.loading) body = '<div class="client-empty"><div><div class="spinner" style="margin:0 auto 12px"></div>' + esc(t("sending")) + "</div></div>";
        else if (!r) body = '<div class="client-empty"><div>' + ICONS.send + esc(t("clientEmpty")) + "</div></div>";
        else if (r.error) body = '<div class="client-error"><strong>' + esc(t("requestFailed")) + "</strong>" + esc(r.error) + '<p class="hint" style="margin:8px 0 0">' + esc(t("corsHint")) + "</p></div>";
        else if (client.respTab === "headers") {
            body = '<table class="kv-table"><tbody>' + r.headers.map(([k, v]) => '<tr><td class="kv-name" style="width:40%">' + esc(k) + '</td><td style="font-family:var(--font-mono);font-size:12.5px;word-break:break-all">' + esc(v) + "</td></tr>").join("") + "</tbody></table>";
        } else {
            const pj = prettyJson(r.body);
            body = r.body ? '<div style="margin:-12px -14px">' + codeBlock(pj.text, pj.lang) + "</div>" : '<p class="hint">(empty)</p>';
        }
        return head + tokenBannerHtml() + '<div class="client-pane-body">' + body + "</div>";
    }

    function repaintClientResponse() {
        const pane = $("#client-response");
        if (pane) pane.innerHTML = clientResponseHtml();
    }

    async function sendClientRequest() {
        const ep = byId.get(client.epId);
        const modal = $("#client-modal .modal");
        if (!ep || !modal) return;

        const values = {};
        $$("[data-kv]", modal).forEach((input) => {
            const cb = $('[data-kv-enable="' + CSS.escape(input.dataset.kv) + '"]', modal);
            if (!cb || cb.checked) values[input.dataset.kv] = input.value;
        });
        const method = $('[data-client="method"]', modal).value;
        let urlTemplate = $('[data-client="url"]', modal).value.trim();
        const bodyEl = $('[data-client="body"]', modal);

        let path = urlTemplate;
        const query = [];
        const headers = {};
        ep.params.forEach((p) => {
            const v = values[p.in + ":" + p.name];
            if (v === undefined || v === "") return;
            if (p.in === "path") path = path.replace("{" + p.name + "}", encodeURIComponent(v)).replace(":" + p.name, encodeURIComponent(v));
            else if (p.in === "query") query.push([p.name, v]);
            else if (p.in === "header") headers[p.name] = v;
            else if (p.in === "cookie") headers["Cookie"] = (headers["Cookie"] ? headers["Cookie"] + "; " : "") + p.name + "=" + v;
        });
        const auth = authParts(ep, { placeholders: false });
        auth.headers.forEach(([k, v]) => (headers[k] = v));
        auth.cookies.forEach(([k, v]) => (headers["Cookie"] = (headers["Cookie"] ? headers["Cookie"] + "; " : "") + k + "=" + v));
        const init = { method, headers };
        if (bodyEl && !["GET", "HEAD"].includes(method)) {
            init.body = bodyEl.value;
            if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type")) headers["Content-Type"] = ep.body.contentType;
        }

        let url;
        try {
            url = new URL(path, location.href);
            query.forEach(([k, v]) => url.searchParams.append(k, v));
            auth.query.forEach(([k, v]) => url.searchParams.set(k, v));
        } catch (err) {
            client.response = { error: String(err.message || err) };
            repaintClientResponse();
            return;
        }

        client.loading = true;
        client.response = null;
        repaintClientResponse();
        client.controller = new AbortController();
        init.signal = client.controller.signal;
        const started = performance.now();
        try {
            const res = await fetch(url.toString(), init);
            const text = await res.text();
            client.response = {
                status: res.status,
                statusText: res.statusText,
                time: Math.round(performance.now() - started),
                size: new Blob([text]).size,
                headers: Array.from(res.headers.entries()),
                body: text,
            };
        } catch (err) {
            if (err.name === "AbortError") return;
            client.response = { error: String(err.message || err) };
        } finally {
            client.loading = false;
            client.controller = null;
        }
        repaintClientResponse();
    }

    // ───────────────────────────── Eventos ─────────────────────────────

    function setTheme(theme) {
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem("tsdocgen:theme", theme);
        } catch {
            /* noop */
        }
        const btn = $("#theme-btn");
        if (btn) btn.innerHTML = themeIcon();
    }

    document.addEventListener("click", (e) => {
        const target = e.target.closest("[data-action]");
        if (!e.target.closest(".dropdown")) $$(".dropdown.open").forEach((d) => d.classList.remove("open"));
        if (!target) return;
        const action = target.dataset.action;
        const ep = byId.get(currentId);

        switch (action) {
            case "copy":
                copyText(copyRegistry.get(target.dataset.copy) ?? "", target);
                break;
            case "copy-md":
                copyText(endpointMarkdown(byId.get(target.dataset.id)), target);
                break;
            case "search":
                openSearch();
                break;
            case "theme":
                setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
                break;
            case "toggle-group": {
                const g = target.closest(".nav-group");
                const gi = Number(g.dataset.group);
                if (openGroups.has(gi)) openGroups.delete(gi);
                else openGroups.add(gi);
                g.classList.toggle("open", openGroups.has(gi));
                target.setAttribute("aria-expanded", String(openGroups.has(gi)));
                break;
            }
            case "open-nav":
                $("#layout").classList.add("nav-open");
                break;
            case "close-nav":
                $("#layout").classList.remove("nav-open");
                break;
            case "toggle-dd":
                target.closest(".dropdown").classList.toggle("open");
                break;
            case "set-lang":
                snippetLang = target.dataset.lang;
                store.set("lang", snippetLang);
                if (ep) $("#req-card").outerHTML = requestCardHtml(ep);
                break;
            case "resp-tab":
                pageState.respTab = Number(target.dataset.index);
                if (ep) $("#resp-card").outerHTML = responseCardHtml(ep);
                break;
            case "model-tab":
                modelTab.value = target.dataset.tab;
                if (ep) $("#model-card").outerHTML = modelSideHtml(ep);
                break;
            case "test":
            case "client":
                openClient(target.dataset.id);
                break;
            case "close-client":
                closeClient();
                break;
            case "toggle-secret": {
                const input = target.parentElement.querySelector("input");
                const show = input.type === "password";
                input.type = show ? "text" : "password";
                target.classList.toggle("on", show);
                target.title = show ? t("hideSecret") : t("showSecret");
                break;
            }
            case "clear-auth": {
                const id = target.dataset.id;
                delete authValues[id];
                store.set("auth", authValues);
                $('[data-auth="' + CSS.escape(id) + '"]').forEach((i) => (i.value = ""));
                syncAuth(id);
                break;
            }
            case "send":
                sendClientRequest();
                break;
            case "use-token":
                useReceivedToken();
                break;
            case "client-switch":
                client.epId = target.dataset.id;
                client.response = null;
                paintClient();
                break;
            case "client-tab":
                client.respTab = target.dataset.tab;
                repaintClientResponse();
                break;
            case "reset-values": {
                const cur = byId.get(client.epId);
                if (cur) cur.params.forEach((p) => delete rememberedValues[p.in + ":" + p.name]);
                store.set("values", rememberedValues);
                store.set("base:" + (cur?.baseUrl || DATA.meta.baseUrl || ""), null);
                paintClient();
                break;
            }
        }
    });

    document.addEventListener("input", (e) => {
        const el = e.target;
        if (!el.matches || !el.matches("[data-auth]")) return;
        const id = el.dataset.auth;
        authValues[id] = { ...(authValues[id] || {}), [el.dataset.field]: el.value };
        store.set("auth", authValues);
        // El mismo esquema puede estar en la página y en el cliente a la vez.
        $('[data-auth="' + CSS.escape(id) + '"][data-field="' + el.dataset.field + '"]').forEach((other) => {
            if (other !== el) other.value = el.value;
        });
        syncAuth(id);
    });

    document.addEventListener("change", (e) => {
        if (e.target.matches('[data-action="toggle-schema"]')) {
            pageState.showSchema = e.target.checked;
            store.set("showSchema", pageState.showSchema);
            const ep = byId.get(currentId);
            if (ep) $("#resp-card").outerHTML = responseCardHtml(ep);
        }
    });

    // Cambiar el texto de "Ver atributos hijos" al abrir/cerrar
    document.addEventListener(
        "toggle",
        (e) => {
            const d = e.target;
            if (d.classList && d.classList.contains("child")) {
                const label = d.querySelector(":scope > summary > span:last-child");
                if (label) label.textContent = d.open ? t("hideChild") : t("showChild");
            }
        },
        true,
    );

    document.addEventListener("keydown", (e) => {
        const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            if ($("#search-modal")) closeSearch();
            else openSearch();
        } else if (e.key === "/" && !typing) {
            e.preventDefault();
            openSearch();
        } else if (e.key === "Escape") {
            if ($("#search-modal")) closeSearch();
            else if ($("#client-modal")) closeClient();
            else $("#layout")?.classList.remove("nav-open");
        } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && $("#client-modal")) {
            e.preventDefault();
            sendClientRequest();
        }
    });

    window.addEventListener("hashchange", route);

    // ───────────────────────────── Inicio ─────────────────────────────

    renderShell();
    route();
})();
