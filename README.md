# tsdocgen

Generador automático de documentación para proyectos TypeScript y JavaScript. Lee tu código con
[ts-morph](https://ts-morph.com) y genera un sitio estático con estilo de referencia de API.
**No necesita comentarios**: deduce la documentación de los tipos, las interfaces y la forma en que se
conectan las funciones. Los comentarios JSDoc, si existen, la complementan o la reemplazan.

- **Endpoints sin comentarios** detectados en Express / Router, Fastify, Hono, Koa, NestJS y en clientes
  HTTP (axios, fetch, Angular HttpClient), o declarados con etiquetas JSDoc (`@endpoint`, `@query`, `@response`…), con ejemplos de
  código en cURL, fetch, Axios, Python, PHP y Go, pestañas de respuesta y vista de esquema.
- **Cliente API integrado** para probar peticiones reales desde el navegador.
- **Modelos** a partir de interfaces, tipos y enums, con ejemplo JSON generado automáticamente.
- **Referencia** de funciones, clases y constantes exportadas (también `module.exports` de CommonJS).
- **Grafo de llamadas**: "Llama a" / "Llamado por" para cada función, método y endpoint.
- **Relaciones entre tipos**: qué funciones reciben o devuelven cada modelo, qué clases implementan
  cada interfaz, herencia y métodos de interfaces (repositorios, servicios).
- **Módulos**: cada archivo con lo que exporta, lo que importa, quién lo importa y qué paquetes usa.
- **"Usado en"** automático: detecta qué funciones llaman al método del endpoint.
- Búsqueda (`Ctrl K`), tema claro/oscuro, "Copiar como Markdown", exportación a **OpenAPI 3.1**.
- Funciona sin servidor: abre `docs/index.html` directamente.

## Uso

```bash
npm install
npm run build                      # compila el CLI a dist/

npx tsdocgen init                  # crea tsdocgen.config.json
npx tsdocgen build                 # genera ./docs
npx tsdocgen serve                 # http://localhost:4000 con recarga en vivo

# Probar con el ejemplo incluido
npm run example:serve
```

Opciones de CLI: `-c config`, `-o out`, `-i "src/**/*.ts"`, `-t título`, `-b baseUrl`, `-l es|en`, `--tsconfig`, `-p puerto`.

Para documentar **otro proyecto**, entra a su carpeta y ejecuta `tsdocgen build` (o `tsdocgen serve`).
Sin configuración analiza `src/` (o toda la carpeta si no existe `src/`).

```bash
npm run example:nocomments         # ejemplo sin un solo comentario (Express + NestJS + axios + JS)
```

## Documentación sin comentarios

Todo esto se obtiene del código, sin escribir JSDoc:

| Qué | De dónde sale |
| --- | --- |
| Endpoints | `app.get("/ruta", handler)`, `router.route("/x").post(...)`, `app.use("/api", router)` (prefijos, incluso desde fábricas), `fastify.route({...})`, `@Controller` + `@Get/@Post…`, `axios.get<T>(url)`, `this.http.post<T>(url, body)`, `fetch(url, { method })` |
| Parámetros | Segmentos `:id` / `${id}`, `Request<P, Res, Body, Query>`, `FastifyRequest<{ Querystring }>`, `@Param/@Query/@Body/@Headers`, `req.query.page`, `const { page } = req.query`, `req.get("X-Api-Key")`, `{ params: {...} }` de axios |
| Cuerpo | `Request<_, _, Dto>`, `req.body as Dto`, `const { a, b } = req.body`, `@Body() dto: Dto`, segundo argumento de `axios.post`, `JSON.stringify(x)` en `fetch` |
| Respuestas | `res.status(404).json({...})`, `res.sendStatus(204)`, `reply.code(201).send()`, `c.json(x, 201)`, `ctx.body = x`, `Response<T>`, `@HttpCode`, `@ApiResponse`, tipo de retorno (`Promise<T>`, `Observable<T>`) |
| Descripciones | Nombre + tipos: `getUserById(id: number): Promise<User>` → "Obtiene user por id. Recibe `id` (`number`). Devuelve una promesa que resuelve en `User`." |
| Ejemplos | Llamadas de ejemplo con valores plausibles según el nombre (`email` → `user@example.com`, `price` → `99.9`) |
| Excepciones | `throw new NotFoundError("...")` dentro del cuerpo |

Lo generado se marca con la insignia **auto**; un comentario JSDoc siempre tiene prioridad.

## Configuración (`tsdocgen.config.json`)

| Campo         | Descripción                                                     | Defecto                 |
| ------------- | --------------------------------------------------------------- | ----------------------- |
| `title`       | Título del sitio                                                | `"API Docs"`            |
| `description` | Texto de la página de introducción                              |                         |
| `version`     | Versión mostrada                                                |                         |
| `baseUrl`     | URL base para ejemplos y cliente                                |                         |
| `include`     | Globs a analizar                                                | `src/**/*.{ts,tsx,js,…}` |
| `exclude`     | Globs a excluir                                                 | `*.d.ts`, tests         |
| `out`         | Carpeta de salida                                               | `"docs"`                |
| `intro`       | Markdown para la introducción                                   | `README.md` si existe   |
| `lang`        | Idioma de la interfaz (`es` / `en`)                             | `"en"`                  |
| `groups`      | Orden de los grupos de endpoints                                |                         |
| `reference`   | Documentar funciones y clases exportadas                        | `true`                  |
| `allModels`   | Incluir todas las interfaces exportadas (no solo las usadas)    | `true`                  |
| `logo`        | Ruta o URL del logo                                             |                         |
| `accent`      | Color de acento (hex)                                           | `#ff7a1a`               |
| `infer`       | Deducir descripciones, ejemplos y excepciones del código        | `true`                  |
| `frameworks`  | Detectar endpoints de Express, Fastify, NestJS y clientes HTTP  | `true`                  |
| `modules`     | Generar la página de módulos                                    | `true`                  |
| `auth`        | Autenticación (ver abajo); `false` la desactiva                 | se deduce del código    |
| `plugins`     | Analizadores para otros lenguajes (ver abajo)                   |                         |

## Documentar un endpoint

```ts
/**
 * Consultar actualizaciones de unidades en tiempo real       ← título (primera línea)
 *
 * Hace polling de las últimas actualizaciones…               ← descripción (Markdown)
 *
 * @endpoint GET /ajax.html~events~check_updates
 * @group Eventos
 * @query {"events/check_updates"} svc                        ← literal = constante
 * @query {string} sid pattern=^[0-9a-f]{32}$ example=4f3a… - Session ID obtenido con `token/login`.
 * @query {"basic" | "full"} [view=basic] - Opcional con valor por defecto
 * @response 200 {CheckUpdatesResponse} Actualizaciones de las unidades
 * @response 401 {WialonError} Sesión inválida
 * @example 200
 * { "tm": 1741270680, "units": [] }
 */
async getUnitStatus() { … }
```

| Etiqueta | Uso |
| --- | --- |
| `@endpoint MÉTODO /ruta` | Obligatoria. También `@route`. Los `{id}` / `:id` crean parámetros de ruta. |
| `@summary` | Título explícito (si no, se usa la primera línea). |
| `@group` | Grupo de la barra lateral. Se hereda de la clase o del archivo. |
| `@baseUrl` | URL base; se puede poner en la clase o en un bloque `@packageDocumentation`. |
| `@path` `@query` `@header` `@cookie` | `{tipo} nombre atributos - descripción`. `[nombre]` = opcional, `[nombre=x]` = con defecto. Atributos: `example=` `pattern=` `format=` `default=` `deprecated`. |
| `@body {Tipo} descripción` | Cuerpo de la petición; `@contentType` lo cambia. |
| `@response código {Tipo} descripción` | Una por código. Sin `@response` se deduce del tipo de retorno (`Promise<T>`). |
| `@example 200` / `@example body` | Ejemplo exacto; si no hay, se genera desde el tipo y los `@example` de cada propiedad. |
| `@usedIn a(), b()` | Sobrescribe el "Usado en" automático. |
| `@deprecated`, `@order N`, `@tags a,b` | Marcado, orden dentro del grupo y etiquetas. |

Los tipos (`{Unit}`, `{Unit[]}`, `{"a" \| "b"}`, `{Record<string, number>}`) se resuelven contra
las interfaces, tipos y enums del proyecto. Usa `{@link Nombre}` en cualquier descripción para enlazar.

## Documentar modelos

```ts
/** Unidad registrada. */
export interface Unit {
    /** ID único
     * @example 29068100 */
    id: number;
    /** Estado actual */
    status: UnitStatus;        // enlaza al enum UnitStatus
}
```

Los `@example` y `@default` de cada propiedad se usan en el ejemplo JSON y en la vista de esquema.
Marca con `@internal` o `@ignore` lo que no quieras publicar.

## Flujo de cada endpoint

Cada endpoint muestra el **recorrido de la petición** deducido del código, sin comentarios:

```
GET /maps/stroke → authenticateToken (↳ 401) → fetchStroke (↳ 500) → getStroke() → SQL Server · TR_TRAZO, TR_PARADA → 200
```

- Middlewares de la ruta, de `router.use()` y de `app.use("/prefijo", mw, router)`; guards de NestJS.
- Funciones del proyecto en el orden en que se llaman (servicios, repositorios, helpers) y métodos de interfaces.
- **Bases de datos**: SQL escrito en el código (`request.query(...)`, plantillas `sql`) con la operación, las **tablas**
  y la consulta completa; Prisma, MongoDB y Mongoose. El motor se toma de los imports (`mssql`, `pg`, `mysql2`…).
- **APIs externas** (axios, fetch): el servicio se nombra por la variable de entorno o la URL (`WIALON_URL` → "API Wialon").
- Correo (`sendMail`) y archivos (`fs`).
- **Salidas anticipadas**: `res.status(401).json({ message })`, excepciones de NestJS (`NotFoundException` → 404) y `throw`.

Es análisis estático: muestra todas las ramas posibles, no una ejecución concreta. También se incluye en "Copiar como Markdown".

## Autenticación (API key, Bearer, Basic)

Si la API pide credenciales, cada endpoint protegido muestra una sección **Autorización** donde escribes
tu clave una sola vez. Se guarda **solo en tu navegador** (localStorage), se envía en las peticiones del
cliente API y aparece en los ejemplos de código. "Copiar como Markdown" nunca la incluye. Para borrarla,
usa el botón **Borrar**.

Se deduce del código sin configurar nada:

- Headers `Authorization` → Bearer (o Basic), `X-API-Key`, `X-Auth-Token`… → API key, y query `api_key` / `token`.
- Middlewares de Express (`router.post("/", requireApiKey, handler)` con `req.get("X-API-Key")`).
- NestJS: `@ApiBearerAuth()`, `@ApiBasicAuth()`, `@ApiSecurity("x")`, `@UseGuards(AuthGuard)`; `@Public()` lo quita.
- JSDoc: `@security bearer` (en el método, la clase o el archivo) y `@public` / `@noauth`.

O se declara en la configuración (entonces aplica a todos los endpoints salvo los `@public`):

```json
{ "auth": { "type": "apiKey", "in": "header", "name": "X-API-Key", "description": "Pídela en el panel" } }
{ "auth": { "type": "bearer", "bearerFormat": "JWT" } }
{ "auth": [{ "type": "basic" }, { "type": "apiKey", "in": "query", "name": "api_key" }] }
```

También se exporta en `openapi.json` como `securitySchemes`.

### Cómo autenticarse (login → token)

Si un endpoint genera el token (`jwt.sign`, `JwtService.sign`, `new SignJWT`) o es una ruta tipo `/login` que
responde con un campo `token` / `accessToken`, la introducción muestra los 3 pasos: **inicia sesión** (con los
campos que pide el body) → **recibe el token** (campo de la respuesta, expiración y datos que lleva) → **envíalo**
(`Authorization: <token>` o `Bearer <token>`, según lo que espere tu middleware), con la lista de endpoints protegidos.

En el cliente API, al probar el login aparece **"Usar este token"**: un clic y queda guardado para todos los
endpoints protegidos. Cada endpoint protegido indica de dónde sacar el token.

## Proteger la documentación con usuario y contraseña

`tsdocgen build` y `tsdocgen serve` piden iniciar sesión si el proyecto documentado define estas variables en su
`.env` (el que está junto a `tsdocgen.config.json`) o en el entorno del proceso, que tiene prioridad:

```dotenv
DOCS_USER=admin
DOCS_PASSWORD="una-contraseña-larga"
```

Si solo defines una de las dos, el comando falla, para no publicar la documentación sin protección por error.

### `tsdocgen build`: sitio cifrado

El sitio generado sigue siendo estático (sirve con cualquier hosting o abriendo `index.html`), pero los datos van
**cifrados** con AES-256-GCM dentro de `assets/docs-data.js`. La clave se deriva de usuario y contraseña con
PBKDF2-SHA256 (600 000 iteraciones). Al abrir el sitio aparece un formulario, y el navegador descifra la
documentación solo si las credenciales son correctas.

- No se genera `openapi.json` en claro: va dentro de los datos cifrados y se descarga desde el sitio tras entrar.
- La sesión se guarda en la pestaña (`sessionStorage`) hasta cerrarla o pulsar **Cerrar sesión**. Si generas
  de nuevo el sitio, hay que volver a entrar.
- Solo el título y la descripción de `index.html` quedan visibles sin iniciar sesión.
- Quien tenga los archivos puede intentar adivinar la contraseña sin conexión y sin límite de intentos: usa una
  contraseña larga (tsdocgen avisa si tiene menos de 12 caracteres). Para cambiarla, cambia el `.env` y vuelve a generar.
- Requiere un navegador con WebCrypto: HTTPS, `localhost` o el archivo abierto directamente.

### `tsdocgen serve`: login en el servidor

- Todo exige sesión: la página, `assets/docs-data.js` y la recarga en vivo. Tras entrar, el servidor entrega la clave
  al navegador, así que no se piden las credenciales dos veces.
- La sesión dura 12 h y se guarda en una cookie `HttpOnly`, `SameSite=Strict` (más `Secure` detrás de un proxy HTTPS
  que envía `X-Forwarded-Proto: https`). El botón **Cerrar sesión** está abajo a la derecha.
- Tras 5 intentos fallidos desde una IP, el login se bloquea 15 minutos.
- Para usar HTTPS, pon `serve` detrás de un proxy inverso.

## Otros lenguajes (plugins)

El analizador de TypeScript/JavaScript es uno más: todos producen el mismo formato (`DocsData`:
endpoints, modelos, símbolos y módulos), así que se puede agregar soporte para otro lenguaje con un plugin:

```js
// analizador-python.mjs
import { defineAnalyzer } from "tsdocgen";

export default defineAnalyzer({
    name: "python",
    extensions: [".py"],
    async analyze({ files, config, warnings }) {
        // Lee los archivos y devuelve lo que encuentres
        return { endpoints: [], models: [], symbols: [], modules: [] };
    },
});
```

```json
{ "include": ["src/**/*.{ts,py}"], "plugins": ["./analizador-python.mjs"] }
```

Los tipos (`EndpointDoc`, `ModelDoc`, `SymbolDoc`, `Schema`…) se exportan desde `tsdocgen`.
