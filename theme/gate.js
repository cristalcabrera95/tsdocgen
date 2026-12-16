/* ==========================================================================
   tsdocgen — inicio de sesión de la documentación protegida (DOCS_USER / DOCS_PASSWORD)
   Los datos (assets/docs-data.js) están cifrados con AES-256-GCM. La clave se deriva de
   usuario + contraseña con PBKDF2, así que sin credenciales correctas no hay nada que leer.
   ========================================================================== */
(function () {
    "use strict";

    const ENC = window.__TSDOCGEN_ENC__;
    const APP_SRC = document.currentScript.getAttribute("data-app");
    const root = document.getElementById("app");
    const T = document.documentElement.lang === "es"
        ? { heading: "Iniciar sesión", user: "Usuario", password: "Contraseña", submit: "Entrar", checking: "Verificando…", invalid: "Usuario o contraseña incorrectos.", logout: "Cerrar sesión", noCrypto: "Tu navegador no permite descifrar la documentación en esta página. Ábrela por HTTPS, desde localhost o como archivo local.", noData: "Faltan los datos de la documentación (assets/docs-data.js)." }
        : { heading: "Sign in", user: "Username", password: "Password", submit: "Sign in", checking: "Checking…", invalid: "Invalid username or password.", logout: "Sign out", noCrypto: "Your browser can't decrypt the documentation on this page. Open it over HTTPS, from localhost or as a local file.", noData: "Documentation data is missing (assets/docs-data.js)." };

    const message = (text) => {
        root.innerHTML = '<div class="empty-state"><p></p></div>';
        root.querySelector("p").textContent = text;
    };

    if (!ENC) return message(T.noData);
    if (!window.crypto || !crypto.subtle) return message(T.noCrypto);

    // La clave se guarda por sesión de pestaña y ligada a la sal: una nueva generación la invalida.
    const STORE_KEY = "tsdocgen:key:" + ENC.salt;
    const storage = {
        get: () => { try { return sessionStorage.getItem(STORE_KEY); } catch (e) { return null; } },
        set: (v) => { try { sessionStorage.setItem(STORE_KEY, v); } catch (e) { /* sin almacenamiento: se pedirá de nuevo */ } },
        clear: () => { try { sessionStorage.removeItem(STORE_KEY); } catch (e) { /* nada que borrar */ } },
    };

    const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const toB64 = (buf) => {
        let s = "";
        new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
        return btoa(s);
    };

    const importRaw = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["decrypt"]);

    async function deriveKey(user, password) {
        // Debe coincidir con keyMaterial() de src/cipher.ts.
        const material = new TextEncoder().encode(JSON.stringify([user, password]));
        const base = await crypto.subtle.importKey("raw", material, "PBKDF2", false, ["deriveKey"]);
        return crypto.subtle.deriveKey(
            { name: "PBKDF2", hash: "SHA-256", salt: fromB64(ENC.salt), iterations: ENC.iter },
            base,
            { name: "AES-GCM", length: 256 },
            true,
            ["decrypt"],
        );
    }

    async function decrypt(key) {
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ENC.iv) }, key, fromB64(ENC.ct));
        return JSON.parse(new TextDecoder().decode(plain));
    }

    function start(payload, withLogout) {
        window.__TSDOCGEN__ = payload.data;
        if (payload.openapi) {
            const blob = new Blob([JSON.stringify(payload.openapi, null, 2)], { type: "application/json" });
            window.__TSDOCGEN_OPENAPI_URL__ = URL.createObjectURL(blob);
        }
        root.innerHTML = '<div class="boot"><div class="boot-spinner"></div></div>';
        const s = document.createElement("script");
        s.src = APP_SRC;
        document.body.appendChild(s);

        if (withLogout) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn gate-logout";
            btn.textContent = T.logout;
            btn.addEventListener("click", () => {
                storage.clear();
                location.reload();
            });
            document.body.appendChild(btn);
        }
    }

    function showForm() {
        root.innerHTML =
            '<div class="gate"><form class="gate-card" autocomplete="on">' +
            '<h1 class="gate-title"></h1><p class="gate-sub"></p>' +
            '<div class="gate-error" role="alert" hidden></div>' +
            '<label for="gate-user"></label><input id="gate-user" name="username" autocomplete="username" required>' +
            '<label for="gate-pass"></label><input id="gate-pass" name="password" type="password" autocomplete="current-password" required>' +
            '<button class="btn accent" type="submit"></button>' +
            "</form></div>";
        const form = root.querySelector("form");
        const error = form.querySelector(".gate-error");
        const button = form.querySelector("button");
        form.querySelector(".gate-title").textContent = T.heading;
        form.querySelector(".gate-sub").textContent = document.title;
        form.querySelector('label[for="gate-user"]').textContent = T.user;
        form.querySelector('label[for="gate-pass"]').textContent = T.password;
        button.textContent = T.submit;
        form.querySelector("#gate-user").focus();

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            error.hidden = true;
            button.disabled = true;
            button.textContent = T.checking;
            try {
                const key = await deriveKey(form.username.value, form.password.value);
                const payload = await decrypt(key);
                storage.set(toB64(await crypto.subtle.exportKey("raw", key)));
                start(payload, true);
            } catch (err) {
                error.textContent = T.invalid;
                error.hidden = false;
                button.disabled = false;
                button.textContent = T.submit;
                form.password.value = "";
                form.password.focus();
            }
        });
    }

    (async () => {
        // `tsdocgen serve` entrega la clave solo a sesiones ya autenticadas en el servidor.
        if (window.__TSDOCGEN_KEY__) {
            try {
                return start(await decrypt(await importRaw(fromB64(window.__TSDOCGEN_KEY__))), false);
            } catch (e) { /* clave de otra generación: se pide login */ }
        }
        const stored = storage.get();
        if (stored) {
            try {
                return start(await decrypt(await importRaw(fromB64(stored))), true);
            } catch (e) {
                storage.clear();
            }
        }
        showForm();
    })();
})();
