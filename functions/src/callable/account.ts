import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import * as logger from "firebase-functions/logger";

/**
 * Suppression de compte (RGPD + exigence App Store) : efface TOUTES les données
 * de l'utilisateur authentifié côté serveur (droits admin, donc pas de souci de
 * permissions ni de « recent login »), puis le compte Auth.
 *
 * Ordre : Storage → Firestore (`seances`, `echeances`, `users/{uid}` et ses
 * sous-collections, dont `likes`) → Auth.
 * L'Auth est supprimé EN DERNIER : si une étape échoue avant, l'utilisateur
 * reste connecté et peut relancer la suppression.
 *
 * Note : un abonnement App Store actif n'est PAS résilié ici (géré par Apple) ;
 * l'app invite l'utilisateur à le faire dans ses réglages.
 */
export const deleteAccount = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError("unauthenticated", "Connexion requise.");
  }

  const db = admin.firestore();
  const bucket = admin.storage().bucket();

  try {
    // 1. Storage : tous les fichiers sous users/{uid}/ (photo de profil, etc.).
    await bucket.deleteFiles({ prefix: `users/${uid}/` });

    // 2. Firestore : documents possédés par l'utilisateur, puis son doc user.
    await deleteByUserId(db, "seances", uid);
    await deleteByUserId(db, "echeances", uid);
    // recursiveDelete : supprime aussi les sous-collections (ex. les favoris
    // `users/{uid}/likes`), qu'un simple delete() laisserait orphelines.
    await db.recursiveDelete(db.collection("users").doc(uid));

    // 3. Auth : en dernier.
    await admin.auth().deleteUser(uid);

    logger.info(`[deleteAccount] compte ${uid} supprimé`);
    return { ok: true };
  } catch (e) {
    logger.error(`[deleteAccount] échec pour ${uid}`, e);
    throw new HttpsError("internal", "La suppression a échoué.");
  }
});

/** Supprime par lots (500 = limite WriteBatch) les docs de [collection]
 *  dont le champ `userId` vaut [uid]. */
async function deleteByUserId(
  db: admin.firestore.Firestore,
  collection: string,
  uid: string
): Promise<void> {
  const snap = await db.collection(collection).where("userId", "==", uid).get();
  if (snap.empty) return;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 500) {
    const batch = db.batch();
    for (const d of docs.slice(i, i + 500)) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}
