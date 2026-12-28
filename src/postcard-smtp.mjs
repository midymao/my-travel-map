export const sender = "midymao@163.com";
const base64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const wrapped = (text) => base64(text).match(/.{1,76}/g).join("\r\n");
const subjectHeader = (text) => Array.from(text).join("").match(/.{1,10}/gu)
  .map((part) => `=?UTF-8?B?${base64(part)}?=`).join("\r\n ");

export async function send163Mail(mail, password, connectSocket) {
  if (!connectSocket) {
    const { connect } = await import("cloudflare:sockets");
    connectSocket = connect;
  }
  if (!/^[^\s@,<>\r\n]+@[^\s@,<>\r\n]+\.[^\s@,<>\r\n]+$/.test(mail.to)) {
    throw new Error("Invalid recipient");
  }
  const socket = connectSocket({ hostname: "smtp.163.com", port: 465 }, { secureTransport: "on" });
  socket.closed.catch(() => {});
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let uncertain = false;
  let stage = "连接";
  let rejection;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("SMTP timeout"));
      void socket.close().catch(() => {});
    }, 20000);
  });
  async function response(expected) {
    let code;
    for (let lines = 0; lines < 100; lines++) {
      while (!buffer.includes("\r\n")) {
        const chunk = await reader.read();
        if (chunk.done) throw new Error("SMTP connection closed");
        buffer += decoder.decode(chunk.value, { stream: true });
        if (buffer.length > 65536) throw new Error("SMTP response too large");
      }
      const end = buffer.indexOf("\r\n");
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const match = /^(\d{3})([ -]|$)/.exec(line);
      if (!match || (code && code !== match[1])) throw new Error("Invalid SMTP response");
      code = match[1];
      if (match[2] !== "-") {
        if (Number(code) !== expected) {
          // An explicit rejection after DATA means the server did not accept the message.
          if (/^[45]/.test(code)) {
            uncertain = false;
            rejection = code;
          }
          throw new Error("SMTP command rejected");
        }
        return;
      }
    }
    throw new Error("SMTP response too long");
  }
  async function command(value, expected) {
    await writer.write(encoder.encode(value + "\r\n"));
    await response(expected);
  }
  async function deliver() {
    await socket.opened;
    stage = "服务器问候";
    await response(220);
    stage = "握手";
    await command("EHLO postcard.local", 250);
    stage = "登录认证";
    await command("AUTH LOGIN", 334);
    await command(base64(sender), 334);
    await command(base64(password.trim()), 235);
    stage = "发件人验证";
    await command(`MAIL FROM:<${sender}>`, 250);
    stage = "收件人验证";
    await command(`RCPT TO:<${mail.to}>`, 250);
    stage = "提交邮件";
    await command("DATA", 354);
    const boundary = `postcard_${mail.id}`;
    const mime = [
      `From: "Midy's Adventure" <${sender}>`,
      `To: <${mail.to}>`,
      `Reply-To: <${sender}>`,
      `Subject: ${subjectHeader(mail.subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <postcard.${mail.id}@163.com>`,
      "MIME-Version: 1.0",
      ...(mail.html ? [
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        "", `--${boundary}`, "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64", "", wrapped(mail.text),
        `--${boundary}`, "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64", "", wrapped(mail.html),
        `--${boundary}--`, "",
      ] : [
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64", "", wrapped(mail.text), "",
      ]),
    ].join("\r\n");
    uncertain = true;
    await writer.write(encoder.encode(mime.replace(/^\./gm, "..") + "\r\n.\r\n"));
    await response(250);
    // Acceptance is final even if closing the connection fails.
  }
  try {
    await Promise.race([deliver(), timeout]);
  } catch (cause) {
    const error = new Error(uncertain ? "SMTP delivery unconfirmed" : "SMTP delivery failed");
    // Only expose the stage and numeric code, never the server response.
    const reason = cause?.message === "SMTP timeout" ? "超时" : "通信失败";
    error.smtpDiagnostic = stage + "阶段" + (rejection ? "被拒绝（SMTP " + rejection + "）" : reason);
    error.uncertain = uncertain;
    throw error;
  } finally {
    clearTimeout(timer);
    await socket.close().catch(() => {});
    reader.releaseLock();
    try { writer.releaseLock(); } catch { /* Closing aborts any pending write. */ }
  }
}
