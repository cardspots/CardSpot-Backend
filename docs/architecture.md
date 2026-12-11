# CardSpot-Server 架构说明

CardSpot 的**纯 API 后端**：一个跑在 Cloudflare Workers 上的 [Hono](https://hono.dev) 应用，
数据存在 Cloudflare D1（SQLite），会话用 httpOnly Cookie 里的 JWT，人机校验用 Turnstile，
验证码邮件用 Resend 发。

- 前端在独立仓库，部署于 Cloudflare Pages，本仓库不含任何页面
- 版本 `0.0.1`，`src/` 下 19 个 JS 文件（其中 2 个为空文件）

> 配图：[架构图 PNG](architecture.png) · [架构图 SVG](architecture.svg) ·
> [数据模型 PNG](data-model.png) · [数据模型 SVG](data-model.svg)

## 目录

1. [技术栈](#1-技术栈)
2. [分层架构](#2-分层架构)
3. [目录与文件职责](#3-目录与文件职责)
4. [路由一览](#4-路由一览)
5. [一次请求的链路](#5-一次请求的链路)
6. [数据模型](#6-数据模型)
7. [配置与部署](#7-配置与部署)
8. [读代码时发现的问题](#8-读代码时发现的问题)
9. [重新生成架构图](#9-重新生成架构图)

---

## 1. 技术栈

| 关注点 | 选型 | 落点 |
| --- | --- | --- |
| 运行时 | Cloudflare Workers（ESM Worker） | `wrangler.toml`，`compatibility_date = 2026-08-08` |
| Web 框架 | Hono `^4.13` | `src/main.js`，`export default app` |
| 数据库 | Cloudflare D1（SQLite） | binding `DB`，`migrations/0001_create_initial_tables.sql` |
| 数据访问 | 无 ORM，全部 `DB.prepare(sql).bind()` | 单表 `.run()`，多表 `DB.batch([])` |
| 认证 | JWT HS256 + httpOnly Cookie `auth_token` | `hono/jwt`，有效期 24h，载荷 `sub / name / exp` |
| 密码 | `bcryptjs`，cost = 10 | 注册哈希、登录 `bcrypt.compare` |
| 人机校验 | Cloudflare Turnstile | `utils/turnstile.js` → `POST /siteverify` |
| 邮件 | Resend SDK `^6.41` | 发件人 `CardSpot <noreply@mtf.lgbt>`，正文内联 6 位验证码 |
| 校验码 | Web Crypto `HMAC-SHA256(OTP_SECRET)` | 库里只存 `code_hash`，10 分钟有效 |
| 行政区划 | `cn-division`（`pca`） | `data/insert.js` 校验省 / 市 / 区 |
| 代码风格 | Prettier：Tab 缩进、无分号、单引号、行宽 80 | `.prettierrc` |

## 2. 分层架构

```mermaid
flowchart TB
    subgraph L1["① 客户端"]
        direction LR
        FE["Web 前端<br/>Cloudflare Pages"]
        TS["Turnstile 组件"]
    end

    subgraph L2["② 边缘运行时 · Cloudflare Workers"]
        APP["Hono 根应用 src/main.js<br/>cors 白名单 · onError"]
    end

    subgraph L3["③ 路由层（5 组子应用）"]
        direction LR
        R1["/auth"]
        R2["/data"]
        R3["/profile"]
        R4["/sys"]
        R5["/prem"]
    end

    subgraph L4["④ 中间件与工具"]
        direction LR
        M1["authMiddleware"]
        M2["optionalAuthMiddleware"]
        M3["verifyTurnstile"]
        M4["HMAChash / prem 查询 / bcrypt"]
    end

    subgraph L5["⑤ 平台资源"]
        direction LR
        DB[("D1 · DB<br/>11 张表")]
        ENV["Secrets<br/>JWT / OTP / Turnstile / Resend"]
    end

    EXT1["Cloudflare Turnstile<br/>siteverify"]
    EXT2["Resend 邮件 API"]

    FE -->|"HTTPS + Cookie auth_token"| APP
    TS -.->|"turnstileToken"| FE
    APP --> R1 & R2 & R3 & R4 & R5
    R1 --> M1 & M3 & M4
    R2 --> M1 & M3
    R3 --> M1 & M2
    R5 --> M1
    M1 --> DB
    M3 --> EXT1
    R1 --> EXT2
    M4 --> DB
    ENV -.-> APP
```

要点：

- **没有全局鉴权**。只有显式挂了 `authMiddleware` 的处理器才要求登录态，`/data/sel`（查询商家）、
  `/sys/routesName` 完全公开。
- **CORS 是白名单 + credentials**，所以前端必须 `credentials: 'include'`，且不能是 `*`。
- **人机校验不是全局中间件**，而是三个写接口各自调用 `verifyTurnstile`。

## 3. 目录与文件职责

```
.
├── migrations/0001_create_initial_tables.sql   # 全部建表 + 索引 + 种子数据
├── src/
│   ├── main.js                                 # 应用入口：CORS、挂载 5 个子应用、onError
│   ├── routes/
│   │   ├── auth.js                             # /auth 子应用装配
│   │   ├── auth/{reg,login,logout,mailVerify}.js
│   │   ├── data.js                             # /data 子应用装配
│   │   ├── data/{select,insert}.js
│   │   ├── profile.js                          # /profile（挂在根上，未拆目录）
│   │   ├── system.js + system/routesName.js    # /sys
│   │   ├── prem.js                             # /prem 权限查询（部分未实现）
│   │   └── userModify/{account,profile}.js     # ⚠ 空文件，未挂载
│   └── utils/
│       ├── auth.js                             # 强制登录
│       ├── optionalAuth.js                     # 可选登录
│       ├── turnstile.js                        # site  verify 封装
│       └── prem.js                             # 角色/权限查询（与 routes/prem.js 重复）
├── wrangler.toml                               # Worker、D1、dev 环境
├── package.json                                # 依赖与 wrangler 脚本
└── todo                                        # 手写待办（权限系统、passkey 等）
```

| 文件 | 职责 | 备注 |
| --- | --- | --- |
| `src/main.js` | CORS（6 个 Origin）、`GET /` 探活、5 次 `app.route()`、统一错误处理 | `HTTPException` 透传状态码，其余 500 |
| `routes/auth/reg.js` | 注册：Turnstile → `bcrypt.hash` → 写 `users` + `role_users` | 角色写死 `role_id = 3`（User） |
| `routes/auth/login.js` | 邮箱 + 密码登录，签发 24h JWT 并 `setCookie` | `secure` 取决于 `ENVIRONMENT !== 'dev'` |
| `routes/auth/logout.js` | `deleteCookie` | 无服务端吊销 |
| `routes/auth/mailVerify.js` | `/send` 发 6 位码、`/verify` 校验 | 50s 频控、10 分钟有效期、HMAC 入库 |
| `routes/data/insert.js` | 投稿商家：校验必填、行政区划、卡组织/刷卡方式，再写 4 张表 | `merchant` 与子表非原子 |
| `routes/data/select.js` | 按 city/district/verify 查商家，再批量取卡组织与刷卡方式 | 公开接口 |
| `routes/profile.js` | `GET /:username` 半公开；`GET /` 当前用户资料 | 自己才返回投稿列表 |
| `routes/system/routesName.js` | 返回全部 `users.name` | 公开，等于泄露用户名列表 |
| `routes/prem.js` | `/me` 解析「用户 → 角色 → 权限」 | `/prem` 为空实现 |
| `utils/auth.js` | 读 Cookie、`verify` JWT、`c.set('user', payload)` | 失败 401 |
| `utils/optionalAuth.js` | 同上但 token 缺失/无效时静默放行 | 供 `/:username` 使用 |
| `utils/turnstile.js` | 调 `challenges.cloudflare.com/turnstile/v0/siteverify` | 校验 success + hostname 白名单 |
| `utils/prem.js` | 三个权限查询函数 | 与 `routes/prem.js` 内联实现重复 |

## 4. 路由一览

| 方法 | 路径 | 中间件 | 处理器 | 说明 |
| --- | --- | --- | --- | --- |
| GET | `/` | — | `main.js` | 纯文本探活 |
| POST | `/auth/reg` | Turnstile（内联） | `auth/reg.js` | 注册，201 |
| POST | `/auth/login` | — | `auth/login.js` | 登录，下发 Cookie |
| GET | `/auth/logout` | — | `auth/logout.js` | 清 Cookie |
| POST | `/auth/mail-verify/send` | `auth` + Turnstile | `auth/mailVerify.js` | 发验证码 |
| POST | `/auth/mail-verify/verify` | `auth` | `auth/mailVerify.js` | 校验验证码 |
| POST | `/data/sel` | — | `data/select.js` | 查商家（city 必填） |
| GET | `/data/sel/company` | — | `data/select.js` | 连锁品牌列表 |
| POST | `/data/ins` | `auth` + Turnstile | `data/insert.js` | 投稿商家，201 |
| GET | `/profile/:username` | `optionalAuth` | `profile.js` | 半公开资料 |
| GET | `/profile` | `auth` | `profile.js` | 当前用户资料 |
| GET | `/sys/routesName` | — | `system/routesName.js` | 全部用户名（公开 ⚠） |
| POST | `/prem/me` | `auth` | `prem.js` | 权限树 |
| POST | `/prem/prem` | `auth` | `prem.js` | ⚠ 未实现，无响应 |

统一响应约定：成功 `{ ok: true, ... }`；失败 `{ error: "…" }` + 语义化状态码
（400 参数 / 401 未登录 / 403 人机校验或封禁 / 404 查无 / 409 UNIQUE 冲突 / 429 频控 / 500 内部错误）。

## 5. 一次请求的链路

```mermaid
sequenceDiagram
    autonumber
    participant U as 浏览器
    participant W as Worker（Hono）
    participant A as authMiddleware
    participant T as Turnstile
    participant D as D1
    participant R as Resend

    rect rgb(240, 245, 255)
    Note over U,R: 登录
    U->>W: POST /auth/login { email, password }
    W->>D: SELECT users WHERE email = ?
    D-->>W: passwd_hash
    W->>W: bcrypt.compare
    W-->>U: Set-Cookie auth_token（JWT 24h）+ { ok, user }
    end

    rect rgb(245, 250, 240)
    Note over U,R: 投稿商家
    U->>W: POST /data/ins { 商家信息, cardScheme[], entryMode[], turnstileToken }
    W->>A: 读取并校验 Cookie JWT
    A-->>W: c.set('user')
    W->>T: POST siteverify（token + IP）
    T-->>W: { success, hostname }
    W->>W: cn-division 校验省/市/区
    W->>D: INSERT merchant → last_row_id
    W->>D: DB.batch([cardScheme…, entryMode…])
    D-->>W: ok
    W-->>U: 201 { ok: true, message: "投稿成功" }
    end

    rect rgb(255, 248, 235)
    Note over U,R: 邮箱验证
    U->>W: POST /auth/mail-verify/send（含 turnstileToken）
    W->>T: siteverify
    W->>D: 查最近一条 email_verify（50s 频控）
    W->>R: emails.send({ 6 位验证码 })
    W->>D: INSERT email_verify(user_id, email, code_hash)
    R-->>U: 验证邮件
    U->>W: POST /auth/mail-verify/verify { code }
    W->>D: 比对 code_hash 并置 users.email_verify = 1
    end
```

## 6. 数据模型

完整字段、约束与索引见 [data-model.png](data-model.png)。关系概览：

```mermaid
erDiagram
    role ||--o{ users : "users.role_id"
    role ||--o{ role_users : "role_users.role_id"
    users ||--o{ role_users : "role_users.user_id"
    users ||--o{ email_verify : "email_verify.user_id"
    prem_menu ||--o{ prem_menu : "fatherId 自引用"
    prem_menu ||--o{ prem_role : "prem_role.prem_id"
    role ||--o{ prem_role : "prem_role.role_id"
    company ||--o{ merchant : "merchant.company_id"
    users ||--o{ merchant : "added_user_id / verify"
    merchant ||--o{ cardScheme : "merchant_id"
    merchant ||--o{ digitalWallet : "merchant_id"
    merchant ||--o{ entryMode : "merchant_id"
```

| 分组 | 表 | 说明 |
| --- | --- | --- |
| 账号 / 权限 | `role` `users` `role_users` `prem_menu` `prem_role` | 用户→角色多对多、角色→权限多对多、权限菜单自引用成树 |
| 商家 | `merchant` `company` | 商家经纬度、省市区、审核人、是否支持自助 |
| 卡受理 | `cardScheme` `digitalWallet` `entryMode` | 卡组织（10 种）、电子钱包（2 种）、刷卡方式（4 种） |
| 邮箱 | `email_verify` | 只存验证码哈希，随用户级联删除 |

设计上值得注意的两点：

- `merchant.verify` 存的是**审核人 `users.id`**（不是布尔），代码里用 `verify IS NULL` 表示未审核。
- `merchant(lat, lng, address, company_id)` 四列联合唯一，用来去重同一家店。

## 7. 配置与部署

```
wrangler.toml
├── name = cardspot-server, main = src/main.js, compatibility_date = 2026-08-08
├── [[d1_databases]] binding = DB → cardspotdb        # 生产
└── [env.dev]
    ├── name = cardspot-server-dev, ENVIRONMENT = "dev"
    └── [[env.dev.d1_databases]] binding = DB → cardspotdb_dev
```

| 变量 | 用途 |
| --- | --- |
| `JWT_SECRET` | 签发 / 校验 `auth_token` |
| `OTP_SECRET` | 验证码 HMAC-SHA256 的 key |
| `TURNSTILE_SECRET` | Turnstile `siteverify` 服务端密钥 |
| `RESEND_API_KEY` | Resend 发信 |
| `ENVIRONMENT` | `dev` 时 Cookie 不带 `secure`；也决定默认 D1 环境 |

本地：`cp .dev.vars`（已 gitignore）→ `npm run dev`（`wrangler dev`，监听 8787）。
迁移：`npm run db:local` / `db:cld` / `db:cld:dev`；日志：`npm run log:dev`（`wrangler tail --env dev`）。

CORS 白名单（`src/main.js` 硬编码）：`cardspot.mtf.lgbt`、`preview.cardspot.mtf.lgbt`、
`localhost:5173 / 8787 / 8788`、`dev.cardspot-frontend.pages.dev`。新增域名要同时改
`main.js` 与 `utils/turnstile.js` 的 hostname 白名单。

## 8. 读代码时发现的问题

| # | 位置 | 问题 |
| --- | --- | --- |
| 1 | `src/routes/userModify/*.js` | 两个空文件，`main.js` 也没有挂载 |
| 2 | `src/routes/prem.js` `POST /prem` | 解析完 `id / name` 后没有 `return c.json()`，请求会走异常分支 |
| 3 | 全局 | 角色级 RBAC 未落地：除登录态外没有任何 `role` 校验，`/data/ins`、`/sys/routesName` 对普通用户开放 |
| 4 | `system/routesName.js` | 无鉴权返回全部用户名，属于信息泄露 |
| 5 | `data/insert.js` | `merchant` 与子表不在同一事务；子表写入失败时主表已落库（代码注释也承认） |
| 6 | `data/insert.js` | `selfService == 0 ? 0 : 1`，前端不传时默认变成 1（支持自助） |
| 7 | `auth/mailVerify.js` `verify` | `codeSelect` 可能为 `null`，直接读 `.created_at` 会抛异常，最终返回 500 |
| 8 | `auth/reg.js` | `role_users` 插入异常也被 `UNIQUE` 分支捕获，误报「此邮箱已被注册」 |
| 9 | `profile.js` | 两处 `SELECT` 细节不一致；`GET /` 里 `email_verify` 重复查了两次 |
| 10 | `utils/turnstile.js` | 第 4 个参数 `allowedHostname` 未使用（域名白名单写死在函数里），调用方传的是 `ENVIRONMENT` |
| 11 | `utils/prem.js` | 与 `routes/prem.js` 内联实现重复，且未被任何地方引用 |
| 12 | 迁移 `0001` | `digitalWallet` 表已建，`insert.js` 对应字段被注释，接口不写入 |
| 13 | `auth/login.js` | 登录没有 Turnstile / 失败次数限制；`bcryptjs` 在 Worker 里 CPU 开销偏高 |
| 14 | 全表 | 没有 `updated_at` / 软删除，`company` 也没有维护接口 |

`todo` 文件里的计划：完成权限系统、添加修改系统、宣传影片、passkey 登录。

## 9. 重新生成架构图

```bash
# 只生成 SVG
python3 docs/tools/gen_diagrams.py

# 生成 SVG 并用无头 Chrome 渲染 2x PNG
./docs/tools/render.sh
```

- `docs/tools/gen_diagrams.py`：纯手写 SVG 生成器（不依赖 graphviz / mermaid），
  排版、配色、文案都在这个文件里改
- `docs/tools/render.sh`：调用 `Google Chrome --headless --screenshot`，
  可用 `CHROME=... ./docs/tools/render.sh` 指定浏览器
- 上面 Markdown 里的 Mermaid 图在 GitHub / VS Code 可直接渲染，无需构建
