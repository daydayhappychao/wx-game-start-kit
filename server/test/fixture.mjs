import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {database} from '../src/storage/database.ts';
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function container(t,port,image,options=[]){
    const id=docker('run','--rm','--detach','--publish','127.0.0.1::'+port,...options,image);
    t.after(()=>docker('rm','--force',id));
    return docker('port',id,port+'/tcp').split(':')[1];
}
export async function isolated(t){
    const cleanup=[];
    t.after(async()=>{for(const fn of cleanup)await fn();});
    const context={after:fn=>cleanup.unshift(fn)};
    const password=randomBytes(20).toString('hex');
    const pg=container(context,5432,'postgres:16-alpine',['-e','POSTGRES_PASSWORD='+password]);
    const redis=container(context,6379,'redis:7-alpine');
    const config={title:'test',database:'postgresql://postgres:'+password+'@127.0.0.1:'+pg+'/postgres',cache:'redis://127.0.0.1:'+redis,key:randomBytes(32).toString('hex'),appId:'test'};
    const pool=database(config.database);
    context.after(()=>pool.end());
    for(let i=0;i<50;i++){
        try{await pool.query('SELECT 1');break;}
        catch(e){if(i===49)throw e;await wait(150);}
    }
    return {config,pool,context};
}
