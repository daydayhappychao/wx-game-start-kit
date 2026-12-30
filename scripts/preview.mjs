import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';


import game from '../game.config.json' with {type:'json'};
import pkg from '../package.json' with {type:'json'};
const runtime=JSON.stringify({title:game.title,subtitle:game.subtitle,id:pkg.name,api:'',local:true}).replaceAll('<','\\u003c');
const base=fileURLToPath(new URL('../build/web-mobile/',import.meta.url));
const types={'.webp':'image/webp','.png':'image/png','.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm'};
export const preview=online=>createServer(async(req,res)=>{
    try {
        const url=new URL(req.url,'http://localhost');
        if(online&&(url.pathname.startsWith('/v1/')||url.pathname==='/admin'||url.pathname.startsWith('/admin/'))){
            const upstream=request({host:'127.0.0.1',port:game.port,path:url.pathname+url.search,method:req.method,
                headers:{...req.headers,host:'127.0.0.1:'+game.port},timeout:9000},response=>{
                res.writeHead(response.statusCode,response.headers);
                response.pipe(res);
            });
            upstream.on('timeout',()=>upstream.destroy());
            upstream.on('error',()=>{res.writeHead(502);res.end();});
            req.pipe(upstream);
            return;
        }
        if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
        const path=resolve(base,decodeURIComponent(url.pathname.slice(1)) || 'index.html');
        if(!path.startsWith(base) || path.includes(sep+'.')) throw Error();
        const data=await readFile(path);
        res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');
        if(online&&path===resolve(base,'index.html')){
            res.end(data.toString().replace('<head>',()=>'<head><script>globalThis.GAME_CONFIG='+runtime+'</script>'));
        }else res.end(data);
    } catch {res.writeHead(404);res.end();}
});

if(process.argv[1]===fileURLToPath(import.meta.url)){
    preview(true).listen(game.port+1,'127.0.0.1',()=>console.log('联机 Web 开发版 http://127.0.0.1:'+(game.port+1)));
}
