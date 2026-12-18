# Astro Starter Kit: Minimal

```sh
npm create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).
# 旅行明信片

- `/postcards/` 是访客页面。索取明信片需要留下邮箱。写给站长的来信默认私密，访客勾选公开后，站长可在收件箱审核。
- `/postcards/inbox/` 是站长收件箱。输入管理密钥后可以阅读来信、审核看板和给申请人寄回信。密钥仅保留在当前页面的内存中。回信通过邮件发送，正文附有访客所选的封面。

## 启用 Cloudflare 后端

1. 运行 `npx wrangler d1 create travel-postcards`。把命令返回的 D1 配置加到 `wrangler.jsonc`，绑定名称设为 `POSTCARDS`，数据库名称及 ID 使用命令返回的值。
2. 运行 `npx wrangler d1 migrations apply travel-postcards --remote`。
3. 在 Cloudflare Worker 的设置中添加 Secret `POSTCARD_ADMIN_TOKEN`。使用密码管理器生成并保存至少 32 字符的随机密钥。也可以用 `npx wrangler secret put POSTCARD_ADMIN_TOKEN` 设置。
4. 登录 `midymao@163.com` 的网易邮箱网页版，在设置中的 POP3/SMTP/IMAP 页面开启 SMTP 服务并生成客户端授权码。在 Cloudflare → Workers & Pages → my-travel-map → Settings → Variables and Secrets 中添加类型为 Secret 的 `SMTP_PASSWORD`，值填入该授权码。添加普通变量 `POSTCARD_SITE_URL`，值为站点的 HTTPS 地址，用于邮件封面链接。保存并部署配置。也可以在项目目录运行 `npx wrangler secret put SMTP_PASSWORD`，在交互提示中粘贴授权码。
5. 运行 `npm run build` 和 `npx wrangler deploy`，或使用已有的 Cloudflare 部署流程。首次上线后，用站长可访问的测试邮箱走一遍申请和回信流程。

本地联调可在绑定数据库后运行 `npx wrangler d1 migrations apply travel-postcards --local`，把本地密钥写入未纳入 Git 的 `.dev.vars`，再运行 `npm run build` 和 `npx wrangler dev`。Astro 开发服务器可查看页面样式，后端 API 由 Wrangler 提供。

### 163 邮箱发信

当前线上地址使用 Cloudflare Pages。项目根目录的 `functions/api/postcards/` 提供 Pages Functions 入口，需随源码一起提交并重新部署。Pages 项目的生产环境需设置 `SMTP_PASSWORD`、`POSTCARD_ADMIN_TOKEN`、`POSTCARD_SITE_URL`，并在 Settings → Bindings 中添加名为 `POSTCARDS` 的 D1 绑定。D1 数据库需应用 migrations 中的全部 SQL 迁移（包括明信片墙邮戳迁移 `0003_postcard_stamps.sql`）。Pages 的静态构建命令为 `npm run build`，输出目录为 `dist`，Functions 由 Pages 在部署时编译。以上 Workers 部署命令适用于独立 Workers 部署。

固定发件人及回复地址为 `midymao@163.com`，连接 `smtp.163.com:465`，全程使用 TLS。授权码配置在后端 Secret `SMTP_PASSWORD` 中。本地可以参考 `.dev.vars.example` 创建 `.dev.vars`。原有的 Resend 密钥及 POSTCARD_FROM 配置已停止使用。

已有数据库也需要运行上述迁移命令，应用 `0002_smtp_delivery.sql`。系统会锁定正在发送的回信。若邮件正文提交后连接中断，或邮件已被接收但数据库更新失败，回信会停留在待确认状态。请先通过邮箱客户端、收件人或邮件服务记录核查投递结果。确认已经寄出后，可在 D1 控制台按该申请 ID 更新 `replied_at` 和 `send_state = 'sent'`。确认未寄出后，可将 `send_state` 改回 `ready`，再用已保存的正文重试。固定 Message-ID 方便排查，SMTP 无法保证跨网络故障的恰好一次投递。

上线前需要实际验证 163 授权、Cloudflare 到网易 SMTP 的连接，以及 Gmail、Outlook 的收件结果。
