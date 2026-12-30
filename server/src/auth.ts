import {createHmac,randomBytes} from 'node:crypto';
import type { Redis } from 'ioredis';
import type { accounts } from './storage/players.ts';
import {reject} from './errors.ts';

export type Resolver=(code:string)=>Promise<string>;
export interface AuthConfig { appId:string; key:string; secret?:string }

export async function identify(code:string,{appId,secret}:Pick<AuthConfig,'appId'|'secret'>,request=fetch){
    if(!appId||!secret)reject(503,'微信登录尚未配置');
    const url=new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.search=new URLSearchParams({appid:appId,secret,js_code:code,grant_type:'authorization_code'}).toString();
    let identity:{errcode?:number;openid?:string}|undefined;
    try{
        const response=await request(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
        if(response.ok)identity=await response.json() as typeof identity;
    }catch{reject(502,'微信登录服务不可用');}
    if(identity?.errcode||typeof identity?.openid!=='string'||!identity.openid)reject(401,'微信登录失败');
    return identity.openid;
}

export function sessions(redis:Redis,players:ReturnType<typeof accounts>,config:AuthConfig,resolve:Resolver){
    const hash=(value:unknown)=>createHmac('sha256',config.key)
        .update(JSON.stringify([config.appId,value])).digest('hex');
    const prefix='game:'+hash('sessions').slice(0,24)+':';
    function sessionKey(header?:string){
        if(!header||!/^Bearer [0-9a-f]{64}$/.test(header))reject(401,'请登录');
        return prefix+hash(header.slice(7));
    }
    return {
        async login(code:unknown){
            if(typeof code!=='string'||!code.trim()||code.length>512)reject(400,'无效登录凭证');
            const identity=await resolve(code);
            const {player,version}=await players.login(hash(['player',identity]));
            const token=randomBytes(32).toString('hex');
            await redis.set(sessionKey('Bearer '+token),JSON.stringify({uid:player.uid,version}),'EX',3600);
            return {token,player};
        },
        async current(header?:string){
            const value=await redis.get(sessionKey(header));
            if(!value)reject(401,'登录已过期');
            const {uid,version}=JSON.parse(value);
            return players.current(uid,version);
        },
        async logout(header?:string){
            await redis.del(sessionKey(header));
            return {ok:true};
        },
        async limit(ip:string){
            const counter=prefix+'limit:'+hash(ip)+':'+Math.floor(Date.now()/60000);
            const hits=await redis.incr(counter);
            if(hits===1)await redis.expire(counter,90);
            if(hits>120)reject(429,'请稍后重试');
        }
    };
}
