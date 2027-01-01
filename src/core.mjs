export const pad=n=>String(n).padStart(2,'0')
export function day(t=Date.now()){let d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
export function shift(d,delta){let x=new Date(d+'T12:00:00');x.setDate(x.getDate()+delta);return day(x)}
export function time(t){let d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())}
export const stamp=t=>day(t)+' '+time(t)
export const span=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1
export const kinds=['文字','图片','语音','视频','表情','文件','通话','其他']
export const emptyScan=m=>!!m.estimated&&!m.c&&m.k==='其他'
export const messageKind=m=>emptyScan(m)?'扫描无正文':m.k
export function messageLabel(m){
    if(!emptyScan(m))return m.c||'['+m.k+']'
    if(m.scanMode==='count')return '仅计数'
    if(m.scanMode==='text')return '未识别到文字'
    return '旧版扫描未保存正文'
}
export const messageTime=m=>m.estimated?'约 '+time(m.t).slice(0,5):m.minute?time(m.t).slice(0,5):time(m.t)
const sys=/^(系统(通知|消息)?|通知|撤回(消息)?|system|10000|10002)$/i
const ts='(?:\\d{4}[-/.年]\\d{1,2}[-/.月]\\d{1,2}日?|今天|昨天|前天)[T \\t]*(?:上午|下午|晚上|凌晨)?\\s*\\d{1,2}[:：]\\d{2}(?:[:：]\\d{2})?'
const r1=new RegExp('^\\[?('+ts+')\\]?\\s*[-—]?\\s*(.+?)\\s*$')
const r2=new RegExp('^(.{1,90}?)\\s*(?:[-—:：\\t ]|：\\s*\\n)\\s*\\[?('+ts+')\\]?\\s*(?:[-—:：]\\s*)?(.*)$')
export function clock(raw,base=day()){
    let str=String(raw??'').trim()
    let t
    if(/^\d{10}$|^\d{13}$/.test(str))t=Number(str)*(str.length===10?1000:1)
    else if(/^\d{5}(\.\d+)?$/.test(str)) t=Date.parse(new Date(Math.round((Number(str)-25569)*86400)*1000).toISOString().slice(0,19))
    else if(/T.*(Z|[+-]\d\d:?\d\d)$/i.test(str))t=Date.parse(str)
    else{
        str=str.replace(/^今天/,base).replace(/^昨天/,shift(base,-1)).replace(/^前天/,shift(base,-2)).replace(/：/g,':')
        const a=str.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[T\s]*(上午|下午|晚上|凌晨)?\s*(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?$/)
        if(!a)return NaN
        let h=+(a[5]||0)
        if(a[4])h=h%12+(/下午|晚上/.test(a[4])?12:0)
        t=new Date(+a[1],+a[2]-1,+a[3],h,+(a[6]||0),+(a[7]||0)).getTime()
        if(!Number.isFinite(t)||day(t)!==a[1]+'-'+pad(+a[2])+'-'+pad(+a[3])||h>23||a[6]>59||a[7]>59)return NaN
    }
    return t>=new Date(2000,0,1).getTime()&&t<new Date(2100,0,1).getTime()?t:NaN
}
export function kind(k,c){
    let key=String(k||'').toLowerCase()
    if(!key||key==='1'||key==='文字'||key==='text')key=c.match(/^\[([^\]]+)\]$/)?.[1]||'文字'
    if(/^(3|image|photo|图片|照片|图像)$/.test(key))return '图片'
    if(/^(50|call|语音通话|视频通话|通话)$/.test(key))return '通话'
    if(/^(34|voice|audio|语音.*)$/.test(key))return '语音'
    if(/^(43|video|视频)$/.test(key))return '视频'
    if(/^(47|emoji|sticker|动画表情|表情包?|动图)$/.test(key))return '表情'
    if(/^(file|文件)$/.test(key))return '文件'
    if(/^(文字|文本|1|text|消息)$/.test(key))return '文字'
    return c.startsWith('[')&&!k?'表情':'其他'
}
export function csv(text,sep=','){
    let table=[],row=[],cell='',q=false
    for(let i=0;i<text.length;i++){
        const ch=text[i]
        if(ch==='"'&&q&&text[i+1]==='"'){cell+='"';i++}
        else if(ch==='"'&&(q||!cell))q=!q
        else if(!q&&(ch===sep||ch==='\n')){row.push(cell);cell='';if(ch==='\n'){table.push(row);row=[]}}
        else if(ch!=='\r')cell+=ch
    }
    if(q)throw Error('表格有未闭合的引号，请检查最后一条消息。')
    if(cell||row.length){row.push(cell);table.push(row)}
    return table
}
export function tableObjects(table){
    if(!table.length)return []
    const headers=table[0].map(x=>String(x??'').trim())
    return table.slice(1).filter(r=>r.some(x=>String(x??'').trim())).map(r=>Object.fromEntries(headers.map((k,i)=>[k,r[i]??''])))
}
const normal=x=>String(x).toLowerCase().replace(/[_\s-]/g,'')
function pick(r,...names){for(let n of names)if(r[n]!=null&&String(r[n]).trim()!=='')return r[n];return ''}
export function parse(text,ext='txt',base=day()){
    let records=[],invalid=0,system=0,relative=false
    if(Array.isArray(text))records=text
    else {
        text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim()
        if(ext==='json'||ext==='jsonl'||/^[{[]\s*["{]/.test(text)){
            let obj
            const decode=s=>JSON.parse(s,(_k,v,ctx)=>typeof v==='number'&&!Number.isSafeInteger(v)&&ctx?.source?ctx.source:v)
            try{obj=decode(text)}catch{obj=text.split('\n').filter(x=>x.trim()&&!x.trim().startsWith('#')).map(decode)}
            if(obj[0]?._type==='header'&&obj[0].chatlab)obj={...obj[0],members:obj.filter(r=>r._type==='member'),messages:obj.filter(r=>r._type==='message')}
            records=Array.isArray(obj)?obj:obj.messages||obj.rows||obj.data?.messages||obj.data||[obj]
            if(!Array.isArray(records))throw Error('未找到聊天消息数组。')
            if(obj.chatlab&&Array.isArray(obj.members)){
                let members=new Map(obj.members.map(m=>[String(m.platformId),m.accountName||m.groupNickname||m.platformId]))
                records=records.map(m=>({...m,sender:members.get(String(m.sender))??m.accountName??m.sender,type:({0:'文字',1:'图片',2:'语音',3:'视频',4:'文件',5:'表情',23:'通话',25:'文字',80:'系统',81:'系统',99:'其他'})[m.type]||'其他'}))
            }
        }else if(ext==='csv'||ext==='tsv'||/^(?:[^\n]*[,，\t])?(?:时间|timestamp|发送人|time|sender|日期)[,\t，]/i.test(text)){
            let first=text.split('\n',1)[0]
            records=tableObjects(csv(text,first.includes('\t')?'\t':first.includes('，')&&!first.includes(',')?'，':','))
        }else{
            let cur=null, prev=''
            // Desktop multi-select may split "name:" and a timestamp over two lines.
            const separate=new RegExp('^('+ts+')(?:\\s+(.+))?$')
            const lines=text.split('\n')
            for(let i=0;i<lines.length;i++){
                let line=lines[i]
                const alone=lines[i+1]?.trim().match(separate)
                if(alone&&/^[^:：]{1,80}[:：]\s*$/.test(line)){
                    line=line.trim().slice(0,-1)+' '+alone[1]+' '+(alone[2]||'');i++
                }
                line=line.trim()
                if(!line)continue
                let a=line.match(r1),b=line.match(r2)
                if(a){
                    let split=a[2].match(/^(.{1,80}?)(?:\s*[:：]\s*|\t+| {2,})(.*)$/)||a[2].match(/^(\S+) (.*)$/)
                    cur={time:a[1],sender:split?split[1]:a[2],content:split?split[2]:''}
                }else if(b)cur={time:b[2],sender:b[1],content:b[3]}
                else if(prev&&new RegExp('^'+ts+'$').test(line)){cur={time:line,sender:prev,content:''};invalid--}
                else if(cur&&!/^\d{4}[-年/.]\d/.test(line)){ cur.content+=(cur.content?'\n':'')+line;continue }
                else {prev=line;invalid++;cur=null;continue}
                records.push(cur);prev=''
            }
        }
    }
    const messages=[],originalSenders=new Set()
    for(const obj of records){
        if(!obj||typeof obj!=='object'){invalid++;continue}
        const r=Object.fromEntries(Object.entries(obj).map(([k,v])=>[normal(k),v]))
        let who=pick(r,'issender','issend','isoutgoing','fromme','isbyme','是否发送')
        let s=String(pick(r,'sender','sendername','senderdisplayname','senderid','from','fromname','nickname','name','消息发送人','发送者','发送人','发言人','昵称','姓名','对方','s')).trim()
        let k=String(pick(r,'type','msgtype','localtype','类型','消息类型','k')).trim()
        let raw=pick(r,'time','timestamp','createtime','formattedtime','datetime','sendtime','消息发送时间','消息时间','发送时间','时间','日期时间','日期','date','t')
        if(/^\d\d?:\d\d/.test(raw)&&pick(r,'date','日期'))raw=pick(r,'date','日期')+' '+raw
        if(/今天|昨天|前天/.test(raw))relative=true
        let t=clock(raw,base)
        const c=String(pick(r,'content','strcontent','text','message','msg','messagecontent','内容','消息内容','消息','文本','c')).trim()
        if(sys.test(k)||sys.test(s)||/^(?:你|对方|“[^”]+”)撤回了一条消息$/.test(c)){system++;continue}
        if(s)originalSenders.add(s)
        if(originalSenders.size>2)throw Error('检测到两位以上的发送人，请确认只有你们的单聊记录。')
        if(who!==''){
            if(!/^(0|1|true|false|是|否)$/i.test(who)){invalid++;continue}
            s=/^(1|true|是)$/i.test(who)?'我':'她'
        }
        if(!s||s.length>100||!Number.isFinite(t)||(!/^\d{5,13}(\.\d+)?$/.test(String(raw))&&!/[:：]/.test(String(raw)))){invalid++;continue}
        const id=String(pick(r,'msgsvrid','serverid','platformmessageid','msgid','messageid','消息id','id'))
        const estimated=String(pick(r,'时间依据')).includes('估算')
        const mode=pick(r,'扫描模式')
        const scanMode=mode==='识别文字'?'text':mode==='仅计数'?'count':''
        messages.push({s,t,c,k:kind(k,c),...(id&&id!=='0'?{id}:{}),...(estimated?{estimated:true}:{}),...(estimated&&scanMode?{scanMode}:{})})
    }
    return {messages,invalid,system,relative}
}
// A screen group is only approximate. Never silently stack it on a precise
// source for the same day. Offer a reversible, explicit day replacement instead.
export function overlapDays(rows,batches){
    const all=new Map(),mask=m=>m.estimated?1:2
    for(const batch of batches)for(const m of batch){
        const d=day(m.t)
        if(!all.has(d))all.set(d,{date:d,before:0,incoming:0,prev:0,next:0})
        const a=all.get(d);a.incoming++;a.next|=mask(m)
    }
    for(const m of rows){
        const a=all.get(day(m.t))
        if(a){a.before++;a.prev|=mask(m)}
    }
    return [...all.values()].filter(a=>a.before&&(a.prev|a.next)&1).map(a=>({...a,mixed:(a.prev|a.next)===3}))
}
export function mergeDay(old,batches,date){
    const matches=m=>day(m.t)===date
    const removed=old.filter(matches)
    const filtered=batches.map(rows=>rows.filter(matches))
    if(!removed.length||!filtered.some(a=>a.length))throw Error('请重新选择替换日期。')
    const r=merge(old.filter(m=>!matches(m)),filtered)
    if(!r.added||r.conflicts)throw Error('当天数据有冲突，已保留原记录。')
    return {...r,removed}
}
export function merge(old,batches){
    const ids=new Set,counts=new Map, slots=new Map,rows=old.slice()
    const byTime=new Map()
    function indexScan(m,index){
        if(!byTime.has(m.t))byTime.set(m.t,[])
        byTime.get(m.t).push(index)
    }
    const key=m=>[m.t,m.s,m.k,m.c].join('\x1f')
    function remember(m){
        let h=key(m);counts.set(h,(counts.get(h)||0)+1)
        if(m.id)ids.add(m.id)
        else slots.set(h,(slots.get(h)||0)+1)
    }
    old.forEach((m,i)=>{if(m.estimated&&!m.id)indexScan(m,i);else remember(m)})
    let duplicate=0,ambiguous=0,filled=0,conflicts=0
    for(const batch of batches){
        const seen=new Map(),scanGroups=new Map()
        for(const m of batch){
            if(m.estimated&&!m.id){
                if(!scanGroups.has(m.t))scanGroups.set(m.t,[])
                scanGroups.get(m.t).push(m)
                continue
            }
            let h=key(m),n=(seen.get(h)||0)+1;seen.set(h,n)
            if(m.id&&ids.has(m.id)){duplicate++;continue}
            if(!m.id&&n<=(counts.get(h)||0)){duplicate++;ambiguous++;continue}
            if(m.id&&n<=(slots.get(h)||0)){ids.add(m.id);duplicate++;ambiguous++;continue}
            rows.push(m);remember(m)
        }
        // The time label identifies a group, not a unique message. Only
        // enrich an entire matching sequence, preserving the original order.
        for(const [t,group] of scanGroups){
            const indexes=byTime.get(t)
            if(!indexes){
                for(const m of group){indexScan(m,rows.length);rows.push(m)}
                continue
            }
            if(group.length!==indexes.length||group.some((m,i)=>{
                const prev=rows[indexes[i]]
                return prev.s!==m.s||(prev.c&&m.c&&prev.c!==m.c)
            })){
                conflicts+=group.length
                continue
            }
            group.forEach((m,i)=>{
                const index=indexes[i],prev=rows[index]
                if(emptyScan(prev)&&m.c){
                    rows[index]={...prev,c:m.c,k:m.k,scanMode:'text',refill:{batch:m.batch,mode:prev.scanMode}}
                    filled++
                }else duplicate++
            })
        }
    }
    rows.sort((a,b)=>a.t-b.t)
    return {rows,duplicate,ambiguous,filled,conflicts,added:rows.length-old.length}
}
export function undoBatch(rows,batch){
    return rows.filter(m=>m.batch!==batch).map(m=>{
        if(!m.refill||m.refill.batch!==batch)return m
        const {refill,...rest}=m
        if(refill.mode)rest.scanMode=refill.mode
        else delete rest.scanMode
        return {...rest,c:'',k:'其他'}
    })
}
function lowerBound(rows,t){
    let left=0,right=rows.length
    while(left<right){
        const i=(left+right)>>>1
        if(rows[i].t<t)left=i+1
        else right=i
    }
    return left
}
export function range(rows,a,b){
    const lo=clock(a),hi=clock(shift(b,1))||clock(b)+86400000
    return Number.isFinite(lo)&&hi>lo?rows.slice(lowerBound(rows,lo),lowerBound(rows,hi)):[]
}
export function stats(rows,gap=3,asof=day()){
    const dates=new Map(),hr=Array.from({length:24},()=>[0,0]),week=Array.from({length:7},()=>[0,0])
    const sides=[0,1].map(()=>({n:0,chars:0,start:0,early:0,late:0,reply:[],fast:0,big:0,run:0,types:Object.fromEntries([...kinds,'扫描无正文'].map(k=>[k,0]))}))
    let last,run=0,best=0,chain=0,peak='',peakN=0
    for(const m of rows){
        const d=day(m.t),s=sides[m.s],dt=new Date(m.t),newday=!dates.has(d)
        if(newday){
            dates.set(d,[0,0]);s.early++
            if(last)sides[last.s].late++
            chain=last&&shift(day(last.t),1)===d?chain+1:1;best=Math.max(best,chain)
        }
        let a=dates.get(d);a[m.s]++
        if(a[0]+a[1]>peakN){peak=d;peakN=a[0]+a[1]}
        hr[dt.getHours()][m.s]++;week[(dt.getDay()+6)%7][m.s]++
        s.n++;s.types[messageKind(m)]++
        let len=m.k==='文字'?Array.from(m.c.replace(/\s/g,'')).length:0
        s.chars+=len;s.big=Math.max(len,s.big)
        let delta=last?(m.t-last.t)/1000:Infinity
        if(delta>=gap*3600)s.start++
        else if(last.s!==m.s&&delta>0&&!last.estimated&&!m.estimated&&!m.minute&&!last.minute){s.reply.push(delta);if(delta<=10)s.fast++}
        run=last&&last.s===m.s&&delta<gap*3600?run+1:1;s.run=Math.max(s.run,run)
        last=m
    }
    if(last)sides[last.s].late++
    for(const s of sides){
        let a=s.reply.sort((a,b)=>a-b),n=a.length
        s.median=n?(a[(n-1)>>1]+a[n>>1])/2:0;s.mean=n?a.reduce((p,x)=>p+x,0)/n:0
    }
    const current=last&&[asof,shift(asof,-1)].includes(day(last.t))?chain:0
    return {dates,hr,week,sides,best,current,peak,peakN,both:[...dates.values()].filter(([a,b])=>a&&b).length}
}
export function words(rows,terms){
    return terms.filter(Boolean).map(term=>{
        let count=[0,0],first,last,days=new Map()
        for(let m of rows){
            if(!m.c.includes(term))continue
            let n=m.c.split(term).length-1
            count[m.s]+=n;first??=m;last=m
            let d=day(m.t);days.set(d,(days.get(d)||0)+n)
        }
        let peak=[...days].sort((a,b)=>b[1]-a[1])[0]
        return {term,count,first,last,peak,total:count[0]+count[1]}
    })
}
