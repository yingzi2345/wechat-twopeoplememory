import {day} from './core.mjs'
import {displacement} from './sequence.mjs'

export function savePoint({title,cal,seq,keep,current,hits,points,speed,steps,useControls}){
    const {lum,h,cols}=current
    return JSON.stringify({v:1,title,cal,seq,keep,hits,points,speed,steps,useControls,
        at:Date.now(),signature:{h,cols,data:lum.toBase64()}})
}
// Only the trailing 350 OCR lines can be corrected by append(). Avatar
// positions are append-only. Advance the cursor only after a committed save.
const chunk=512
export function draftDelta(state,previous={}){
    const {people,lines,...rest}=state.seq
    const cursor={people:people.length,lines:lines.length}
    const pages={0:savePoint({...state,seq:{...rest,...cursor}})}
    function write(data,last,base){
        if(data.length<last)last=0
        for(let i=Math.floor(last/chunk);i*chunk<data.length;i++){
            pages[2*i+base]=JSON.stringify(data.slice(i*chunk,(i+1)*chunk))
        }
    }
    write(people,previous.people||0,1)
    write(lines,Math.max(0,(previous.lines||0)-350),2)
    for(const [key,base] of [['people',1],['lines',2]]){
        for(let i=Math.ceil(cursor[key]/chunk);i*chunk<previous[key];i++)pages[2*i+base]=null
    }
    return {pages,cursor}
}
export function openDraft(value){
    if(typeof value==='string')return JSON.parse(value)
    const draft=JSON.parse(value[0])
    for(const [key,base] of [['people',1],['lines',2]]){
        const count=draft.seq[key],data=[]
        if(!Number.isSafeInteger(count)||count<0)throw Error('草稿长度无效')
        for(let i=0;i*chunk<count;i++){
            const part=JSON.parse(value[2*i+base])
            if(!Array.isArray(part)||part.length!==Math.min(chunk,count-i*chunk))throw Error('草稿分块不完整')
            data.push(...part)
        }
        draft.seq[key]=data
    }
    return draft
}
export function matchPoint(snapshot,frame,sig,hits){
    const {cal,signature}=snapshot
    if(frame.width!==cal.w||frame.height!==cal.h)throw Error('请将窗口还原为 '+cal.w+' × '+cal.h+' 像素，再重新定位。')
    const before={...signature,lum:Uint8Array.fromBase64(signature.data)}
    const dy=displacement(before,sig)
    if(dy!==0||!hits.length||hits.length!==snapshot.hits.length)return null
    const common=snapshot.hits.filter(p=>p.y+dy<cal.bottom-cal.radius)
    if(common.length<Math.min(2,snapshot.hits.length)||common.length===0)return null
    if(!common.every(p=>hits.some(h=>p.s===h.s&&Math.abs(h.y-p.y-dy)<=2)))return null
    return dy
}

// Do not stop on a timestamp alone. Two adjacent, fully enclosed groups
// must agree on date, time, side, order, count and available text.
function groups(rows){
    let out=[]
    for(const m of rows){
        if(!m.t||!m.estimated)continue
        if(out.at(-1)?.[0].t!==m.t)out.push([])
        out.at(-1).push(m)
    }
    return out
}
export function recentAnchor(existing){
    const indexed=new Map()
    const old=groups(existing.slice(-4000))
    for(let i=1;i<old.length;i++)indexed.set(old[i-1][0].t,[old[i-1],old[i]])
    function same(a,b){
        return a.length===b.length&&a.every((m,j)=>m.t===b[j].t&&m.s===(b[j].s==='我'?0:1)&&(!m.c||!b[j].c||m.c===b[j].c))
    }
    return rows=>{
        const scanned=groups(rows)
        for(let j=1;j+2<scanned.length;j++){
            const a=scanned[j],b=scanned[j+1],pair=indexed.get(a[0].t)
            if(pair&&a.length+b.length>=3&&same(pair[0],a)&&same(pair[1],b))return a[0].t
        }
        return null
    }
}
export function checkpointLabel(d){
    const times=d.seq.lines.filter(l=>l.t)
    const t=times.length?times.reduce((r,l)=>Math.min(r,l.t),Infinity):0
    return d.seq.pages+' 屏 · 约 '+d.seq.people.length+' 条 · '+(t?'最早分组 '+day(t)+' '+new Date(t).toTimeString().slice(0,5):'尚无日期标记')
}
