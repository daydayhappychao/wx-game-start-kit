# 微信小游戏通用脚手架

Cocos Creator 3.8.8 竖屏客户端、Fastify JSON API、PostgreSQL 16 用户档案、Redis 7 会话和同源运营后台。当前工程的定位与扩展边界见 [PROJECT.md](PROJECT.md)。这是微信小游戏工程，普通 WXML 小程序需要另接客户端。

## 第一次运行

准备 Node.js 24+（本机验证版本 26）、npm、Docker Compose 和 Creator 3.8.8。macOS 默认使用 /Applications/CocosCreator.app，其他位置设置 COCOS_CREATOR 为可执行文件路径。在项目根执行以下命令。

```sh
npm run setup
npm run build:web
npm run dev
```

保持最后的进程运行。按终端输出打开游戏和后台。端口 P 来自 [game.config.json](game.config.json)，服务为 P，网页为 P+1，PostgreSQL 为 P+10000，Redis 为 P+20000。所有本地端口只绑定 127.0.0.1。每个游戏使用独立项目名、卷、凭据和模拟身份。请保管 server/.env.local，删除后旧卷的口令和账号映射无法自动恢复。

1. 网页自动创建模拟账号，点 UID 复制，退出再登录应保持同一 UID。新浏览器上下文或微信模拟器使用新账号。
2. 进入服务的 /admin，用 server/.env.local 中的 LOCAL_ADMIN_TOKEN 登录。macOS 可在项目根执行下方命令复制口令，不会把它打印到终端。
3. 后台按昵称或 UID 搜索，查看档案、状态与最近 20 次管理操作。封禁、解封都须写原因。请仅对测试账号演练。
4. 停止服务用 Ctrl+C，再运行 `npm run local:down` 停止容器并保留数据。下次 `npm run dev` 即可。改客户端重建 Web，改服务端重启进程。

```sh
sed -n 's/^LOCAL_ADMIN_TOKEN=//p' server/.env.local | tr -d '\n' | pbcopy
```

## 微信与测试

- 本地联调保持 dev 运行，另开终端执行 `npm run build:wechat:local`，生成 build/wechatgame/。默认 touristappid 仅供构建占位，本机开发者工具拒绝用它打开项目。要运行模拟器，可用 `WECHAT_LOCAL_APPID=你的小游戏测试号 npm run build:wechat:local` 重新构建，再导入该目录。该变量只对本地联调包生效。联调包使用模拟身份，不能上传，也无法通过手机回环地址访问电脑。
- `npm run typecheck` 需要至少完成一次 Creator 构建。`npm test` 用临时 Docker 容器，不复用本机游戏数据。`npm run smoke` 要求已构建 Web、dev 在运行和 Chrome（可设 CHROME），会留下一个本地测试账号和 temp/ 下的截图。
- 分开运行可使用 `npm run local:up`、`npm run local:server` 和另一个终端的 `npm run local:web`。微信、Web 构建依次执行。
- 正式登录和接口见 [服务说明](docs/service.md)。派生新游戏、升级和回滚见 [模板手册](docs/template.md)。给 AI 的入口见 [AGENTS.md](AGENTS.md)。
