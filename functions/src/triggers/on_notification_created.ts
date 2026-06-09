import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";

/**
 * À la création d'un document dans `notifications`, envoie une notification push.
 * (Calqué sur le on_create_notification de remplapro.)
 *
 * - `toTopic == true` + `topic`  -> messaging().send({ topic })  → tous les
 *   utilisateurs abonnés au topic (ex. "all").
 * - sinon, si `sendToIds`        -> envoi par token aux users listés
 *   (lecture de `users/{uid}.fcmToken`).
 *
 * Le statut est écrit dans `sendingStatus` (success / error).
 */
export const onNotificationCreated = onDocumentCreated(
  "notifications/{id}",
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const n = snap.data() as Record<string, unknown>;

    const payload = {
      notification: {
        title: (n.title as string) ?? "",
        body: (n.body as string) ?? "",
      },
      data: {
        type: (n.type as string) ?? "",
        metadata: JSON.stringify(n.metadata ?? {}),
      },
      // iOS : pastille rouge sur l'icône de l'app (badge) + son.
      // NB: en broadcast topic, tout le monde reçoit le même chiffre ; iOS
      // n'incrémente pas tout seul (un vrai compteur par user nécessiterait un
      // envoi par token avec le nombre propre à chacun).
      apns: {
        payload: {
          aps: {
            badge: 1,
            sound: "default",
          },
        },
      },
    };

    try {
      if (n.toTopic === true && typeof n.topic === "string" && n.topic) {
        await admin.messaging().send({ topic: n.topic, ...payload });
        logger.log(`[notif] envoyée au topic "${n.topic}"`);
      } else if (Array.isArray(n.sendToIds) && n.sendToIds.length > 0) {
        const tokens: string[] = [];
        for (const uid of n.sendToIds as string[]) {
          const u = await admin.firestore().collection("users").doc(uid).get();
          const t = u.get("fcmToken");
          if (typeof t === "string" && t) tokens.push(t);
        }
        if (tokens.length > 0) {
          await admin.messaging().sendEachForMulticast({ tokens, ...payload });
          logger.log(`[notif] envoyée à ${tokens.length} token(s)`);
        } else {
          logger.warn("[notif] aucun token valide pour sendToIds");
        }
      }

      await snap.ref.update({
        sendingStatus: "success",
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (e) {
      logger.error("[notif] erreur d'envoi", e);
      await snap.ref.update({ sendingStatus: "error" });
    }
  }
);
