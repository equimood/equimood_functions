# EquiMood — Cloud Functions

Functions Firebase (TypeScript, node 22, région `europe-west1`) du projet
`equimood-c96f1`. Contient le **webhook RevenueCat** qui synchronise le statut
d'abonnement dans Firestore.

## Webhook RevenueCat

`revenueCatWebhook` (`functions/src/webhook/payment.ts`) :
- reçoit les events RevenueCat (`INITIAL_PURCHASE`, `RENEWAL`, `CANCELLATION`,
  `EXPIRATION`, …) ;
- met à jour `users/{app_user_id}` : `premium` (bool), `subscriptionStatus`,
  `productId`, `expireAt`, `subscriptionUpdatedAt` ;
- `app_user_id` = l'uid Firebase (l'app fait `Purchases.logIn(uid)`).

## Installer / déployer

```bash
cd functions && npm install && cd ..
firebase deploy --only functions          # (login firebase OU GOOGLE_APPLICATION_CREDENTIALS)
```

URL après déploiement :
`https://europe-west1-equimood-c96f1.cloudfunctions.net/revenueCatWebhook`

## ⚠️ Prérequis

1. **Forfait Blaze** sur `equimood-c96f1` (obligatoire pour déployer des
   Functions).
2. **Secret du webhook** (recommandé) : choisis un token, puis
   ```bash
   firebase functions:secrets:set REVENUECAT_WEBHOOK_TOKEN   # ou variable d'env
   ```
   et mets la **même** valeur dans RevenueCat → Integrations → Webhook →
   *Authorization header*. (Sans secret, le webhook accepte toutes les requêtes.)
3. **Dashboard RevenueCat** :
   - app iOS avec la clé publique `appl_SpRLmDUrSrKBzQjVBeVobfAimmR` ;
   - Offerings + Packages (mensuel / annuel) + un Entitlement (ex. `premium`) ;
   - produits liés dans **App Store Connect** ;
   - **Webhook URL** = l'URL ci-dessus.

## Règle Firestore

L'utilisateur lit son propre statut ; seul le backend (admin) écrit `premium`.
Dans `match /users/{uid}` (déjà existant), garde l'écriture côté serveur :
le webhook utilise l'admin SDK et **ignore les règles**, donc aucune règle
supplémentaire n'est nécessaire pour qu'il écrive. Assure-toi juste que l'app
peut **lire** `users/{uid}` (déjà le cas).
# equimood_functions
