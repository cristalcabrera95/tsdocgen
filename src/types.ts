export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export type PrimitiveType =
    | "string"
    | "number"
    | "integer"
    | "boolean"
    | "null"
    | "any"
    | "unknown"
    | "void"
    | "never"
    | "bigint"
    | "function";

export type Schema =
    | { kind: "primitive"; type: PrimitiveType; format?: string; label?: string; classRef?: string }
    | { kind: "literal"; value: string | number | boolean }
    | { kind: "enum"; values: (string | number)[] }
    | { kind: "array"; items: Schema }
    | { kind: "tuple"; items: Schema[] }
    | { kind: "object"; properties: Property[]; additional?: Schema }
    | { kind: "union"; variants: Schema[] }
    | { kind: "ref"; name: string };

export interface Property {
    name: string;
    schema: Schema;
    required: boolean;
    description?: string;
    example?: unknown;
    default?: string;
    deprecated?: boolean;
    readonly?: boolean;
}

export interface SourceLocation {
    file: string;
    line: number;
}

export type ParamLocation = "path" | "query" | "header" | "cookie";

export interface ParamDoc {
    name: string;
    in: ParamLocation;
    schema: Schema;
    required: boolean;
    description?: string;
    descriptionMd?: string;
    example?: string;
    pattern?: string;
    default?: string;
    format?: string;
    deprecated?: boolean;
}

export interface BodyDoc {
    contentType: string;
    schema?: Schema;
    description?: string;
    example?: string;
}

export interface ResponseDoc {
    status: string;
    description: string;
    contentType: string;
    schema?: Schema;
    example?: string;
}

/** Enlace a otro elemento de la documentación (o solo una etiqueta si no está documentado). */
export interface LinkRef {
    label: string;
    id?: string;
    /** Ancla dentro de la página (p. ej. el miembro de una clase). */
    anchor?: string;
    kind?: "endpoint" | "model" | "function" | "class" | "variable" | "method" | "external";
}

/** De dónde se obtuvo un endpoint. */
export type EndpointOrigin = "jsdoc" | "express" | "nestjs" | "fastify" | "client";

export type FlowStepKind = "client" | "middleware" | "handler" | "function" | "database" | "http" | "mail" | "file" | "token" | "response";

/** Token emitido por un endpoint (login). */
export interface TokenIssue {
    /** Ruta del campo de la respuesta que lo contiene, p. ej. "token" o "data.accessToken". */
    field?: string;
    expiresIn?: string;
    /** Datos que lleva el token (payload del JWT). */
    claims?: string[];
    /** Cómo se genera: "jwt.sign", "JwtService.sign"… */
    via?: string;
}

/** Cómo autenticarse: qué endpoint entrega el token y qué endpoints lo exigen. */
export interface AuthFlow {
    issuers: ({ endpointId: string } & TokenIssue)[];
    /** Esquemas que se rellenan con el token. */
    schemes: string[];
    protected: string[];
    public: string[];
}

/** Salida anticipada de un paso (p. ej. el middleware responde 401). */
export interface FlowExit {
    status: string;
    label?: string;
}

/** Paso del recorrido de una petición: middleware, función, base de datos, API externa… */
export interface FlowStep {
    kind: FlowStepKind;
    label: string;
    ref?: LinkRef;
    /** Texto secundario: archivo, operación SQL, URL… */
    detail?: string;
    /** Tablas que toca (pasos de base de datos). */
    tables?: string[];
    /** Consulta o código representativo (se muestra al expandir). */
    code?: string;
    exits?: FlowExit[];
    /** Llamadas hechas por este paso, en orden. */
    children?: FlowStep[];
}

export interface EndpointFlow {
    steps: FlowStep[];
    /** Resumen de dependencias externas (bases de datos y servicios). */
    externals: { kind: FlowStepKind; label: string; tables?: string[] }[];
}

export interface UsedIn {
    symbol: string;
    callers: string[];
    file: string;
}

export interface EndpointDoc {
    id: string;
    kind: "endpoint";
    title: string;
    method: HttpMethod;
    path: string;
    group: string;
    order: number;
    description?: string;
    descriptionMd?: string;
    params: ParamDoc[];
    body?: BodyDoc;
    responses: ResponseDoc[];
    usedIn?: UsedIn;
    origin?: EndpointOrigin;
    /** El endpoint entrega un token (login). */
    issuesToken?: TokenIssue;
    /** Recorrido de la petición deducido del código. */
    flow?: EndpointFlow;
    /** Ids de los esquemas de autenticación que exige; [] = público. */
    security?: string[];
    /** Función o método que implementa el endpoint. */
    handler?: LinkRef;
    /** Funciones del proyecto llamadas por el handler. */
    calls?: LinkRef[];
    /** La descripción/título se generó automáticamente. */
    auto?: boolean;
    baseUrl?: string;
    deprecated?: boolean;
    tags: string[];
    source: SourceLocation;
}

export interface ModelDoc {
    id: string;
    kind: "model";
    name: string;
    modelKind: "interface" | "type" | "enum" | "class";
    description?: string;
    descriptionMd?: string;
    schema: Schema;
    example?: string;
    definition?: string;
    usedBy: string[];
    /** Funciones, métodos y clases que reciben o devuelven este modelo. */
    usedByCode?: LinkRef[];
    /** Modelos que este modelo referencia directamente. */
    uses?: string[];
    extends?: LinkRef[];
    implementedBy?: LinkRef[];
    /** Métodos declarados en una interfaz (contratos de servicio). */
    members?: MemberDoc[];
    auto?: boolean;
    deprecated?: boolean;
    source?: SourceLocation;
}

export interface FnParamDoc {
    name: string;
    type: string;
    optional: boolean;
    default?: string;
    description?: string;
    schema?: Schema;
}

export interface ReturnDoc {
    type: string;
    description?: string;
    schema?: Schema;
}

export interface MemberDoc {
    name: string;
    kind: "method" | "property" | "getter" | "constructor";
    signature: string;
    description?: string;
    params: FnParamDoc[];
    returns?: ReturnDoc;
    isStatic: boolean;
    isAsync: boolean;
    visibility: "public" | "protected";
    deprecated?: boolean;
    endpointId?: string;
    calls?: LinkRef[];
    calledBy?: LinkRef[];
    throws?: string[];
    auto?: boolean;
}

export interface SymbolDoc {
    id: string;
    kind: "function" | "class" | "variable";
    name: string;
    group: string;
    signature: string;
    description?: string;
    descriptionMd?: string;
    params: FnParamDoc[];
    returns?: ReturnDoc;
    throws: string[];
    examples: string[];
    /** Los ejemplos se generaron automáticamente. */
    autoExample?: boolean;
    calls?: LinkRef[];
    calledBy?: LinkRef[];
    /** Para variables: valor inicial abreviado. */
    value?: string;
    module?: string;
    auto?: boolean;
    members: MemberDoc[];
    see: string[];
    since?: string;
    deprecated?: boolean;
    isAsync: boolean;
    source: SourceLocation;
}

export interface NavItem {
    id: string;
    kind: "endpoint" | "model" | "function" | "class" | "variable";
    title: string;
    method?: HttpMethod;
    deprecated?: boolean;
}

export interface NavGroup {
    name: string;
    kind: "endpoints" | "reference" | "models";
    items: NavItem[];
}

export interface ModuleDoc {
    id: string;
    /** Ruta relativa a la raíz del proyecto. */
    path: string;
    language: string;
    description?: string;
    exports: LinkRef[];
    /** Módulos internos que importa (ids de ModuleDoc). */
    imports: string[];
    importedBy: string[];
    /** Paquetes externos que usa. */
    packages: string[];
}

/** Esquema de autenticación (equivalente a securitySchemes de OpenAPI). */
export interface SecurityScheme {
    /** Identificador usado por los endpoints, p. ej. "bearer" o "apiKey". */
    id: string;
    type: "apiKey" | "bearer" | "basic";
    /** Para apiKey: dónde va la clave. */
    in?: "header" | "query" | "cookie";
    /** Para apiKey: nombre del header / parámetro. */
    name?: string;
    bearerFormat?: string;
    description?: string;
    /** Se dedujo del código (no está en la configuración). */
    detected?: boolean;
}

export interface DocsMeta {
    title: string;
    description?: string;
    version?: string;
    baseUrl?: string;
    lang: "es" | "en";
    logo?: string;
    accent?: string;
    security?: SecurityScheme[];
    generatedAt: string;
    generator: string;
}

export interface DocsData {
    meta: DocsMeta;
    intro?: string;
    nav: NavGroup[];
    endpoints: EndpointDoc[];
    models: ModelDoc[];
    symbols: SymbolDoc[];
    modules: ModuleDoc[];
    authFlow?: AuthFlow;
}
