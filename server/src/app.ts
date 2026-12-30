import Fastify from 'fastify';
import { Redis } from 'ioredis';
import { database } from './storage/database.ts';
import { checkSchema } from './storage/migrations.ts';
import { accounts } from './storage/players.ts';
import { identify, sessions } from './auth.ts';
import type { AuthConfig, Resolver } from './auth.ts';
import { adminRoutes } from './admin/routes.ts';

type Config=AuthConfig & {database:string;cache:string;title:string;adminToken?:string};
export async function service(config:Config,mock?:Resolver){
    if(!config.appId||config.key.length<32||(!mock&&!config.secret))throw Error('请检查登录配置');
    if(config.adminToken&&(config.adminToken.length<32||config.adminToken===config.key))
        throw Error('管理员口令必须独立且至少 32 位');
    const pool=database(config.database);
    const redis=new Redis(config.cache,{lazyConnect:true,maxRetriesPerRequest:1,connectTimeout:4000});
    redis.on('error',()=>console.warn('Redis 连接异常'));
    const app=Fastify({bodyLimit:8192});
    app.addHook('onClose',async()=>{redis.disconnect();await pool.end();});
    try{
        await checkSchema(pool);
        await redis.connect();
        const players=accounts(pool);
        const auth=sessions(redis,players,config,mock??(code=>identify(code,config)));
        app.addHook('onRequest',async(_req,res)=>{res.header('Cache-Control','no-store');});
        app.setErrorHandler((err:Error & {statusCode?:number},_req,res)=>{
            const status=err.statusCode||500;
            res.code(status).send({error:status>=500?'服务暂不可用':err.message});
        });
        app.get('/health',async()=>{
            await Promise.all([pool.query('SELECT 1'),redis.ping()]);
            return {ok:true};
        });
        app.post<{Body:{code?:unknown}}>('/v1/session',async req=>{
            await auth.limit(req.ip);
            return auth.login(req.body?.code);
        });
        app.delete('/v1/session',async req=>auth.logout(req.headers.authorization));
        app.get('/v1/me',async req=>auth.current(req.headers.authorization));
        if(config.adminToken)adminRoutes(app,players,config.adminToken,config.title,!!mock,auth.limit);
        await app.ready();
        return app;
    }catch(error){await app.close();throw error;}
}
