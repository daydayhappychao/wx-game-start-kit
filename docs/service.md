# 用户系统与管理后台

账号服务使用 Fastify 和 JSON。PostgreSQL 保存用户档案与管理记录，Redis 保存会话与限流计数。接口保留 player / players 命名，代表用户账号。

## 请求约定

| 方法与路径 | 认证与请求 | 结果 |
|---|---|---|
| GET /health | 无 | PostgreSQL 与 Redis 均可用时返回 ok |
| POST /v1/session | JSON 对象，code 字符串 | token、player。首次创建，重复登录沿用 UID |
| GET /v1/me | 用户 Bearer | uid、nickname、createdAt、lastLogin |
| DELETE /v1/session | 用户 Bearer | 删除当前会话，保留账号和其他设备 |
| GET /admin/api/overview | 管理员 Bearer | 累计、近 24 小时新增和登录人数、封禁数 |
| GET /admin/api/players?q=&page=1 | 管理员 Bearer | 按昵称或 UID 子串过滤，每页 15 人 |
| GET /admin/api/players/:uid | 管理员 Bearer | 用户资料和最近操作 |
| POST /admin/api/players/:uid/status | 管理员 Bearer，blocked 布尔值、reason 1–120 字 | 封禁或解封，同时记录原因 |

统一使用 Authorization 请求头和 Bearer 前缀。错误体包含 error。400 为参数错误，401 时客户端只对读取档案自动重登一次，403 为封禁，409 为状态重复，429 为触发频率限制。会话随机生成，仅保留在客户端内存，Redis 存活一小时。注销只结束本次会话，重启客户端会再次自动登录。

正式服务只接受微信临时 code，服务端换取 openid，以 AppID 和独立密钥做 HMAC 身份映射，不下发 openid 或 session_key。随机 UID 可向客服展示。封禁及解封在事务中锁定用户行、递增 session_version、写操作记录，旧令牌再次访问档案时失效。Redis 丢失可重登。SESSION_KEY 参与持久身份映射，须与数据库同时备份，直接更换会令同一用户映射到新账号。

## 正式环境接入清单

1. 单独准备 PostgreSQL 与 Redis。复制 server/.env.example 为 server/.env，配置连接串、WECHAT_APPID、WECHAT_SECRET、SESSION_KEY。密钥用独立随机值，例如分别执行 `openssl rand -hex 32`。ADMIN_TOKEN 为空时不注册后台。当前仅单一管理员口令，无多人角色区分。
2. `npm --prefix server ci`，备份数据库后 `npm --prefix server run migrate`，再 `npm --prefix server start`。服务只监听回环。发布时保留 src/admin 静态文件和 migrations。迁移采用事务锁和 SHA-256 校验。启动发现缺失或历史漂移时先核对数据库及发布版本，不要删历史。新增 SQL 按 002_name.sql 继续编号。
3. 配置 HTTPS 反代及微信 request 合法域名，仅按需开放游戏接口。后台经独立受控网络访问。当前登录与后台鉴权失败按服务端看到的 IP 计数，每分钟共 120 次。反向代理汇聚 IP 时，正式放量前配置可信代理和边缘限流，并按实际流量压测。
4. 把项目根 project.config.json 中 appid 改为同一个小游戏的真实 AppID。执行 `GAME_API=https://game.example.com npm run build:wechat`（替换域名，不带路径或末尾斜杠），构建会覆盖本地联调包。客户端只需公开域名和 AppID。正式与本地分库，禁止使用模拟身份做上线验收。先在开发者工具和真机核对登录、重登、域名、后台查询，再决定是否发布。
