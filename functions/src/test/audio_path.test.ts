// Tests de la logique pure de getAudioUrl — `npm test` (node --test, sans
// dépendance supplémentaire).
import { test } from "node:test";
import * as assert from "node:assert/strict";

import {
  isAllowedAudioPath,
  resolveAudioPath,
  storagePathFromDownloadUrl,
} from "../callable/audio_path";

const URL_CMS =
  "https://firebasestorage.googleapis.com/v0/b/equimood-c96f1.firebasestorage.app" +
  "/o/audios%2Fkldg8_ne_plus_subir.mp3?alt=media&token=abc";

test("chemin déduit d'une URL de téléchargement", () => {
  assert.equal(storagePathFromDownloadUrl(URL_CMS), "audios/kldg8_ne_plus_subir.mp3");
});

test("URL hors format → null", () => {
  assert.equal(storagePathFromDownloadUrl("https://exemple.fr/x.mp3"), null);
  assert.equal(storagePathFromDownloadUrl("pas une url"), null);
});

test("storagePath prioritaire sur url", () => {
  assert.equal(
    resolveAudioPath({ storagePath: "audios/a.mp3", url: URL_CMS }),
    "audios/a.mp3"
  );
});

test("repli sur url si storagePath absent ou vide", () => {
  assert.equal(resolveAudioPath({ storagePath: "", url: URL_CMS }), "audios/kldg8_ne_plus_subir.mp3");
  assert.equal(resolveAudioPath({ url: URL_CMS }), "audios/kldg8_ne_plus_subir.mp3");
});

test("refuse ce qui sort du dossier audios/", () => {
  assert.equal(resolveAudioPath({ storagePath: "users/u1/photo.jpg" }), null);
  assert.equal(resolveAudioPath({ storagePath: "audios/../users/x" }), null);
  assert.equal(isAllowedAudioPath("audios/"), false);
  assert.equal(resolveAudioPath({}), null);
});
