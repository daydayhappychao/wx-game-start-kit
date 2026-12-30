# AI 开发约定

项目身份只通过仓库中的文件判断，不依赖所在文件夹名称。先读 README.md、PROJECT.md，再看本次改动对应的 docs/service.md 或 docs/template.md。用中文说明结果、验证环境与未测项。

- 根目录有 tools/release.json 是模板源，有 .starter.json 是派生项目。脚手架源只开发与业务无关的能力，保留最小可运行的账号示例。派生项目只改当前应用。需要复用的独立修复，在模板源补测试、更新版本和变更记录，按模板手册预览差异。不要把单个游戏整体反拷回模板。不要触碰其他旧项目、线上环境和真实玩家数据。
- 新建游戏时核实目标目录为空、项目标识唯一、四个本地端口空闲。通过模板源的 tools/starter.mjs create 生成，完善 PROJECT.md 和 game.config.json，执行 setup、build:web、typecheck、test、dev、smoke、build:wechat:local。已有项目用 diff，处理冲突后再 update。示例指令见模板手册。
- 客户端入口 assets/scenes/Home.scene 和 assets/scripts/Home.ts，登录适配 Session.ts。移动资源带上 .meta。账号示例可由派生项目替换，平台适配要能独立测试。服务端不信任客户端自报的身份或权限。
- 从 server/src/app.ts 注册新路由，用户接口复用 auth.current；管理接口放在 admin/routes.ts 受鉴权保护的子路由。新增数据库变更追加 SQL，禁止修改已执行文件。协议和行为变更同步更新文档及回归测试。
- 不在 build、library、profiles、temp 中维护修复。server/.env、.env.local、微信密钥和令牌不得进入提交、日志、客户端、截图和模板。正式构建不允许模拟身份。不要自行上传、发布或删库。
- 交付前按改动跑对应验证。脚手架工具变更运行 `node --test tools/starter.test.mjs`。前端改动至少重新构建、类型检查、点按验证；服务改动跑服务类型检查和隔离测试；微信改动区分静态检查、模拟器、真机、正式登录四个层次。不要把未运行的检查写成已通过。
