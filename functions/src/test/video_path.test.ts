// Tests de la logique pure de getVideoUrl / getVideoThumbnailUrls.
import { test } from "node:test";
import * as assert from "node:assert/strict";

import { resolveAudioPath, storagePathFromValue } from "../callable/audio_path";
import {
  MAX_THUMBNAILS,
  isAllowedVideoPath,
  resolveThumbnailPath,
  resolveVideoPath,
  sanitizeIds,
} from "../callable/video_path";

const BASE = "https://firebasestorage.googleapis.com/v0/b/equimood-c96f1.firebasestorage.app/o/";
const VIDEO_URL = BASE + "videos%2Fmathilde.mp4?alt=media&token=abc";
const THUMB_URL = BASE + "videos%2Fthumbnails%2Fmathilde.jpg?alt=media&token=def";

test("valeur de champ : URL de téléchargement ou simple chemin", () => {
  assert.equal(storagePathFromValue(VIDEO_URL), "videos/mathilde.mp4");
  assert.equal(storagePathFromValue("videos/a.mp4"), "videos/a.mp4");
  assert.equal(storagePathFromValue("/videos/a.mp4"), "videos/a.mp4");
  assert.equal(storagePathFromValue(""), null);
  assert.equal(storagePathFromValue(42), null);
});

test("audio : chemin brut accepté dans url (CMS sans lien permanent)", () => {
  assert.equal(resolveAudioPath({ url: "audios/x.mp3" }), "audios/x.mp3");
});

test("vidéo : depuis videoUrl (lien du CMS ou chemin), videoPath prioritaire", () => {
  assert.equal(resolveVideoPath({ videoUrl: VIDEO_URL }), "videos/mathilde.mp4");
  assert.equal(resolveVideoPath({ videoUrl: "videos/b.mp4" }), "videos/b.mp4");
  assert.equal(resolveVideoPath({ videoPath: "videos/c.mp4", videoUrl: VIDEO_URL }), "videos/c.mp4");
  assert.equal(resolveVideoPath({}), null);
});

test("miniature : depuis thumbnailUrl, sous videos/thumbnails", () => {
  assert.equal(resolveThumbnailPath({ thumbnailUrl: THUMB_URL }), "videos/thumbnails/mathilde.jpg");
  assert.equal(resolveThumbnailPath({ thumbnailUrl: "" }), null);
});

test("refuse ce qui sort du dossier videos/", () => {
  assert.equal(resolveVideoPath({ videoUrl: "audios/x.mp3" }), null);
  assert.equal(resolveVideoPath({ videoUrl: "videos/../users/u/p.jpg" }), null);
  assert.equal(resolveThumbnailPath({ thumbnailUrl: "users/u/photo.jpg" }), null);
  assert.equal(isAllowedVideoPath("videos/"), false);
  assert.equal(isAllowedVideoPath("videos/thumbnails/"), false);
});

test("ids nettoyés, dédoublonnés et bornés", () => {
  assert.deepEqual(sanitizeIds(["a", " a ", "", "b/c", 3, "d"]), ["a", "d"]);
  assert.deepEqual(sanitizeIds("a"), []);
  const many = Array.from({ length: 150 }, (_, i) => `v${i}`);
  assert.equal(sanitizeIds(many).length, MAX_THUMBNAILS);
});
