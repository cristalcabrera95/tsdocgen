## Autenticación

Todas las peticiones requieren un **Session ID** (`sid`) obtenido con `token/login`:

```bash
curl 'https://hst-api.wialon.com/wialon/ajax.html?svc=token/login&params={"token":"<TOKEN>"}'
```

> El `sid` expira tras 5 minutos de inactividad.

## Flujo recomendado

1. Inicia sesión y guarda el `sid`.
2. Registra las unidades con `events/update_units`.
3. Consulta cambios periódicamente con `events/check_updates`.
