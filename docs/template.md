# 从模板创建与更新小游戏

包含 tools/release.json 的目录就是脚手架源，目录名不限。下列命令在该目录执行。模板本身也是完整可跑的示例，派生游戏运行时不需要模板目录。模板移到其他电脑时保留 tools/、源码和文档，不带任何 .env、构建产物或数据卷。

## 新建

```sh
node tools/starter.mjs create ../my-app 示例应用 3400
cd ../my-app
npm run setup
npm run build:web
npm run dev
```

目录名用小写英文开头，可含数字和短横线，长度 2–48。使用唯一目录名，避免与其他 Docker Compose 项目重名。新目录或已有空目录均可。选未占用端口，如 3400 同时预留 3401、13400、23400。修改 game.config.json 的标题、副标题，需求与验收写入 PROJECT.md。正式微信参数按 [服务说明](service.md) 配置。项目单独纳入版本控制，提交 .starter.json，不提交本地凭据。

## 给已有项目升级

先保存工作并用 Git 提交当前改动，备份数据库。检查模板的 tools/CHANGELOG.md、tools/release.json 和项目的 .starter.json。

```sh
node tools/starter.mjs diff ../my-app
node tools/starter.mjs update ../my-app
```

- seed 清单仅在创建时复制，包括标题、项目配置、首页场景和根依赖。后续变动由维护者在变更记录里写明手动步骤。managed 清单按 SHA-256 基线更新。只改过项目的文件保持原样，模板有变化且项目未改时才写入。模板移除文件只提示，项目不会被自动删除。
- 两边都改过同一文件时，先列出冲突并在写入前中止。逐个比对源码，手动合并。合并后如果希望保留与模板不同的实现，可执行 `node tools/starter.mjs update ../my-app assets/scripts/Session.ts`，末尾只列已确认的冲突路径，空格分隔。工具会保留这些文件，把当前模板哈希记为新基线。不要直接覆盖已上线 SQL，编号相撞须另行设计迁移。
- 更新后检查 git diff 与新增文件，重装依赖、重新构建、迁移开发库，按 README 跑类型、接口、浏览器、微信验证。以独立提交保存本次升级。需撤销时用 git revert 撤回升级提交（包含 .starter.json），数据库按变更说明执行补偿迁移或还原备份。代码回退不会回退数据库。

## 维护模板源

1. 在模板源单独完成通用修复和自动测试。维护 tools/release.json 中的显式文件清单，新增文件需加入 seed 或 managed，勿包含游戏数据、凭据或构建目录。别把真实 AppID 写入模板。
2. 按主版本、次版本、补丁版本更新 release.json 的 version，每段使用 0–999。更新 tools/CHANGELOG.md，列出协议、迁移、手工步骤和回滚限制。不要原地修改已发布的 SQL。
3. 执行 `node --test tools/starter.test.mjs`，再生成一个新目录跑全套验证。模板源提交后可打 Git 标签保留发布快照。工具读取本地工作区，先确认源码对应目标版本。按游戏逐一 diff，不批量强制覆盖。

## 可以直接交给 AI 的任务

> 读取脚手架源目录的 AGENTS.md 和 docs/template.md。用模板创建同级 my-app，标题示例应用，端口 3400。初始化后跑完本地和微信构建验证，写 PROJECT.md。禁止带入旧项目账号和密钥，暂不发布。

> 根据模板变更记录给 my-app 做一次升级。先展示 diff，保留业务实现和配置。遇到业务冲突先核对两边意图，无法判断的列出待确认项。完成后验证同一账号重登、后台查人和迁移，说明回滚方式。
