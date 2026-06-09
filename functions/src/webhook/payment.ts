import { onRequest } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";


export const revenueCatWebhook = onRequest(async (req, res) => {
  const expected = process.env.REVENUECAT_WEBHOOK_TOKEN;
  if (expected) {
    const auth = req.get("Authorization") ?? "";
    if (auth !== expected && auth !== `Bearer ${expected}`) {
      logger.warn("[RevenueCat] Webhook refusé (Authorization invalide)");
      res.status(401).send("unauthorized");
      return;
    }
  }

  try {
    const event = (req.body && req.body.event) || {};
    const type: string = event.type;
    const productId: string | null = event.product_id ?? null;
    const appUserId: string | undefined = event.app_user_id;
    const expirationMs: number | null = event.expiration_at_ms ?? null;

    logger.log("[RevenueCat] event", { type, appUserId, productId });

    if (!appUserId) {
      res.status(200).send("no_app_user_id");
      return;
    }

    const userRef = admin.firestore().collection("users").doc(appUserId);
    const base = {
      subscriptionStatus: type,
      subscriptionUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    switch (type) {
      case "INITIAL_PURCHASE":
      case "RENEWAL":
      case "UNCANCELLATION":
      case "TRANSFER":
      case "NON_RENEWING_PURCHASE":
        logger.log("[RevenueCat] premium = true ::", type);
        await userRef.set(
          { ...base, premium: true, productId, expireAt: expirationMs },
          { merge: true }
        );
        break;

  
      case "CANCELLATION":
      case "EXPIRATION":
      case "PRODUCT_CHANGE":
        logger.log("[RevenueCat] premium = false ::", type);
        await userRef.set({ ...base, premium: false }, { merge: true });
        break;

      default:
        logger.warn("[RevenueCat] type d'event inconnu", type);
        res.status(200).send("unknown_event_type");
        return;
    }

    res.status(200).send("success");
  } catch (e) {
    logger.error("[RevenueCat] erreur webhook", e);
    res.status(500).send("error");
  }
});
