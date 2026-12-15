import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";

import { RESPIRER_ID, RESPIRER_PATH, resolveAudioPath } from "./audio_path";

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
 * Droits IAM requis (une fois, avant le déploiement) : le compte de service
 * qui exécute la fonction (par défaut `<numéro-projet>-compute@developer
 * .gserviceaccount.com` pour les fonctions v2) doit pouvoir signer des blobs :
 * rôle « Créateur de jetons du compte de service »
 * (`roles/iam.serviceAccountTokenCreator`) sur lui-même, et l'API
 * « IAM Service Account Credentials » doit être activée.
 */
export const getAudioUrl = onCall(async (request) => {
  const auth = request.auth;
  if (!auth) {
    throw new HttpsError("unauthenticated", "Connexion requise.");
  }
  const provider = (auth.token.firebase as { sign_in_provider?: string } | undefined)
    ?.sign_in_provider;
  if (provider === "anonymous") {
    throw new HttpsError(
      "permission-denied",
      "Crée ton compte pour écouter les audios."
    );
  }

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
    const file = admin.storage().bucket().file(path);
    const [exists] = await file.exists();
    if (!exists) {
      throw new HttpsError("not-found", "Fichier audio introuvable.");
    }
    const expiresAt = Date.now() + URL_TTL_MS;
    const [url] = await file.getSignedUrl({
      version: "v4",
      action: "read",
      expires: expiresAt,
    });
    return { url, expiresAt };
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.error(`[getAudioUrl] signature impossible pour ${path}`, e);
    throw new HttpsError("internal", "Lecture indisponible pour le moment.");
  }
});
