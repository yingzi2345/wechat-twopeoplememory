import {pad,day,shift,time,stamp,span,clock,kinds,stats,words,range,messageKind,messageLabel,messageTime,emptyScan} from './core.mjs'
import {Heart,House,ChartNoAxesCombined,CalendarDays,MessagesSquare,HeartHandshake,Flower2,BookHeart,Gift,FolderSync,Settings2,ChevronLeft,ChevronRight,ChevronDown,ArrowUpRight,ArrowRight,Plus,Upload,Download,RefreshCw,LockKeyhole,Eye,EyeOff,CloudOff,Flame,MessageCircle,CalendarHeart,Sun,Moon,Stars,Clock,Image as Photo,FileText,Clipboard,FolderOpen,ShieldCheck,Check,X,Search,Star,Dices,Trash2,Play,Database,Monitor,Camera,Info,NotebookPen,Trophy,ChartColumn,SquarePen,Maximize2,MousePointerClick,AlarmClock,Ellipsis,BookOpen,Music} from 'lucide'
const icons={Heart,House,ChartNoAxesCombined,CalendarDays,MessagesSquare,HeartHandshake,Flower2,BookHeart,Gift,FolderSync,Settings2,ChevronLeft,ChevronRight,ChevronDown,ArrowUpRight,ArrowRight,Plus,Upload,Download,RefreshCw,LockKeyhole,Eye,EyeOff,CloudOff,Flame,MessageCircle,CalendarHeart,Sun,Moon,Stars,Clock,Photo,FileText,Clipboard,FolderOpen,ShieldCheck,Check,X,Search,Star,Dices,Trash2,Play,Database,Monitor,Camera,Info,NotebookPen,Trophy,ChartColumn,SquarePen,Maximize2,MousePointerClick,AlarmClock,Ellipsis,BookOpen,Music}
export const esc=x=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]))
export const num=n=>Number(n).toLocaleString('zh-CN')
export const icon=(i,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[i][2].map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
export const btn=(op,label,i='',cl='',attr='')=>'<button type="button" class="'+cl+'" data-a="'+esc(op)+'" '+attr+'>'+(i?icon(i,17):'')+esc(label)+'</button>'
export const ib=(op,i,label,cl='')=>btn(op,'',i,'ib '+cl,'aria-label="'+esc(label)+'" title="'+esc(label)+'"')
export const segment=(key,vals,sel)=>'<div class="seg">'+Object.entries(vals).map(([k,v])=>btn(key+':'+k,v,'',String(sel)===k?'chosen':'')).join('')+'</div>'
export const heading=(label,after='')=>'<div class="line"><h3>'+esc(label)+'</h3>'+after+'</div>'
export const nav=[
 ['home','首页','House'],['trends','聊天统计','ChartNoAxesCombined'],['calendar','聊天日历','CalendarDays'],['chat','聊天记录','MessagesSquare'],['insight','默契分析','HeartHandshake'],['cloud','词云与表情','Flower2'],['memories','时光手册','BookHeart'],['report','恋爱报告','Gift'],['source','数据管理','FolderSync'],['settings','偏好设置','Settings2']]
export const field=(label,id,val='',type='text',extra='')=>'<label class="field">'+esc(label)+'<input type="'+type+'" id="'+id+'" value="'+esc(val)+'" '+extra+'></label>'
export const blank=(title='还没有聊天记录',desc='添加两人的单聊记录后，这里会显示真实统计。',actions=true)=>'<section class="panel empty">'+icon('MessagesSquare',34)+'<h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'+(actions?'<div class="actions center">'+btn('go:source','添加记录','Plus','primary')+'</div>':'')+'</section>'
export const fmt=d=>d?.replaceAll('-','.')
export const dateLong=d=>{let [y,m,j]=d.split('-');return y+'年'+Number(m)+'月'+Number(j)+'日'}
export const keyOf=m=>m.id?'id:'+m.id:'row:'+m.t+':'+m.s+':'+m.k+':'+m.c
export function dates(a,b){
    let arr=[]
    for(let i=a;i<=b&&arr.length<37000;i=shift(i,1))arr.push(i)
    return arr
}
const pairTip=(x,n)=>x.map((v,j)=>n[j]+' '+num(v)).join(' · ')
function legend(n){return '<div class="legend"><span>'+esc(n[0])+'</span><span>'+esc(n[1])+'</span></div>'}
function ratio(a,b){return Math.round(a*1000/Math.max(1,a+b))/10}
function duo(pair,n){
    return '<div class="line fine"><span>'+esc(n[0])+'　'+num(pair[0])+'　'+ratio(...pair)+'%</span><span>'+esc(n[1])+'　'+num(pair[1])+'　'+ratio(pair[1],pair[0])+'%</span></div><div class="bar"><i style="width:'+ratio(...pair)+'%"></i></div>'
}
export function shell(u,content){
    let {tab,db,hide,link,rows}=u
    let start=db.since,days=span(start,day())
    const head=nav.find(n=>n[0]===tab)
    let navHtml=nav.map(([k,t,i],j)=>(j===4?'<small>关于我们</small>':j===8?'<div class="spacer"></div>':'')+btn('go:'+k,t,i,tab===k?'active':'','title="'+esc(t)+'" aria-label="'+esc(t)+'"')).join('')
    return '<aside><div class="brand"><img src="icon.svg">我们之间</div><nav>'+navHtml+'</nav><div class="foot">'+icon('ShieldCheck',15)+'本机保存 · 离线可用</div></aside><main><header><div class="actions"><h2>'+head[1]+'</h2>'+'</div><div class="actions">'+(btn(link?'reload':'go:source',rows.length?'最近消息 '+fmt(day(rows.at(-1).t)):'尚未导入记录',link?'RefreshCw':'Database','subtle status'))+ib('hide',hide?'EyeOff':'Eye',hide?'显示内容':'隐藏原文和昵称')+(db.lock?ib('lock','LockKeyhole','立即锁定'):'')+btn('go:source','添加记录','Plus','primary small')+'</div></header><div id="body">'+(u.notice&&tab!=='source'?'<div class="note line">'+esc(u.notice)+btn('go:source','查看详情','ChevronRight','subtle')+'</div>':'')+content+'</div></main>'
}
function avatar(u,s){
    return !u.hide&&u.db.photos?.[s]?'<img class="avatar" src="'+esc(u.db.photos[s])+'">':'<div class="ava">'+esc(Array.from(u.names[s])[0])+'</div>'
}
function hero(u){
    let has=u.rows.length,days=span(u.db.since,day())
    return '<section class="hero"><div class="heroText"><div class="eyebrow">'+(!u.hide&&u.db.photos?.slice(0,2).some(Boolean)?'<div class="twins">'+avatar(u,0)+avatar(u,1)+'</div>':'')+icon('Heart',15)+' '+fmt(u.db.since)+'　—　'+fmt(day())+'</div><h1>我们在一起的第 <strong>'+num(days)+'</strong> 天</h1><p>'+(has?'从 '+fmt(day(u.rows[0].t))+' 起，记下了我们之间的 <b>'+num(has)+'</b> 条消息。':'从第一句问候开始，把我们说过的话好好珍藏。')+'</p><div class="actions">'+(has?btn('go:report','翻开恋爱报告','BookHeart','primary')+btn('random','随机回忆','Dices','milk'):btn('go:source','添加聊天记录','Upload','primary'))+'</div></div></section>'
}
const entries=[['bind:file','FileText','关联聊天文件','文件更新后，打开软件自动合并'],['paste','Clipboard','粘贴聊天文本','有时间和发送人就可以统计'],['ocr','Camera','识别微信截图','可选多张，本机识别后逐张核对'],['window','Monitor','读取独立窗口','只识别当前一屏，需核对']]
export function entryCards(){return '<div class="entries">'+entries.map(([op,i,a,b],j)=>'<button data-a="'+op+'"><span class="tile c'+j+'">'+icon(i,22)+'</span><strong>'+a+'</strong><p>'+b+'</p>'+icon('ArrowUpRight',16)+'</button>').join('')+'</div>'}
export function home(u){
    let {rows,st,names}=u
    if(!rows.length)return hero(u)+'<section class="stack">'+heading('从这里开始',btn('go:source','全部方式','ChevronRight','subtle'))+entryCards()+'</section><section class="panel intro"><span class="tile c1">'+icon('ShieldCheck',24)+'</span><div><h3>直接按 Ctrl + V 粘贴截图或聊天文本</h3><p>在首页或数据管理页粘贴即可。文字识别和统计都在本机完成，档案按 Windows 用户加密保存。</p><p>微信加密备份无法直接读取。关联可读文件后，软件每次启动都会检查新增消息。</p></div>'+btn('go:settings','设置纪念日','CalendarHeart')+'</section>'
    let today=day(),keys=[today,today.slice(0,7),today.slice(0,4),'']
    let pairs=keys.map(k=>[...st.dates].reduce((a,[d,v])=>d.startsWith(k)?[a[0]+v[0],a[1]+v[1]]:a,[0,0]))
    const metrics=pairs.map((a,j)=>'<button class="panel metric" data-a="scope:'+['day','month','year','all'][j]+'"><div class="line"><span>'+['今日消息','本月消息','今年消息','全部消息'][j]+'</span><span class="tile c'+j+'">'+icon(['MessageCircle','CalendarDays','CalendarHeart','Heart'][j])+'</span></div><b>'+((a[0]+a[1])?num(a[0]+a[1]):'—')+'</b><small>'+(a[0]+a[1]?esc(pairTip(a,names)):'暂无已导入记录')+'</small></button>').join('')
    const d=day(rows.at(-1).t),a=shift(d,1-u.period)
    return hero(u)+'<div class="cards">'+metrics+'</div><div class="grid2"><section class="panel">'+heading('消息趋势',segment('period',{7:'7 天',14:'14 天',30:'30 天'},u.period))+'<div class="line">'+legend(names)+'<small>截至 '+fmt(d)+'</small></div>'+chart(dates(a,d).map(k=>[k,st.dates.get(k)||[0,0]]),names,false)+'</section><section class="panel balance">'+heading('聊天占比',ib('go:insight','ArrowUpRight','默契分析'))+'<div class="donut" style="--portion:'+ratio(...pairs[3])+'%"><div><b>'+num(rows.length)+'</b><small>条消息</small></div></div>'+duo(pairs[3],names)+'</section></div><section class="panel">'+heading('相伴的日子',btn('go:calendar','查看日历','ArrowRight','subtle'))+heat(st,d.slice(0,4),names)+'<div class="line wrap fine"><span>有记录 '+st.dates.size+' 天　·　双方发言 '+st.both+' 天　·　最长连续 '+st.best+' 天　·　当前连续 '+st.current+' 天</span><small>未导入的日期不代表没有聊天</small></div></section>'
}
function chart(data,names,bars=true){
    let w=760,h=195,bw=(w-48)/data.length
    let max=Math.max(1,...data.map(x=>bars?x[1][0]+x[1][1]:Math.max(...x[1]))),step=Math.ceil(max/4),y=n=>h-n/(step*4)*(h-16)
    let svg='<svg class="chart" viewBox="0 0 760 228" width="100%" role="img" aria-label="双方消息数量趋势">'
    for(let j=0;j<=4;j++)svg+='<path stroke="var(--line)" stroke-dasharray="4 4" d="M42 '+y(j*step)+'H760"/><text x="34" y="'+(y(j*step)+5)+'" text-anchor="end">'+j*step+'</text>'
    if(!bars)for(let s=1;s>=0;s--){
        const path=data.map(([,a],i)=>(i?'L':'M')+(44+(i+.5)*bw)+' '+y(a[s])).join('')
        svg+='<path fill="var(--s'+s+')" opacity=".065" d="'+path+'V195 H'+(44+bw/2)+' Z"/><path d="'+path+'" stroke="var(--s'+s+')" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
    }
    data.forEach(([k,a],j)=>{
        let x=44+j*bw,center=x+bw*.5,b=Math.min(31,bw*.7),sum=a[0]+a[1]
        let label=k.length===10?k.slice(5).replace('-','/'):k.length===7?k.slice(5)+'月':k
        if(data.length<=12||j%Math.ceil(data.length/9)===0)svg+='<text x="'+center+'" y="220" text-anchor="middle">'+esc(label)+'</text>'
        svg+='<g data-tip="'+esc(k+'  ·  '+(sum?pairTip(a,names)+'  ·  共 '+sum+' 条':'暂无记录'))+'" '+(/^\d{4}/.test(k)?'data-a="drill:'+k+'"':'')+'>'
        for(let i=0;i<2;i++)svg+=bars?'<rect x="'+(center-b/2)+'" y="'+y(i===0?sum:a[1])+'" width="'+b+'" height="'+(h-y(a[i]))+'" fill="var(--s'+i+')" rx="3"/>':'<circle cx="'+center+'" cy="'+y(a[i])+'" r="4" fill="var(--s'+i+')" stroke="var(--card)" stroke-width="1.6"/>'
        svg+='<rect class="hit" x="'+x+'" y="0" width="'+bw+'" height="200" rx="6"/></g>'
    })
    return svg+'</svg>'
}
export function makeBuckets(rows,unit,a,b){
    let map=new Map()
    if(unit==='hour')for(let i=0;i<24;i++)map.set(pad(i)+':00',[0,0])
    function key(d){
        if(unit==='week')return shift(d,-((new Date(d+'T12:00').getDay()+6)%7))
        return d.slice(0,unit==='year'?4:unit==='month'?7:10)
    }
    if(unit!=='hour')for(let d of dates(a,b))map.set(key(d),[0,0])
    for(let m of rows)map.get(unit==='hour'?time(m.t).slice(0,2)+':00':key(day(m.t)))[m.s]++
    return [...map]
}
export const filters=u=>'<div class="line wrap"><div class="actions wrap">'+field('起始日期','from',u.a,'date')+field('结束日期','until',u.b,'date')+btn('dates','应用','','primary bottom')+'</div>'+segment('scope',{day:'今天',month:'本月',week:'本周',year:'今年',all:'全部'},u.scope)+'</div>'
export function trends(u){
    let {rows,unit,a,b,names}=u,sel=range(rows,a,b),st=stats(sel)
    const data=makeBuckets(sel,unit,a,b);u.table=data
    const pairs=st.sides.map(s=>s.n)
    let html='<section class="panel">'+filters(u)+'</section><section class="panel">'+heading(num(sel.length)+' 条消息',segment('unit',{hour:'时',day:'日',week:'周',month:'月',year:'年'},unit))+duo(pairs,names)+'<p>覆盖 '+st.dates.size+' 个有记录的日期　·　有记录日均 '+(sel.length/(st.dates.size||1)).toFixed(1)+' 条　·　最多 '+(st.peak?fmt(st.peak)+'，'+st.peakN+' 条':'暂无')+'</p>'
    let part=data.length>65?data.slice(-60):data
    html+=legend(names)+chart(part,names,u.lineStyle!=='line')+'<div class="line wrap"><small>'+(data.length>65?'图表展示最后 60 组，下表含全部。':'')+'点击年份、月份或日期可继续查看。空白表示暂无记录。</small>'+segment('chart',{bar:'柱状图',line:'折线图'},u.lineStyle)+'</div></section>'
    return html+'<section class="panel">'+heading('数量明细',btn('csv','导出 CSV','Download'))+'<div class="scroll"><table><thead><tr><th>时间'+(unit==='week'?'（周一开始）':'')+'</th><th>'+esc(names[0])+'</th><th>'+esc(names[1])+'</th><th>共计</th></tr></thead><tbody>'+data.slice().reverse().map(([d,v])=>'<tr '+(unit!=='hour'?'data-a="drill:'+d+'"':'')+'><td>'+d+'</td><td>'+num(v[0])+'</td><td>'+num(v[1])+'</td><td><b>'+(v[0]+v[1]?num(v[0]+v[1]):'—')+'</b></td></tr>').join('')+'</tbody></table></div></section>'
}
function heat(st,year,names){
    let a=year+'-01-01',b=year+'-12-31',offset=(new Date(a+'T12:00').getDay()+6)%7
    let days=dates(a,b),cols=Math.ceil((days.length+offset)/7),max=Math.max(1,...days.map(d=>st.dates.get(d)?.reduce((a,b)=>a+b)||0))
    let html='<div class="heat" style="--cols:'+cols+'">'+['一','三','五','日'].map((l,i)=>'<small style="grid-area:'+(2+i*2)+' / 1">'+l+'</small>').join('')
    days.forEach((d,i)=>{
        let v=st.dates.get(d)||[0,0],n=v[0]+v[1],r=(i+offset)%7+2,col=Math.floor((i+offset)/7)+2
        if(d.endsWith('-01'))html+='<small style="grid-area:1 / '+col+' / auto / span 2">'+Number(d.slice(5,7))+'月</small>'
        html+='<button style="grid-area:'+r+' / '+col+'" class="heatcell l'+(n?Math.ceil(4*Math.sqrt(n/max)):0)+'" aria-label="'+d+'" data-tip="'+esc(d+' · '+(n?pairTip(v,names):'暂无记录'))+'" data-a="pickday:'+d+'"></button>'
    })
    return html+'</div><div class="line"><small>'+year+' 年</small><div class="actions scale">少 <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> 多</div></div>'
}
export function calendar(u){
    let {st,month,names,db}=u
    const first=month+'-01',offset=(new Date(first+'T12:00').getDay()+6)%7
    let cells=Array.from({length:42},(_,j)=>shift(first,j-offset))
    let events=new Set([...db.events.map(x=>x.d),db.since])
    return '<section class="panel">'+heading('聊天足迹','<input aria-label="日历月份" id="month" type="month" value="'+month+'">')+heat(st,month.slice(0,4),names)+'</section><section class="panel">'+heading(month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月','<div class="actions">'+ib('month:-1','ChevronLeft','上个月')+btn('today','今天')+ib('month:1','ChevronRight','下个月')+'</div>')+'<div class="cal">'+'一二三四五六日'.split('').map(l=>'<small>周'+l+'</small>').join('')+cells.map(d=>{
        let v=st.dates.get(d)
        return '<button data-a="pickday:'+d+'" class="'+(d.startsWith(month)?'':'muted ')+(d===day()?'today':'')+'"><strong>'+Number(d.slice(-2))+(events.has(d)?' ♥':'')+'</strong><span>'+(v?num(v[0]+v[1])+' 条':'—')+'</span></button>'
    }).join('')+'</div></section>'
}
export function chatList(u,list){
    let html=''
    for(let j=0;j<list.length;j++){
        const m=list[j]
        if(j===0||day(list[j-1].t)!==day(m.t))html+='<div class="daybreak">'+dateLong(day(m.t))+'</div>'
        if(emptyScan(m)){
            let n=1
            while(j+n<list.length){
                const a=list[j+n]
                if(!emptyScan(a)||a.t!==m.t||a.s!==m.s||a.scanMode!==m.scanMode)break
                n++
            }
            html+='<div class="scanGroup s'+m.s+'">'+avatar(u,m.s)+'<div><small>'+esc(u.names[m.s])+'　'+messageTime(m)+'</small><div>'+icon('MessagesSquare',15)+'<strong>'+n+' 条消息</strong><span>'+esc(u.hide?'已隐藏':messageLabel(m))+'</span></div></div></div>'
            j+=n-1
            continue
        }
        const star=u.db.favs.includes(keyOf(m))
        html+='<div class="bubble s'+m.s+ '">' +avatar(u,m.s)+'<div><small>'+esc(u.names[m.s])+'　'+messageTime(m)+'</small><p>'+esc(u.hide?'[已隐藏]':messageLabel(m))+'</p></div><div class="bubbletools">'+ib('star:'+j,'Star',star?'取消收藏':'收藏',star?'starred':'')+ib('card:'+j,'Photo','保存回忆卡片')+'</div></div>'
    }
    return html
}
export function chat(u){
    let q=u.query.toLowerCase()
    const candidates=u.date?range(u.rows,u.date,u.date):u.rows
    const matches=!q&&u.person==='all'&&!u.type&&!u.favs?candidates:candidates.filter(m=>(!q||m.c.toLowerCase().includes(q))&&(u.person==='all'||+u.person===m.s)&&(!u.type||messageKind(m)===u.type)&&(!u.favs||u.db.favs.includes(keyOf(m))))
    let pages=Math.ceil(matches.length/60)||1
    u.page=Math.max(1,Math.min(pages,u.page))
    const end=matches.length-(u.page-1)*60
    u.chatRows=matches.slice(Math.max(0,end-60),end)
    return '<section class="panel"><div class="actions wrap"><input class="grow" id="query" placeholder="搜索聊天内容" value="'+esc(u.hide?'':u.query)+'"><input type="date" id="chatDate" value="'+u.date+'"><select id="type"><option value="">所有类型</option>'+[...kinds,'扫描无正文'].map(k=>'<option '+(u.type===k?'selected':'')+'>'+k+'</option>').join('')+'</select>'+btn('search','搜索','Search','primary')+btn('clearSearch','重置')+'</div><div class="line wrap">'+segment('person',{all:'双方',a:u.names[0],b:u.names[1]},['a','b'][u.person]||'all')+'<div class="actions">'+btn('favs',u.favs?'全部记录':'只看收藏','Star',u.favs?'starred':'')+btn('random','随机回忆','Dices')+'</div></div></section><section class="panel">'+heading('共 '+num(matches.length)+' 条','<div class="actions">'+ib('page:1','ChevronLeft','更早一页')+'<small>第 '+u.page+' / '+pages+' 页</small>'+ib('page:-1','ChevronRight','更新一页')+'</div>')+(u.chatRows.some(emptyScan)?'<div class="note line wrap"><span>无正文的扫描记录按发送人和分组时间合并显示，条数照常统计。想补全原文，请选择「计数并识别文字」重新扫描。</span>'+(!u.hide?btn('batchScan','批量扫描','Monitor','small'):'')+'</div>':'')+(u.chatRows.length?chatList(u,u.chatRows):'<p>没有匹配的记录，可以调整筛选条件。</p>')+'</section>'
}
export {chart,duo,legend}
