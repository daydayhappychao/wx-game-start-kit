import { _decorator, Component, Node, Color, Graphics, Label, UITransform, view } from 'cc';
import { Session, copyUid, game } from './Session';
import type { Profile } from './Session';

const {ccclass} = _decorator;
const ink = '#182c4c', muted = '#657793', accent = '#305dcc';

function block(parent:Node, name:string, x:number, y:number, width:number, height:number,
               background?:string, radius=0) {
    const node = new Node(name);
    node.layer = parent.layer;
    node.parent = parent;
    node.setPosition(x,y);
    node.addComponent(UITransform).setContentSize(width,height);
    if (background) {
        const g = node.addComponent(Graphics);
        g.fillColor = new Color(background);
        if (radius) g.roundRect(-width/2,-height/2,width,height,radius);
        else g.rect(-width/2,-height/2,width,height);
        g.fill();
    }
    return node;
}

function label(parent:Node, text:string, y:number, size:number, color=ink, bold=false) {
    const width = parent.getComponent(UITransform)!.width;
    const node = block(parent,'Text',0,y,width-22,size*1.6);
    const l = node.addComponent(Label);
    l.overflow = Label.Overflow.SHRINK;
    l.fontSize = size;
    l.lineHeight = Math.round(size*1.45);
    l.isBold = bold;
    l.color = new Color(color);
    l.string = text;
    return l;
}

function timestamp(value:string) {
    const d = new Date(value);
    const pad = (v:number)=>String(v).padStart(2,'0');
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
        +' '+pad(d.getHours())+':'+pad(d.getMinutes());
}

// 可替换的账号示例。会话、传输与平台适配独立保留在 Session.ts。
@ccclass('Home')
export class Home extends Component {
    private session = new Session();
    private stage!:Node;
    private account!:Node;
    private player?:Profile;
    private busy = false;

    onLoad() {
        block(this.node,'Background',0,0,5000,5000,'#f1f5fb');
        this.stage = block(this.node,'Example',0,0,720,1100);
        this.fit();
        view.on('canvas-resize',this.fit,this);
        const logo = block(this.stage,'Logo',0,433,108,108,accent,28);
        for (const x of [-16,16]) for (const y of [-16,16]) {
            block(logo,'Tile',x,y,26,26,x>0&&y<0?'#9ee0ff':'#ffffff',4);
        }
        label(this.stage,game?.title||'微信小游戏',300,50,ink,true);
        label(this.stage,game?.subtitle||'',231,28,muted);
        block(this.stage,'Shadow',0,-146,632,626,'#e5ecf7',34);
        this.account = block(this.stage,'Account',0,-138,632,626,'#ffffff',34);
        void this.connect();
    }

    onDestroy() { view.off('canvas-resize',this.fit,this); }
    private fit() {
        const size = view.getVisibleSize();
        const scale = Math.min(size.width/720,size.height/1100);
        this.stage.setScale(scale,scale,1);
    }

    private button(text:string,x:number,y:number,width:number,run:()=>void,primary=false) {
        const n = block(this.account,text,x,y,width,86,primary?accent:'#edf2fa',18);
        label(n,text,0,29,primary?'#ffffff':ink,true);
        n.on(Node.EventType.TOUCH_END,()=>{if (!this.busy) run();});
    }

    private draw(message='') {
        if (!this.isValid) return;
        for (const n of [...this.account.children]) { n.removeFromParent(); n.destroy(); }
        const p = this.player;
        const mode = game?.local?'本地模拟账号':'微信账号';
        label(this.account,mode,240,25,muted);
        label(this.account,this.busy?'请稍候…':p?.nickname||'未登录',171,38,ink,true);
        if (this.busy) return;
        if (p) {
            const copy = block(this.account,'Copy UID',0,74,550,76,'#f3f7ff',14);
            const uid = label(copy,'UID   '+p.uid+'     复制',0,24,accent);
            copy.on(Node.EventType.TOUCH_END,async()=>{
                try {
                    await copyUid(p.uid);
                    if (uid.isValid) uid.string = '已复制 UID';
                } catch {
                    if (uid.isValid) uid.string = p.uid;
                }
            });
            label(this.account,'注册时间      '+timestamp(p.createdAt),-23,25,muted);
            label(this.account,'最近登录      '+timestamp(p.lastLogin),-77,25,muted);
            this.button('刷新资料',-140,-231,266,()=>this.connect(true),true);
            this.button('退出登录',140,-231,266,()=>this.leave());
        } else {
            this.button('登录',0,-231,548,()=>this.connect(),true);
        }
        label(this.account,message||(p?'已登录':'点击登录以查看账号资料'),p?-146:0,24,p?'#0f806a':muted);
    }

    private async connect(refresh=false) {
        this.busy = true;
        this.draw();
        let message = '';
        try {
            this.player = refresh ? await this.session.me() : await this.session.login();
            if (refresh) message = '资料已刷新';
        } catch (e) {
            this.player = undefined;
            message = e instanceof Error ? e.message : '登录失败';
        } finally {
            this.busy = false;
            this.draw(message);
        }
    }

    private async leave() {
        this.busy = true;
        try {
            await this.session.logout();
            this.player = undefined;
            this.busy = false;
            this.draw('已退出登录');
        } catch {
            this.busy = false;
            this.draw('退出失败，请重试');
        }
    }
}
