import {Pool} from 'pg';
import type {PoolClient} from 'pg';

export function database(connectionString:string){
    const pool=new Pool({connectionString,max:5,connectionTimeoutMillis:4000});
    pool.on('error',()=>console.warn('数据库连接中断'));
    return pool;
}

export async function transaction<T>(pool:Pool,run:(db:PoolClient)=>Promise<T>):Promise<T>{
    const db=await pool.connect();
    let broken=false;
    try{
        await db.query('BEGIN');
        const value=await run(db);
        await db.query('COMMIT');
        return value;
    }catch(error){
        try{await db.query('ROLLBACK');}
        catch{broken=true;}
        throw error;
    }finally{db.release(broken);}
}
