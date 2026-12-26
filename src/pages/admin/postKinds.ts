import type { PostKind } from '../../../shared/schemas';

/** Textos y rutas del panel para cada tipo de publicación (todas viven en la tabla `posts`). */
export const KIND_UI: Record<PostKind, {
  /** `newPath`: ruta del formulario de creación (debe existir en App.tsx). */
  base: string; newPath: string; list: string; newLabel: string; editLabel: string; empty: string; one: string;
  saved: string; deleted: string; bodyLabel: string; preview: string; previewEmpty: string;
  /** Muestra título y video en el formulario. */
  withVideo: boolean;
  /** El video es obligatorio. */
  videoRequired: boolean;
  /** Permite agregar fotos. */
  withPhotos: boolean;
}> = {
  publicacion: {
    base: '/admin/publicaciones', newPath: '/admin/publicaciones/nueva', list: 'Blog', newLabel: 'Nueva entrada', editLabel: 'Editar entrada',
    empty: 'Todavía no has publicado nada.', one: 'esta publicación', saved: 'Publicación guardada', deleted: 'Publicación eliminada',
    bodyLabel: '¿Qué quieres contar?', preview: 'Así se verá en el blog', previewEmpty: 'Escribe algo o agrega fotos para ver la vista previa.',
    withVideo: false, videoRequired: false, withPhotos: true,
  },
  entrevista: {
    base: '/admin/entrevistas', newPath: '/admin/entrevistas/nueva', list: 'Entrevistas', newLabel: 'Nueva entrevista', editLabel: 'Editar entrevista',
    empty: 'Todavía no has agregado entrevistas.', one: 'esta entrevista', saved: 'Entrevista guardada', deleted: 'Entrevista eliminada',
    bodyLabel: 'Texto de la entrevista', preview: 'Así se verá en Entrevistas', previewEmpty: 'Escribe el texto, pega un video o agrega fotos para ver la vista previa.',
    withVideo: true, videoRequired: false, withPhotos: true,
  },
  video: {
    base: '/admin/videos', newPath: '/admin/videos/nuevo', list: 'Videos', newLabel: 'Nuevo video', editLabel: 'Editar video',
    empty: 'Todavía no has subido videos.', one: 'este video', saved: 'Video guardado', deleted: 'Video eliminado',
    bodyLabel: 'Descripción (opcional)', preview: 'Así se verá en Videos', previewEmpty: 'Sube el video o pega el enlace para ver la vista previa.',
    withVideo: true, videoRequired: true, withPhotos: false,
  },
};
