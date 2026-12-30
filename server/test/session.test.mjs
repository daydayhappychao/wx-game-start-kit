import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source=readFileSync(new URL('../../assets/scripts/Session.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;

test('微信客户端走 wx.login，过期时只重试一次，登出携带新令牌',async()=>{
    const exports={};
    const calls=[];
    let codes=0;
    const wx={
        login:({success})=>success({code:'code-'+ ++codes}),
        request({url,header,data,method,success}){
            assert.ok(url.startsWith('https://example.com/v1/'));
            calls.push([method,header.Authorization,data?.code]);
            if(method==='POST')success({statusCode:200,data:{token:'token-'+codes,player:{uid:'player'}}});
            else if(method==='GET')success({statusCode:401,data:{error:'expired'}});
            else success({statusCode:200,data:{ok:true}});
        }
    };
    runInNewContext(js,{exports,wx,GameGlobal:{GAME_CONFIG:{local:false,api:'https://example.com'}},
        require:name=>{assert.equal(name,'cc');return {};}});
    const client=new exports.Session();
    await Promise.all([client.login(),client.login()]);
    await assert.rejects(client.me(),/expired/);
    await client.logout();
    assert.deepEqual(calls,[
        ['POST',undefined,'code-1'],['GET','Bearer token-1',undefined],
        ['POST',undefined,'code-2'],['GET','Bearer token-2',undefined],
        ['DELETE','Bearer token-2',undefined]
    ]);
});
