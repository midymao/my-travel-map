import type { PlaceImage } from "../data/placeImages";

interface Stop { id: string; image: PlaceImage | null }
const prepared = new Map<string, HTMLImageElement>();
const mobile = matchMedia("(max-width: 760px), (pointer: coarse)").matches;

function newPhoto(source: string) {
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  const folder = mobile ? "_mobile" : "_cards";
  image.src = source.replace("/places/", "/places/" + folder + "/").replace(/\.[^./]+$/, ".webp") + "?v=20261227";
  return image;
}

export function takePhoto(source: string) {
  const image = prepared.get(source) ?? newPhoto(source);
  prepared.delete(source);
  return image;
}

export async function preparePhotos() {
  const root = document.querySelector<HTMLElement>("[data-globe-root]")!;
  const countries: { cities: Stop[] }[] = JSON.parse(root.dataset.countries!);
  const first = new Set(countries.map(({cities}) => cities.find(c => c.id === "sydney") ?? cities[0]));
  const queue = countries.flatMap(c => c.cities).filter(c => c.image)
    .sort((a,b) => Number(first.has(b)) - Number(first.has(a)));
  async function worker() {
    while (queue.length) {
      const city = queue.shift()!;
      const src = city.image!.src;
      const image = newPhoto(src);
      prepared.set(src, image);
      try {
        if (first.has(city)) await image.decode();
        else if (!image.complete) await new Promise<void>(resolve => {
          image.onload = image.onerror = () => resolve();
        });
      } catch {
        prepared.delete(src);
      }
    }
  }
  // Count navigation, collage and script time toward the ten-second budget.
  await Promise.race([
    Promise.all(Array.from({length: mobile ? 2 : 4}, worker)),
    new Promise(resolve => setTimeout(resolve, Math.max(0, 9400 - performance.now())))
  ]);
}
