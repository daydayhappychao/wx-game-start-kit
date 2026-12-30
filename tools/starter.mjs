import { createHash,randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync,realpathSync } from 'node:fs';
import { dirname,resolve,basename,join,relative,isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const [action,path,...args]=process.argv.slice(2);
if(!path||!['create','diff','update'].includes(action))
    throw Error('node tools/starter.mjs create ../my-game 游戏名 3400 或 diff|update ../my-game');
const dest=resolve(path);
const inside=(a,b)=>!relative(a,b).startsWith('..')&&!isAbsolute(relative(a,b));
if(inside(root,dest)||inside(dest,root))throw Error('请使用独立目录');
const json=value=>JSON.stringify(value,null,2)+'\n';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const manifest=read(join(root,'tools/release.json'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const content=new Map();
function safe(base,file){
    let p=base;
    for(const part of file.split('/')){
        if(!part||part==='.'||part==='..')throw Error('文件路径无效 '+file);
        p=join(p,part);
        if(lstatSync(p,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('不处理软链接 '+p);
    }
    return p;
}
for(const file of [...manifest.seed,...manifest.managed]){
    if(/(^|\/)(\.env(?!\.example$)|node_modules|build\/|temp\/|project\.private)/.test(file))
        throw Error('拒绝分发 '+file);
    content.set(file,readFileSync(safe(root,file)));
}
const hashes=Object.fromEntries(manifest.managed.map(file=>[file,hash(content.get(file))]));
const write=(file,data)=>{
    const target=safe(dest,file);
    mkdirSync(dirname(target),{recursive:true});
    writeFileSync(target,data);
};
if(action==='create'){
    const id=basename(dest),[title,portText]=args,port=Number(portText);
    if(!/^[a-z][a-z0-9-]{1,47}$/.test(id)||!title?.trim()||args.length!==2||
        !Number.isInteger(port)||port<1024||port>45000)throw Error('目录用小写英文开头，可含数字和短横线。请指定标题和 1024–45000 的端口');
    if(existsSync(dest)&&(realpathSync(dest)!==dest||readdirSync(dest).length))throw Error('目标必须是空目录或新目录');
    mkdirSync(dest,{recursive:true});
    const pkg=read(join(root,'package.json'));
    if(pkg.name===id)throw Error('请使用区别于脚手架的项目标识');
    pkg.name=id;pkg.uuid=randomUUID();
    const lock=read(join(root,'package-lock.json'));
    lock.name=lock.packages[''].name=id;
    content.set('package.json',json(pkg));
    content.set('package-lock.json',json(lock));
    content.set('game.config.json',json({title,subtitle:'账号与会话示例',port}));
    const wechat=read(join(root,'project.config.json'));
    content.set('project.config.json',json({...wechat,appid:'touristappid',projectname:id}));
    content.set('PROJECT.md','# '+title+'\n\n项目标识 `'+id+'`。开发服务端口 '+port+'，网页端口 '+(port+1)+'。\n');
    for(const [file,data] of content)write(file,data);
    write('.starter.json',json({version:manifest.version,hashes}));
    console.log('已生成',dest,'· 执行 npm run setup && npm run build:web && npm run dev');
}else{
    if(realpathSync(dest)!==dest)throw Error('请使用真实目录');
    const old=read(safe(dest,'.starter.json'));
    const version=s=>s.split('.').reduce((a,n)=>a*1000+Number(n),0);
    if(version(old.version)>version(manifest.version))throw Error('拒绝降级模板');
    console.log(old.version,'→',manifest.version);
    const keep=new Set(args);
    const conflicts=[],changes=[];
    for(const [file,h] of Object.entries(hashes)){
        if(old.hashes[file]===h)continue;
        const target=safe(dest,file);
        const current=existsSync(target)?hash(readFileSync(target)):undefined;
        if(current===h)continue;
        if(current===old.hashes[file]){
            changes.push(file);console.log('可更新',file);
        }else if(keep.delete(file))console.log('保留手工合并',file);
        else{conflicts.push(file);console.log('需手工合并',file);}
    }
    for(const file of Object.keys(old.hashes))if(!(file in hashes))console.log('已停止维护，保留本地文件',file);
    if(keep.size)throw Error('只能指定需手工合并的文件');
    if(conflicts.length)throw Error('未写入。请先手工合并，再在 update 命令末尾列出已解决的相对路径');
    if(action==='update'){
        for(const file of changes)write(file,content.get(file));
        write('.starter.json',json({version:manifest.version,hashes}));
    }
    console.log(action==='diff'?'仅预览':'已更新',changes.length,'个文件');
}
