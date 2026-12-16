import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";

import { RESPIRER_ID, RESPIRER_PATH, resolveAudioPath } from "./audio_path";
import { requireAccount, signedReadUrl } from "./signing";

/** Durée de validité de l'URL signée : 15 minutes. */
const URL_TTL_MS = 15 * 60 * 1000;

/**
 * `getAudioUrl` — renvoie une URL de lecture TEMPORAIRE (signée, 15 min) d'un
 * audio, au lieu du lien Storage public et permanent stocké dans `audios.url`.
 *
 * Entrée  : `{ audioId: string }` — id du document `audios`, ou 'respirer'
 *           pour l'audio de l'écran Respirer.
 * Sortie  : `{ url: string, expiresAt: number }` (ms depuis l'époque).
 *
 * Exige un utilisateur connecté NON anonyme (compte e-mail).
 *
 * Droits IAM requis : voir `signedReadUrl` (signing.ts).
 */
export const getAudioUrl = onCall(async (request) => {
  requireAccount(request, "Crée ton compte pour écouter les audios.");

  const audioId = String(request.data?.audioId ?? "").trim();
  if (!audioId || audioId.includes("/")) {
    throw new HttpsError("invalid-argument", "audioId requis.");
  }

  let path: string | null;
  if (audioId === RESPIRER_ID) {
    path = RESPIRER_PATH;
  } else {
    const snap = await admin.firestore().collection("audios").doc(audioId).get();
    if (!snap.exists) {
      throw new HttpsError("not-found", "Audio introuvable.");
    }
    const data = snap.data() ?? {};
    if (data.disponible === false) {
      throw new HttpsError("failed-precondition", "Audio pas encore disponible.");
    }
    path = resolveAudioPath(data);
  }
  if (!path) {
    throw new HttpsError("failed-precondition", "Fichier audio manquant.");
  }

  try {
    const signed = await signedReadUrl(path, URL_TTL_MS);
    if (!signed) {
      throw new HttpsError("not-found", "Fichier audio introuvable.");
    }
    return signed;
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.error(`[getAudioUrl] signature impossible pour ${path}`, e);
    throw new HttpsError("internal", "Lecture indisponible pour le moment.");
  }
});
