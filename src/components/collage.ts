export async function paintCollage() {
  const image = new Image();
  image.fetchPriority = "high";
  const layout = matchMedia("(orientation: portrait)").matches ? "portrait" : "desktop";
  image.src = "/images/loading-collage-30-" + layout + ".webp";
  await Promise.race([
    image.decode().catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 1800))
  ]);
  await new Promise<void>(resolve => {
    const timer = setTimeout(resolve, 150);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    }));
  });
}
