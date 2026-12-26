import { z } from 'zod';

export const CATALOG_SLUGS = ['canasta-familiar', 'snacks', 'industrial'] as const;
export type CatalogSlug = (typeof CATALOG_SLUGS)[number];

export const phoneCO = z
  .string()
  .trim()
  .regex(/^(\+?57)?\s?3\d{2}\s?\d{3}\s?\d{4}$/, 'Celular colombiano inválido');

export const orderItemInput = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(5000),
});

export const orderInput = z.object({
  customer: z.object({
    name: z.string().trim().min(3, 'Escribe tu nombre completo').max(80),
    phone: phoneCO,
    email: z.string().email('Correo inválido').optional().or(z.literal('')),
    document: z.string().trim().max(20).optional(),
    companyName: z.string().trim().max(120).optional(),
  }),
  delivery: z.discriminatedUnion('method', [
    z.object({
      method: z.literal('domicilio'),
      address: z.string().trim().min(5, 'Escribe la dirección').max(160),
      neighborhood: z.string().trim().min(2, 'Escribe el barrio').max(80),
      city: z.string().trim().min(2, 'Escribe la ciudad').max(60),
    }),
    z.object({ method: z.literal('recoger_en_tienda') }),
  ]),
  preferredDate: z.string().date().optional(),
  paymentMethod: z.enum(['efectivo', 'transferencia', 'otro']),
  notes: z.string().trim().max(500).optional(),
  items: z.array(orderItemInput).min(1).max(60),
  website: z.string().max(0).optional(), // honeypot anti-bots: debe llegar vacío
});
export type OrderInput = z.infer<typeof orderInput>;

export const commentInput = z.object({
  authorName: z.string().trim().min(2, 'Escribe tu nombre').max(60),
  body: z.string().trim().min(1, 'Escribe tu comentario').max(1000),
  website: z.string().max(0).optional(),
});

export const reactionInput = z.object({
  visitorId: z.string().min(8).max(64),
  type: z.enum(['me_gusta', 'me_encanta', 'delicioso']),
});
export const reactionDelete = z.object({ visitorId: z.string().min(8).max(64) });

export const productInput = z
  .object({
    catalogSlug: z.enum(CATALOG_SLUGS),
    categoryId: z.string().uuid().nullable(),
    name: z.string().trim().min(2).max(120),
    slug: z.string().regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones'),
    shortDescription: z.string().max(160).optional(),
    description: z.string().max(4000).optional(),
    ingredients: z.string().max(1000).optional(),
    allergens: z.string().max(300).optional(),
    unitLabel: z.string().max(40).default('unidad'),
    priceCop: z.number().int().min(0).nullable(),
    compareAtPriceCop: z.number().int().min(0).nullable().optional(),
    priceOnRequest: z.boolean().default(false),
    minQty: z.number().int().min(1).default(1),
    isActive: z.boolean().default(true),
    isAvailable: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    variants: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          name: z.string().min(1),
          priceCop: z.number().int().min(0),
        }),
      )
      .default([]),
    images: z
      .array(z.object({ url: z.string().min(1), path: z.string(), alt: z.string().optional() }))
      .max(8)
      .default([]),
  })
  .refine((p) => p.priceOnRequest || p.priceCop !== null, {
    message: 'Precio requerido',
    path: ['priceCop'],
  });
export type ProductInput = z.infer<typeof productInput>;

export const productQuickPatch = z.object({
  isActive: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

/** Tipos de publicación (misma tabla `posts`): entradas del blog, entrevistas y videos de la tienda. */
export const POST_KINDS = ['publicacion', 'entrevista', 'video'] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** Lee el tipo de la query (?kind=); cualquier valor desconocido es 'publicacion'. */
export const parseKind = (v: unknown): PostKind => ((POST_KINDS as readonly unknown[]).includes(v) ? (v as PostKind) : 'publicacion');

export const postInput = z
  .object({
    kind: z.enum(POST_KINDS).default('publicacion'),
    title: z.string().trim().max(160).optional(),
    videoUrl: z.string().trim().url('Enlace de video inválido').or(z.literal('')).optional(),
    /** Ruta en el bucket `videos` cuando el video se subió como archivo (null = enlace externo). */
    videoPath: z.string().min(3).nullable().optional(),
    body: z.string().trim().max(5000).optional(),
    isPublished: z.boolean().default(true),
    isPinned: z.boolean().default(false),
    allowComments: z.boolean().default(true),
    media: z
      .array(
        z.object({
          url: z.string().min(1),
          path: z.string(),
          width: z.number().int().optional(),
          height: z.number().int().optional(),
        }),
      )
      .max(10)
      .default([]),
  })
  .refine((p) => (p.body && p.body.length > 0) || p.media.length > 0 || !!p.videoUrl, {
    message: 'Agrega texto, un video o al menos una imagen',
    path: ['body'],
  })
  .refine((p) => p.kind === 'publicacion' || (p.title && p.title.length >= 2), {
    message: 'Escribe el título',
    path: ['title'],
  })
  .refine((p) => p.kind !== 'video' || !!p.videoUrl, {
    message: 'Agrega el video: pega un enlace o sube el archivo',
    path: ['videoUrl'],
  });
export type PostInput = z.infer<typeof postInput>;

export const awardInput = z.object({
  title: z.string().trim().min(2, 'Escribe el nombre del reconocimiento').max(160),
  issuer: z.string().trim().max(160).optional(),
  year: z.string().trim().max(20).optional(),
  description: z.string().trim().max(1000).optional(),
  imageUrl: z.string().min(1, 'Sube el PDF o la imagen del reconocimiento'),
  imagePath: z.string().min(1),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  fileUrl: z.string().nullable().optional(),
  filePath: z.string().nullable().optional(),
  isPublished: z.boolean().default(true),
});
export type AwardInput = z.infer<typeof awardInput>;
export const awardOrderInput = z.object({ ids: z.array(z.string().uuid()).max(500) });

export const landInput = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre de la foto').max(60),
  tag: z.string().trim().max(40).optional(),
  title: z.string().trim().max(120).optional(),
  story: z.string().trim().max(3000).optional(),
  imageUrl: z.string().min(1, 'Sube la foto'),
  imagePath: z.string().min(1),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  isPublished: z.boolean().default(true),
});
export type LandInput = z.infer<typeof landInput>;

export const categoryInput = z.object({
  catalogSlug: z.enum(CATALOG_SLUGS),
  name: z.string().trim().min(2).max(60),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  sortOrder: z.number().int().default(0),
});

export const catalogInput = z.object({
  name: z.string().trim().min(2).max(60),
  tagline: z.string().max(120).nullable().optional(),
  description: z.string().max(600).nullable().optional(),
  coverUrl: z.string().nullable().optional(),
});

export const commentPatch = z.object({ status: z.enum(['aprobado', 'rechazado', 'pendiente']) });
export const orderPatch = z.object({
  status: z.enum(['nuevo', 'confirmado', 'en_preparacion', 'entregado', 'cancelado']),
});

export const settingsInput = z.object({
  storeName: z.string().trim().min(2).max(80),
  whatsappNumber: z.string().regex(/^\d{10,15}$/, 'Solo dígitos, con indicativo (ej. 573001234567)'),
  email: z.string().email().or(z.literal('')).nullable().optional(),
  deliveryFee: z.number().int().min(0),
  freeDeliveryFrom: z.number().int().min(0).nullable(),
  address: z.string().max(200).nullable().optional(),
  openingHours: z.array(z.object({ day: z.string().min(1), hours: z.string().min(1) })).max(10),
  plantWhatsappNumber: z.string().regex(/^\d{10,15}$/, 'WhatsApp de la planta: solo dígitos, con indicativo (ej. 573001234567)').or(z.literal('')).nullable().optional(),
  plantEmail: z.string().email('Correo de la planta inválido').or(z.literal('')).nullable().optional(),
  plantAddress: z.string().max(200).nullable().optional(),
  plantOpeningHours: z.array(z.object({ day: z.string().min(1), hours: z.string().min(1) })).max(10).default([]),
  instagramUrl: z.string().url().or(z.literal('')).nullable().optional(),
  facebookUrl: z.string().url().or(z.literal('')).nullable().optional(),
  tiktokUrl: z.string().url().or(z.literal('')).nullable().optional(),
  plantInstagramUrl: z.string().url().or(z.literal('')).nullable().optional(),
  plantFacebookUrl: z.string().url().or(z.literal('')).nullable().optional(),
  plantTiktokUrl: z.string().url().or(z.literal('')).nullable().optional(),
  mapsEmbedUrl: z.string().url().or(z.literal('')).nullable().optional(),
  orderMessageFooter: z.string().max(200).nullable().optional(),
});

export const aboutInput = z.object({
  sections: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        title: z.string().min(1).max(120),
        body: z.string().min(1).max(3000),
        imageUrl: z.string().nullable().optional(),
      }),
    )
    .max(12),
});

export const BUCKETS = ['products', 'posts', 'catalogs', 'awards', 'land', 'videos'] as const;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
/** Tamaño máximo de un video subido (debe coincidir con file_size_limit del bucket `videos`). */
export const MAX_VIDEO_MB = 50;
/** Extensión del archivo guardado según su tipo. */
export const FILE_EXT: Record<string, string> = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};
const isVideo = (t: string) => (VIDEO_TYPES as readonly string[]).includes(t);
export const signInput = z
  .object({
    bucket: z.enum(BUCKETS),
    folder: z.string().regex(/^[a-z0-9-]+$/),
    contentType: z.enum(['image/webp', 'image/jpeg', 'image/png', 'application/pdf', ...VIDEO_TYPES]),
  })
  .refine((s) => s.contentType !== 'application/pdf' || s.bucket === 'awards', { message: 'Los PDF solo se permiten en reconocimientos', path: ['contentType'] })
  .refine((s) => isVideo(s.contentType) === (s.bucket === 'videos'), { message: 'Los videos solo se suben al bucket de videos, y ese bucket solo acepta videos', path: ['contentType'] });
export const deleteUploadInput = z.object({
  bucket: z.enum(BUCKETS),
  path: z.string().min(3),
});

export const PQR_TYPES = ['peticion', 'queja', 'reclamo', 'sugerencia', 'felicitacion'] as const;
export const PQR_STATUSES = ['nuevo', 'en_proceso', 'resuelto'] as const;
export const PQR_LABEL: Record<(typeof PQR_TYPES)[number], string> = {
  peticion: 'Petición', queja: 'Queja', reclamo: 'Reclamo', sugerencia: 'Sugerencia', felicitacion: 'Felicitación',
};
export const pqrInput = z.object({
  type: z.enum(PQR_TYPES),
  name: z.string().trim().min(2, 'Escribe tu nombre').max(80),
  phone: z.string().trim().max(20).optional(),
  email: z.string().email('Correo inválido').optional().or(z.literal('')),
  body: z.string().trim().min(10, 'Cuéntanos un poco más (mínimo 10 letras)').max(2000),
  website: z.string().max(0).optional(),
});
export type PqrInput = z.infer<typeof pqrInput>;
export const pqrPatch = z.object({ status: z.enum(PQR_STATUSES) });

/* ---------- Carpeta de Google Drive con los videos (panel) ---------- */
const isDriveId = (s: string) => /^[\w-]{10,}$/.test(s);
/** ID de una carpeta de Google Drive a partir de su enlace (o del ID pegado tal cual); null si no se reconoce. */
export function driveFolderId(input: string): string | null {
  const v = input.trim();
  if (isDriveId(v)) return v;
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  if (u.hostname !== 'drive.google.com') return null;
  const parts = u.pathname.split('/');
  const i = parts.indexOf('folders');
  const id = i >= 0 ? parts[i + 1] : u.searchParams.get('id');
  return id && isDriveId(id) ? id : null;
}
/** Enlace de un archivo de Drive, el que guarda la publicación (VideoEmbed lo convierte al reproductor de Drive). */
export const driveFileUrl = (id: string) => `https://drive.google.com/file/d/${id}/view`;
/** Carpetas de Drive por tipo: videos de la tienda y entrevistas. */
export const DRIVE_KINDS = ['video', 'entrevista'] as const;
export type DriveKind = (typeof DRIVE_KINDS)[number];
/** El tipo de carpeta pedido o null si no tiene carpeta de Drive. */
export const parseDriveKind = (v: unknown): DriveKind | null => ((DRIVE_KINDS as readonly unknown[]).includes(v) ? (v as DriveKind) : null);
const folderField = (label: string) => z.string().trim().max(300).refine((v) => v === '' || driveFolderId(v) !== null, `Carpeta de ${label}: pega el enlace de una carpeta de Google Drive`);
/** Vacío = quitar la carpeta. */
export const driveFolderInput = z.object({ video: folderField('videos'), entrevista: folderField('entrevistas') });
/** Tamaño máximo de un video subido a Drive desde el panel (Drive admite mucho más; esto evita subidas eternas). */
export const MAX_DRIVE_VIDEO_GB = 5;
export const driveUploadInput = z.object({
  kind: z.enum(DRIVE_KINDS),
  name: z.string().trim().min(1).max(300),
  mimeType: z.string().max(100).refine((t) => t.startsWith('video/'), 'Elige un archivo de video'),
  size: z.number().int().positive().max(MAX_DRIVE_VIDEO_GB * 1024 ** 3, `El video pesa más de ${MAX_DRIVE_VIDEO_GB} GB`),
});
export const driveUploadedInput = z.object({ fileId: z.string().refine(isDriveId, 'Archivo inválido') });
