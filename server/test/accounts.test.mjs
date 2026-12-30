import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { isolated } from './fixture.mjs';
import { service } from '../src/app.ts';
import { identify } from '../src/auth.ts';
import { migrate } from '../src/storage/migrations.ts';

test('微信登录只采信平台返回的 openid',async()=>{
    const cfg={appId:'test',secret:'mock'};
    assert.equal(await identify('test',cfg,async url=>{
        assert.equal(url.searchParams.get('js_code'),'test');
        return Response.json({openid:'account',session_key:'private'});
    }),'account');
    await assert.rejects(identify('bad',cfg,async()=>Response.json({errcode:40029})),{statusCode:401});
    await assert.rejects(identify('bad',cfg,async()=>{throw Error('offline');}),{statusCode:502});
});

test('真实 PostgreSQL 和 Redis 中的用户、会话和后台',async t=>{
    const {config,pool,context}=await isolated(t);
    assert.deepEqual(await migrate(pool),['001_accounts.sql']);
    assert.deepEqual(await migrate(pool),[]);
    const adminToken=randomBytes(32).toString('hex');
    const mock=async code=>'mock:'+code;
    const app=await service({...config,adminToken},mock);
    context.after(()=>app.close());
    const call=async(method,url,token,payload,status=200)=>{
        const res=await app.inject({method,url,headers:token?{authorization:'Bearer '+token}:{},payload});
        assert.equal(res.statusCode,status,url+' '+res.statusCode);
        return res.json();
    };
    const login=(code,status)=>call('POST','/v1/session',null,{code},status);
    const me=(token,status)=>call('GET','/v1/me',token,undefined,status);
    const api='/admin/api/';
    await login('',400);
    await me(null,401);
    const [a,b,c]=await Promise.all([login('a'),login('a'),login('c')]);
    assert.equal(a.player.uid,b.player.uid);
    assert.notEqual(a.player.uid,c.player.uid);
    assert.notEqual(a.token,b.token);
    assert.deepEqual(await me(c.token),c.player);
    assert.equal('identity_hash' in a.player,false);
    await call('DELETE','/v1/session',b.token);
    await me(b.token,401);
    await me(a.token);
    await call('GET',api+'overview',a.token,undefined,401);
    assert.equal((await call('GET',api+'overview',adminToken)).total,2);
    const uid=a.player.uid;
    const path=api+'players/'+uid;
    assert.equal((await call('GET',api+'players?q='+uid,adminToken)).total,1);
    await call('GET',api+'players?page=0',adminToken,undefined,400);
    const change=(blocked,reason,status)=>call('POST',path+'/status',adminToken,{blocked,reason},status);
    await change(true,'',400);
    await change(true,'测试');
    await change(true,'重复操作',409);
    await me(a.token,403);
    await login('a',403);
    await me(c.token);
    await change(false,'恢复');
    await me(a.token,401);
    assert.equal((await login('a')).player.uid,uid);
    assert.deepEqual((await call('GET',path,adminToken)).events.map(e=>e.reason),['恢复','测试']);
    const noAdmin=await service(config,mock);
    context.after(()=>noAdmin.close());
    assert.equal((await noAdmin.inject('/admin')).statusCode,404);
    await pool.query("UPDATE game_migrations SET checksum='changed'");
    await assert.rejects(migrate(pool),/迁移历史不匹配/);
});
