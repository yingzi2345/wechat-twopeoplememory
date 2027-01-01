import {clock,day,shift,pad,stamp,kind} from './core.mjs'

// Work in device pixels. The user marks both avatars and the limits of the
// scrolling area. Neither the input box nor the title bar is part of the match.
export function calibrate(frame,points){
    const [first,last,left,right]=points
    const top=Math.min(first.y,last.y), bottom=Math.max(first.y,last.y)
    const {width:w,height:h,data}=frame
    const radius=Math.max(8,Math.min(18,Math.round(Math.min(left.x,w-right.x)*.34)))
    if(bottom-top<185||top<0||bottom>h)throw Error('请把聊天区域放大，标出至少 185 像素高的消息区。')
    if(left.x>w*.32||right.x<w*.68)throw Error('请分别点左侧和右侧的头像中心。')
    const patterns=[right,left].map(({x,y},s)=>{
        if(y<=top+radius||y>=bottom-radius||x<=radius||x>=w-radius)throw Error('请在消息区内选择完整的头像。')
        let samples=[]
        for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){
            let offset=(Math.round(a*radius/4)*w+Math.round(b*radius/4))*4
            const p=(y*w+x)*4+offset
            samples.push([offset,data[p],data[p+1],data[p+2],Math.round(a*radius/4),Math.round(b*radius/4)])
        }
        const spread=[1,2,3].map(ch=>{
            const values=samples.map(pt=>pt[ch])
            return Math.max(...values)-Math.min(...values)
        })
        if(Math.max(...spread)<35)throw Error('选到了纯色区域，请点头像中有明显花纹的部分。')
        return {x,y,s,samples}
    })
    return {patterns,top,bottom,radius,w,h}
}

export function avatars(frame,cal){
    let hits=[]
    const {data,width:w}=frame
    for(const {x,s,samples:raw} of cal.patterns){
        const bandWidth=2*cal.radius+3
        const pixels=frame.bands||data
        // Compact frames contain native BGRx strips. The original calibration
        // canvas is RGBA. Match on original pixels, never on the JPEG preview.
        const samples=frame.bands?raw.map(([,r,g,b,dy,dx])=>[(dy*bandWidth+dx)*4,b,g,r]):raw
        const good=[]
        for(let y=cal.top+cal.radius;y<cal.bottom-cal.radius;y++){
            let best=Infinity
            for(let dx=-1;dx<=1;dx++){
                let p=frame.bands?4*((s*(cal.bottom-cal.top)+y-cal.top)*bandWidth+cal.radius+1+dx):4*(y*w+x+dx),sum=0
                for(const [di,r,g,b] of samples){
                    sum+=Math.abs(pixels[p+di]-r)+Math.abs(pixels[p+di+1]-g)+Math.abs(pixels[p+di+2]-b)
                    if(sum>samples.length*3*12)break
                }
                best=Math.min(best,sum/(samples.length*3))
            }
            if(best<=12)good.push({x,y,s,score:best})
        }
        const keep=[]
        for(let a of good.sort((a,b)=>a.score-b.score)){
            if(!keep.some(b=>Math.abs(a.y-b.y)<cal.radius*2.7))keep.push(a)
        }
        hits.push(...keep)
    }
    return hits.sort((a,b)=>a.y-b.y)
}

export function profile(frame,cal){
    let {width:w,data}=frame
    const cols=48,h=cal.bottom-cal.top
    if(frame.lum)return {lum:frame.lum,h,cols}
    const xs=Array.from({length:cols-6},(_,i)=>Math.floor(w*(.075+.85*i/(cols-7))))
    for(const p of cal.patterns)xs.push(p.x-6,p.x,p.x+6)
    const lum=new Uint8Array(cols*h)
    for(let y=0;y<h;y++)for(let i=0;i<cols;i++){
        const j=((y+cal.top)*w+xs[i])*4
        lum[y*cols+i]=(data[j]+data[j+1]*2+data[j+2])>>2
    }
    return {lum,h,cols}
}

// A scroll up moves old pixels down. Require a distinct match across the
// overlapping region. Repeated patterns and blank screens must not add pages.
export function displacement(before,after){
    const {lum:a,h,cols:w}=before,b=after.lum
    if(after.h!==h||after.cols!==w)throw Error('聊天区域发生变化。')
    const detailByRow=new Uint32Array(h)
    for(let y=6;y<h-5;y++){
        const p=y*w
        for(let x=0;x<w;x++)detailByRow[y]+=Math.min(60,Math.abs(a[p+x]-a[p+x-w*4]))
    }
    const candidates=[]
    // Anything above .41 + .055 can neither win nor veto the winner.
    // Reusing the denominator allows an exact early exit on bad offsets.
    search:for(let dy=0;dy<Math.floor(h*.76);dy++){
        let error=0,detail=0,n=0
        const inc=Math.max(1,Math.floor((h-dy)/120))
        for(let y=6;y<h-dy-5;y+=inc){detail+=detailByRow[y];n+=w}
        const budget=detail*.466
        for(let y=6;y<h-dy-5;y+=inc){
            let p=y*w,q=(y+dy)*w
            for(let x=0;x<w;x++)error+=Math.min(60,Math.abs(a[p+x]-b[q+x]))
            if(dy&&error>budget)continue search
        }
        if(!dy&&error/n<.055)return 0
        if(detail/n>.4)candidates.push({dy,loss:error/detail,mae:error/n})
    }
    candidates.sort((l,r)=>l.loss-r.loss)
    let best=candidates[0]
    if(!best||best.loss>.41||best.mae>4.5)return null
    if(candidates.some(o=>Math.abs(o.dy-best.dy)>6&&o.loss<best.loss+.055))return null
    return best.dy
}

export function marker(text,base){
    const s=text.trim().replace(/^(?:昨天|前天|今天)?\s*[0-9OＯo]{1,2}[:：][0-9OＯo]{2}$/,v=>v.replace(/[OＯo]/g,'0')).replace(/[\s()（）]/g,'').replace(/：/g,':').replace(/星期天/g,'星期日')
    const m=s.match(/^(?:(今天|昨天|前天)|(?:(?:(\d{4})[年.\/-])?(\d{1,2})[月.\/-](\d{1,2})日?)?(?:周|星期|礼拜)?([一二三四五六日天])?)?(上午|下午|凌晨|中午|晚上|早上)?(\d{1,2}):(\d{2})(?::\d{2})?$/)
    if(!m)return null
    let [,rel,year,mon,d,wd,ap,h,min]=m
    let date=base
    if(rel)date=shift(base,rel==='昨天'?-1:rel==='前天'?-2:0)
    else if(mon){
        let y=year||base.slice(0,4)
        date=y+'-'+pad(+mon)+'-'+pad(+d)
        if(!year&&date>base)date=(+y-1)+date.slice(4)
    }else if(wd){
        const w='日一二三四五六'.indexOf(wd==='天'?'日':wd)
        date=shift(base,-((new Date(base+'T12:00').getDay()-w+7)%7||7))
    }
    if(date>base||+min>59||+h>23||ap&&+h>12)return null
    if(ap)h=+h%12+(/下午|中午|晚上/.test(ap)?12:0)
    let t=clock(date+' '+pad(+h)+':'+min)
    return Number.isFinite(t)?t:null
}

export function newSequence(base=day()){
    return {base,offset:0,pages:0,people:[],lines:[],empty:0}
}
export function append(seq,cal,hits,lines,dy,keep){
    seq.mode=keep?'text':'count'
    const nextOffset=seq.offset-dy
    const pos=cal.top+nextOffset
    const nearby=seq.people.slice(-100)
    for(const p of hits){
        const y=p.y+nextOffset
        if(!nearby.some(a=>p.s===a.s&&Math.abs(a.y-y)<cal.radius*1.65))seq.people.push({s:p.s,y})
    }
    const old=seq.lines.slice(-350)
    for(const l of lines){
        const y=pos+l.y+l.h/2
        const x=l.x+l.w/2
        if(l.y<1||l.y+l.h>=cal.bottom-cal.top-1)continue
        const compact=l.direct?l.text:l.text.replace(/(?<=[\u3000-\u9fff]) +(?=[\u3000-\u9fff])/g,'').trim()
        let time=Math.abs(x-cal.w*.5)<Math.max(20,cal.w*.065)?marker(compact,seq.base):null
        if(!time){
            if(!compact||!keep||x<=cal.patterns[1].x+cal.radius||x>=cal.patterns[0].x-cal.radius)continue
            if(/^(查看更多消息|以下为新消息|加载中|查看更多聊天记录)$/.test(compact))continue
        }
        const prior=old.find(o=>Math.abs(o.y-y)<Math.max(5,l.h*.42)&&Math.abs(o.x-x)<Math.max(20,l.h*2))
        if(prior){
            if(time)prior.t=time
            if(keep&&!time&&!prior.t&&compact.length>prior.c.length)prior.c=compact
            continue
        }
        seq.lines.push({x,y,t:time,c:time?'':compact})
    }
    seq.offset=nextOffset
    seq.pages++
    seq.empty=hits.length?0:seq.empty+1
}

// Times in the WeChat UI apply to a group of messages. Never assign a
// timestamp to an avatar preceding the oldest visible time separator.
export function summarize(seq,radius){
    const people=[...seq.people].sort((a,b)=>a.y-b.y)
    const lines=[...seq.lines].sort((a,b)=>a.y-b.y)
    let i=0,t=null,invalid=0,last=null
    const rows=[],daily=new Map()
    for(let j=0;j<people.length;j++){
        const p=people[j],start=p.y-radius*1.45,end=(people[j+1]?.y??Infinity)-radius*1.45
        while(i<lines.length&&lines[i].y<start){
            if(lines[i].t)t=lines[i].t
            i++
        }
        if(t&&last&&t<last){invalid++;t=null}
        let c=''
        while(i<lines.length&&lines[i].y<end&&!lines[i].t){
            if(lines[i].c)c+=(c?'\n':'')+lines[i].c
            i++
        }
        let d=t?day(t):'时间待确认'
        if(!daily.has(d))daily.set(d,[0,0])
        daily.get(d)[p.s]++
        rows.push({t,c,s:p.s?'她':'我',k:c?kind('',c):'其他',estimated:true,scanMode:seq.mode||'count'})
        if(t)last=t
    }
    return {rows,daily,invalid,known:rows.filter(m=>m.t)}
}
export function scanCSV(result,detail){
    let rows=detail?
        [['时间','发送人','内容','类型','时间依据','扫描模式'],...result.rows.map(m=>[m.t?stamp(m.t):'',m.s,m.c,m.c?m.k:m.scanMode==='text'?'未识别文字':'仅计数',m.t?'画面分组时间（估算）':'时间待确认',m.scanMode==='text'?'识别文字':'仅计数'])]:
        [['日期','我','她','估算合计'],...[...result.daily].map(([d,p])=>[d,p[0],p[1],p[0]+p[1]])]
    const cell=s=>'"'+String(s).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
    return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')
}
