import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const platform = process.argv[2];
if (!['wechatgame', 'web-mobile'].includes(platform)) throw new Error('需要指定 wechatgame 或 web-mobile');
const local=process.argv.includes('--local');
const api=process.env.GAME_API;
const {title,subtitle,port}=read('game.config.json');
const appid=(local&&process.env.WECHAT_LOCAL_APPID)||read('project.config.json').appid;
if(local&&appid!=='touristappid'&&!/^wx[a-f0-9]{16}$/.test(appid))throw Error('请检查本地微信 AppID');
if(platform==='wechatgame'&&!local){
    if(!api||!/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(api)||new URL(api).origin!==api)
        throw Error('正式包必须提供 GAME_API=https://你的服务域名，本地使用 npm run build:wechat:local');
    if(!/^wx[a-f0-9]{16}$/.test(appid))throw Error('请先设置正式微信 AppID');
}
const creator = process.env.COCOS_CREATOR || '/Applications/CocosCreator.app/Contents/MacOS/CocosCreator';
const scene = read('assets/scenes/Home.scene.meta').uuid;
const options = {
    platform, outputName: platform, taskName: platform, name: read('package.json').name,
    buildMode: 'normal', buildPath: 'project://build', orientation: 'portrait',
    engineModulesConfigKey: 'defaultConfig', mainBundleCompressionType: 'merge_dep',
    debug: false, md5Cache: false, mangleProperties: false, sourceMaps: false,
    startScene: scene, scenes: [{ url: 'db://assets/scenes/Home.scene', uuid: scene }],
    useSplashScreen: false, polyfills: { asyncFunctions: false },
    overwriteProjectSettings: { includeModules: { 'gfx-webgl2': 'off' } },
    packages: platform === 'wechatgame' ? {
        wechatgame: {
            appid, orientation: 'portrait',
            separateEngine: false, highPerformanceMode: false, buildOpenDataContextTemplate: '',
        },
    } : { 'web-mobile': { orientation: 'portrait' } },
};
// Creator clears its output directory. Retain the simulator's local SDK and editor settings.
const privateFile = join(root, 'build/wechatgame/project.private.config.json');
const localSettings = platform === 'wechatgame' && existsSync(privateFile) ? readFileSync(privateFile) : null;
const tmp = mkdtempSync(join(tmpdir(), 'game-build-'));
try {
    const config = join(tmp, 'build.json');
    writeFileSync(config, JSON.stringify(options));
    const result = spawnSync(creator, ['--project', root, '--build', 'configPath=' + config],
        { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (![0, 36].includes(result.status)) throw new Error('Cocos 构建失败，退出码 ' + result.status);

    if (platform === 'wechatgame') {
        const dest='build/wechatgame/project.config.json';
        const project=read(dest);
        project.appid=appid;
        project.setting.urlCheck=!local;
        writeFileSync(join(root,dest),JSON.stringify(project,null,2)+'\n');
        const entry=join(root,'build/wechatgame/game.js');
        const runtime={title,subtitle,id:read('package.json').name,api:local?'http://127.0.0.1:'+port:api,local};
        writeFileSync(entry,'GameGlobal.GAME_CONFIG='+JSON.stringify(runtime)+';\n'+readFileSync(entry,'utf8'));
        await import('./check-wechat.mjs');
    }
    if (platform === 'web-mobile') {
        // 3.8.8 Web 触摸适配器对浏览器已接管的触控也调用 preventDefault，Chrome 会报错。
        const path = join(root, 'build/web-mobile/cocos-js/cc.js');
        const source = readFileSync(path, 'utf8');
        const fixed = source.replace(/(\w+)\.target===(\w+)\._canvas&&\1\.preventDefault\(\),(?="touch-start")/,
            '$1.target===$2._canvas&&$1.cancelable&&$1.preventDefault(),');
        if (fixed !== source) writeFileSync(path, fixed);
    }
} finally {
    if (localSettings && existsSync(join(root,'build/wechatgame')) && !existsSync(privateFile)) {
        writeFileSync(privateFile,localSettings);
    }
    rmSync(tmp, { force: true, recursive: true });
}
