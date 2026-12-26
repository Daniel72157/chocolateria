# CLAUDE.md · Chocolate Zurych

Mapa del proyecto para editar la página rápido y sin romper nada. Idioma del sitio, del código comentado y de los commits: **español (Colombia)**.

Tienda virtual de una chocolatería artesanal de Bogotá. **No hay pagos en línea**: el cliente arma el pedido, la API lo guarda y abre WhatsApp con el mensaje listo. Incluye blog con reacciones/comentarios, PQR, reconocimientos, "Nuestra tierra" y un panel `/admin`.

---

## 1. Stack y comandos

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + TypeScript + Vite 5 + Tailwind 3, React Router 6, TanStack Query 5, Zustand 5, react-hook-form + zod, framer-motion, lucide-react, react-helmet-async |
| Backend | Express 4 (en Vercel corre como **una sola función serverless**: `api/index.ts` → `server/app.ts`) |
| Datos | Supabase (Postgres + Auth + Storage). El backend usa `service_role` |
| Validación | `shared/schemas.ts` (zod), compartido entre front y back |
| Pruebas | Vitest (`tests/*.test.ts`), solo lógica pura |
| CI | `.github/workflows/sonar.yml`: pruebas con cobertura + SonarQube Cloud (quality gate obligatorio) |

```bash
npm run dev            # web :5173 + API :3001 (Vite hace proxy de /api y /sitemap.xml)
npm test               # vitest
npm run test:coverage  # lo que corre el CI
npm run typecheck      # tsc --noEmit
npm run build          # typecheck + vite build → dist/
npm run seed:sql       # regenera supabase/seed.sql desde shared/seed.ts
npm run art            # regenera public/art/*.webp (ilustraciones provisionales, usa sharp)
npx tsx scripts/make-land-sql.ts   # imprime el SQL de "Nuestra tierra" desde shared/land.ts (ya está al final de schema.sql)
```

Antes de dar por terminado un cambio: `npm run typecheck` y `npm test`. Si cambiaste lógica cubierta por pruebas (ver §9), actualiza o agrega pruebas.

### Modo demo
Si faltan `SUPABASE_URL` o `SUPABASE_SERVICE_ROLE_KEY`, la API arranca en **modo demo** (`server/demo/router.ts`): sirve los datos de `shared/seed.ts` y `shared/land.ts` en memoria. Funciona todo el sitio público (pedidos y comentarios incluidos, se pierden al reiniciar). En demo: `/api/awards` devuelve `[]` y todo `/api/admin/*` responde 503 `demo_mode`. **El panel necesita Supabase.**

### Variables de entorno (`.env.example`)
- Front (solo prefijo `VITE_`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL` (para canonical/og y sitemap).
- Back: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `IP_HASH_SALT` (hash de IP en comentarios), `ALLOWED_ORIGIN` (CORS, separado por comas), `GOOGLE_API_KEY` (opcional: clave de Google Cloud con la Drive API activada para el botón «Elegir de Drive»), `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (opcionales: cliente OAuth «Aplicación web» para «Subir a Drive»; URI de redirección `<sitio>/api/drive/oauth/callback`).
- Nunca poner la service role con prefijo `VITE_`.

---

## 2. Estructura de carpetas

```
api/index.ts              Entrada de Vercel: exporta la app de Express
server/
  app.ts                  Monta middlewares y rutas (demo vs. Supabase)
  dev.ts                  Servidor local en :3001
  demo/router.ts          API en memoria (modo demo)
  lib/                    supabase.ts (cliente + isDemo), orders.ts (priceOrder), whatsapp.ts (mensaje), money.ts
  middleware/             cache, errorHandler, rateLimit, requireAdmin, validate
  routes/*.routes.ts      Rutas públicas
  routes/admin/*.ts       Rutas del panel (protegidas por requireAdmin)
shared/
  schemas.ts              Esquemas zod + constantes (catálogos, PQR, buckets)
  types.ts                Tipos de filas/respuestas (snake_case = columnas de la BD)
  seed.ts                 Datos de ejemplo (demo + seed.sql)
  land.ts                 Fotos/historias de "Nuestra tierra" (demo + SQL inicial)
src/
  App.tsx                 TODAS las rutas del front
  main.tsx                Fuentes Fredoka/Alice + HelmetProvider
  styles/index.css        Tokens CSS, @font-face, clases de componentes (.btn, .field, .paper…)
  pages/                  Páginas públicas
  pages/home/             Secciones de la portada
  pages/admin/            Pantallas del panel
  components/layout/      Navbar, Footer, PublicLayout, AdminLayout, ProtectedRoute, WhatsAppFab
  components/ui/          Seo, Reveal, Modal, Field, Badge, Skeleton, Toasts, ImageList, SocialLinks, WhatsAppChoice, Pager
  components/cart/        CartDrawer, CartItem, Comanda
  components/catalog/     ProductCard, ProductGrid, CategoryTabs
  components/forum/       PostCard, Comments, Reactions, ImageGallery, VideoEmbed, Linkified
  hooks/                  useProducts (settings, about, land, catalogs, productos), usePosts, useAdmin
  lib/                    api.ts (fetch a /api), format.ts, cart-helpers.ts, upload.ts, video.ts, supabase.ts, visitor.ts
  store/                  cart.ts (persistido en localStorage), toast.ts, ui.ts (drawer del carrito)
supabase/
  schema.sql              Esquema completo + migraciones idempotentes al final
  seed.sql                GENERADO por npm run seed:sql (no editar a mano)
public/
  photos/                 Fotos reales (webp)
  art/                    Ilustraciones provisionales de producto (svg + webp)
  brand/                  logo.webp, logo-sm.webp
  fonts/                  Chancery-Z003.woff2, IntroRust-Base.woff2
  og-image.jpg, favicon.*, robots.txt
docs/                     Manuales PDF (usuario y técnico), QR del sitio
tests/                    format, orders, schemas, video
```

Alias `@/` → `src/` existe pero el código usa rutas relativas; sigue usando relativas. En `server/` y `shared/` los imports llevan extensión `.js` (ESM en Node): mantenla.

---

## 3. Rutas del sitio (`src/App.tsx`)

### Públicas (dentro de `PublicLayout`: Navbar + Footer + WhatsAppFab + CartDrawer + Toasts)
| Ruta | Archivo | Qué es |
|---|---|---|
| `/` | `pages/Home.tsx` | Portada (secciones en §4) |
| `/tienda` | `pages/CatalogIndex.tsx` | Las 3 categorías en bandas de color |
| `/tienda/:catalogSlug` | `pages/Catalog.tsx` | Productos de un catálogo: filtros `?categoria=`, `?orden=`, `?q=` |
| `/producto/:slug` | `pages/ProductDetail.tsx` | Detalle, presentaciones, cantidad, cotización |
| `/donde-encontrarnos` | `pages/Where.tsx` | Punto físico + planta, con mapa por dirección |
| `/reconocimientos` | `pages/Recognitions.tsx` | Premios/sellos (PDF o imagen) |
| `/pqr` | `pages/Pqr.tsx` | Formulario PQR → radicado `PQR-xxxxx` |
| `/blog`, `/blog?tab=entrevistas` | `pages/Community.tsx` | Feed infinito de publicaciones o entrevistas |
| `/blog/:id` | `pages/PostDetail.tsx` | Publicación, entrevista o video + comentarios |
| `/videos` | `pages/Videos.tsx` | Videos de la tienda: una columna de publicaciones completas (`PostCard`, 960 px; entrevistas y detalle con video también a 960 px) |
| `/carrito` | `pages/Cart.tsx` | Carrito agrupado por catálogo |
| `/pedido` | `pages/Checkout.tsx` | Formulario → POST /api/orders → abre WhatsApp |
| `/pedido/confirmado/:code` | `pages/OrderConfirmed.tsx` | Confirmación (reabre WhatsApp desde sessionStorage) |
| `/privacidad` | `pages/Privacy.tsx` | Política (texto base, Ley 1581) |
| `/nosotros`, `/catalogo`, `/comunidad` | — | Redirecciones a `/#quienes-somos`, `/tienda`, `/blog` |
| `*` | `pages/NotFound.tsx` | 404 |

### Panel (`/admin/*`, carga diferida, envuelto en `ProtectedRoute` + `AdminLayout`)
`/admin/login` · `/admin` (Dashboard) · `productos[/nuevo|/:id]` · `categorias` · `publicaciones[/nueva|/:id]` · `entrevistas[/nueva|/:id]` y `videos[/nuevo|/:id]` (mismo `Posts`/`PostForm` con `kind="entrevista"` o `kind="video"`; textos y rutas de cada tipo en `pages/admin/postKinds.ts`) · `tierra[/nueva|/:id]` · `reconocimientos[/nuevo|/:id]` · `comentarios` · `pqr` · `pedidos[/:id]` · `ajustes`.
El menú lateral está en `components/layout/AdminLayout.tsx` (`LINKS`).

---

## 4. Portada (`src/pages/Home.tsx`), en orden

| # | Sección | Archivo | Contenido editable desde |
|---|---|---|---|
| 1 | Hero (foto montaña, "Chocolate Zurych", lema) | `home/Hero.tsx` | **Código** (texto, foto `/photos/montana.webp`) |
| 2 | Quiénes somos (`#quienes-somos`) | `home/About.tsx` | **Panel → Ajustes** (tabla `about_sections`) |
| 3 | Showcase: 3 catálogos en pestañas (`#tienda`) | `home/Showcase.tsx` | **Panel → Categorías** (tabla `catalogs`: nombre, tagline, descripción, portada) |
| 4 | "Lo más pedido de la casa" + Comanda (`#carta`) | `home/MenuSheet.tsx` | **Panel → Productos** (los marcados como destacados, máx. 8) |
| 5 | "Del campo a la mesa" (recibo) | `home/Process.tsx` | **Código** (constante `STAGES`) |
| 6 | Nuestra tierra (fotos con historia en modal) | `home/Land.tsx` | **Panel → Nuestra tierra** (tabla `land_tiles`); se oculta si está vacía |
| 7 | "Lo último en el blog" (3 últimas) | `home/PostTiles.tsx` | **Panel → Blog** |
| 8 | Contacto por WhatsApp (cupón) | `home/Contact.tsx` | Código (textos) + horarios/dirección de Ajustes |
| 9 | Stub flotante "Tu pedido" (solo ≥ xl, tras pasar el hero) | `home/Stub.tsx` | Código |

SEO de la portada y JSON-LD `Store`: en `Home.tsx`. El `<title>`/description por defecto también están en `index.html`.

---

## 5. Diseño: paleta, tipografía y clases

**Colores (Tailwind, `tailwind.config.ts`; mismos valores como variables CSS en `src/styles/index.css`):**

| Token | Hex | Uso |
|---|---|---|
| `ink` | #3b1f1a | Texto, fondos oscuros |
| `tierra` | #6e4b40 | Texto secundario |
| `bosque` | #064e44 | Verde: botón primario, bandas |
| `oro` | #bb8833 | Acento, footer, foco |
| `arena` | #e8c9b2 | Fondos suaves |
| `crema` | #f2e9de | **Fondo de la página** |
| `papel` | #fbf6ef | Tarjetas, campos |
| `rojo` | #a53d2b | Errores, agotado, badges |

Si cambias un color, cámbialo en **los dos sitios** (tailwind.config.ts y `:root` de index.css) y en los SVG inline de `.scallop-*`/`.zig-b` (llevan el hex codificado `%23FBF6EF` / `%23F2E9DE`). `index.html` tiene `theme-color` #3b1f1a.

Clases inexistentes (no usar): `crema-100`, `crema-50`, `caramelo-*`, `cacao-*`. Solo existen los 8 tokens de arriba.

**Fuentes (`fontFamily`):**
- `font-display` → Bubbleboddy Neue Trial → *fallback* Fredoka Variable. Títulos h1–h4 y negritas (`strong`, `.font-bold`, `.font-semibold` usan display por regla global en index.css).
- `font-rust` → Intro Rust (archivo incluido). Palabras grandes (hero, teléfonos del footer).
- `font-script` → Monotype Corsiva → *fallback* Chancery Z003 (incluida). Lema "Redescubre el chocolate".
- `font-sans` (por defecto) → Alice. Texto corrido.
- Bubbleboddy y Corsiva no se incluyen por licencia: si se agregan, van en `public/fonts/BubbleboddyNeue-Trial.woff2` y `public/fonts/MonotypeCorsiva.woff2`.

**Clases propias (`@layer components` en index.css):**
- Layout: `.wrap` (contenedor 1280px con `--gutter`), tipografía fluida `.t-display`, `.t-h2`, `.t-h3`, `.t-lead`, `.t-small`, `.num` (cifras tabulares).
- Botones (píldora, planos, sin sombra): `.btn` + `.btn-primary` (bosque) · `.btn-gold` · `.btn-soft` · `.btn-paper` · `.btn-light` · `.btn-wa` (verde WhatsApp) · `.btn-danger` · `.btn-sm` · `.btn-round` (circular 44px).
- Papel: `.paper`, `.paper-100`, bordes recortados `.scallop-t`, `.scallop-b`, `.zig-b`, línea punteada `.leader`.
- Formularios: `.field`, `.label`, `.err`, `.sr-only-field` (honeypot).
- Efectos: `.hover-zoom`, `.drift`, `.drift-slow`, `.bump`, `.nav-scroll`. `.on-dark` en contenedores oscuros cambia el color del foco.
- Respeta `prefers-reduced-motion` (ya hay reglas globales; `Reveal` también lo respeta).

**Estilo visual establecido (mantenerlo):** plano, sin sombras ni bordes decorativos (excepción: la tarjeta de opciones de WhatsApp lleva `shadow-xl`), botones en píldora, bandas de color sólido, fotos con "tira de etiqueta" de color debajo (`PAIRS` en Land/PostTiles), textos de párrafo con `text-justify hyphens-auto`. Animación de entrada: envolver en `<Reveal>` (`components/ui/Reveal.tsx`, prop `as` para `li`/`section`…, `delay`).

---

## 6. Datos: base de datos y API

### Tablas (`supabase/schema.sql`)
- `admins(user_id → auth.users, name)` · función `is_admin()`.
- `store_settings` (**una sola fila, id = 1**): nombre, `whatsapp_number` (dígitos con indicativo, ej. 573025556304), email, `delivery_fee`, `free_delivery_from`, `address`, `opening_hours` (jsonb `[{day,hours}]`), redes de la tienda (`instagram_url`, `facebook_url`, `tiktok_url`), `maps_embed_url` (ya no se usa: el mapa se genera con la dirección), `order_message_footer`, y los equivalentes de la **planta** `plant_*` (whatsapp, email, address, opening_hours, instagram, facebook, tiktok).
- `about_sections(title, body, image_url, sort_order)` → "Quiénes somos".
- `catalogs(slug PK, name, tagline, description, cover_url, accent, sort_order)`; slugs fijos: `canasta-familiar`, `snacks`, `industrial`; `accent` ∈ `oro | bosque | ink` (define colores en Catalog/CatalogIndex; por defecto `oro`).
- `categories(catalog_slug, name, slug, sort_order)`.
- `products` (+ `product_images`, `product_variants`): `price_cop` null solo si `price_on_request`; `min_qty`; `is_active` (visible), `is_available` (false = agotado), `is_featured` (portada), `tags` (`nuevo`, `mas-vendido`, `sin-azucar`, `vegano` tienen etiqueta en `TAG_LABEL`).
- `posts(kind 'publicacion'|'entrevista'|'video', title, video_url, video_path, body, is_published, is_pinned, allow_comments)` + `post_media`, `post_reactions(post_id, visitor_id, type)` única por visitante, `post_comments(status pendiente|aprobado|rechazado, ip_hash)`.
- `orders` (código `PED-00001` por secuencia) + `order_items` (copia de nombre y precio al momento del pedido). Estados: `nuevo → confirmado → en_preparacion → entregado | cancelado`.
- `pqr` (código `PQR-xxxxx`, tipos peticion/queja/reclamo/sugerencia/felicitacion, estados nuevo/en_proceso/resuelto).
- `awards` (imagen miniatura + PDF opcional, orden manual).
- `land_tiles` (Nuestra tierra, orden manual).
- `admin_settings` (**una sola fila, id = 1**, sin lectura pública): `drive_folder_id` (videos de la tienda) y `drive_interviews_folder_id` (entrevistas), las carpetas de Google Drive; `google_refresh_token` y `google_email`, la cuenta de Google conectada para subir (secreto). Va aparte de `store_settings` porque esa tabla es de lectura pública.
- RLS activado en todo; lectura pública solo de lo visible. orders, order_items, post_reactions y pqr: solo backend.
- Storage, buckets públicos: `products`, `posts`, `catalogs`, `land` (5 MB, imágenes), `awards` (15 MB, admite PDF) y `videos` (50 MB, MP4/WebM/MOV; videos de entrevistas subidos como archivo).

**Migraciones:** no hay herramienta de migraciones. Los cambios de esquema se agregan **al final de `schema.sql`** como bloques idempotentes (`add column if not exists`, `do $$ … exception when duplicate_object …`), con un comentario de cabecera, y el usuario los ejecuta en el SQL Editor de Supabase. Al agregar una columna: actualizar también `shared/types.ts`, `shared/schemas.ts`, la ruta admin que la guarda, `shared/seed.ts` (demo) y, si aplica, `scripts/make-seed.ts`.

**Rutas `seed/…` en Storage:** las imágenes cuyo `path` empieza por `seed/` apuntan a archivos de `public/` y el backend **nunca las borra** de Storage. Mantener esa convención.

### API (todo bajo `/api`, respuesta `{ data }` o `{ error: { code, message, details? } }`)
Públicas:
- `GET /settings`, `GET /about`
- `GET /catalogs` (con categorías) · `GET /catalogs/:slug/products?page&category&q&sort` (24 por página; sort: `destacados|precio-asc|precio-desc|nombre`)
- `GET /products/featured` · `GET /products/:slug` (+ `related`)
- `GET /posts?kind&cursor&visitorId` (10 por página, cursor = created_at) · `GET /posts/:id` · `POST|DELETE /posts/:id/reactions` · `POST /posts/:id/comments` (queda pendiente de moderación)
- `GET /awards` · `GET /land`
- `POST /orders` · `POST /pqr`
- `GET /sitemap.xml` (fuera de /api; lista fija de rutas + productos + posts)

Panel (`/api/admin/*`, header `Authorization: Bearer <token Supabase>`; `requireAdmin` valida el usuario y que esté en `admins`):
- `GET /me`, `GET /stats`, `PUT /settings`, `PUT /about`, `PUT /catalogs/:slug`
- `products`: GET lista (filtros catalog/category/status/q, 20/página), GET/:id, POST, PUT/:id, PATCH/:id (activo/disponible/destacado), PUT/:id/images, POST/:id/duplicate, DELETE/:id
- `categories`, `posts`, `awards` (+ `PUT /order`), `land` (+ `PUT /order`), `comments` (PATCH status), `pqr` (PATCH status), `orders` (GET, GET/:id, PATCH status)
- `drive`: `GET /folder` (estado: carpetas de videos y entrevistas en `admin_settings`, cuenta conectada, claves configuradas; las carpetas no se editan a mano: las crea la página al conectar) y `GET /videos?kind=video|entrevista` (lista los videos de la carpeta de ese tipo con la Drive API y `GOOGLE_API_KEY`; la carpeta debe estar compartida como «Cualquier persona con el enlace»)
- `drive` (subida): `POST /oauth/start` (URL de Google con `state` firmado, `server/lib/oauthState.ts`), `DELETE /oauth`, `POST /upload` (devuelve un token de acceso de 1 hora con permiso `drive.file` y la carpeta; el navegador abre la subida reanudable y sube directo a Google, `src/lib/driveUpload.ts`. Abrirla desde el servidor fallaba por CORS) y `POST /uploaded` (comparte el archivo como Lector). El regreso de Google es público: `GET /api/drive/oauth/callback` (`server/routes/driveOauth.routes.ts`), que guarda el token y crea las carpetas «Página web · Videos/Entrevistas» si la página no puede escribir en las configuradas (permiso `drive.file`: solo escribe en lo que ella creó). Cliente de Google en `server/lib/google.ts`; fila de `admin_settings` en `server/lib/driveSettings.ts`
- `uploads`: `POST /sign` (URL firmada; el navegador sube directo a Storage) y `DELETE /`

Middlewares: `helmet`, CORS por `ALLOWED_ORIGIN`, JSON máx. 200 kb, `publicLimiter` 120 req/min, `writeLimiter` 10 cada 10 min (pedidos, comentarios, PQR), `publicCache` (GET públicos `s-maxage=60, stale-while-revalidate=300`; admin `no-store`). Validación con `validate(schema)` de zod. Honeypot `website` (debe llegar vacío) en pedidos, comentarios y PQR.

### Flujo de un pedido
1. `store/cart.ts` (Zustand persistido como `chocolateria-cart`). Clave de línea `productId:variantId`. Respeta `minQty`. `unitPrice = null` = precio a convenir.
2. `Checkout.tsx` valida (si hay productos `industrial`, cédula/NIT y empresa son obligatorios) y hace `POST /api/orders` solo con ids y cantidades.
3. `server/lib/orders.ts → priceOrder()` **recalcula precios desde la BD** (nunca confía en el navegador), valida disponibilidad, mínimo y presentación, y calcula domicilio (`delivery_fee`, gratis desde `free_delivery_from`).
4. Inserta `orders` + `order_items`, arma el texto con `server/lib/whatsapp.ts → buildOrderMessage()` y devuelve `whatsappUrl` (`wa.me` al `whatsapp_number` de la tienda).
5. El front guarda la URL en `sessionStorage`, vacía el carrito, navega a la confirmación y hace `window.location.href = whatsappUrl` (no `window.open` tras `await`: lo bloquea el navegador).

### Flujo de subida de imágenes (panel)
`lib/upload.ts`: comprime a WebP máx. 1600 px (`browser-image-compression`) → `POST /admin/uploads/sign` → `uploadToSignedUrl`. Los PDF (solo bucket `awards`) se suben tal cual y su primera página se convierte en miniatura con `pdfjs-dist` (`pdfFirstPage`). Los videos (solo bucket `videos`, `uploadVideo`) se suben sin comprimir tras validar formato y tamaño con `checkVideo` (`src/lib/video.ts`; límite `MAX_VIDEO_MB` en `shared/schemas.ts`, igual al `file_size_limit` del bucket). Componente reutilizable: `components/ui/ImageList.tsx`.

### Botones de WhatsApp
- `components/ui/WhatsAppChoice.tsx`: botón que despliega "¿Con quién quieres hablar?" con dos opciones, **Asesoría en la planta** (`plant_whatsapp_number`, si existe) y **Tienda física** (`whatsapp_number`). Exporta `waOptions`, `WaOptionsList`, `useDismiss`.
- `components/layout/WhatsAppFab.tsx`: botón flotante abajo a la derecha, usa lo mismo.
- Enlaces directos de un solo número: `waUrl(phone, text)` de `lib/format.ts` (Where, Catalog industrial, ProductDetail).

---

## 7. Recetas: "quiero cambiar…"

| Cambio | Dónde |
|---|---|
| Teléfono, dirección, horarios, correo, redes (tienda o planta), costo de domicilio, pie del mensaje | **Panel → Ajustes** (no en código). En demo: `shared/seed.ts → settings` |
| Bloques de "Quiénes somos" | Panel → Ajustes (sección Quiénes somos). Demo: `shared/seed.ts → about` |
| Productos, precios, fotos, destacados | Panel → Productos |
| Nombre/tagline/descripción/portada de un catálogo | Panel → Categorías (`pages/admin/Categories.tsx`, guarda con `PUT /admin/catalogs/:slug`). Demo: `catalogRows` en `shared/seed.ts` |
| Texto o foto del hero | `src/pages/home/Hero.tsx` |
| Pasos de "Del campo a la mesa" | `STAGES` en `src/pages/home/Process.tsx` |
| Texto del cupón de contacto | `src/pages/home/Contact.tsx` |
| Orden o presencia de secciones de la portada | `src/pages/Home.tsx` |
| Enlaces del menú superior | `src/components/layout/Navbar.tsx`: escritorio (JSX + `CATALOGS`) **y** menú móvil (array inline). Cambiar ambos. El menú completo se muestra desde `lg` (1024 px) y ya está casi lleno: si se agrega otro enlace, revisar que quepa en 1024 px |
| Enlaces del pie | `src/components/layout/Footer.tsx` (bloque final de `Link`s) |
| Textos de "Dónde encontrarnos" (intro de cada local, fotos de abajo) | `src/pages/Where.tsx` |
| Política de privacidad | `src/pages/Privacy.tsx` |
| Títulos/descripciones SEO | `<Seo>` en cada página; por defecto `index.html`; imagen `public/og-image.jpg` |
| Nueva página pública | Crear en `src/pages/`, registrar en `App.tsx` dentro de `PublicLayout`, agregar a Navbar (2 sitios), Footer y, si es indexable, a `paths` de `server/routes/sitemap.routes.ts` |
| Nueva pantalla del panel | `src/pages/admin/` + `lazy()` y ruta en `App.tsx` + entrada en `LINKS` de `AdminLayout.tsx` + router en `server/routes/admin/` montado en `admin/index.ts` |
| Nuevo campo en Ajustes | Columna en `schema.sql` (bloque al final) → `StoreSettings` en `shared/types.ts` → `settingsInput` en `schemas.ts` → `PUT /settings` en `settings.admin.ts` → formulario `pages/admin/Settings.tsx` → `shared/seed.ts` |
| Nueva etiqueta de producto | `TAG_LABEL` en `src/lib/format.ts` (y tono en `ProductCard`/`ProductDetail` si no es dorado) |
| Nueva plataforma de video en el blog | `toEmbed` en `src/lib/video.ts` + prueba en `tests/video.test.ts` |
| Nuevo tipo de publicación (como `video`) | `POST_KINDS` en `shared/schemas.ts` (+ refinamientos de `postInput`), constraint `posts_kind_check` en `schema.sql`, `KIND_UI` en `pages/admin/postKinds.ts`, rutas en `App.tsx`, `LINKS` del panel, página pública y enlace de vuelta en `PostDetail.tsx` |
| Video de entrevista o de la página Videos (enlace, Google Drive o archivo) | `VideoField` en `src/pages/admin/PostForm.tsx`. Con Drive: «Subir a Drive» (si hay cuenta conectada en Ajustes) o `DrivePicker.tsx`, que lista la carpeta (`server/routes/admin/drive.admin.ts`) y se guarda `video_url` = `driveFileUrl(id)`; las dos carpetas (Videos y Entrevistas) las crea la página al pulsar «Conectar Google Drive» en Panel → Ajustes (`DriveFolder` en `Settings.tsx`). Con archivo: `video_url` = URL pública y `video_path` = ruta en `videos`; `posts.admin.ts` borra el archivo anterior al reemplazarlo o al eliminar la entrevista. Reproducción: `components/forum/VideoEmbed.tsx` (`<video>` para .mp4/.webm/.mov, iframe para plataformas) |
| Subir el límite de tamaño de video | `file_size_limit` del bucket `videos` en Supabase **y** `MAX_VIDEO_MB` en `shared/schemas.ts` (el plan gratuito de Supabase no pasa de 50 MB por archivo) |
| Formato del mensaje de WhatsApp del pedido | `server/lib/whatsapp.ts` + `tests/orders.test.ts` |
| Reglas de precio/domicilio | `server/lib/orders.ts` (backend) **y** `deliveryFeeFor` en `src/lib/cart-helpers.ts` (lo usan `Checkout.tsx` y `Comanda.tsx`), con pruebas en `tests/orders.test.ts` y `tests/cart-helpers.test.ts` |

**Los nombres de los catálogos están repetidos en varios sitios** (si se renombra o agrega uno, tocar todos): `CATALOG_SLUGS` (`shared/schemas.ts`), `CATALOG_NAME`/`CATALOG_ORDER` (`src/store/cart.ts`), `CATALOG_NAMES` (`server/lib/whatsapp.ts`), `CATALOGS` y menú móvil (`Navbar.tsx`), rutas del sitemap, `catalogRows` (`shared/seed.ts`), inserts de `schema.sql`. La regla "industrial exige documento" está en `orders.ts` y `Checkout.tsx`.

---

## 8. Convenciones de código

- Componentes funcionales, un default export por archivo, comentario `/** … */` corto en español arriba explicando qué es.
- Datos del servidor siempre vía hooks de TanStack Query (`hooks/useProducts.ts`, `usePosts.ts`); panel con `useAdminGet` / `useAdminMutation` (invalida claves y muestra toast). Llamadas con `api<T>(path)` de `lib/api.ts` (agrega el token solo en rutas `/admin`).
- Claves de query existentes: `settings`, `about`, `land`, `catalogs`, `featured`, `product`, `catalog-products`, `posts`, `posts-latest`, `post`, `awards`, `admin-stats`, `['admin', …]`. Al guardar en el panel, invalidar la clave pública correspondiente.
- En promesas sin esperar usar `void` (Sonar lo marca): `void qc.invalidateQueries(...)`.
- Formularios: react-hook-form + `zodResolver`, campos con `Input`/`Textarea` de `components/ui/Field.tsx`.
- Formateo: `cop()` para pesos, `ago()`, `dateShort()`, `phonePretty()`, `slugify()` (sin regex con backtracking: Sonar), `mapEmbedUrl()`/`mapLinkUrl()`.
- Accesibilidad: `aria-label` en botones de ícono, `aria-labelledby` en secciones, `sr-only` en labels ocultos, alt en imágenes con `width`/`height` y `loading="lazy"` salvo el hero.
- Textos de cara al usuario: tuteo, español de Colombia, sin inventar datos (ver §10).
- Commits recientes en español, frase corta descriptiva.

---

## 9. Pruebas y calidad

- `tests/format.test.ts`, `tests/video.test.ts`, `tests/oauthState.test.ts`, `tests/orders.test.ts` (priceOrder + mensaje WhatsApp), `tests/schemas.test.ts`, `tests/cart-helpers.test.ts` (domicilio).
- La cobertura solo mide (`vite.config.ts`): `src/lib/format.ts`, `video.ts`, `cart-helpers.ts`, `server/lib/money.ts`, `orders.ts`, `whatsapp.ts`, `server/middleware/cache.ts`, `validate.ts`, `server/lib/oauthState.ts`, `shared/schemas.ts`. Las mismas exclusiones están en `sonar.yml` (`sonar.coverage.exclusions`). Si se agrega lógica pura nueva, conviene sumarla a ambas listas con su prueba.
- El quality gate de Sonar debe pasar (`qualitygate.wait=true`): evitar regex con riesgo de backtracking, promesas flotantes, `any` innecesario nuevo.

---

## 10. Contenido y reglas de negocio

- Marca: **Chocolate Zurych / ZURYCH**. Lema: "Redescubre el chocolate". Empresa colombiana, familiar y artesanal; cacao de agricultores de Santander (Landázuri), planta en Bogotá, tienda en el Quirinal con servicio a la mesa; economía circular (helado de mucílago).
- Tienda física: Calle 60 #57-22, local 104, C.C. Quirinal, Bogotá · WhatsApp 573025556304 · L–S 10 a. m.–7 p. m., Dom 10 a. m.–6 p. m.
- Planta: Calle 5C #53D-57, piso 3, barrio Gala, Bogotá · WhatsApp 573132584586 · L–V 8 a. m.–5 p. m.
- Correo: zurychrb@hotmail.com.
- (Valores de `shared/seed.ts`/`schema.sql`; en producción mandan los de Ajustes.)
- **No inventar** precios, horarios, productos ni datos de la empresa: el README indica que el contenido sale solo del documento de ZURYCH. Los 3 productos actuales son marcadores "precio a convenir"; las ilustraciones de `public/art` son provisionales. Si falta un dato, dejar el texto genérico o preguntar.
- No hay cuentas de cliente ni correos promocionales (fuera de alcance).

---

## 11. Despliegue

Vercel (`vercel.json`): build `npm run build`, salida `dist/`, función `api/index.ts` (máx. 10 s). Reescrituras: `/sitemap.xml` y `/api/*` → la función; todo lo demás → `index.html` (SPA). Instalación de Supabase: ejecutar `schema.sql` (y opcional `seed.sql`), crear el usuario admin en Auth e insertar `insert into admins (user_id, name) values ('<uuid>', 'Nombre');`. Detalle completo en `docs/Manual-tecnico-Chocolate-Zurych.pdf` (sección 13).

---

## 12. Cosas a saber (deuda y trampas)

- `src/data/content.ts` solo tiene un comentario: el contenido real vive en la BD.
- En `schema.sql`, el `update store_settings` con los datos de la tienda física está **comentado** a propósito: en una instalación nueva los datos llegan con `seed.sql` o desde el panel. Volver a ejecutar `schema.sql` no los sobrescribe.
- El resumen lateral de la portada (`Comanda.tsx`) calcula el domicilio como si fuera entrega a domicilio y lo indica ("Total con domicilio"); el cliente elige recoger en tienda en `/pedido`. El total válido es siempre el del backend.
- En demo, `/api/awards` es `[]` (Reconocimientos muestra "Próximamente").
- `.playwright-mcp/` tiene logs y capturas de sesiones de navegador; no es código del sitio (no commitear cambios ahí salvo que se pida).
- `estudio-paleta.jpg` en la raíz es material de referencia de la paleta.
