// One retry action wakes all currently failed downloads, preserving successful ones.
const pending = new Set<string>();
const retry = document.querySelector<HTMLButtonElement>("[data-map-loading] [data-load-retry]")!;
const detail = document.querySelector<HTMLElement>("[data-map-loading] [data-load-detail]")!;

function waitForRetry(label: string) {
  retry.dataset.resource = "";
  pending.add(label);
  detail.textContent = "加载失败 · " + [...pending].join("、");
  retry.hidden = false;
  return new Promise<void>(resolve => {
    const resume = () => {
      window.removeEventListener("online", resume);
      retry.removeEventListener("click", resume);
      pending.delete(label);
      if (!pending.size) {
        delete retry.dataset.resource;
        retry.hidden = true;
        detail.textContent = "正在重新加载地图…";
      }
      resolve();
    };
    retry.addEventListener("click", resume);
    window.addEventListener("online", resume);
  });
}

export async function mapResource<T>(label: string, url: string, load: (src: string, signal: AbortSignal) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8500);
    try {
      const src = attempt ? url + "?retry=" + Date.now() : url;
      return await Promise.race([
        load(src, controller.signal),
        new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(Error(label)), {once:true}))
      ]);
    } catch (error) {
      console.warn(label, error);
      clearTimeout(timeout);
      if (attempt > 0) await waitForRetry(label);
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function mapJSON(label: string, url: string) {
  return mapResource(label, url, async (src, signal) => {
    const response = await fetch(src, { signal });
    if (!response.ok) throw Error(String(response.status));
    return response.json();
  });
}
