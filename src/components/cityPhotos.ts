const mobile = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
const version = "?v=20261227";

async function decode(image: HTMLImageElement, url: string) {
  image.src = url;
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error("Photo timeout")), 8000);
  });
  try {
    await Promise.race([image.decode(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// The same request serves preloading, drag previews and the visible card.
export function loadPhoto(source: string, foreground: boolean) {
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = foreground ? "high" : "low";
  const folder = mobile ? "_mobile" : "_cards";
  const variant = source.replace("/places/", "/places/" + folder + "/").replace(/\.[^./]+$/, ".webp");
  const entry = { image, ready: false, done: Promise.resolve() };
  entry.done = decode(image, variant + version)
    .catch(() => decode(image, source + version))
    .then(() => { entry.ready = true; })
    .catch(() => { image.removeAttribute("src"); });
  return entry;
}
