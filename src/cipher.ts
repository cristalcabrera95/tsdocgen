import crypto from "node:crypto";
import { promisify } from "node:util";
import type { DocsCredentials } from "./env.js";

const pbkdf2 = promisify(crypto.pbkdf2);

/** Recomendación de OWASP para PBKDF2-HMAC-SHA256. */
const ITERATIONS = 600_000;

/** Lo que el navegador necesita para derivar la clave y descifrar (`window.__TSDOCGEN_ENC__`). */
export interface EncryptedPayload {
    v: 1;
    kdf: "PBKDF2-SHA256";
    iter: number;
    salt: string;
    iv: string;
    /** Texto cifrado + etiqueta GCM (formato que espera WebCrypto), en base64. */
    ct: string;
}

export interface DocsCipher {
    /** Clave AES derivada, en base64. El servidor de `serve` se la entrega solo a sesiones autenticadas. */
    keyBase64: string;
    encrypt(plaintext: string): EncryptedPayload;
}

/**
 * Material de la clave: usuario y contraseña juntos y sin ambigüedad.
 * Debe coincidir con `theme/gate.js`.
 */
function keyMaterial({ user, password }: DocsCredentials): string {
    return JSON.stringify([user, password]);
}

/**
 * Deriva una clave AES-256-GCM a partir de DOCS_USER/DOCS_PASSWORD con una sal aleatoria.
 * Se crea una vez por ejecución: en `serve`, las regeneraciones reutilizan la misma sal y la misma clave.
 */
export async function createDocsCipher(credentials: DocsCredentials): Promise<DocsCipher> {
    const salt = crypto.randomBytes(16);
    const key = await pbkdf2(keyMaterial(credentials), salt, ITERATIONS, 32, "sha256");

    return {
        keyBase64: key.toString("base64"),
        encrypt(plaintext) {
            const iv = crypto.randomBytes(12);
            const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
            const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final(), cipher.getAuthTag()]);
            return {
                v: 1,
                kdf: "PBKDF2-SHA256",
                iter: ITERATIONS,
                salt: salt.toString("base64"),
                iv: iv.toString("base64"),
                ct: ct.toString("base64"),
            };
        },
    };
}
