import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

/**
 * Refuse les appels sans utilisateur, ou d'un utilisateur ANONYME : les
 * contenus (audios, vidéos) sont réservés aux comptes (e-mail, Google, Apple).
 */
export function requireAccount(request: CallableRequest, message: string): void {
  const auth = request.auth;
  if (!auth) {
    throw new HttpsError("unauthenticated", "Connexion requise.");
  }
  const provider = (auth.token.firebase as { sign_in_provider?: string } | undefined)
    ?.sign_in_provider;
  if (provider === "anonymous") {
    throw new HttpsError("permission-denied", message);
  }
}

/**
 * URL de lecture signée (v4) d'un fichier Storage, valable [ttlMs].
 * Renvoie `null` si le fichier n'existe pas.
 *
 * Droits IAM requis : le compte de service d'exécution doit avoir le rôle
 * `roles/iam.serviceAccountTokenCreator` sur lui-même, et l'API « IAM Service
 * Account Credentials » doit être activée.
 */
export async function signedReadUrl(
  path: string,
  ttlMs: number
): Promise<{ url: string; expiresAt: number } | null> {
  const file = admin.storage().bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const expiresAt = Date.now() + ttlMs;
  const [url] = await file.getSignedUrl({ version: "v4", action: "read", expires: expiresAt });
  return { url, expiresAt };
}
