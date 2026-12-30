import { service } from './app.ts';
import { database } from './storage/database.ts';
import { migrate } from './storage/migrations.ts';

const env=process.env;
if(!env.DATABASE_URL)throw Error('需要配置 DATABASE_URL');
if(process.argv.includes('--migrate')){
    const pool=database(env.DATABASE_URL);
    try{console.log('迁移完成',await migrate(pool));}
    finally{await pool.end();}
}else{
    if(!env.REDIS_URL||!env.WECHAT_SECRET||!env.WECHAT_APPID)throw Error('缺少 Redis 或微信登录配置');
    const app=await service({database:env.DATABASE_URL,cache:env.REDIS_URL,
        key:env.SESSION_KEY||'',appId:env.WECHAT_APPID,secret:env.WECHAT_SECRET,
        adminToken:env.ADMIN_TOKEN?.trim(),title:env.GAME_TITLE||'小游戏'});
    const address=await app.listen({host:'127.0.0.1',port:Number(env.PORT||3360)});
    console.log('微信服务已启动',address);
    for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>app.close());
}
