# Límites de envío · IP confiable, contador atómico y fallos

Tarjeta: `H8Xkh92E`. Este archivo no despliega nada.

## Diseño

Los envíos públicos (`/api/contact`, `/api/leads`, `/api/booking`, `/api/diagnostico`) y el arranque admin cuentan en un Durable Object SQLite (`RateLimitCounter`, binding `RATE_LIMIT_DO`). El plan gratuito admite Durable Objects SQLite. No hace falta contratar un servicio nuevo ni crear el namespace a mano: el primer deploy con la migración lo provisiona.

Una sola instancia (`vn-rate-limit-v1`) serializa los incrementos. Así el cupo es el mismo entre aislados del worker y una ráfaga concurrente no abre huecos de lectura-luego-escritura.

La IP de esos límites sale solo de `CF-Connecting-IP`. `X-Forwarded-For` no elige cupo. Si falta la cabecera confiable, o el valor no es IPv4/IPv6, todas esas peticiones comparten el cubo `missing`. IPv6 se agrupa por prefijo `/64`. En el objeto solo entra un hash; no se guarda la IP en claro.

`/api/demo/heat` mantiene el cupo por IP en memoria de cada instancia, con tamaño acotado, sin escribir KV. Los datos de calor sí van a `ADMIN_KV`, pero el mismo Durable Object:

- agrupa eventos (por defecto 16 eventos o 30 s) para no escribir en cada POST;
- reserva cada escritura del presupuesto diario **antes** de esperar a KV, y solo entonces persiste; si KV falla, libera la reserva y reencola los eventos;
- aplica un presupuesto diario global de **100 escrituras** (KV gratuito: 1000 escrituras/día; quedan ~900 para leads y login);
- si el objeto falta o falla, la demo responde igual y **no** escribe KV.

Si falta o falla el almacenamiento del límite, contacto, leads, booking y diagnóstico usan un respaldo en memoria por instancia: el primer envío legítimo pasa y, al superar el mismo umbral, responden `429`. El aviso de log es `{ scope, reason }` (`missing` o `error`), sin IP, nombre, correo, teléfono ni cuerpo.

El arranque admin usa el mismo contador (8 intentos / 15 min). Si el Durable Object falta, falla o vence (~2 s), cuenta en `ADMIN_KV` con el mecanismo anterior (clave hasheada, sin IP en claro). Responde `503` y no crea sesión solo si ese segundo almacenamiento también falta o falla. Así una inundación de rutas públicas no deja sin acceso al único login.

Las llamadas al objeto tienen timeout de 2 s (`RATE_LIMIT_DO_TIMEOUT_MS`). Un vencimiento sigue el mismo camino que un error: respaldo en memoria en formularios, KV en el arranque, y descarte sin persistir en la demo.

Para cuidar la cuota del plan gratuito, `increment()` no recorre la tabla en cada petición: limpia y recorta filas como máximo cada 5 min, con tope de 4096 filas. No hay índice en `expires_at` porque el prune es espaciado y el índice encarecería cada escritura. El aislado recuerda, con tamaño acotado, las IP ya bloqueadas para no volver a llamar al objeto. La demo agrupa eventos en memoria del aislado antes de llamar al objeto y, si el presupuesto diario se agota, deja de llamarlo el resto de ese día UTC. Si el lote no llega al umbral, un único `waitUntil` por ruta envía lo acumulado a los ~10 s, para no perder sesiones cortas ni el final de cada sesión.

Si un volcado de la demo encuentra otro volcado en curso de la misma ruta, deja los eventos en cola y programa el envío. Si KV falla, reencola y reintenta como máximo 3 veces, respetando el presupuesto diario; al agotar los reintentos espera tráfico nuevo.

`GET /api/pay/status` sigue con su KV `RATE_LIMIT_KV`. Esta tarjeta no cambia pagos, Fintoc, `CONTACT_INBOX` ni Turnstile. El puente autenticado de Calendar en booking sigue exento del cupo público.

## Variables

| Variable | Default | Uso |
|----------|---------|-----|
| `CONTACT_RATE_LIMIT` / `CONTACT_RATE_WINDOW_SEC` | 5 / 600 s | contacto |
| `LEADS_RATE_LIMIT` / `LEADS_RATE_WINDOW_SEC` | 5 / 600 s | leads |
| `BOOKING_RATE_LIMIT` / `BOOKING_RATE_WINDOW_SEC` | 5 / 600 s | booking público |
| `DIAGNOSTICO_RATE_LIMIT` / `DIAGNOSTICO_RATE_WINDOW_SEC` | 5 / 600 s | diagnóstico |
| `DEMO_HEAT_RATE_LIMIT` / `DEMO_HEAT_RATE_WINDOW_SEC` | 400 / 600 s | cupo demo en memoria |
| `DEMO_HEAT_KV_WRITE_BUDGET` | 100 | escrituras KV de la demo por día UTC |
| `DEMO_HEAT_FLUSH_EVENTS` | 16 | eventos agrupados antes de persistir |
| `DEMO_HEAT_FLUSH_MS` | 30000 | espera máxima antes de persistir |

El panel admin lee el calor desde KV: puede ir unos segundos atrasado hasta el siguiente lote.

## Despliegue

Comando canónico (sin cambiar):

```sh
cd worker && npm ci && npx --no-install wrangler deploy --keep-vars
```

`--keep-vars` conserva vars y secrets del dashboard. La migración `v1-rate-limit-sqlite` (`new_sqlite_classes = ["RateLimitCounter"]`) va en el toml de producción y repetida en `[env.qa]`. Wrangler no hereda `durable_objects` en el entorno qa; `migrations` sí puede heredarse, y repetirla en qa es válido. El worker de qa es otro script: su SQLite no comparte cupos ni presupuesto con producción.

No crear namespaces ni buckets en Cloudflare desde este cambio. No cambiar de plan.

Implicancias:

- El primer deploy aplica la migración y crea el namespace SQLite. Las migraciones de Durable Objects no se despliegan de forma gradual.
- Tras esa migración, deploys posteriores deben seguir declarando el tag `v1-rate-limit-sqlite`.
- Las claves KV viejas `rl:*` de formularios dejan de escribirse en el camino principal; las que queden caducan solas.
- Las claves `bootstrap:rate:*` siguen usándose como respaldo del login con código de arranque cuando el Durable Object falta, falla o vence. Solo si también falla `ADMIN_KV` se responde 503 y no se crea sesión.
- `RATE_LIMIT_KV` de pagos no se toca.

## Rollback

Cloudflare documenta que, una vez aplicado un tag de migración, **todos los deploys posteriores deben seguir incluyendo un tag de migración**. Volver a desplegar un commit anterior cuyo `wrangler.toml` no declara `[[migrations]]` puede fallar. `wrangler rollback` a una versión previa a la migración tampoco es el procedimiento de este worker: el script viejo no declara el tag ya aplicado.

Procedimiento válido (sin borrar el namespace SQLite):

1. Partir del código al que se quiere volver (conteo KV anterior), **sin** quitar del toml:
   - `[[migrations]] tag = "v1-rate-limit-sqlite"` / `new_sqlite_classes = ["RateLimitCounter"]` (prod y `[env.qa]`);
   - el binding `RATE_LIMIT_DO`;
   - el export de la clase `RateLimitCounter` (puede quedar sin uso).
2. Desplegar ese commit con el comando canónico `--keep-vars`. El tag ya aplicado no se reaplica; el runtime solo exige que el toml lo siga declarando.
3. El código restaurado vuelve a contar envíos en KV. El SQLite puede quedar provisionado e inactivo.
4. Borrar la clase (`deleted_classes` con un tag nuevo) elimina el SQLite y **no** forma parte de un rollback rutinario.
5. Un rollback no recrea cupos: las ventanas en KV empiezan de cero o retoman claves `rl:*` que aún no hayan expirado.

No omitir el tag para “deshacer” la migración. Eso no es un rollback válido.

QA: [`QA-E2E.md`](QA-E2E.md). Deploy: [`DEPLOY.md`](DEPLOY.md).
