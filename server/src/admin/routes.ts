import type { FastifyInstance } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { accounts } from '../storage/players.ts';
import { reject } from '../errors.ts';

const digest=(value:string)=>createHash('sha256').update(value).digest();
export function adminRoutes(app:FastifyInstance,players:ReturnType<typeof accounts>,token:string,
    title:string,local:boolean,limit:(ip:string)=>Promise<void>){
    const assets=['index.html','admin.js','admin.css'];
    for(const name of assets){
        const file=readFileSync(new URL(name,import.meta.url));
        const mime=name.endsWith('js')?'text/javascript':name.endsWith('css')?'text/css':'text/html';
        app.get(name==='index.html'?'/admin':'/admin/'+name,async(_req,res)=>res
            .header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            .type(mime+'; charset=utf-8').send(file));
    }
    app.get('/admin/',async(_req,res)=>res.redirect('/admin'));
    app.register(async api=>{
        api.addHook('onRequest',async req=>{
            if(!timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+token))){
                await limit(req.ip);
                reject(401,'管理员口令无效');
            }
        });
        api.get('/overview',async()=>({title,local,...await players.overview()}));
        api.get<{Querystring:{q?:string;page?:string}}>('/players',async req=>{
            const {q='',page='1'}=req.query;
            if(typeof q!=='string'||q.length>80||typeof page!=='string'||!/^[1-9]\d{0,6}$/.test(page))
                reject(400,'查询条件有误');
            return players.list(q.trim(),Number(page));
        });
        api.get<{Params:{uid:string}}>('/players/:uid',async req=>players.detail(req.params.uid));
        api.post<{Params:{uid:string};Body:{blocked?:unknown;reason?:unknown}}>('/players/:uid/status',async req=>{
            const {blocked,reason}=req.body||{};
            if(typeof blocked!=='boolean'||typeof reason!=='string'||!reason.trim()||reason.length>120)
                reject(400,'请填写操作原因（1–120 字）');
            return players.moderate(req.params.uid,blocked,reason.trim());
        });
    },{prefix:'/admin/api'});
}
