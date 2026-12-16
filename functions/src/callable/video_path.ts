/**
 * Logique pure (sans Firebase) de `getVideoUrl` / `getVideoThumbnailUrls` :
 * retrouver les chemins Storage d'une vidéo EQUI TV et de sa miniature.
 */
import { storagePathFromValue } from "./audio_path";

/** Dossier Storage autorisé : vidéos ET miniatures (`videos/thumbnails/`). */
export const VIDEO_PREFIX = "videos/";

/** Nombre maximal de miniatures signées en un appel. */
export const MAX_THUMBNAILS = 100;

/** Vrai si [path] est un fichier sous `videos/` (pas de remontée `..`). */
export function isAllowedVideoPath(path: string | null): path is string {
  return (
    !!path &&
    path.startsWith(VIDEO_PREFIX) &&
    path.length > VIDEO_PREFIX.length &&
    !path.endsWith("/") &&
    !path.split("/").includes("..")
  );
}

/**
 * Chemin de la vidéo d'un document `videos` : `videoPath` s'il existe, sinon
 * `videoUrl` (URL de téléchargement OU chemin, selon le réglage du CMS).
 */
export function resolveVideoPath(doc: {
  videoPath?: unknown;
  videoUrl?: unknown;
}): string | null {
  const path = storagePathFromValue(doc.videoPath) ?? storagePathFromValue(doc.videoUrl);
  return isAllowedVideoPath(path) ? path : null;
}

/** Chemin de la miniature : `thumbnailPath`, sinon `thumbnailUrl`. */
export function resolveThumbnailPath(doc: {
  thumbnailPath?: unknown;
  thumbnailUrl?: unknown;
}): string | null {
  const path =
    storagePathFromValue(doc.thumbnailPath) ?? storagePathFromValue(doc.thumbnailUrl);
  return isAllowedVideoPath(path) ? path : null;
}

/** Liste d'ids nettoyée : chaînes non vides, sans `/`, sans doublon, bornée. */
export function sanitizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string") continue;
    const id = v.trim();
    if (!id || id.includes("/") || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_THUMBNAILS) break;
  }
  return out;
}
