import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';

const config = JSON.parse(readFileSync(new URL('../project.config.json', import.meta.url), 'utf8'));
const output = new URL('../' + config.miniprogramRoot, import.meta.url);
const read = name => readFileSync(new URL(name, output), 'utf8');
assert.equal(config.compileType, 'game');
assert.equal(JSON.parse(read('game.json')).deviceOrientation, 'portrait');
for (const name of ['game.js', 'application.js', 'web-adapter.js', 'first-screen.js']) {
    new Script(read(name), { filename: name });
}
const runtime=JSON.parse(read('game.js').split('\n')[0].slice('GameGlobal.GAME_CONFIG='.length,-1));
const built=JSON.parse(read('project.config.json'));
assert.equal(built.setting.urlCheck,!runtime.local);
if(!runtime.local||process.env.WECHAT_LOCAL_APPID)
    assert.equal(built.appid,runtime.local?process.env.WECHAT_LOCAL_APPID:config.appid);
else assert.ok(built.appid===config.appid||/^wx[a-f0-9]{16}$/.test(built.appid));
assert.ok(runtime.local?runtime.api.startsWith('http://127.0.0.1:'):runtime.api.startsWith('https://'));
console.log('微信小游戏入口和适配器检查通过', output.pathname);

