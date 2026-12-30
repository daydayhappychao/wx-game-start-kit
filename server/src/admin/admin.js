'use strict';
const $=s=>document.querySelector(s);
let token='',page=1,query='',current,revision=0;
const dialog=$('dialog');
function reset(){
    token='';page=1;query='';revision++;current=null;
    $('#q').value='';$('#desk').hidden=$('#logout').hidden=$('#mode').hidden=true;
    $('#login').hidden=false;$('#title').textContent='小游戏运营后台';
    $('tbody').replaceChildren();dialog.close();$('#error').textContent='';
}
async function api(path,data){
    const res=await fetch('/admin/api/'+path,{
        method:data?'POST':'GET',body:JSON.stringify(data),
        headers:{Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})}
    });
    if(res.status===401)reset();
    const value=await res.json();
    if(!res.ok)throw Error(value.error||'服务异常');
    return value;
}
function bind(selector,event,fn){
    $(selector).addEventListener(event,async e=>{
        e.preventDefault();
        $('#error').textContent=$('#warning').textContent='';
        try{await fn();}catch(err){$(dialog.open?'#warning':'#error').textContent=err.message;}
    });
}
function add(parent,tag,text,style=''){
    const n=document.createElement(tag);
    n.className=style;n.textContent=text;parent.append(n);return n;
}
const date=value=>new Date(value).toLocaleString('zh-CN',{hour12:false});
async function refresh(){
    const id=++revision;
    const stats=await api('overview');
    const list=await api('players?'+new URLSearchParams({page,q:query}));
    if(id!==revision)return;
    $('#login').hidden=true;
    $('#desk').hidden=$('#logout').hidden=$('#mode').hidden=false;
    $('#title').textContent=stats.title;
    $('#mode').textContent=stats.local?'本地联调':'微信环境';
    for(const key of ['total','newUsers','active','blocked'])$('#'+key).textContent=stats[key];
    const body=$('tbody');body.replaceChildren();
    for(const p of list.players){
        const tr=add(body,'tr','');
        add(add(tr,'td',p.nickname),'code',p.uid);
        add(add(tr,'td',''),'span',p.blocked?'已封禁':'正常',p.blocked?'pill off':'pill');
        add(tr,'td',date(p.createdAt));add(tr,'td',date(p.lastLogin));
        add(add(tr,'td',''),'button','查看档案').dataset.uid=p.uid;
    }
    $('#empty').hidden=!!list.players.length;
    $('#count').textContent='共 '+list.total+' 人　·　第 '+page+' 页';
    $('#prev').disabled=page<=1;$('#next').disabled=page*15>=list.total;
}
async function detail(uid){
    const {player:p,events}=await api('players/'+uid);
    if(!token)return;
    current=p;
    $('#nickname').textContent=p.nickname;
    $('#uid').textContent=p.uid;
    $('#info').textContent=(p.blocked?'已封禁':'正常')+'\n注册于 '+date(p.createdAt)+'\n最近登录 '+date(p.lastLogin);
    $('#reason').value='';
    $('#submit').textContent=p.blocked?'解除封禁':'封禁账号';
    $('#submit').className=p.blocked?'':'danger';
    const box=$('#events');box.textContent=events.length?'':'暂无操作记录';
    for(const event of events)add(box,'p',date(event.createdAt)+(event.blocked?'　封禁':'　解封')+'\n'+event.reason);
    dialog.showModal();
}
bind('#login','submit',async()=>{
    token=$('#password').value.trim();$('#password').value='';await refresh();
});
bind('#logout','click',reset);
bind('#search','submit',()=>{page=1;query=$('#q').value.trim();return refresh();});
bind('#refresh','click',refresh);
bind('#prev','click',()=>{page--;return refresh();});
bind('#next','click',()=>{page++;return refresh();});
bind('#close','click',()=>dialog.close());
$('tbody').addEventListener('click',e=>{
    const uid=e.target.dataset.uid;
    if(uid)detail(uid).catch(err=>$('#error').textContent=err.message);
});
bind('#action','submit',async()=>{
    const {uid,blocked,nickname}=current;
    if(!confirm('确认'+(blocked?'解封':'封禁')+'「'+nickname+'」？'))return;
    $('#submit').disabled=true;
    try{
        await api('players/'+uid+'/status',{blocked:!blocked,reason:$('#reason').value.trim()});
        dialog.close();await refresh();
    }finally{$('#submit').disabled=false;}
});
