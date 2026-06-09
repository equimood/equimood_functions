import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as logger from "firebase-functions/logger";

/**
 * Proxy Google Places : la clé API reste **côté serveur** (Secret Manager),
 * jamais embarquée dans l'app. Découpé en deux appelables :
 *  - `placesAutocomplete` : prédictions légères au fil de la frappe (peu cher).
 *  - `placeDetails`        : détails d'UN lieu, uniquement à la sélection.
 *
 * Les deux exigent un utilisateur authentifié (session anonyme suffit).
 *
 * Mise en place (une fois) :  firebase functions:secrets:set GOOGLE_MAPS_API_KEY
 */
const googleMapsApiKey = defineSecret("GOOGLE_MAPS_API_KEY");
const PLACES_BASE = "https://maps.googleapis.com/maps/api/place";

export const placesAutocomplete = onCall(
  { secrets: [googleMapsApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Connexion requise.");
    }
    const query = String(request.data?.query ?? "").trim();
    const country = String(request.data?.country ?? "fr");
    const language = String(request.data?.language ?? "fr");
    if (query.length < 3) return { predictions: [] };

    const url =
      `${PLACES_BASE}/autocomplete/json?input=${encodeURIComponent(query)}` +
      `&key=${googleMapsApiKey.value()}` +
      `&language=${language}&components=country:${country}`;

    try {
      const res = await fetch(url);
      if (!res.ok) return { predictions: [] };
      const body = (await res.json()) as {
        status?: string;
        predictions?: Array<Record<string, any>>;
      };
      if (
        body.status &&
        body.status !== "OK" &&
        body.status !== "ZERO_RESULTS"
      ) {
        logger.warn("[places] autocomplete status", body.status);
        return { predictions: [] };
      }
      const predictions = (body.predictions ?? []).map((p) => ({
        placeId: p.place_id ?? "",
        description: p.description ?? "",
        mainText: p.structured_formatting?.main_text ?? null,
        secondaryText: p.structured_formatting?.secondary_text ?? null,
      }));
      return { predictions };
    } catch (e) {
      logger.error("[places] autocomplete", e);
      throw new HttpsError("internal", "Autocomplétion indisponible.");
    }
  }
);

export const placeDetails = onCall(
  { secrets: [googleMapsApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Connexion requise.");
    }
    const placeId = String(request.data?.placeId ?? "");
    const language = String(request.data?.language ?? "fr");
    if (!placeId) {
      throw new HttpsError("invalid-argument", "placeId requis.");
    }

    const url =
      `${PLACES_BASE}/details/json?key=${googleMapsApiKey.value()}` +
      `&place_id=${encodeURIComponent(placeId)}&language=${language}` +
      `&fields=geometry,formatted_address,address_components`;

    try {
      const res = await fetch(url);
      if (!res.ok) throw new HttpsError("internal", "Détails indisponibles.");
      const body = (await res.json()) as { result?: Record<string, any> };
      return { result: body.result ?? null };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("[places] details", e);
      throw new HttpsError("internal", "Détails indisponibles.");
    }
  }
);
