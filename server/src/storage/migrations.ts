import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import type {Pool,PoolClient} from 'pg';
import {transaction} from './database.ts';


async function files(){
    const dir=new URL('../../migrations/',import.meta.url);
    const names=(await readdir(dir)).filter(n=>n.endsWith('.sql')).sort();
    if(!names.length)throw Error('没有找到数据库迁移');
    return Promise.all(names.map(async(name,i)=>{
        if(!name.startsWith(String(i+1).padStart(3,'0')+'_'))throw Error('迁移编号不连续 '+name);
        const sql=await readFile(new URL(name,dir),'utf8');
        return {name,sql,checksum:createHash('sha256').update(sql).digest('hex')};
    }));
}

async function pending(db:Pool|PoolClient,plan:Awaited<ReturnType<typeof files>>){
    const {rows}=await db.query<{name:string;checksum:string}>(
        'SELECT name,checksum FROM game_migrations ORDER BY name');
    for(const [i,row] of rows.entries()){
        if(row.name!==plan[i]?.name||row.checksum!==plan[i].checksum)
            throw Error('迁移历史不匹配 '+row.name);
    }
    return plan.slice(rows.length);
}

export async function migrate(pool:Pool){
    const plan=await files();
    return transaction(pool,async db=>{
        await db.query("SELECT pg_advisory_xact_lock(hashtext('game:migrate'))");
        await db.query(`CREATE TABLE IF NOT EXISTS game_migrations (
            name text NOT NULL, checksum text NOT NULL,
            applied_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(name)
        )`);
        const steps=await pending(db,plan);
        for(const {name,sql,checksum} of steps){
            await db.query(sql);
            await db.query('INSERT INTO game_migrations(name,checksum) VALUES($1,$2)',[name,checksum]);
        }
        return steps.map(step=>step.name);
    });
}

export async function checkSchema(pool:Pool){
    const {rows:[{ready}]}=await pool.query("SELECT to_regclass('public.game_migrations') IS NOT NULL AS ready");
    if(!ready||(await pending(pool,await files())).length)
        throw Error('数据库未就绪，请先执行迁移');
}
