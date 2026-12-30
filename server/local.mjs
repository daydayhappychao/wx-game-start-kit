import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import game from '../game.config.json' with {type:'json'};
import pkg from '../package.json' with {type:'json'};
import { database } from './src/storage/database.ts';
import { migrate } from './src/storage/migrations.ts';
import { service } from './src/app.ts';
import { preview } from '../scripts/preview.mjs';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const file=cwd+'.env.local';
const action=process.argv[2];
const {port,title}=game;
if(!Number.isInteger(port)||port<1024||port>45000)throw Error('请检查 game.config.json 端口');
if(action==='up'&&!existsSync(file)){
    const entries=['LOCAL_PG_PASSWORD','LOCAL_SESSION_KEY','LOCAL_ADMIN_TOKEN'];
    writeFileSync(file,entries.map(k=>k+'='+randomBytes(32).toString('hex')+'\n').join(''),{flag:'wx',mode:0o600});
}
if(!existsSync(file))throw Error('请先执行 npm run local:up');
const env=parseEnv(readFileSync(file,'utf8'));
if(!env.LOCAL_SESSION_KEY||!env.LOCAL_PG_PASSWORD||!env.LOCAL_ADMIN_TOKEN)throw Error('本地凭据缺失');
const pgPort=10000+port,redisPort=20000+port;
const url='postgresql://game:'+env.LOCAL_PG_PASSWORD+'@127.0.0.1:'+pgPort+'/game';
if(action==='up'||action==='down'){
    execFileSync('docker',['compose','-p',pkg.name,'--env-file',file,'-f','compose.yaml',action,...(action==='up'?['-d','--wait']:[])],
        {cwd,stdio:'inherit',env:{...process.env,...env,PG_PORT:String(pgPort),REDIS_PORT:String(redisPort)}});
}
if(action==='up'){
    const pool=database(url);
    try{console.log('开发库迁移',await migrate(pool));}finally{await pool.end();}
}else if(action==='start'||action==='dev'){
    const app=await service({database:url,cache:'redis://127.0.0.1:'+redisPort,
        key:env.LOCAL_SESSION_KEY,appId:'local-'+pkg.name,title,
        adminToken:env.LOCAL_ADMIN_TOKEN},async code=>'local:'+code);
    const address=await app.listen({host:'127.0.0.1',port});
    console.log('本地后台 '+address+'/admin  口令见 server/.env.local 的 LOCAL_ADMIN_TOKEN');
    let web;
    if(action==='dev'){
        web=preview(true);
        web.listen(port+1,'127.0.0.1',()=>console.log('游戏预览 http://127.0.0.1:'+(port+1)));
    }
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{web?.close();app.close();});
}else if(action!=='down')throw Error('请指定 up / start / dev / down');
