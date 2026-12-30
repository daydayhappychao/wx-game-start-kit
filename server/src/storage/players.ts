import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { reject } from '../errors.ts';
import { transaction } from './database.ts';

const fields='uid,nickname,created_at AS "createdAt",last_login AS "lastLogin"';
export function accounts(pool:Pool){
    return {
        async login(identity:string){
            const uid=randomBytes(10).toString('hex');
            const {rows:[row]}=await pool.query(`
                INSERT INTO players(uid,identity_hash,nickname) VALUES($1,$2,$3)
                ON CONFLICT(identity_hash) DO UPDATE SET last_login=now() WHERE NOT players.blocked
                RETURNING ${fields},session_version`,[uid,identity,'用户 '+uid.slice(-6).toUpperCase()]);
            if(!row)reject(403,'账号已停用');
            const {session_version,...player}=row;
            return {player,version:session_version};
        },
        async current(uid:string,version:number){
            const {rows:[row]}=await pool.query(`SELECT ${fields},blocked,session_version FROM players WHERE uid=$1`,[uid]);
            if(row?.blocked)reject(403,'账号已停用');
            if(!row||row.session_version!==version)reject(401,'请重新登录');
            const {blocked,session_version,...player}=row;
            return player;
        },
        async overview(){
            const {rows:[stats]}=await pool.query(`SELECT count(*)::int total,
                count(*) FILTER (WHERE created_at >= now()-interval '24 hours')::int AS "newUsers",
                count(*) FILTER (WHERE last_login >= now()-interval '24 hours')::int AS active,
                count(*) FILTER (WHERE blocked)::int blocked FROM players`);
            return stats;
        },
        async list(q:string,page:number){
            const where="WHERE strpos(uid,lower($1))>0 OR strpos(lower(nickname),lower($1))>0";
            const {rows:[{total}]}=await pool.query('SELECT count(*)::int total FROM players '+where,[q]);
            const {rows}=await pool.query(`SELECT ${fields},blocked FROM players ${where}
                ORDER BY last_login DESC,uid LIMIT 15 OFFSET $2`,[q,(page-1)*15]);
            return {total,players:rows};
        },
        async detail(uid:string){
            const {rows:[player]}=await pool.query(`SELECT ${fields},blocked FROM players WHERE uid=$1`,[uid]);
            if(!player)reject(404,'未找到用户');
            const {rows:events}=await pool.query(`SELECT blocked,reason,created_at AS "createdAt"
                FROM admin_events WHERE uid=$1 ORDER BY id DESC LIMIT 20`,[uid]);
            return {player,events};
        },
        async moderate(uid:string,blocked:boolean,reason:string){
            return transaction(pool,async db=>{
                const {rows:[row]}=await db.query('SELECT blocked FROM players WHERE uid=$1 FOR UPDATE',[uid]);
                if(!row)reject(404,'未找到用户');
                if(row.blocked===blocked)reject(409,'账号状态已经改变，请刷新');
                await db.query('UPDATE players SET blocked=$2,session_version=session_version+1 WHERE uid=$1',[uid,blocked]);
                await db.query('INSERT INTO admin_events(uid,blocked,reason) VALUES ($1,$2,$3)',[uid,blocked,reason]);
                return {uid,blocked};
            });
        }
    };
}
