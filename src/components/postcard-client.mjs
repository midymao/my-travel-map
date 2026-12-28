import { postcards } from "../data/postcards.mjs";

export async function postcardApi(path, payload, token) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (payload) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`/api/postcards${path}`, {
      method: payload ? "POST" : "GET",
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (response.headers.get("content-type")?.includes("application/json")) {
      const data = await response.json();
      if (response.ok) return data;
      throw Object.assign(new Error(data.error), { retryable: data.retryable });
    }
  } catch (error) {
    if (response) throw error;
  }
  throw new Error("无法连接明信片服务，请稍后再试。");
}

export function renderPostcard(item) {
  const article = document.createElement("article");
  const cover = postcards.find(({ id }) => id === item.cover);
  if (cover) {
    const img = document.createElement("img");
    img.src = cover.image;
    img.alt = cover.title;
    img.loading = "lazy";
    article.append(img);
  }
  const metadata = document.createElement("p");
  metadata.className = "byline";
  const date = document.createElement("time");
  date.dateTime = item.created_at;
  date.textContent = new Date(item.created_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
  metadata.textContent = [cover?.title, item.name || (item.kind === "request" ? null : "匿名旅人")]
    .filter(Boolean).join(" · ");
  metadata.append(" · ", date);
  article.append(metadata);
  if (item.serial) {
    const serial = document.createElement("small");
    serial.textContent = "POSTCARD № " + item.serial;
    article.append(serial);
  }
  if (item.message) {
    const message = document.createElement("p");
    message.className = "letter-text";
    message.textContent = item.message;
    article.append(message);
  }
  return article;
}
