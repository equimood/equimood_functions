import { setGlobalOptions } from "firebase-functions/v2";
import * as admin from "firebase-admin";

admin.initializeApp();

// Toutes les fonctions v2 dans cette région (cf. URL du webhook RevenueCat).
setGlobalOptions({ region: "europe-west1" });

export { revenueCatWebhook } from "./webhook/payment";
export { onNotificationCreated } from "./triggers/on_notification_created";
export { placesAutocomplete, placeDetails } from "./callable/places";
export { deleteAccount } from "./callable/account";
export { getAudioUrl } from "./callable/audio";
export { getVideoUrl, getVideoThumbnailUrls } from "./callable/video";
