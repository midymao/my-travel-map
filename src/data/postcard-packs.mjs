import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { postcards } from "./postcards.mjs";

// Four independent transfers keep the original WebP bytes and overlap decode with download.
export const packs = Array.from({ length: 4 }, (_, index) => {
  const cards = postcards.filter((_, i) => i % 4 === index);
  const images = cards.map(card => readFileSync("public" + card.fullImage));
  const bytes = Buffer.concat(images);
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
  const file = digest + ".bin";
  return { file, bytes, manifest: {
    url: "/postcard-assets/" + file,
    entries: cards.map((card, i) => ({ id: card.id, size: images[i].length })),
  } };
});
