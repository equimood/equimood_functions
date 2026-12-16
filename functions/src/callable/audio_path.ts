/**
 * Logique pure (sans Firebase) de `getAudioUrl` : retrouver le chemin d'un
 * fichier audio dans Storage. Isolée pour être testée avec `node --test`.
 */

/** Dossier Storage autorisé : la fonction ne signe QUE des fichiers audio. */
export const AUDIO_PREFIX = "audios/";

/** Identifiant spécial de l'audio de l'écran Respirer (hors collection). */
export const RESPIRER_ID = "respirer";
export const RESPIRER_PATH = "audios/respirer.mp3";

/**
 * Déduit le chemin Storage d'une URL de téléchargement Firebase, ex.
 * `https://firebasestorage.googleapis.com/v0/b/<bucket>/o/audios%2Fx.mp3?alt=media&token=…`
 * → `audios/x.mp3`. Renvoie `null` si l'URL n'a pas ce format.
 */
export function storagePathFromDownloadUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const marker = "/o/";
    const i = u.pathname.indexOf(marker);
    if (i < 0) return null;
    const encoded = u.pathname.substring(i + marker.length);
    if (!encoded) return null;
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

/**
 * Chemin Storage contenu dans un champ de document : soit une URL de
 * téléchargement Firebase (CMS avec `storeUrl: true`), soit directement un
 * chemin `dossier/fichier` (CMS avec `storeUrl: false`). `null` sinon.
 */
export function storagePathFromValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return storagePathFromDownloadUrl(v);
  return v.replace(/^\/+/, "");
}

/**
 * Chemin Storage d'un document `audios` : `storagePath` s'il est renseigné
 * (audios issus du seed), sinon déduit de `url` (URL du CMS, ou simple
 * chemin si le CMS ne stocke plus de lien permanent).
 * Renvoie `null` si aucun chemin exploitable, ou s'il sort de `audios/`.
 */
export function resolveAudioPath(doc: {
  storagePath?: unknown;
  url?: unknown;
}): string | null {
  let path: string | null = null;
  if (typeof doc.storagePath === "string" && doc.storagePath.trim()) {
    path = doc.storagePath.trim();
  } else {
    path = storagePathFromValue(doc.url);
  }
  return isAllowedAudioPath(path) ? path : null;
}

/** Vrai si [path] est un fichier sous `audios/` (pas de remontée `..`). */
export function isAllowedAudioPath(path: string | null): path is string {
  return (
    !!path &&
    path.startsWith(AUDIO_PREFIX) &&
    path.length > AUDIO_PREFIX.length &&
    !path.split("/").includes("..")
  );
}
