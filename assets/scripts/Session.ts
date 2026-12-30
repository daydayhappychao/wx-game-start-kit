import { sys } from 'cc';

export type Profile = { uid:string; nickname:string; createdAt:string; lastLogin:string };
type Runtime = { title:string; subtitle:string; id:string; api:string; local:boolean };
declare const GameGlobal:{ GAME_CONFIG?:Runtime };
type ResponseData = {statusCode:number; data:any};
declare const wx:{
    login(p:{timeout:number; success:(r:{code:string})=>void; fail:()=>void}):void;
    request(p:{url:string;method:string;header:Record<string,string>;data?:object;timeout:number;
        success:(r:ResponseData)=>void;fail:()=>void}):void;
    setClipboardData(p:{data:string;success:()=>void;fail:()=>void}):void;
};
const wechat=typeof GameGlobal!=='undefined';
export const game=wechat?GameGlobal.GAME_CONFIG:(globalThis as {GAME_CONFIG?:Runtime}).GAME_CONFIG;

function credential():Promise<string>{
    if(game?.local){
        const key=game.id+'.local-player';
        let id=sys.localStorage.getItem(key);
        if(!id){
            id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
            sys.localStorage.setItem(key,id);
        }
        return Promise.resolve(id);
    }
    if(!game||!wechat)throw Error('请使用构建包预览');
    return new Promise((resolve,reject)=>wx.login({timeout:6000,
        success:r=>resolve(r.code),fail:()=>reject(Error('微信授权失败'))}));
}

async function send(path:string,method:string,token?:string,data?:object):Promise<ResponseData>{
    if(!game)throw Error('缺少游戏配置');
    const url=game.api+'/v1/'+path;
    const header:Record<string,string>={};
    if(token)header.Authorization='Bearer '+token;
    if(data)header['Content-Type']='application/json';
    if(wechat)return new Promise((resolve,reject)=>wx.request({
        url,method,timeout:9000,header,data,success:resolve,fail:()=>reject(Error('服务连接失败'))
    }));
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),9000);
    try{
        const res=await fetch(url,{method,headers:header,body:JSON.stringify(data),signal:controller.signal});
        return {statusCode:res.status,data:await res.json()};
    }catch{throw Error('服务连接失败');}
    finally{clearTimeout(timer);}
}

function checked<T>(result:ResponseData):T{
    if(result.statusCode!==200)throw Error(result.data?.error||'服务暂不可用');
    return result.data;
}

export class Session {
    private token='';
    private pending?:Promise<Profile>;
    login():Promise<Profile>{
        if(!this.pending)this.pending=this.open().finally(()=>{this.pending=undefined;});
        return this.pending;
    }
    private async open(){
        const code=await credential();
        const result=checked<{token:string;player:Profile}>(await send('session','POST',undefined,{code}));
        this.token=result.token;
        return result.player;
    }
    async me():Promise<Profile>{
        if(!this.token)await this.login();
        let result=await send('me','GET',this.token);
        if(result.statusCode===401){
            await this.login();
            result=await send('me','GET',this.token);
        }
        return checked<Profile>(result);
    }
    async logout(){
        checked(await send('session','DELETE',this.token));
        this.token='';
    }
}

export async function copyUid(data:string){
    if(wechat)return new Promise<void>((resolve,reject)=>wx.setClipboardData({data,success:resolve,fail:reject}));
    await navigator.clipboard.writeText(data);
}
