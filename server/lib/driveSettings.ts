import { supabase } from './supabase.js';
import type { DriveKind } from '../../shared/schemas.js';

/** Fila privada `admin_settings`: carpetas de Drive por tipo y la cuenta de Google conectada. */
export type DriveRow = { folders: Record<DriveKind, string | null>; refreshToken: string | null; email: string | null };
export const FOLDER_COLUMN: Record<DriveKind, 'drive_folder_id' | 'drive_interviews_folder_id'> = { video: 'drive_folder_id', entrevista: 'drive_interviews_folder_id' };
export const FOLDER_NAME: Record<DriveKind, string> = { video: 'Página web · Videos', entrevista: 'Página web · Entrevistas' };
export const KIND_LABEL: Record<DriveKind, string> = { video: 'videos', entrevista: 'entrevistas' };

export async function getDriveRow(): Promise<DriveRow> {
  const { data, error } = await supabase.from('admin_settings')
    .select('drive_folder_id, drive_interviews_folder_id, google_refresh_token, google_email').eq('id', 1).maybeSingle();
  if (error) throw error;
  return {
    folders: { video: data?.drive_folder_id ?? null, entrevista: data?.drive_interviews_folder_id ?? null },
    refreshToken: data?.google_refresh_token ?? null, email: data?.google_email ?? null,
  };
}

export async function saveDriveRow(patch: Record<string, string | null>): Promise<void> {
  const { error } = await supabase.from('admin_settings').upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
  if (error) throw error;
}
