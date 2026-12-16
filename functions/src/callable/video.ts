import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";

import { requireAccount, signedReadUrl } from "./signing";
import { resolveThumbnailPath, resolveVideoPath, sanitizeIds } from "./video_path";

/**
 * Validité du lien d'une vidéo : 4 h. La vidéo est lue en streaming (requêtes
 * successives pendant toute la lecture) : le lien doit tenir le temps de la
 * regarder, pauses comprises. Il n'est jamais stocké par l'appli.
 */
const VIDEO_TTL_MS = 4 * 60 * 60 * 1000;

/** Validité des liens de miniatures : 12 h (liste EQUI TV). */
const THUMB_TTL_MS = 12 * 60 * 60 * 1000;

const NO_ANON = "Crée ton compte pour regarder les vidéos EQUI TV.";

/**
 * `getVideoUrl` — lien de lecture TEMPORAIRE (signé) d'une vidéo EQUI TV et de
 * sa miniature, au lieu des liens Storage permanents.
 *
 * Entrée : `{ videoId: string }` (id du document `videos`).
 * Sortie : `{ url, thumbnailUrl: string | null, expiresAt }`.
 * Exige un compte non anonyme.
 */
export const getVideoUrl = onCall(async (request) => {
  requireAccount(request, NO_ANON);

  const videoId = String(request.data?.videoId ?? "").trim();
  if (!videoId || videoId.includes("/")) {
    throw new HttpsError("invalid-argument", "videoId requis.");
  }
  const snap = await admin.firestore().collection("videos").doc(videoId).get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "Vidéo introuvable.");
  }
  const data = snap.data() ?? {};
  const path = resolveVideoPath(data);
  if (!path) {
    throw new HttpsError("failed-precondition", "Fichier vidéo manquant.");
  }

  try {
    const video = await signedReadUrl(path, VIDEO_TTL_MS);
    if (!video) {
      throw new HttpsError("not-found", "Fichier vidéo introuvable.");
    }
    const thumbPath = resolveThumbnailPath(data);
    const thumb = thumbPath ? await signedReadUrl(thumbPath, VIDEO_TTL_MS) : null;
    return { url: video.url, thumbnailUrl: thumb?.url ?? null, expiresAt: video.expiresAt };
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.error(`[getVideoUrl] signature impossible pour ${path}`, e);
    throw new HttpsError("internal", "Lecture indisponible pour le moment.");
  }
});

/**
 * `getVideoThumbnailUrls` — liens signés des miniatures de la liste EQUI TV,
 * en un seul appel.
 *
 * Entrée : `{ videoIds: string[] }` (100 maximum).
 * Sortie : `{ urls: { [videoId]: string }, expiresAt }` — les vidéos sans
 * miniature (ou introuvables) sont simplement absentes.
 */
export const getVideoThumbnailUrls = onCall(async (request) => {
  requireAccount(request, NO_ANON);

  const ids = sanitizeIds(request.data?.videoIds);
  const urls: Record<string, string> = {};
  if (ids.length === 0) return { urls, expiresAt: Date.now() + THUMB_TTL_MS };

  const db = admin.firestore();
  const snaps = await db.getAll(...ids.map((id) => db.collection("videos").doc(id)));
  let expiresAt = Date.now() + THUMB_TTL_MS;
  await Promise.all(
    snaps.map(async (snap) => {
      if (!snap.exists) return;
      const path = resolveThumbnailPath(snap.data() ?? {});
      if (!path) return;
      try {
        const signed = await signedReadUrl(path, THUMB_TTL_MS);
        if (signed) {
          urls[snap.id] = signed.url;
          expiresAt = Math.min(expiresAt, signed.expiresAt);
        }
      } catch (e) {
        logger.error(`[getVideoThumbnailUrls] signature impossible pour ${path}`, e);
      }
    })
  );
  return { urls, expiresAt };
});
