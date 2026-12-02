# Contratos de API

> Este documento es la fuente de verdad del contrato. El repositorio frontend mantiene una copia sincronizada; cualquier cambio debe aplicarse en ambos.

Base URL local: `http://localhost:5050/api`

Todas las respuestas incluyen `x-request-id`. Las rutas administrativas requieren sesión y, en mutaciones, CSRF.

## Salud

### GET /api/health

Verifica que el proceso HTTP está activo. No requiere autenticación.

```json
{
  "status": "ok",
  "service": "zona-lab-api",
  "uptimeSeconds": 42
}
```

### GET /api/health/ready

Incluye el estado de MongoDB. Responde `200` si está listo y `503` si no.

```json
{
  "status": "ready",
  "checks": {
    "database": "connected"
  }
}
```

Valores de `database`: `connected`, `connecting`, `disconnected`, `disconnecting`, `unknown`.

## Catálogo público

### GET /api/catalog/categories

Devuelve las categorías disponibles.

```json
{
  "items": [{ "value": "mochilas", "label": "Mochilas" }]
}
```

### GET /api/catalog/products

Lista productos activos y no eliminados.

Query params:

| Parámetro  | Tipo   | Default  | Límites                    |
| ---------- | ------ | -------- | -------------------------- |
| `page`     | entero | `1`      | `1..100000`                |
| `limit`    | entero | `12`     | `1..24`                    |
| `category` | enum   | —        | Categoría válida           |
| `search`   | string | —        | Hasta 80 caracteres        |
| `sort`     | enum   | `newest` | `newest`, `oldest`, `name` |

Respuesta:

```json
{
  "items": [
    {
      "id": "665f...",
      "name": "Bolso urbano",
      "slug": "bolso-urbano",
      "category": "bolsos",
      "categoryLabel": "Bolsos",
      "shortDescription": "Bolso personalizado",
      "imageUrl": "/uploads/media/archivo.webp",
      "imageAlt": "Bolso personalizado con logo",
      "minimumQuantity": 10,
      "startingUnitPrice": 12500
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "totalPages": 1
  }
}
```

### GET /api/catalog/products/:slug

Devuelve el detalle público de un producto activo.

```json
{
  "product": {
    "id": "665f...",
    "name": "Bolso urbano",
    "slug": "bolso-urbano",
    "category": "bolsos",
    "categoryLabel": "Bolsos",
    "shortDescription": "Bolso personalizado",
    "seoTitle": "Bolso urbano personalizado",
    "seoDescription": "Bolso urbano personalizado con logo y producción por cantidad.",
    "imageUrl": "",
    "images": ["/uploads/media/archivo.webp", "/uploads/media/archivo-2.webp"],
    "minimumQuantity": 10,
    "startingUnitPrice": 12500,
    "description": "Descripción completa",
    "features": ["Material resistente"],
    "personalizationFee": 5000,
    "priceTiers": [{ "minQuantity": 10, "maxQuantity": 49, "unitPrice": 12500 }],
    "optionGroups": [
      {
        "id": "665f...",
        "name": "Color",
        "required": true,
        "choices": [{ "id": "665f...", "label": "Negro", "additionalUnitPrice": 0 }]
      }
    ]
  }
}
```

Códigos de error: `404 PRODUCT_NOT_FOUND`.

## Configuración pública

### GET /api/settings/public

Devuelve la configuración editable del sitio, usando los valores por defecto cuando todavía no se guardó nada.

```json
{
  "settings": {
    "whatsappNumber": "5491112345678",
    "heroTitle": "CREÁ TU PROPIA LÍNEA DE BOLSOS.",
    "heroSubtitle": "Personalizá bolsos, mochilas y accesorios...",
    "heroImageUrl": "",
    "heroVideoDesktopUrl": "",
    "heroVideoMobileUrl": "",
    "logoUrl": "",
    "updatedAt": null
  }
}
```

## Cotizador público

### POST /api/quotes/estimate

Calcula el precio en el servidor. Límite: 120 solicitudes cada 15 minutos por IP.

Request:

```json
{
  "productId": "665f...",
  "quantity": 20,
  "selections": [{ "groupId": "665f...", "choiceId": "665f..." }]
}
```

Respuesta:

```json
{
  "estimate": {
    "product": {
      "id": "665f...",
      "name": "Bolso urbano",
      "slug": "bolso-urbano",
      "minimumQuantity": 10
    },
    "quantity": 20,
    "selections": [
      {
        "groupId": "665f...",
        "groupName": "Color",
        "choiceId": "665f...",
        "choiceLabel": "Negro",
        "additionalUnitPrice": 0
      }
    ],
    "pricing": {
      "status": "estimated",
      "tier": { "minQuantity": 10, "maxQuantity": 49 },
      "unitBasePrice": 12500,
      "optionsUnitTotal": 0,
      "unitPrice": 12500,
      "personalizationFee": 5000,
      "estimatedTotal": 255000,
      "currency": "ARS",
      "computedAt": "2026-10-22T12:00:00.000Z"
    }
  }
}
```

Si la cantidad no tiene tramo publicado, `pricing.status` es `custom`, los importes son `null` y `customReason` explica el motivo.

Fórmula: `unitPrice * quantity + personalizationFee`, donde `unitPrice = unitBasePrice + optionsUnitTotal`.

Códigos de error frecuentes: `MINIMUM_QUANTITY`, `INVALID_SELECTION`, `REQUIRED_OPTION_MISSING`, `PRODUCT_NOT_FOUND`, `RATE_LIMITED`.

### POST /api/quotes

Registra un pedido. Límite: 20 solicitudes por hora por IP. Formato `multipart/form-data`.

Campos:

| Campo       | Tipo | Obligatorio | Límite                                             |
| ----------- | ---- | ----------- | -------------------------------------------------- |
| `payload`   | JSON | Sí          | Mismo contrato del estimate + cliente; 20 KB       |
| `logo`      | file | No          | PNG/JPG/WEBP/SVG/PDF, hasta 10 MB (2 MB en Vercel) |
| `reference` | file | No          | PNG/JPG/WEBP/SVG/PDF, hasta 10 MB (2 MB en Vercel) |

El JSON de `payload` agrega:

```json
{
  "designNotes": "Logo centrado",
  "customer": {
    "name": "Ana Pérez",
    "brandName": "Marca Demo",
    "phone": "+54 9 11 1234 5678",
    "email": "ana@example.com",
    "observations": "Entregar en octubre"
  },
  "marketing": {
    "source": "google",
    "medium": "cpc",
    "campaign": "padel-bolsos",
    "term": "",
    "content": "",
    "landingPage": "/catalogo/bolsos?utm_source=google",
    "referrer": ""
  }
}
```

`designNotes` admite hasta 2000 caracteres; `observations`, hasta 1000. El teléfono debe tener entre 6 y 15 dígitos. `marketing` es opcional y guarda la atribución de campaña.

Respuesta `201`:

```json
{
  "quote": {
    "id": "665f...",
    "code": "ZL-20261022-ABCDEF1234",
    "createdAt": "2026-10-22T12:00:00.000Z",
    "product": { "id": "665f...", "name": "Bolso urbano", "slug": "bolso-urbano" },
    "quantity": 20,
    "pricing": { "status": "estimated", "estimatedTotal": 255000, "currency": "ARS" },
    "files": { "logo": true, "reference": false }
  },
  "whatsappUrl": "https://wa.me/5491112345678?text=..."
}
```

Los archivos privados no se adjuntan automáticamente: el mensaje de WhatsApp indica que deben enviarse manualmente.

Códigos de error frecuentes: `VALIDATION_ERROR`, `FILE_REQUIRED`, `UNSUPPORTED_FILE_TYPE`, `UNSAFE_FILE`, `FILE_TOO_LARGE`, `FIELD_TOO_LARGE`, `RATE_LIMITED`, `WHATSAPP_NOT_CONFIGURED`.

## Contacto

### POST /api/contact

Formulario público de consultas. Límite: 10 solicitudes por hora por IP.

```json
{
  "name": "Ana Pérez",
  "email": "ana@example.com",
  "phone": "+54 9 11 1234 5678",
  "message": "Quiero cotizar 50 mochilas personalizadas."
}
```

Responde `201` con `{ "sent": true }`. Si SMTP no está configurado: `503 CONTACT_UNAVAILABLE`.

## Autenticación administrativa

### POST /api/admin/auth/login

Límite: 5 intentos cada 15 minutos por IP.

```json
{ "email": "admin@example.com", "password": "contraseña" }
```

Respuesta `200`:

```json
{
  "user": { "email": "admin@example.com" },
  "csrfToken": "token",
  "expiresAt": 1790000000000
}
```

Establece `zl_admin_session` (HttpOnly) y `zl_admin_csrf`. La sesión dura 8 horas. Si el panel está deshabilitado responde `503 ADMIN_NOT_CONFIGURED`; las credenciales inválidas responden `401 INVALID_CREDENTIALS`.

### GET /api/admin/auth/session

Requiere sesión. Devuelve usuario, CSRF y expiración. `401 AUTH_REQUIRED` si no hay sesión válida.

### POST /api/admin/auth/logout

Requiere sesión y header `x-csrf-token`. Responde `204` y limpia las cookies.

## Reseñas

## Galería

### GET /api/gallery

Devuelve las imágenes públicas subidas al sistema, ordenadas por fecha. Excluye el logo del sitio. Acepta `limit` (máximo 200, por defecto 120). Cada ítem incluye `id`, `url`, `alt`, `caption`, `width`, `height` y `createdAt`.

### GET /api/admin/gallery

Devuelve todas las imágenes de la galería, incluidas las ocultas, con `fileName`, `alt`, `caption`, `hidden` y `order`.

### PUT /api/admin/gallery

Guarda el orden, los textos y la visibilidad.

```json
{
  "items": [
    {
      "fileName": "seed-bolso-deportivo-club-01.jpg",
      "alt": "Bolso Deportivo Club personalizado",
      "caption": "Bolso para club de pádel",
      "hidden": false
    }
  ]
}
```

### GET /api/catalog/products/:id/reviews

Devuelve reseñas aprobadas y resumen (`count`, `average`).

### POST /api/catalog/products/:id/reviews

Crea una reseña pendiente de moderación. Límite: 10 por hora por IP.

```json
{
  "name": "Ana",
  "rating": 5,
  "comment": "Excelente calidad y atención."
}
```

### GET /api/admin/reviews?status=pending|approved|all

Lista reseñas para moderación.

### PATCH /api/admin/reviews/:id

```json
{ "approved": true }
```

### DELETE /api/admin/reviews/:id

Elimina una reseña. Responde `204`.

## Dashboard y auditoría

### GET /api/admin/dashboard

Devuelve métricas de productos, pedidos por estado, valor estimado, pedidos recientes y productos más pedidos.

### GET /api/admin/audit

Lista mutaciones administrativas con `page` y `limit` (máximo 100). Cada entrada incluye acción, método, ruta, usuario, estado HTTP, request id y fecha.

## Administración

Todas las rutas siguientes requieren `zl_admin_session`. Los métodos `POST`, `PUT`, `PATCH` y `DELETE` requieren además `x-csrf-token` con el valor de la cookie `zl_admin_csrf`. Las respuestas llevan `Cache-Control: no-store`.

## Productos

| Método   | Ruta                             | Descripción                                 |
| -------- | -------------------------------- | ------------------------------------------- |
| `GET`    | `/api/admin/products`            | Lista productos, incluidos inactivos.       |
| `POST`   | `/api/admin/products`            | Crea un producto.                           |
| `GET`    | `/api/admin/products/:id`        | Obtiene un producto.                        |
| `PUT`    | `/api/admin/products/:id`        | Reemplaza los datos editables del producto. |
| `PATCH`  | `/api/admin/products/:id/status` | Activa o desactiva: `{ "active": true }`.   |
| `DELETE` | `/api/admin/products/:id`        | Baja lógica: desactiva y marca `deletedAt`. |

`GET /api/admin/products` acepta `page`, `limit` (máximo 100), `category`, `search` y `sort` (`newest`, `oldest`, `name`).

`GET /api/admin/products/export` exporta el catálogo a CSV con los mismos filtros.

Payload de creación/edición:

```json
{
  "name": "Bolso urbano",
  "slug": "bolso-urbano",
  "category": "bolsos",
  "shortDescription": "Bolso personalizado",
  "seoTitle": "Bolso urbano personalizado",
  "seoDescription": "Bolso urbano personalizado con logo, producción por cantidad y cotización online.",
  "description": "Descripción completa",
  "features": ["Material resistente"],
  "imageUrl": "/uploads/media/archivo.webp",
  "imageAlt": "Bolso deportivo personalizado con logo bordado",
  "images": [
    "/uploads/media/archivo.webp",
    "/uploads/media/archivo-2.webp",
    "/uploads/media/archivo-3.webp"
  ],
  "active": true,
  "minimumQuantity": 10,
  "personalizationFee": 5000,
  "priceTiers": [{ "minQuantity": 10, "maxQuantity": 49, "unitPrice": 12500 }],
  "optionGroups": [
    {
      "name": "Color",
      "required": true,
      "choices": [{ "label": "Negro", "additionalUnitPrice": 0 }]
    }
  ]
}
```

Reglas: el slug es opcional al crear (se genera desde el nombre) y único; los tramos no pueden superponerse y solo el último puede quedar abierto; cada grupo necesita al menos una opción y los nombres/labels no se repiten dentro de su alcance. `imageUrl` es la portada y `images` la galería (máximo 10; si se omite, se usa `imageUrl`).

Códigos: `VALIDATION_ERROR`, `PRODUCT_NOT_FOUND`, `SLUG_TAKEN`.

## Pedidos

### GET /api/admin/quotes

Query params: `page` (default `1`), `limit` (default `20`, máximo `100`), `search` (código, cliente, teléfono o producto) y `status` (`new`, `contacted` o `closed`).

```json
{
  "items": [
    {
      "id": "665f...",
      "code": "ZL-20261022-ABCDEF1234",
      "status": "new",
      "adminNotes": "",
      "createdAt": "2026-10-22T12:00:00.000Z",
      "updatedAt": "2026-10-22T12:00:00.000Z",
      "product": {
        "id": "665f...",
        "name": "Bolso urbano",
        "slug": "bolso-urbano",
        "category": "bolsos"
      },
      "quantity": 20,
      "selections": [],
      "designNotes": "",
      "customer": {
        "name": "Ana",
        "brandName": "",
        "phone": "+54...",
        "email": "",
        "observations": ""
      },
      "marketing": {
        "source": "google",
        "medium": "cpc",
        "campaign": "padel-bolsos",
        "term": "",
        "content": "",
        "landingPage": "/catalogo/bolsos?utm_source=google",
        "referrer": ""
      },
      "pricing": {
        "status": "estimated",
        "tier": { "minQuantity": 10, "maxQuantity": 49 },
        "unitBasePrice": 12500,
        "optionsUnitTotal": 0,
        "unitPrice": 12500,
        "personalizationFee": 5000,
        "estimatedTotal": 255000,
        "currency": "ARS",
        "computedAt": "2026-10-22T12:00:00.000Z",
        "customReason": null
      },
      "files": {
        "logo": {
          "originalName": "logo.png",
          "mimeType": "image/png",
          "sizeBytes": 1024,
          "downloadUrl": "/api/admin/quotes/665f.../files/logo"
        },
        "reference": null
      },
      "whatsappUrl": "https://wa.me/..."
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

Si el pedido quedó como `custom`, `pricing.customReason` explica el motivo para el panel.

### PATCH /api/admin/quotes/:id

Actualiza el seguimiento interno. Requiere `x-csrf-token`.

```json
{
  "status": "contacted",
  "adminNotes": "Llamar mañana para confirmar el diseño."
}
```

`status` acepta `new`, `contacted` o `closed`; `adminNotes` admite hasta 2000 caracteres. Responde `200` con `{ "quote": { ... } }`. Códigos: `QUOTE_NOT_FOUND`, `VALIDATION_ERROR`.

Si `status` cambia y el pedido tiene `customer.email`, se envía un aviso al comprador con la configuración SMTP del sitio. Cambiar solo `adminNotes` no envía correo.

### GET /api/admin/quotes/export

Exporta pedidos a CSV con los filtros `search` y `status`.

### POST /api/admin/quotes/:id/anonymize

Elimina datos personales, notas y archivos del pedido, conservando métricas y pricing. Responde `200` con el pedido anonimizado.

### DELETE /api/admin/quotes/:id

Elimina definitivamente el pedido y sus archivos. Responde `204`.

### GET /api/admin/quotes/:id/files/:kind

Descarga un archivo privado. `kind` es `logo` o `reference`. Responde con `Content-Disposition: attachment` y `Cache-Control: private, no-store`. Con `?inline=1` sirve imágenes (PNG/JPG/WEBP/SVG) con `Content-Disposition: inline` para vistas previas autenticadas. En Vercel el archivo se transmite desde Vercel Blob privado; el contrato es el mismo. Códigos: `QUOTE_NOT_FOUND`, `FILE_NOT_FOUND`.

## Configuración

| Método | Ruta                             | Descripción                                              |
| ------ | -------------------------------- | -------------------------------------------------------- |
| `GET`  | `/api/admin/settings`            | Obtiene la configuración actual.                         |
| `PUT`  | `/api/admin/settings`            | Guarda portada, WhatsApp y notificaciones por email.     |
| `POST` | `/api/admin/settings/test-email` | Envía un correo de prueba con la configuración guardada. |

```json
{
  "whatsappNumber": "+54 9 11 1234 5678",
  "heroTitle": "Título",
  "heroSubtitle": "Subtítulo",
  "heroImageUrl": "/uploads/media/archivo.webp",
  "heroVideoDesktopUrl": "https://res.cloudinary.com/demo/video/upload/q_auto:best,f_mp4/zona-lab/media/hero-desktop.mp4",
  "heroVideoDesktopPublicId": "zona-lab/media/hero-desktop",
  "heroVideoMobileUrl": "https://res.cloudinary.com/demo/video/upload/q_auto:best,f_mp4/zona-lab/media/hero-mobile.mp4",
  "heroVideoMobilePublicId": "zona-lab/media/hero-mobile",
  "logoUrl": "/uploads/media/logo.webp",
  "emailNotificationsEnabled": true,
  "notificationEmail": "pedidos@example.com",
  "smtpHost": "smtp.gmail.com",
  "smtpPort": 587,
  "smtpSecure": false,
  "smtpUser": "cuenta@gmail.com",
  "smtpAppPassword": "contraseña-de-aplicación",
  "clearSmtpAppPassword": false
}
```

`GET` devuelve `hasSmtpAppPassword` y nunca la contraseña. La contraseña se cifra con `SESSION_SECRET`; si se rota el secreto, debe cargarse de nuevo desde el panel. `POST /test-email` responde `{ "sent": true }` o `EMAIL_NOT_CONFIGURED` (400) / `EMAIL_SEND_FAILED` (502).

La misma configuración SMTP se usa para avisar al administrador de pedidos nuevos y al comprador cuando cambia el estado del pedido.

## Uploads de media

### POST /api/admin/uploads/media

`multipart/form-data` con campo `file`. Acepta PNG, JPG o WEBP de hasta 8 MB (4 MB en Vercel). Responde `201`:

```json
{
  "file": {
    "url": "/uploads/media/archivo.webp",
    "originalName": "portada.webp",
    "mimeType": "image/webp",
    "sizeBytes": 2048,
    "variants": [
      { "width": 480, "url": "/uploads/media/archivo.webp?w=480" },
      { "width": 960, "url": "/uploads/media/archivo.webp?w=960" },
      { "width": 1600, "url": "/uploads/media/archivo.webp?w=1600" }
    ]
  }
}
```

El resultado se usa como `imageUrl` de producto o `heroImageUrl`. Los archivos se sirven en `/uploads/media/<archivo>` con cache inmutable de 7 días. Si el frontend está en otro dominio, resuelve esa ruta contra `VITE_MEDIA_BASE_URL` o contra el origen de `VITE_API_BASE_URL`.

Si `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` están configurados, la imagen también se sube a Cloudinary y `/uploads/media/<archivo>` responde `301` hacia `res.cloudinary.com` con `q_auto,f_auto`. Si la copia en la nube no existe o falla, se sirve la copia local.

### GET /api/admin/uploads/media

Lista la biblioteca de imágenes. Acepta `page`, `limit` (máximo 100) y `search` por nombre. Cada ítem incluye `url`, `width`, `height`, `sizeBytes`, `mimeType`, `createdAt`, `inUse` y `variants`. En Vercel la lista se obtiene desde Cloudinary.

### Variantes responsive

Los originales se sirven con `?w=480`, `?w=960` o `?w=1600`. La variante se genera en la primera solicitud y queda cacheada; si la imagen no se puede procesar, se sirve el original. Internamente las variantes locales se guardan como `<archivo>-<ancho>.webp`, pero la URL pública siempre usa `?w=<ancho>`.

### DELETE /api/admin/uploads/media/:file

Elimina una imagen pública y sus variantes si ya no está referenciada por un producto (portada o galería) ni por la portada del sitio. Responde `204`. Códigos: `INVALID_MEDIA_FILE`, `FILE_NOT_FOUND`, `MEDIA_IN_USE` (409). Requiere `x-csrf-token`.

### POST /api/admin/uploads/video-signature

Devuelve una firma para subir un video de portada **directo a Cloudinary** desde el navegador. Requiere `x-csrf-token` y Cloudinary configurado; si no lo está responde `503` con `VIDEO_UPLOAD_NOT_CONFIGURED`.

```json
{
  "upload": {
    "cloudName": "demo",
    "apiKey": "123456789",
    "timestamp": 1764600000,
    "signature": "firma-hmac",
    "folder": "zona-lab/media",
    "uploadUrl": "https://api.cloudinary.com/v1_1/demo/video/upload"
  }
}
```

El cliente envía `file`, `api_key`, `timestamp`, `signature` y `folder` a `uploadUrl`. Luego guarda en `PUT /api/admin/settings` la URL de entrega (`https://res.cloudinary.com/.../video/upload/q_auto:best,f_mp4/...`) y el `public_id` que devuelve Cloudinary.

Cloudinary no redimensiona el video: conserva la resolución del archivo original. `q_auto:best` mantiene la máxima calidad de compresión. Las URLs ya guardadas con `q_auto` se normalizan a `q_auto:best` al leer la configuración, así que los videos existentes también se sirven en calidad máxima.

### DELETE /api/admin/uploads/video?publicId=<id>

Elimina un video de Cloudinary si pertenece a la carpeta configurada en `CLOUDINARY_FOLDER`. Responde `204`. Códigos: `INVALID_VIDEO`, `VALIDATION_ERROR`. Requiere `x-csrf-token`.

Los videos no pasan por Vercel: la subida es directa al CDN, por eso no cuentan contra el límite de payload de las funciones.

La limpieza de archivos huérfanos puede ejecutarse con `npm run media:cleanup` (simulación) y `npm run media:cleanup -- --apply` (elimina).

## Formato de error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revisá los datos enviados.",
    "details": [{ "field": "quantity", "message": "La cantidad debe ser mayor que cero." }]
  }
}
```

`details` es opcional y solo contiene información segura para el cliente.

| Código HTTP | Uso                                                     |
| ----------- | ------------------------------------------------------- |
| `400`       | Validación, JSON inválido, selección inválida.          |
| `401`       | Sesión ausente o credenciales inválidas.                |
| `403`       | CORS, CSRF o acceso no permitido.                       |
| `404`       | Recurso inexistente.                                    |
| `409`       | Conflicto de unicidad, por ejemplo slug repetido.       |
| `413`       | Payload o archivo demasiado grande.                     |
| `415`       | Tipo de archivo no permitido o SVG inseguro.            |
| `429`       | Rate limit excedido.                                    |
| `502`       | Falló el envío de un correo de prueba.                  |
| `503`       | MongoDB no disponible, panel o WhatsApp sin configurar. |
| `500`       | Error inesperado, sin detalles internos.                |

## Evolución

- No modificar contratos existentes sin evaluar clientes afectados y documentar la transición.
- Aplicar las reglas de [API_CONVENTIONS.md](API_CONVENTIONS.md).
