import { postcards } from "./data/postcards.mjs";
import { send163Mail, sender } from "./postcard-smtp.mjs";

const covers = new Map(postcards.map((cover) => [cover.id, cover]));
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});
const fail = (error, status) => json({ error }, status);
const clean = (value) => typeof value === "string" ? value.trim() : "";
const uuid = /^[0-9a-f-]{36}$/i;
const html = (value) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

async function readBody(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 8192) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const value = JSON.parse(body + decoder.decode());
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

async function isAdmin(request, secret) {
  const token = request.headers.get("authorization");
  if (!secret || !token?.startsWith("Bearer ") || token.length > 512) return false;
  const encoder = new TextEncoder();
  const supplied = await crypto.subtle.digest("SHA-256", encoder.encode(token.slice(7)));
  const expected = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.timingSafeEqual(supplied, expected);
}

async function submit(request, env, body, notify) {
  const { kind, cover, id } = body;
  if (!covers.has(cover) || typeof id !== "string" || !uuid.test(id) ||
      !["request", "message"].includes(kind)) return fail("请选择一张明信片。", 400);
  const email = kind === "request" ? clean(body.email) : null;
  const name = kind === "message" ? clean(body.name) : null;
  const message = kind === "message" ? clean(body.message) : clean(body.note) || null;
  const visibility = kind === "message" && body.publish === true ? "pending" : "private";
  if (email !== null && (email.length > 254 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email))) {
    return fail("请输入有效的邮箱地址。", 400);
  }
  if (kind === "message" && (!message || message.length > 200 || name.length > 32)) {
    return fail("正文限 1–200 字，署名最多 32 字。", 400);
  }
  if (kind === "request" && message && message.length > 800) return fail("留言最多 800 字。", 400);
  const db = env.POSTCARDS;
  if (await db.prepare("SELECT id FROM postcards WHERE id = ?").bind(id).first()) return json({ ok: true });
  const hour = Math.floor(Date.now() / 3_600_000);
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const visitor = Array.from(new Uint8Array(await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(`${env.POSTCARD_ADMIN_TOKEN}/${hour}/${ip}`),
  )), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const [,, saved] = await db.batch([
    db.prepare("DELETE FROM postcard_limits WHERE hour < ?").bind(hour - 1),
    db.prepare(`INSERT INTO postcard_limits VALUES (?, ?, 1)
      ON CONFLICT(visitor, hour) DO UPDATE SET total = total + 1 WHERE total < 6`).bind(visitor, hour),
    db.prepare(`INSERT OR IGNORE INTO postcards (id, cover, kind, email, name, message, visibility, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`)
      .bind(id, cover, kind, email, name, message, visibility, new Date().toISOString()),
  ]);
  if (!saved.meta.changes) {
    if (!await db.prepare("SELECT id FROM postcards WHERE id = ?").bind(id).first()) {
      return fail("提交次数过多，请稍后再试。", 429);
    }
    return json({ ok: true });
  }
  notify(id, kind === "request" ? "索取申请" : visibility === "pending" ? "待审核明信片" : "私人来信");
  return json({ ok: true }, 201);
}

async function notifyOwner(env, sendMail, id, type) {
  const inbox = new URL("/postcards/inbox/", env.POSTCARD_SITE_URL);
  if (inbox.protocol !== "https:") return;
  await sendMail({
    id: "notice-" + id,
    to: sender,
    subject: "Midy's Adventure · 新" + type,
    text: "收到一份" + type + "。打开站长收件箱：" + inbox.href,
    html: `<p>收到一份${type}。</p><a href="${html(inbox.href)}">打开站长收件箱</a>`,
  }, env.SMTP_PASSWORD);
}

const inboxFilters = {
  todo: "(kind = 'request' AND replied_at IS NULL OR visibility = 'pending')",
  reply: "kind = 'request' AND replied_at IS NULL",
  review: "visibility = 'pending'",
  private: "kind = 'message' AND visibility = 'private'",
  done: "(replied_at IS NOT NULL OR visibility = 'public')",
  all: "1",
};

async function list(db, url, admin) {
  const before = url.searchParams.get("before");
  const fields = admin ? "id, cover, kind, email, name, message, visibility, created_at, replied_at, reply, send_state"
    : "id, cover, name, message, created_at, reply, (SELECT COUNT(*) FROM postcard_stamps WHERE postcard = postcards.id) AS likes";
  const filters = admin ? [] : ["visibility = 'public'"];
  let args = [];
  const size = admin ? 24 : 16;
  let counts;
  if (admin) {
    const filter = url.searchParams.get("filter") || "all";
    if (!Object.hasOwn(inboxFilters, filter)) return fail("无效的收件箱分类。", 400);
    filters.push(inboxFilters[filter]);
    const totals = Object.entries(inboxFilters).map(([key, condition]) =>
      `COUNT(CASE WHEN ${condition} THEN 1 END) AS "${key}"`);
    counts = await db.prepare(`SELECT ${totals.join(", ")} FROM postcards`).bind().first();
  }
  if (!admin && url.searchParams.get("city")) {
    filters.push("cover = ?");
    args.push(url.searchParams.get("city"));
  }
  if (before) {
    const [date, id] = before.split("|");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) || !uuid.test(id ?? "")) {
      return fail("无效的分页位置。", 400);
    }
    filters.push("(created_at, id) < (?, ?)");
    args.push(date, id);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const { results } = await db.prepare(`SELECT ${fields} FROM postcards ${where}
    ORDER BY created_at DESC, id DESC LIMIT ${size + 1}`).bind(...args).all();
  const items = results.slice(0, size);
  const last = items.at(-1);
  return json({ items, counts, next: results.length > size ? `${last.created_at}|${last.id}` : null });
}

// Temporary, authenticated comparison for the original Vienna reply only.
async function compareVienna(env, id, sendMail) {
  if (id !== "7cb733ef-2ffa-4f1b-a175-ab74881894df") return fail("此回信不适用。", 403);
  const item = await env.POSTCARDS.prepare(`SELECT id FROM postcards
    WHERE id = ? AND kind = 'request' AND cover = 'vienna' AND email = 'midymao@gmail.com'
    AND reply = '收到' AND send_state = 'sent' AND replied_at IS NOT NULL`).bind(id).first();
  if (!item) return fail("原信不匹配。", 409);
  const key = "comparison-" + id;
  const claim = await env.POSTCARDS.prepare(`INSERT INTO postcard_limits (visitor, hour, total)
    SELECT ?, ?, 1 WHERE NOT EXISTS (SELECT 1 FROM postcard_limits WHERE visitor = ?)`)
    .bind(key, Math.floor(Date.now() / 3600000) + 24, key).run();
  if (!claim.meta.changes) return fail("已尝试发送，请检查 Gmail。", 409);
  const image = "https://midy-travel-map.pages.dev/images/postcards/vienna.webp";
  const greeting = "你好，你在 Midy's Adventure 选了「维也纳」这张明信片。这是我写给你的回信。";
  try {
    await sendMail({
      id: "comparison-" + id,
      to: "midymao@gmail.com",
      subject: "你选的维也纳明信片 · Midy 的回信",
      text: `${greeting}\n\n收到\n\nMidy\n\n明信片封面：${image}`,
      html: `<p>${html(greeting)}</p><p style="white-space:pre-wrap">收到</p><p>Midy</p><a href="${image}">查看明信片封面</a>`,
    }, env.SMTP_PASSWORD);
    return json({ ok: true });
  } catch (error) {
    return fail(error.uncertain ? "投递待确认，请检查 Gmail。" : "发送失败。" + (error.smtpDiagnostic || ""), 502);
  }
}

async function replyToRequest(env, id, body, sendMail) {
  const reply = clean(body.reply);
  if (!reply || reply.length > 1500) return fail("请填写 1–1500 字的回信。", 400);
  if (!env.SMTP_PASSWORD || !env.POSTCARD_SITE_URL) {
    return fail("请先配置邮件服务。", 503);
  }
  const coverUrl = new URL("/", env.POSTCARD_SITE_URL);
  if (coverUrl.protocol !== "https:") return fail("请配置 HTTPS 网站地址。", 503);
  const db = env.POSTCARDS;
  const item = await db.prepare("SELECT * FROM postcards WHERE id = ? AND kind = 'request'").bind(id).first();
  if (!item) return fail("找不到这条申请。", 404);
  if (item.replied_at) return json({ ok: true });
  const cover = covers.get(item.cover);
  if (!cover) return fail("找不到这张明信片封面。", 404);
  if (item.send_state === "sending" || item.send_state === "uncertain") {
    return fail("这封回信正在发送或投递结果待确认，请先核查邮箱，避免重复寄送。", 409);
  }
  // Claim the request atomically before contacting SMTP.
  const image = new URL(cover.image, coverUrl).href;
  const greeting = `你好，你在 Midy's Adventure 选了「${cover.title}」这张明信片。这是我写给你的回信。`;
  const claimed = await db.prepare(`UPDATE postcards SET send_state = 'sending', reply = ?
    WHERE id = ? AND send_state = 'ready' AND replied_at IS NULL RETURNING id`).bind(reply, id).first();
  if (!claimed) return fail("这封回信正在处理，请刷新收件箱。", 409);
  try {
    await sendMail({
      id,
      to: item.email,
      subject: `你选的${cover.title}明信片 · Midy 的回信`,
      text: `${greeting}\n\n${reply}\n\nMidy\n\n明信片封面：${image}`,
      html: [
        `<p>${html(greeting)}</p>`,
        `<p style="white-space:pre-wrap">${html(reply)}</p>`,
        "<p>Midy</p>",
        `<img width="560" style="width:100%;max-width:560px;height:auto" src="${html(image)}" alt="${html(cover.title)}明信片封面">`,
      ].join(""),
    }, env.SMTP_PASSWORD);
  } catch (error) {
    await db.prepare("UPDATE postcards SET send_state = ? WHERE id = ?")
      .bind(error.uncertain ? "uncertain" : "ready", id).run();
    return json({
      error: error.uncertain
        ? "投递结果待确认，请先核查邮箱。系统已暂停重发，避免重复寄送。"
        : `163 邮箱发信失败，${error.smtpDiagnostic || "邮件服务初始化失败"}。回信已保存，可修改后重试。`,
      retryable: !error.uncertain,
    }, 502);
  }
  await db.prepare("UPDATE postcards SET replied_at = ?, send_state = 'sent' WHERE id = ?")
    .bind(new Date().toISOString(), id).run();
  return json({ ok: true });
}

export function createPostcardWorker(sendMail = send163Mail) {
return {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path !== "/api/postcards" && !path.startsWith("/api/postcards/")) return env.ASSETS.fetch(request);
    try {
      const admin = path === "/api/postcards/inbox" || path.startsWith("/api/postcards/inbox/");
      if (admin && !await isAdmin(request, env.POSTCARD_ADMIN_TOKEN)) return fail("管理密钥无效。", 401);
      if (!env.POSTCARDS || !env.POSTCARD_ADMIN_TOKEN) return fail("明信片服务尚未启用。", 503);
      if (request.method === "GET") {
        if (path === "/api/postcards/board" || path === "/api/postcards/inbox") {
          return await list(env.POSTCARDS, url, admin);
        }
      }
      if (request.method === "POST") {
        if (request.headers.get("origin") !== url.origin) return fail("请在本站提交。", 403);
        const body = await readBody(request);
        if (!body) return fail("提交内容无效或过长。", 400);
        if (path === "/api/postcards") {
          return await submit(request, env, body, (id, type) => {
            if (!context?.waitUntil || !env.SMTP_PASSWORD || !env.POSTCARD_SITE_URL) return;
            context.waitUntil(notifyOwner(env, sendMail, id, type).catch(() => {
              console.warn("Postcard notification failed");
            }));
          });
        }
        const stamp = path.match(/^\/api\/postcards\/board\/([0-9a-f-]{36})\/stamp$/i);
        if (stamp) {
          const visitor = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.POSTCARD_ADMIN_TOKEN + "/stamp/" + (request.headers.get("cf-connecting-ip") ?? "local")));
          await env.POSTCARDS.prepare("INSERT OR IGNORE INTO postcard_stamps SELECT id, ? FROM postcards WHERE id = ? AND visibility = 'public' AND kind = 'message'").bind(visitor,stamp[1]).run();
          const count = await env.POSTCARDS.prepare("SELECT (SELECT COUNT(*) FROM postcard_stamps WHERE postcard = postcards.id) AS likes FROM postcards WHERE id = ? AND visibility = 'public'").bind(stamp[1]).first();
          return count ? json(count) : fail("明信片已撤下。",404);
        }
        const match = path.match(/^\/api\/postcards\/inbox\/([0-9a-f-]{36})\/(visibility|reply|wall-reply|compare)$/i);
        if (admin && match) {
          const [, id, action] = match;
          if (action === "compare") return await compareVienna(env, id, sendMail);
          if (action === "wall-reply") {
            const reply = clean(body.reply);
            if (!reply || reply.length > 1500) return fail("请填写 1–1500 字回复。",400);
            const result = await env.POSTCARDS.prepare("UPDATE postcards SET reply = ? WHERE id = ? AND kind = 'message' AND visibility = 'public'").bind(reply,id).run();
            return result.meta.changes ? json({ok:true}) : fail("请先公开明信片。",409);
          }
          if (action === "reply") return await replyToRequest(env, id, body, sendMail);
          if (!["public", "private"].includes(body.visibility)) return fail("审核操作无效。", 400);
          const result = await env.POSTCARDS.prepare(`UPDATE postcards SET visibility = ?
            WHERE id = ? AND kind = 'message' AND visibility IN ('pending', 'public')`)
            .bind(body.visibility, id).run();
          return result.meta.changes ? json({ ok: true }) : fail("这条来信无法公开或撤下。", 409);
        }
      }
      return fail("找不到此操作。", 404);
    } catch {
      return fail("明信片服务暂时不可用，请稍后重试。", 500);
    }
  },
};
}

export default createPostcardWorker();
