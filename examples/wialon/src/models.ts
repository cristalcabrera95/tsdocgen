/** Posición GPS reportada por una unidad. */
export interface Position {
    /** Timestamp UNIX de la posición
     * @example 1741270680 */
    t: number;
    /** Latitud
     * @example 20.659699 */
    y: number;
    /** Longitud
     * @example -103.349609 */
    x: number;
    /** Altitud en metros
     * @example 1524 */
    z: number;
    /** Velocidad en km/h
     * @example 42 */
    s: number;
    /** Curso (0-359°)
     * @example 127 */
    c: number;
    /** Número de satélites
     * @example 15 */
    sc: number;
}

/** Actualización de una unidad suscrita al listener de eventos. */
export interface UnitUpdate {
    /** ID de la unidad
     * @example 29068100 */
    id: number;
    /** Última posición conocida */
    pos?: Position;
    /** Último mensaje recibido (solo con flag `2`) */
    lmsg?: UnitMessage;
}

/** Respuesta de `events/check_updates`. */
export interface CheckUpdatesResponse {
    /** Timestamp del servidor
     * @example 1741270680 */
    tm: number;
    /** Unidades con cambios desde la última consulta */
    units: UnitUpdate[];
}

/** Estado de conexión de la unidad. */
export enum UnitStatus {
    Online = "online",
    Offline = "offline",
    Idle = "idle",
}

/** Mensaje crudo enviado por el dispositivo. */
export interface UnitMessage {
    /** Timestamp del mensaje */
    t: number;
    /** Tipo de mensaje: `ud` datos, `us` SMS, `ucr` comando */
    tp: "ud" | "us" | "ucr";
    /** Parámetros del sensor */
    p: Record<string, number | string>;
}

/** Unidad (vehículo) registrada en Wialon. */
export interface Unit {
    /** ID único
     * @example 29068100 */
    id: number;
    /** Nombre visible
     * @example "Camión 042 — Ruta Norte" */
    nm: string;
    /** Estado actual */
    status: UnitStatus;
    /** Fecha de alta */
    createdAt: Date;
    /** Última posición */
    pos?: Position;
}

/** Petición para registrar unidades en el listener. */
export interface UpdateUnitsRequest {
    /** `add` agrega, `remove` quita, `set` reemplaza la lista
     * @example "add" */
    mode: "add" | "remove" | "set";
    /** Unidades a registrar */
    units: {
        /** ID de la unidad
         * @example 29068100 */
        id: number;
        /** Bitmask de detalle (1, 2, 4 o 7)
         * @example 7 */
        detect: number;
    }[];
}

/** Error estándar de Wialon. */
export interface WialonError {
    /** Código de error
     * @example 1 */
    error: number;
    /** Motivo legible
     * @example "Invalid session" */
    reason?: string;
}

/** Geocerca circular o poligonal. */
export interface Geofence {
    /** @example 12 */
    id: number;
    /** @example "Almacén central" */
    n: string;
    /** Tipo: 1 línea, 2 polígono, 3 círculo */
    t: 1 | 2 | 3;
    /** Radio en metros (solo círculos)
     * @example 250 */
    r?: number;
    /** Puntos de la geocerca */
    p: { x: number; y: number; r?: number }[];
}
