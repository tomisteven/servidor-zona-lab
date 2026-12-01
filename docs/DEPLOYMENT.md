# Despliegue del backend

## Requisitos

- Node.js 24.
- npm 10 o superior.
- MongoDB local o MongoDB Atlas.
- HTTPS en producción.
- Volumen persistente para `storage/`.

## Plataformas compatibles

Este backend puede correr como proceso Express de larga duración o como función serverless en Vercel.

- **Recomendado para producción con archivos privados:** Railway, Render, Fly.io o VPS.
- **Compatible con Vercel:** usando Cloudinary para imágenes y un Vercel Blob store privado para los adjuntos de pedidos. Tiene límites de payload y filesystem efímero.
- **No compatible sin adaptación:** Netlify Functions u otra plataforma serverless sin almacenamiento externo.

### Railway

1. Crear un proyecto desde el repositorio `servidor-zona-lab`.
2. Build: `npm ci`.
3. Start: `npm start`.
4. Node 24 (`.nvmrc`).
5. Configurar todas las variables de entorno en el panel.
6. Montar un volumen persistente en `/data` y definir `STORAGE_ROOT=/data`.
7. Health check: `/api/health/ready`.
8. En MongoDB Atlas, habilitar la IP de salida del servicio.

### Render / Fly.io

Misma configuración: build `npm ci`, start `npm start`, Node 24, variables de entorno, disco persistente en `storage/` y health check `/api/health/ready`.

## Render Free

Render permite un web service gratis con 512 MB de RAM. Es la alternativa más rápida a Railway, con estas limitaciones:

- Se suspende después de 15 minutos sin tráfico y tarda ~1 minuto en despertar.
- No admite disco persistente en el plan free: el filesystem es efímero.
- No usar como producción definitiva si se necesitan archivos privados de pedidos.

El repositorio incluye `render.yaml`, así que se puede crear el servicio como Blueprint desde Render y completar las variables solicitadas.

Pasos:

1. Render → **New → Blueprint** → conectar el repo `servidor-zona-lab`.
2. Completar las variables de entorno del blueprint.
3. Deploy.
4. En MongoDB Atlas, permitir la IP de salida de Render (o `0.0.0.0/0` temporalmente).
5. Verificar `https://<servicio>.onrender.com/api/health/ready`.

Con Cloudinary, las imágenes de producto siguen funcionando. `storage/logos` es efímero en Render Free: los adjuntos de pedidos se pierden al reiniciar. Para conservarlos hace falta un disco persistente (plan pago) o Fly.io/Oracle con volumen.

En un plan pago de Render, montar un disco en `/var/data` y definir `STORAGE_ROOT=/var/data`.

## Fly.io (efectivamente gratis con tarjeta)

Fly.io ya no tiene free tier formal, pero **las facturas menores a USD 5 se condonan** si hay una tarjeta registrada. Una máquina `shared-cpu-1x` de 256 MB (~USD 2,19/mes) más un volumen de 1 GB (~USD 0,15/mes) queda por debajo del umbral.

Ventaja frente a Render Free: volumen persistente y sin suspensión por inactividad.

Pasos generales:

```bash
fly launch --no-deploy
fly volumes create zona_lab_data --size 1
fly deploy
```

- Montar el volumen en `/data` y definir `STORAGE_ROOT=/data`.
- Configurar `PORT=8080` y `internal_port = 8080` en `fly.toml`.
- Cargar los secretos con `fly secrets set`.

## Oracle Cloud Always Free

Instancia Ampere A1 con 2 OCPU, 12 GB de RAM y 200 GB de almacenamiento, sin costo. Es la opción gratuita con disco persistente, pero requiere administrar el servidor:

1. Crear una VM Ubuntu 24.04 (Ampere A1).
2. Abrir puertos 80 y 443 en la red y en `ufw`.
3. Instalar Node.js 24, Nginx, Git y Certbot.
4. Clonar el repo, configurar `.env` y ejecutar `npm ci --omit=dev`.
5. Mantener el proceso con systemd o PM2.
6. Configurar `STORAGE_ROOT=/opt/zona-lab/storage`.
7. Publicar con Nginx + HTTPS de Let's Encrypt.
8. Permitir la IP pública de la VM en MongoDB Atlas y Redis Cloud.

Oracle puede reclamar instancias Always Free con uso muy bajo durante 7 días; para un sitio con poco tráfico conviene monitorearlo.

## Vercel

El repositorio incluye `vercel.json` y un `server.js` en la raíz que exporta la app Express. Vercel la detecta como backend Express y la ejecuta como función Node 24.

### Requisitos

1. Crear un **Blob store privado** en Vercel y conectarlo al proyecto.
   - Vercel inyecta `BLOB_STORE_ID`, `VERCEL_OIDC_TOKEN` o `BLOB_READ_WRITE_TOKEN`.
   - Sin Blob store, los pedidos con archivos fallan con `QUOTE_STORAGE_NOT_CONFIGURED`.
2. Configurar Cloudinary para las imágenes de productos.
3. Configurar MongoDB Atlas y permitir la IP de Vercel (o `0.0.0.0/0` temporalmente).
4. Node 24 configurado en Vercel (Settings → General).

### Variables de entorno en Vercel

Obligatorias:

```dotenv
NODE_ENV=production
MONGODB_URI=...
ADMIN_EMAIL=...
ADMIN_PASSWORD_HASH=...
SESSION_SECRET=...
WHATSAPP_NUMBER=...
CORS_ORIGINS=https://TU-FRONTEND.vercel.app
COOKIE_SAME_SITE=none
TRUST_PROXY=true
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CLOUDINARY_FOLDER=zona-lab/media
STORAGE_ROOT=/tmp/zona-lab
```

Opcional:

```dotenv
LOG_LEVEL=info
```

Redis no se usa en Vercel: el rate limit queda en memoria por instancia. No configures `PORT`.

### Límites en Vercel

- Payload máximo de la función: ~4,5 MB.
- Archivos de diseño de pedidos: máximo **2 MB por archivo**.
- Imágenes de productos desde el panel: máximo **4 MB**.
- El frontend debe construirse con `VITE_MAX_DESIGN_MB=2` y `VITE_MAX_MEDIA_MB=4`.
- Las imágenes de producto se sirven desde Cloudinary.
- Los adjuntos privados de pedidos se guardan en Vercel Blob y se descargan por una ruta autenticada.
- La biblioteca de medios del panel lee las imágenes desde la API de Cloudinary.
- Redis no se usa en Vercel; sin Redis, el rate limit es por instancia.

### Despliegue

1. Importar `servidor-zona-lab` en Vercel.
2. Framework Preset: **Express**. Root: raíz del repo. Build Command: vacío.
3. Install Command: `npm ci --omit=dev`.
4. Cargar las variables de entorno.
5. Deploy.
6. Verificar `https://TU-APP.vercel.app/api/health/ready`.
7. En el frontend, apuntar `VITE_API_BASE_URL` a `https://TU-APP.vercel.app/api`.

### Limitaciones

- Cold starts.
- No hay filesystem persistente; todo archivo privado va a Vercel Blob.
- Las subidas grandes deben respetar los límites de Vercel.
- El manifiesto de Cloudinary se reconstruye al arrancar en `/tmp`.

## Instalación

```bash
npm ci --omit=dev
```

Para desarrollo o pruebas:

```bash
npm ci
```

## Arranque

```bash
npm start
```

No hay build. Node ejecuta los módulos ES directamente.

## Variables mínimas de producción

```dotenv
NODE_ENV=production
PORT=5050
MONGODB_URI=mongodb+srv://...
REDIS_URL=rediss://default:password@host:6379
CORS_ORIGINS=https://www.example.com
LOG_LEVEL=info
WHATSAPP_NUMBER=5491112345678
COOKIE_SAME_SITE=none
TRUST_PROXY=true
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD_HASH=scrypt$...
SESSION_SECRET=<secreto-de-32-o-más-caracteres>

CLOUDINARY_CLOUD_NAME=<cloud>
CLOUDINARY_API_KEY=<api-key>
CLOUDINARY_API_SECRET=<api-secret>
CLOUDINARY_FOLDER=zona-lab/media
```

## Frontend separado

- `CORS_ORIGINS` debe incluir el origen exacto del frontend.
- Si frontend y backend están en sitios distintos, usar `COOKIE_SAME_SITE=none`.
- `none` requiere HTTPS.
- Si la plataforma termina HTTPS, usar `TRUST_PROXY=true`.
- El frontend envía cookies con `credentials: 'include'`.
- Las imágenes públicas se sirven desde `/uploads/media`.
- Si Cloudinary está configurado, esa ruta redirige a `res.cloudinary.com`; el frontend no cambia.

## MongoDB

- Usar una base dedicada.
- Restringir acceso por red y credenciales.
- Verificar índices y backups.
- No ejecutar operaciones destructivas sin autorización.
- `/api/health/ready` debe responder `200`.

## Redis

- `REDIS_URL` es opcional; usalo si habrá más de una instancia del backend.
- Acepta `redis://` o `rediss://` (TLS).
- Si Redis cae, el backend sigue funcionando con rate limit en memoria.

## Archivos

- Montar volumen persistente en `storage/`.
- No usar filesystem efímero.
- Definir `STORAGE_ROOT` con la ruta absoluta del volumen (ej.: `/data`).
- Respaldar `storage/media` y `storage/logos`.
- Coordinar backups con MongoDB.
- Con Cloudinary, `storage/media` sigue siendo respaldo local; migrar con `npm run media:migrate-cloudinary -- --apply`.
- En un servidor nuevo sin `storage/`, el manifiesto se reconstruye al arrancar; también se puede forzar con `npm run cloudinary:sync`.
- Si el volumen crece, evaluar object storage y CDN.

## Proxy y HTTPS

- Terminar TLS en la plataforma o proxy.
- Preservar `Origin`, `Set-Cookie` y `x-csrf-token`.
- Configurar `TRUST_PROXY=true` si corresponde.
- Verificar que las cookies salgan con `Secure` y `SameSite=None` cuando sea necesario.

## Rate limiting

- Revisar límites si hay múltiples instancias.
- Sin almacenamiento compartido, cada instancia mantiene su propio contador.
- Ajustar según tráfico real.

## Logs

- Usar logs JSON de Pino.
- Centralizar logs en la plataforma.
- No registrar secretos ni datos personales innecesarios.
- Configurar alertas para errores 5xx y caída de MongoDB.

## Checklist

- [ ] `npm ci --omit=dev` funciona.
- [ ] Variables de producción definidas.
- [ ] `NODE_ENV=production`.
- [ ] CORS correcto.
- [ ] Cookies correctas para la topología.
- [ ] `TRUST_PROXY` correcto.
- [ ] HTTPS activo.
- [ ] MongoDB accesible y respaldado.
- [ ] Volumen persistente montado.
- [ ] `/api/health` y `/api/health/ready` responden.
- [ ] Login admin funciona.
- [ ] Notificaciones SMTP configuradas y correo de prueba recibido.
- [ ] Uploads y descargas privadas funcionan.
- [ ] Logs sin secretos.
- [ ] Backups verificados.

## Rollback

Mantener la versión anterior desplegada. Si falla un cambio, restaurar el artefacto previo y verificar salud, login, catálogo y pedidos.
