import type { CheckUpdatesResponse, Geofence, Unit, UnitStatus, UpdateUnitsRequest } from "./models";

/**
 * Cliente para la API remota de Wialon.
 *
 * @baseUrl https://hst-api.wialon.com/wialon
 */
export class WialonService {
    constructor(private readonly sid: string) {}

    /**
     * Registrar unidades en el listener de eventos
     *
     * Agrega, quita o reemplaza las unidades de las que se desea recibir eventos.
     * Debe llamarse antes de `events/check_updates`.
     *
     * @endpoint POST /ajax.html~events~update_units
     * @group Eventos
     * @query {"events/update_units"} svc
     * @query {string} sid pattern=^[0-9a-f]{32}$ example=4f3a9c2b8e1d7a6f5c4b3a2918e7d6c5 - Session ID de 32 caracteres hexadecimales, obtenido mediante `token/login`.
     * @body {UpdateUnitsRequest} Lista de unidades y nivel de detalle
     * @response 200 {CheckUpdatesResponse} Unidades registradas correctamente
     * @response 401 {WialonError} Sesión inválida o expirada
     */
    async registerUnits(req: UpdateUnitsRequest): Promise<CheckUpdatesResponse> {
        return this.call("events/update_units", req);
    }

    /**
     * Consultar actualizaciones de unidades en tiempo real
     *
     * Hace polling de las últimas actualizaciones de posición y estado de las unidades previamente
     * registradas con `events/update_units`.
     *
     * **URL real:** `GET /wialon/ajax.html?svc=events/check_updates&params=...&sid=...`
     *
     * **Niveles de detalle (bitmask):**
     *
     * - `1` — posición básica
     * - `2` — último mensaje
     * - `4` — parámetros extendidos
     * - `7` — todos los anteriores combinados
     *
     * @endpoint GET /ajax.html~events~check_updates
     * @group Eventos
     * @query {"events/check_updates"} svc
     * @query {string} sid pattern=^[0-9a-f]{32}$ example=4f3a9c2b8e1d7a6f5c4b3a2918e7d6c5 - Session ID de 32 caracteres hexadecimales, obtenido mediante `token/login`.
     * @query {string} params example={"detalization":7} - Parámetros JSON codificados
     * @response 200 {CheckUpdatesResponse} Actualizaciones de posición de las unidades suscritas
     * @response 401 {WialonError} Sesión inválida
     * @example 200
     * {
     *   "tm": 1741270680,
     *   "units": [
     *     {
     *       "id": 29068100,
     *       "pos": {
     *         "t": 1741270680,
     *         "y": 20.659699,
     *         "x": -103.349609,
     *         "z": 1524,
     *         "s": 42,
     *         "c": 127,
     *         "sc": 15
     *       }
     *     }
     *   ]
     * }
     */
    async getUnitStatus(unitId: number): Promise<CheckUpdatesResponse> {
        return this.call("events/check_updates", { detalization: 7, unitId });
    }

    /**
     * Obtiene la información completa de una unidad combinando su estado en tiempo real.
     *
     * @param unitId - ID de la unidad en Wialon
     * @returns La unidad con su última posición
     * @example
     * const service = new WialonService(sid);
     * const unit = await service.getUnitInfo(29068100);
     * console.log(unit.pos?.s); // velocidad
     */
    async getUnitInfo(unitId: number): Promise<Unit> {
        const updates = await this.getUnitStatus(unitId);
        const unit = await this.getUnit(unitId);
        return { ...unit, pos: updates.units[0]?.pos };
    }

    /**
     * Obtener una unidad por ID
     *
     * @endpoint GET /units/{unitId}
     * @group Unidades
     * @path {integer} unitId example=29068100 - ID de la unidad
     * @query {"basic" | "full"} [view=basic] - Nivel de detalle de la respuesta
     * @header {string} Authorization example="Bearer <token>" - Token de acceso
     * @response 200 {Unit} Unidad encontrada
     * @response 404 {WialonError} La unidad no existe
     */
    async getUnit(unitId: number): Promise<Unit> {
        return this.call("core/search_item", { id: unitId });
    }

    /**
     * Listar unidades
     *
     * Devuelve las unidades visibles para la sesión actual, paginadas.
     *
     * @endpoint GET /units
     * @group Unidades
     * @query {integer} [page=1] - Página
     * @query {integer} [limit=50] - Elementos por página (máx. 500)
     * @query {UnitStatus} [status] - Filtra por estado
     * @response 200 {Unit[]} Lista de unidades
     */
    async listUnits(status?: UnitStatus): Promise<Unit[]> {
        return this.call("core/search_items", { status });
    }

    /**
     * Eliminar una unidad
     *
     * @endpoint DELETE /units/{unitId}
     * @group Unidades
     * @deprecated Usa `PATCH /units/{unitId}` con `active=false`
     * @response 204 Unidad eliminada
     */
    async deleteUnit(unitId: number): Promise<void> {
        await this.call("item/delete_item", { itemId: unitId });
    }

    /**
     * Crear geocerca
     *
     * Crea una geocerca dentro de un recurso.
     *
     * > Las geocercas circulares requieren el campo `r`.
     *
     * @endpoint POST /resources/{resourceId}/geofences
     * @group Geocercas
     * @body {Geofence}
     * @response 201 {Geofence} Geocerca creada
     * @response 400 {WialonError} Datos inválidos
     */
    async createGeofence(resourceId: number, geofence: Geofence): Promise<Geofence> {
        return this.call("resource/update_zone", { resourceId, ...geofence });
    }

    private async call<T>(svc: string, params: unknown): Promise<T> {
        const url = `https://hst-api.wialon.com/wialon/ajax.html?svc=${svc}&params=${encodeURIComponent(JSON.stringify(params))}&sid=${this.sid}`;
        const res = await fetch(url);
        return (await res.json()) as T;
    }
}

/**
 * Convierte la velocidad reportada por Wialon (km/h) a millas por hora.
 *
 * @param kmh - Velocidad en kilómetros por hora
 * @param decimals - Decimales a conservar
 * @returns Velocidad en mph
 * @example
 * toMph(100); // 62.14
 * @since 1.2.0
 */
export function toMph(kmh: number, decimals = 2): number {
    return Number((kmh * 0.621371).toFixed(decimals));
}
