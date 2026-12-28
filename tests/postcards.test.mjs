import assert from "node:assert/strict";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { createPostcardWorker } from "../src/postcard-worker.mjs";
import { postcards } from "../src/data/postcards.mjs";
import { send163Mail } from "../src/postcard-smtp.mjs";

const origin = "https://travel.example";
const token = "local-test-admin-token";

function setup(t, sendMail = async () => {}, context) {
  const worker = createPostcardWorker(sendMail);
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL("../migrations/0001_postcards.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0002_smtp_delivery.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0003_postcard_stamps.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0004_postcard_numbers.sql", import.meta.url), "utf8"));
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          const statement = sqlite.prepare(sql);
          return {
            first: async () => statement.get(...args),
            all: async () => ({ results: statement.all(...args) }),
            run: async () => ({ meta: statement.run(...args) }),
          };
        },
      };
    },
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  };
  // Cloudflare adds this method to Web Crypto. Node exposes the equivalent separately.
  Object.defineProperty(crypto.subtle, "timingSafeEqual", {
    configurable: true,
    value: (a, b) => timingSafeEqual(new Uint8Array(a), new Uint8Array(b)),
  });
  t.after(() => { delete crypto.subtle.timingSafeEqual; });
  const env = {
    POSTCARDS: db, POSTCARD_ADMIN_TOKEN: token,
    POSTCARD_SITE_URL: origin, SMTP_PASSWORD: "mocked",
  };
  return (path, body, admin = false) => worker.fetch(new Request(`${origin}/api/postcards${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Origin: origin,
      ...(body && { "Content-Type": "application/json" }),
      ...(admin && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  }), env, context);
}

test("new submissions notify the owner once without sharing visitor details", async (t) => {
  const pending = [];
  const mail = t.mock.fn(async () => {});
  const api = setup(t, mail, { waitUntil: task => pending.push(task) });
  const body = {
    id: randomUUID(), kind: "request", cover: postcards[0].id,
    email: "visitor@example.com", note: "private note",
  };
  await api("", body);
  await api("", body);
  await Promise.all(pending);
  assert.equal(mail.mock.callCount(), 1);
  const [notice] = mail.mock.calls[0].arguments;
  assert.equal(notice.to, "midymao@163.com");
  assert.ok(notice.text.includes("/postcards/inbox/"));
  assert.doesNotMatch(JSON.stringify(notice), /visitor@example.com|private note/);
});

test("inbox counts include other categories and rejected replies can be edited", async (t) => {
  const send = t.mock.fn(async () => {
    if (send.mock.callCount() === 0) throw new Error("rejected");
  });
  const api = setup(t, send);
  const id = randomUUID();
  const cover = postcards[0].id;
  await api("", { id, kind: "request", cover, email: "visitor@example.com" });
  await api("", { id: randomUUID(), kind: "message", cover, message: "hello", publish: true });
  const inbox = async filter => (await api("/inbox?filter=" + filter, undefined, true)).json();
  const before = await inbox("reply");
  assert.equal(before.items.length, 1);
  assert.equal(before.counts.todo, 2);
  assert.equal(before.counts.review, 1);
  const reply = text => api(`/inbox/${id}/reply`, { reply: text }, true);
  assert.equal((await (await reply("first")).json()).retryable, true);
  assert.equal((await reply("edited")).status, 200);
  const done = await inbox("done");
  assert.equal(done.items[0].reply, "edited");
  assert.equal(done.counts.todo, 1);
});

test("board displays only approved visitor postcards and never exposes applicant emails", async (t) => {
  const api = setup(t);
  const privateId = randomUUID();
  const pendingId = randomUUID();
  const cover = postcards[0].id;
  assert.equal((await api("", { id: privateId, kind: "message", cover, message: "private" })).status, 201);
  assert.equal((await api("", { id: pendingId, kind: "message", cover, message: "public", publish: true })).status, 201);
  assert.equal((await api("", { id: randomUUID(), kind: "request", cover, email: "visitor@example.com", publish: true })).status, 201);
  assert.equal((await api("/inbox")).status, 401);
  assert.equal((await (await api("/inbox", undefined, true)).json()).items.length, 3);
  assert.deepEqual((await (await api("/board")).json()).items, []);
  assert.equal((await api(`/inbox/${privateId}/visibility`, { visibility: "public" }, true)).status, 409);
  assert.equal((await api(`/inbox/${pendingId}/visibility`, { visibility: "public" }, true)).status, 200);
  const board = await (await api("/board")).json();
  assert.deepEqual(board.items.map(({ id, message }) => [id, message]), [[pendingId, "public"]]);
  assert.equal(Object.hasOwn(board.items[0], "email"), false);
  assert.equal(board.items[0].serial, "000002");
  assert.equal((await api(`/inbox/${pendingId}/visibility`, { visibility: "private" }, true)).status, 200);
  assert.deepEqual((await (await api("/board")).json()).items, []);
});

test("submission and station owner reply retries do not send duplicate postcards", async (t) => {
  const sendEmail = t.mock.fn(async (sent, password) => {
    assert.equal(password, "mocked");
    assert.equal(sent.to, "visitor@example.com");
    assert.ok(sent.html.includes(postcards[0].image));
    assert.ok(sent.html.includes("&lt;你好&gt;"));
    assert.match(sent.html, /POSTCARD № 000001/);
    assert.match(sent.text, /POSTCARD № 000001/);
  });
  const api = setup(t, sendEmail);
  const id = randomUUID();
  const body = { id, kind: "request", cover: postcards[0].id, email: "visitor@example.com" };
  const first = await api("", body);
  const retry = await api("", body);
  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal((await first.json()).serial, "000001");
  assert.equal((await retry.json()).serial, "000001");
  assert.equal((await (await api("/inbox", undefined, true)).json()).items[0].serial, "000001");
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await api(`/inbox/${id}/reply`, { reply: "<你好>" }, true)).status, 200);
  }
  assert.equal(sendEmail.mock.callCount(), 1);
});

test("SMTP uses TLS and authorization code, accepts fragmented replies and emits UTF-8 MIME", async () => {
  const writes = [];
  const replies = ["220 ready", "250-smtp", "250 AUTH LOGIN", "334 user", "334 pass",
    "235 accepted", "250 sender", "250 recipient", "354 content", "250 queued"].join("\r\n") + "\r\n";
  let closed = false;
  const connect = (address, options) => {
    assert.deepEqual(address, { hostname: "smtp.163.com", port: 465 });
    assert.equal(options.secureTransport, "on");
    return {
      opened: Promise.resolve(), closed: Promise.resolve(),
      close: async () => { closed = true; },
      readable: new ReadableStream({
        start(controller) {
          for (const char of replies) controller.enqueue(new TextEncoder().encode(char));
          controller.close();
        },
      }),
      writable: new WritableStream({
        write(bytes) { writes.push(new TextDecoder().decode(bytes)); },
      }),
    };
  };
  await send163Mail({ id: randomUUID(), to: "test@example.com", subject: "旅行明信片",
    text: "你好", html: "<p>你好</p>" }, "test-authorization", connect);
  assert.equal(writes[3], btoa("test-authorization") + "\r\n");
  assert.ok(writes.includes("MAIL FROM:<midymao@163.com>\r\n"));
  assert.ok(writes.at(-1).includes("multipart/alternative"));
  assert.ok(writes.at(-1).includes(btoa(String.fromCharCode(...new TextEncoder().encode("你好")))));
  assert.equal(closed, true);
});

test("unconfirmed SMTP acceptance blocks retries until delivery is checked", async (t) => {
  const send = t.mock.fn(async () => { throw Object.assign(new Error("lost connection"), { uncertain: true }); });
  const api = setup(t, send);
  const id = randomUUID();
  await api("", { id, kind: "request", cover: postcards[0].id, email: "visitor@example.com" });
  const failed = await api(`/inbox/${id}/reply`, { reply: "你好" }, true);
  assert.equal(failed.status, 502);
  assert.equal((await failed.json()).retryable, false);
  assert.equal((await api(`/inbox/${id}/reply`, { reply: "修改后的回信" }, true)).status, 409);
  assert.equal(send.mock.callCount(), 1);
});
