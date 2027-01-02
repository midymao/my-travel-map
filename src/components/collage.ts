export async function paintCollage() {
  const image = new Image();
  image.fetchPriority = "high";
  const layout = matchMedia("(orientation: portrait)").matches ? "portrait" : "desktop";
  image.src = "/images/loading-collage-30-" + layout + ".webp";
  await image.decode().catch(() => {});
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
