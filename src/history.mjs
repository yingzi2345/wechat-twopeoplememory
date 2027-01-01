import {marker} from './sequence.mjs'
import {kind,day} from './core.mjs'

// A chat history list is newest first. Each entry contains the sender's
// accessible button followed by one message with a timestamp at its end.
const suffix=/(?:^|\s)((?:(?:昨天|今天|前天|星期[一二三四五六日天]|周[一二三四五六日天]|(?:(?:\d{4})[年./-])?\d{1,2}[月./-]\d{1,2}日?)\s*)?(?:上午|下午|中午|晚上|凌晨|早上)?\s*\d{1,2}[:：]\d{2}(?:[:：]\d{2})?)$/
const types=new Map([['ChatImageItemView','图片'],['ChatVoiceItemView','语音'],['ChatVideoItemView','视频'],['ChatEmojiItemView','表情'],['ChatFileItemView','文件']])
export function historyPage(items,base=day()){
    let sender='',unknown=0,system=0,rows=[]
    const who=new Set()
    for(const n of items){
        const text=String(n.text||'').trim(),cls=n.kind?.split('::').at(-1)
        if(n.button){sender=sender?'':text;continue}
        const s=sender;sender=''
        if(['ChatItemView','ChatSystemInfoItemView'].includes(cls)){system++;continue}
        const m=text.match(suffix)
        let t=m?marker(m[1],base):null
        const tail=m?.[1].match(/\d[:：]\d{2}[:：](\d{2})$/)
        if(t&&tail)t=+tail[1]<60?t+1000*Number(tail[1]):null
        if(!t||!s||s.length>100){unknown++;continue}
        if(rows.at(-1)?.t<t)throw Error('时间顺序不符。请打开「全部」列表，并确认最新消息在最上方。')
        who.add(s)
        if(who.size>2)throw Error('出现第三位发送人。已停止，请仅选择双方单聊。')
        const c=text.slice(0,m.index).trim()
        const k=types.get(cls)||kind('',c)
        rows.push({t,s,c,k,rid:n.rid||'',minute:!tail})
    }
    if(!rows.length)throw Error('列表没有提供可配对的发送人、消息和时间。请改用流水线扫描或单聊文件。')
    return {rows,unknown,system}
}
const same=(a,b)=>a.t===b.t&&a.s===b.s&&a.k===b.k&&a.c===b.c
export function joinPage(prev,next){
    if(!prev.length)return next
    if(prev.length===next.length&&next.every((x,i)=>same(x,prev[i])))return []
    const max=Math.min(prev.length,next.length)
    const uniqueIds=rows=>{
        const counts=new Map()
        for(const m of rows)if(m.rid)counts.set(m.rid,(counts.get(m.rid)||0)+1)
        return counts
    }
    const before=uniqueIds(prev),after=uniqueIds(next)
    let valid=0,byId=0,match=0,ids=0
    // Search only possible starts in the overlap, including fully cached lists.
    for(let n=max;n>0;n--){
        const start=prev.length-n
        if(!same(prev[start],next[0])||!same(prev.at(-1),next[n-1]))continue
        let all=true,stable=true
        for(let i=0;i<n;i++){
            let p=prev[start+i],q=next[i]
            if(!same(p,q)){all=false;break}
            if(!p.rid||p.rid!==q.rid||before.get(p.rid)!==1||after.get(q.rid)!==1)stable=false
        }
        if(!all)continue
        valid++;match=n
        if(stable){byId++;ids=n}
        if(byId>1)break
    }
    if(byId===1)match=ids
    else if(valid!==1||match<2)throw Error('两次读取缺少唯一重叠，已停止。请核对最后一条，当前批次仍可导入。')
    if(next[match]?.t>prev.at(-1).t)throw Error('翻页后时间顺序异常，已暂停。')
    return next.slice(match)
}
export const forImport=rows=>rows.slice().reverse().map(({rid,...message})=>message)
