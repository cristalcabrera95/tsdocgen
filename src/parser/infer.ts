import type { FnParamDoc, HttpMethod, ModelDoc, ReturnDoc, Schema } from "../types.js";

/**
 * Generación de descripciones a partir del código, para elementos sin comentarios.
 * Todo se deduce de los nombres (convenciones verbo + sustantivo) y de los tipos.
 */

type Lang = "es" | "en";

/** verbo → [infinitivo es, 3ª persona es, base en] */
const VERBS: Record<string, [string, string, string]> = {
    get: ["Obtener", "Obtiene", "Get"],
    fetch: ["Obtener", "Obtiene", "Fetch"],
    load: ["Cargar", "Carga", "Load"],
    read: ["Leer", "Lee", "Read"],
    retrieve: ["Recuperar", "Recupera", "Retrieve"],
    find: ["Buscar", "Busca", "Find"],
    search: ["Buscar", "Busca", "Search"],
    query: ["Consultar", "Consulta", "Query"],
    list: ["Listar", "Lista", "List"],
    create: ["Crear", "Crea", "Create"],
    add: ["Agregar", "Agrega", "Add"],
    insert: ["Insertar", "Inserta", "Insert"],
    register: ["Registrar", "Registra", "Register"],
    make: ["Crear", "Crea", "Make"],
    update: ["Actualizar", "Actualiza", "Update"],
    set: ["Establecer", "Establece", "Set"],
    patch: ["Modificar", "Modifica", "Patch"],
    edit: ["Editar", "Edita", "Edit"],
    modify: ["Modificar", "Modifica", "Modify"],
    change: ["Cambiar", "Cambia", "Change"],
    upsert: ["Crear o actualizar", "Crea o actualiza", "Upsert"],
    delete: ["Eliminar", "Elimina", "Delete"],
    remove: ["Quitar", "Quita", "Remove"],
    destroy: ["Destruir", "Destruye", "Destroy"],
    clear: ["Limpiar", "Limpia", "Clear"],
    reset: ["Reiniciar", "Reinicia", "Reset"],
    is: ["Indicar si es", "Indica si es", "Check whether it is"],
    has: ["Indicar si tiene", "Indica si tiene", "Check whether it has"],
    can: ["Indicar si puede", "Indica si puede", "Check whether it can"],
    should: ["Indicar si debe", "Indica si debe", "Check whether it should"],
    to: ["Convertir a", "Convierte a", "Convert to"],
    convert: ["Convertir", "Convierte", "Convert"],
    parse: ["Interpretar", "Interpreta", "Parse"],
    format: ["Formatear", "Formatea", "Format"],
    map: ["Transformar", "Transforma", "Map"],
    transform: ["Transformar", "Transforma", "Transform"],
    serialize: ["Serializar", "Serializa", "Serialize"],
    normalize: ["Normalizar", "Normaliza", "Normalize"],
    encode: ["Codificar", "Codifica", "Encode"],
    decode: ["Decodificar", "Decodifica", "Decode"],
    validate: ["Validar", "Valida", "Validate"],
    check: ["Verificar", "Verifica", "Check"],
    verify: ["Verificar", "Verifica", "Verify"],
    ensure: ["Asegurar", "Asegura", "Ensure"],
    assert: ["Comprobar", "Comprueba", "Assert"],
    send: ["Enviar", "Envía", "Send"],
    emit: ["Emitir", "Emite", "Emit"],
    publish: ["Publicar", "Publica", "Publish"],
    notify: ["Notificar", "Notifica", "Notify"],
    dispatch: ["Despachar", "Despacha", "Dispatch"],
    handle: ["Manejar", "Maneja", "Handle"],
    process: ["Procesar", "Procesa", "Process"],
    calculate: ["Calcular", "Calcula", "Calculate"],
    calc: ["Calcular", "Calcula", "Calculate"],
    compute: ["Calcular", "Calcula", "Compute"],
    count: ["Contar", "Cuenta", "Count"],
    sum: ["Sumar", "Suma", "Sum"],
    build: ["Construir", "Construye", "Build"],
    generate: ["Generar", "Genera", "Generate"],
    render: ["Renderizar", "Renderiza", "Render"],
    draw: ["Dibujar", "Dibuja", "Draw"],
    init: ["Inicializar", "Inicializa", "Initialize"],
    initialize: ["Inicializar", "Inicializa", "Initialize"],
    setup: ["Configurar", "Configura", "Set up"],
    configure: ["Configurar", "Configura", "Configure"],
    start: ["Iniciar", "Inicia", "Start"],
    stop: ["Detener", "Detiene", "Stop"],
    run: ["Ejecutar", "Ejecuta", "Run"],
    execute: ["Ejecutar", "Ejecuta", "Execute"],
    exec: ["Ejecutar", "Ejecuta", "Execute"],
    call: ["Llamar a", "Llama a", "Call"],
    invoke: ["Invocar", "Invoca", "Invoke"],
    save: ["Guardar", "Guarda", "Save"],
    store: ["Almacenar", "Almacena", "Store"],
    persist: ["Persistir", "Persiste", "Persist"],
    upload: ["Subir", "Sube", "Upload"],
    download: ["Descargar", "Descarga", "Download"],
    import: ["Importar", "Importa", "Import"],
    export: ["Exportar", "Exporta", "Export"],
    open: ["Abrir", "Abre", "Open"],
    close: ["Cerrar", "Cierra", "Close"],
    connect: ["Conectar", "Conecta", "Connect"],
    disconnect: ["Desconectar", "Desconecta", "Disconnect"],
    login: ["Iniciar sesión", "Inicia sesión", "Log in"],
    logout: ["Cerrar sesión", "Cierra sesión", "Log out"],
    authenticate: ["Autenticar", "Autentica", "Authenticate"],
    authorize: ["Autorizar", "Autoriza", "Authorize"],
    sync: ["Sincronizar", "Sincroniza", "Sync"],
    refresh: ["Refrescar", "Refresca", "Refresh"],
    reload: ["Recargar", "Recarga", "Reload"],
    merge: ["Combinar", "Combina", "Merge"],
    filter: ["Filtrar", "Filtra", "Filter"],
    sort: ["Ordenar", "Ordena", "Sort"],
    group: ["Agrupar", "Agrupa", "Group"],
    apply: ["Aplicar", "Aplica", "Apply"],
    subscribe: ["Suscribirse a", "Se suscribe a", "Subscribe to"],
    unsubscribe: ["Cancelar la suscripción a", "Cancela la suscripción a", "Unsubscribe from"],
    listen: ["Escuchar", "Escucha", "Listen to"],
    watch: ["Observar", "Observa", "Watch"],
    toggle: ["Alternar", "Alterna", "Toggle"],
    enable: ["Habilitar", "Habilita", "Enable"],
    disable: ["Deshabilitar", "Deshabilita", "Disable"],
    show: ["Mostrar", "Muestra", "Show"],
    hide: ["Ocultar", "Oculta", "Hide"],
    resolve: ["Resolver", "Resuelve", "Resolve"],
    hash: ["Calcular el hash de", "Calcula el hash de", "Hash"],
    sign: ["Firmar", "Firma", "Sign"],
    log: ["Registrar en el log", "Registra en el log", "Log"],
    print: ["Imprimir", "Imprime", "Print"],
    wait: ["Esperar", "Espera", "Wait for"],
    retry: ["Reintentar", "Reintenta", "Retry"],
    cancel: ["Cancelar", "Cancela", "Cancel"],
    approve: ["Aprobar", "Aprueba", "Approve"],
    reject: ["Rechazar", "Rechaza", "Reject"],
    attach: ["Adjuntar", "Adjunta", "Attach"],
    detach: ["Separar", "Separa", "Detach"],
    assign: ["Asignar", "Asigna", "Assign"],
    extract: ["Extraer", "Extrae", "Extract"],
    split: ["Dividir", "Divide", "Split"],
    join: ["Unir", "Une", "Join"],
    copy: ["Copiar", "Copia", "Copy"],
    clone: ["Clonar", "Clona", "Clone"],
    compare: ["Comparar", "Compara", "Compare"],
    match: ["Comparar", "Compara", "Match"],
    track: ["Rastrear", "Rastrea", "Track"],
    poll: ["Consultar periódicamente", "Consulta periódicamente", "Poll"],
};

const CONNECTORS_ES: Record<string, string> = {
    by: "por",
    for: "para",
    from: "desde",
    to: "a",
    with: "con",
    without: "sin",
    in: "en",
    into: "en",
    of: "de",
    and: "y",
    or: "o",
    all: "todos",
    one: "uno",
    if: "si",
    on: "en",
    as: "como",
    per: "por",
    at: "en",
};

/** `getUnitById` / `get_unit_by_id` / `GetUnit` → ["get", "unit", "by", "id"] */
export function splitWords(name: string): string[] {
    return name
        .replace(/^[_$#]+/, "")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .split(/[\s_\-$]+/)
        .filter(Boolean)
        .map((w) => (/^[A-Z0-9]+$/.test(w) && w.length > 1 ? w : w.toLowerCase()));
}

function thirdPerson(base: string): string {
    const [first, ...rest] = base.split(" ");
    let w = first!;
    if (/(s|sh|ch|x|z|o)$/.test(w)) w += "es";
    else if (/[^aeiou]y$/.test(w)) w = w.slice(0, -1) + "ies";
    else w += "s";
    return [w, ...rest].join(" ");
}

function phrase(words: string[], lang: Lang): string {
    return words.map((w) => (lang === "es" ? (CONNECTORS_ES[w] ?? w) : w)).join(" ");
}

/**
 * Convierte un identificador en una frase. `form` decide si el verbo va en
 * infinitivo (títulos: "Obtener unit por id") o en tercera persona
 * (descripciones: "Obtiene unit por id"). Devuelve undefined si el nombre no
 * empieza con un verbo conocido.
 */
export function humanize(name: string, lang: Lang, form: "title" | "sentence"): string | undefined {
    const words = splitWords(name);
    if (!words.length) return undefined;
    // Manejadores de eventos: onClick → "Se ejecuta al ocurrir click"
    if (words[0] === "on" && words.length > 1) {
        const rest = words.slice(1).join(" ");
        if (lang === "es") return form === "title" ? `Manejar ${rest}` : `Se ejecuta al ocurrir ${rest}`;
        return form === "title" ? `Handle ${rest}` : `Handles ${rest}`;
    }
    const verb = VERBS[words[0]!];
    if (!verb) return undefined;
    const rest = phrase(words.slice(1), lang);
    const head = lang === "es" ? (form === "title" ? verb[0] : verb[1]) : form === "title" ? verb[2] : thirdPerson(verb[2]);
    return rest ? `${head} ${rest}` : head;
}

/** Tipo en Markdown con enlaces a los modelos. */
export function typeMd(schema: Schema | undefined, fallback = "any"): string {
    if (!schema) return `\`${fallback}\``;
    const inner = (s: Schema): string => {
        switch (s.kind) {
            case "primitive":
                return s.label && s.type !== "function" ? s.label : s.format ? `${s.type}<${s.format}>` : s.type;
            case "literal":
                return JSON.stringify(s.value);
            case "enum":
                return s.values.map((v) => JSON.stringify(v)).join(" | ");
            case "array":
                return `${s.items.kind === "union" ? `(${inner(s.items)})` : inner(s.items)}[]`;
            case "tuple":
                return `[${s.items.map(inner).join(", ")}]`;
            case "object":
                return s.additional && !s.properties.length ? `Record<string, ${inner(s.additional)}>` : "object";
            case "union":
                return s.variants.map(inner).join(" | ");
            case "ref":
                return s.name;
        }
    };
    // Si es una referencia directa (o arreglo de una) se enlaza al modelo.
    if (schema.kind === "ref") return `[\`${schema.name}\`](#/model-${schema.name})`;
    if (schema.kind === "primitive" && schema.classRef) return `[\`${schema.classRef}\`](#/ref/${schema.classRef})`;
    if (schema.kind === "array" && schema.items.kind === "ref") return `[\`${schema.items.name}\`](#/model-${schema.items.name})\`[]\``;
    return `\`${inner(schema)}\``;
}

function joinList(items: string[], lang: Lang): string {
    if (items.length <= 1) return items.join("");
    const last = items[items.length - 1];
    return `${items.slice(0, -1).join(", ")} ${lang === "es" ? "y" : "and"} ${last}`;
}

function paramsSentence(params: FnParamDoc[], lang: Lang, ctor = false): string {
    if (!params.length) return "";
    const items = params.map((p) => {
        const t = p.schema ? typeMd(p.schema) : `\`${p.type}\``;
        const opt = p.optional ? (lang === "es" ? ", opcional" : ", optional") : "";
        return `\`${p.name.replace(/^\.\.\./, "")}\` (${t}${opt})`;
    });
    if (ctor) return lang === "es" ? `Se construye con ${joinList(items, lang)}.` : `Constructed with ${joinList(items, lang)}.`;
    return lang === "es" ? `Recibe ${joinList(items, lang)}.` : `Takes ${joinList(items, lang)}.`;
}

function returnsSentence(returns: ReturnDoc | undefined, isAsync: boolean, lang: Lang): string {
    if (!returns) return "";
    const schema = returns.schema;
    const isVoid = !schema || (schema.kind === "primitive" && ["void", "undefined", "never"].includes(schema.type));
    const promised = isAsync || /^Promise</.test(returns.type);
    if (schema && schema.kind === "primitive" && schema.type === "any" && !schema.label) return "";
    if (isVoid) {
        if (!promised) return "";
        return lang === "es" ? "Es asíncrona y no devuelve ningún valor." : "It is asynchronous and returns no value.";
    }
    // Objetos en línea o genéricos (Paginated<User>): se muestra el tipo tal como está escrito.
    let t = typeMd(schema);
    if (t === "`object`") {
        const written = returns.type.replace(/^(Promise|Observable|PromiseLike)<([\s\S]*)>$/, "$2");
        t = written.length <= 48 ? `\`${written}\`` : lang === "es" ? "un objeto" : "an object";
    }
    if (promised) return lang === "es" ? `Devuelve una promesa que resuelve en ${t}.` : `Returns a promise that resolves to ${t}.`;
    return lang === "es" ? `Devuelve ${t}.` : `Returns ${t}.`;
}

export function describeFunction(name: string, params: FnParamDoc[], returns: ReturnDoc | undefined, isAsync: boolean, lang: Lang): string {
    const parts: string[] = [];
    // Un verbo solo ("Lista.", "Crea.") no aporta; se omite y quedan los tipos.
    const h = splitWords(name).length > 1 ? humanize(name, lang, "sentence") : undefined;
    if (h) parts.push(`${h}.`);
    const p = paramsSentence(params, lang);
    if (p) parts.push(p);
    const r = returnsSentence(returns, isAsync, lang);
    if (r) parts.push(r);
    return parts.join(" ");
}

export function describeClass(
    info: { methods: number; properties: number; heritage: string[]; ctorParams: FnParamDoc[]; abstract: boolean },
    lang: Lang,
): string {
    const parts: string[] = [];
    const kind = lang === "es" ? (info.abstract ? "Clase abstracta" : "Clase") : info.abstract ? "Abstract class" : "Class";
    const pieces: string[] = [];
    if (info.methods) pieces.push(lang === "es" ? `**${info.methods}** ${info.methods === 1 ? "método público" : "métodos públicos"}` : `**${info.methods}** public method${info.methods === 1 ? "" : "s"}`);
    if (info.properties) pieces.push(lang === "es" ? `**${info.properties}** ${info.properties === 1 ? "propiedad" : "propiedades"}` : `**${info.properties}** propert${info.properties === 1 ? "y" : "ies"}`);
    parts.push(pieces.length ? `${kind} ${lang === "es" ? "con" : "with"} ${joinList(pieces, lang)}.` : `${kind}.`);
    if (info.heritage.length) parts.push(info.heritage.map((h) => h.replace(/^extends/, lang === "es" ? "Extiende" : "Extends").replace(/^implements/, lang === "es" ? "Implementa" : "Implements")).join(". ") + ".");
    const c = paramsSentence(info.ctorParams, lang, true);
    if (c) parts.push(c);
    return parts.join(" ");
}

export function describeModel(model: ModelDoc, lang: Lang): string {
    const s = model.schema;
    const methods = model.members?.length ?? 0;
    if (s.kind === "enum") {
        return lang === "es" ? `Enumeración con ${s.values.length} valores posibles.` : `Enumeration with ${s.values.length} possible values.`;
    }
    if (s.kind === "object" && s.properties.length) {
        const req = s.properties.filter((p) => p.required).length;
        const base =
            lang === "es"
                ? `Estructura de datos con **${s.properties.length}** ${s.properties.length === 1 ? "propiedad" : "propiedades"} (${req} ${req === 1 ? "obligatoria" : "obligatorias"}).`
                : `Data structure with **${s.properties.length}** propert${s.properties.length === 1 ? "y" : "ies"} (${req} required).`;
        return methods ? `${base} ${methodsSentence(methods, lang)}` : base;
    }
    if (methods) return lang === "es" ? `Contrato con **${methods}** ${methods === 1 ? "método" : "métodos"}.` : `Contract with **${methods}** method${methods === 1 ? "" : "s"}.`;
    if (s.kind === "union") return lang === "es" ? `Tipo que admite una de ${s.variants.length} formas: ${typeMd(s)}.` : `Type that accepts one of ${s.variants.length} shapes: ${typeMd(s)}.`;
    if (s.kind === "object" && s.additional) return lang === "es" ? `Diccionario de valores ${typeMd(s.additional)}.` : `Dictionary of ${typeMd(s.additional)} values.`;
    if (s.kind === "array") return lang === "es" ? `Arreglo de ${typeMd(s.items)}.` : `Array of ${typeMd(s.items)}.`;
    return lang === "es" ? `Alias de ${typeMd(s)}.` : `Alias of ${typeMd(s)}.`;
}

function methodsSentence(n: number, lang: Lang): string {
    return lang === "es" ? `Declara ${n} ${n === 1 ? "método" : "métodos"}.` : `Declares ${n} method${n === 1 ? "" : "s"}.`;
}

/** Título de un endpoint deducido del nombre del handler o de la ruta. */
export function endpointTitle(method: HttpMethod, routePath: string, handlerName: string | undefined, lang: Lang): string {
    const words = handlerName ? splitWords(handlerName) : [];
    const verb = words.length ? VERBS[words[0]!] : undefined;
    const nouns = words.slice(1).filter((w) => !(w in CONNECTORS_ES));
    // Con sustantivo propio (getUserById) se usa el nombre; con verbo solo (findAll, create) se completa con la ruta.
    if (verb && nouns.length) return humanize(handlerName!, lang, "title")!;
    const segments = routePath.split("/").filter(Boolean);
    const isParam = (s: string) => /^[:{]/.test(s);
    const statics = segments.filter((s) => !isParam(s));
    const resource = (statics[statics.length - 1] ?? (lang === "es" ? "raíz" : "root")).replace(/[-_]/g, " ");
    const last = segments[segments.length - 1];
    const param = last && isParam(last) ? last.replace(/^:|[{}]/g, "") : undefined;
    const verbs: Record<string, [string, string]> = {
        GET: param ? ["Obtener", "Get"] : ["Listar", "List"],
        POST: ["Crear", "Create"],
        PUT: ["Reemplazar", "Replace"],
        PATCH: ["Actualizar", "Update"],
        DELETE: ["Eliminar", "Delete"],
        HEAD: ["Comprobar", "Check"],
        OPTIONS: ["Opciones de", "Options for"],
    };
    const [es, en] = verb ? [verb[0], verb[2]] : (verbs[method] ?? ["Llamar", "Call"]);
    const by = param ? (lang === "es" ? ` por ${param}` : ` by ${param}`) : "";
    return `${lang === "es" ? es : en} ${resource}${by}`;
}

/** Grupo legible a partir de un nombre de archivo, clase o prefijo de ruta. */
export function groupName(raw: string): string {
    let cleaned = raw.replace(/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/, "");
    for (let prev = ""; prev !== cleaned; ) {
        prev = cleaned;
        cleaned = cleaned
            .replace(/[.\-_](routes?|router|controller|service|api|client|handlers?|endpoints?)$/i, "")
            .replace(/(.)(Controller|Service|Api|API|Client|Router|Routes|Repository|Handler)$/, "$1");
    }
    const words = splitWords(cleaned);
    if (!words.length) return raw;
    const s = words.join(" ");
    return s.charAt(0).toUpperCase() + s.slice(1);
}

const RESERVED = new Set(["delete", "new", "class", "function", "default", "import", "export", "return", "switch", "case", "var", "let", "const", "this", "in", "of", "for", "if", "do", "while", "with", "void", "null", "true", "false"]);

/** Nombre de variable para el resultado de una llamada: `getUnitById` → `unit`. */
export function resultName(fnName: string): string {
    const words = splitWords(fnName);
    if (words.length && (VERBS[words[0]!] || words[0] === "on")) words.shift();
    const stop = words.findIndex((w) => w in CONNECTORS_ES);
    const nouns = (stop >= 0 ? words.slice(0, stop) : words).map((w) => w.toLowerCase());
    if (!nouns.length) return "result";
    const name = nouns.map((w, i) => (i ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join("");
    return RESERVED.has(name) || name === fnName || !/^[a-z_$][\w$]*$/i.test(name) ? "result" : name;
}

/** `WialonService` → `wialonService`. */
export function instanceName(className: string): string {
    const n = className.charAt(0).toLowerCase() + className.slice(1);
    return RESERVED.has(n) ? `${n}Instance` : n;
}
