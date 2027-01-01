import {words,stats,range,day,clock,shift,pad,stamp,kinds,span,time,messageLabel,messageTime} from './core.mjs'
import {btn,esc,icon,ib,num,segment,heading,chart,legend,duo,field,fmt,blank,dateLong,keyOf} from './views.mjs'
import init,{cut} from '../node_modules/jieba-wasm/pkg/web/jieba_rs_wasm.js'
import {saveAs,dataURL} from './io.mjs'
const dur=s=>!s?'—':s<60?Math.round(s)+' 秒':Math.floor(s/60)+' 分 '+Math.round(s%60)+' 秒'
export function insight(u){
    const {st,names,db,rows}=u,s=st.sides
    let terms=words(rows,db.terms);u.terms=terms
    let table=[['消息数',a=>num(a.n)],['文字字数',a=>num(a.chars)],['每条文字平均字数',a=>(a.chars/(a.types.文字||1)).toFixed(1)],['最长一条文字',a=>a.big+' 字'],['最多连续发送',a=>a.run+' 条'],['开启话题',a=>num(a.start)],['每天第一条',a=>num(a.early)],['每天最后一条',a=>num(a.late)],['平均回复时间',a=>dur(a.mean)],['回复中位时间',a=>dur(a.median)],['10 秒内回复',a=>num(a.fast)],...[...kinds,'扫描无正文'].map(k=>[k,a=>num(a.types[k])])]
    const strikes=[['话痨冠军',a=>a.n],['生活摄影师',a=>a.types.图片],['夜聊搭子',(_,i)=>st.hr.slice(0,5).reduce((n,h)=>n+h[i],0)],['话题发起人',a=>a.start]]
    return '<div class="cards">'+strikes.map(([label,fn],j)=>{
        let v=s.map(fn),n=Math.max(...v)
        return '<div class="panel prize"><span class="tile c'+j+'">'+icon(['Trophy','Photo','Moon','Sun'][j])+'</span><small>'+label+'</small><h3>'+esc(n?(v[0]===v[1]?'并列':names[v.indexOf(n)]):'暂无')+'</h3><small>'+(n?num(n)+(j===3?' 次':' 条'):'—')+'</small></div>'
    }).join('')+'</div><div class="grid2 equal"><section class="panel">'+heading('两人的小习惯',btn('go:settings','设置','Settings2','subtle'))+'<table><tr><th>统计项</th><th>'+esc(names[0])+'</th><th>'+esc(names[1])+'</th></tr>'+table.map(([k,f])=>'<tr><td>'+k+'</td><td>'+f(s[0])+'</td><td>'+f(s[1])+'</td></tr>').join('')+'</table><p>间隔 '+db.gap+' 小时起算新话题。只统计话题内双方切换的正时间差。夜聊统计 0 至 5 时的消息。回复数据受时间精度影响。</p></section><div class="stack"><section class="panel">'+heading('说过多少次',btn('go:settings','编辑词条','SquarePen','subtle'))+'<p>按原文出现次数统计。点词条查看第一次、最近一次与月度趋势。</p>'+terms.map((x,i)=>'<button class="term" data-a="term:'+i+'"><b>'+esc(u.hide?'•••':x.term)+'</b><div><div class="bar"><i style="width:'+x.count[0]/(x.total||1)*100+'%"></i></div><small>'+esc(names[0])+' '+x.count[0]+'　'+esc(names[1])+' '+x.count[1]+'</small></div><strong '+(x.total?'':'data-none')+'>'+num(x.total)+'</strong>'+icon('ChevronRight',15)+'</button>').join('')+'</section><section class="panel">'+heading('谁先开启话题')+duo(s.map(a=>a.start),names)+'</section></div></div><section class="panel">'+heading('一天里的聊天分布',legend(names))+chart(st.hr.map((v,i)=>[pad(i)+':00',v]),names)+'</section><section class="panel">'+heading('一周里的聊天分布',legend(names))+chart(st.week.map((v,i)=>['周'+'一二三四五六日'[i],v]),names)+'</section>'
}
export function termDetails(u,i){
    let x=u.terms[i],map=new Map()
    for(let m of u.rows){
        let k=day(m.t).slice(0,7)
        if(!map.has(k))map.set(k,[0,0])
        map.get(k)[m.s]+=m.c.split(x.term).length-1
    }
    return x.total?'<p>第一次　'+stamp(x.first.t)+'　'+esc(u.names[x.first.s])+'</p><p>最近一次　'+stamp(x.last.t)+'　'+esc(u.names[x.last.s])+'</p><p>次数最多　'+x.peak[0]+'　'+x.peak[1]+' 次</p>'+legend(u.names)+chart([...map].slice(-36),u.names)+btn('findterm:'+i,'查看聊天上下文','Search','primary'):'<p>没有找到这个词。</p>'
}
let ready
const top=map=>[...map].sort((a,b)=>b[1]-a[1])
export async function frequencies(rows){
    ready??=init({module_or_path:new URL('./jieba_rs_wasm_bg.wasm',import.meta.url)})
    await ready
    const stop=new Set(('我们 你们 他们 这个 那个 可以 什么 还是 就是 还有 怎么 时候 真的 不是 不用 一下 知道 有点 可能 应该 一个 自己 但是 没有 因为 所以 好的 然后 这样 那样 如果 也是 现在 好像 已经 觉得 这么 这么多 那么 今天').split(' '))
    let counts=new Map(),emoji=new Map()
    const inc=(m,k)=>m.set(k,(m.get(k)||0)+1)
    for(let j=0;j<rows.length;j+=1800){
        let part=rows.slice(j,j+1800)
        let text=part.filter(m=>m.k==='文字').map(m=>m.c.replace(/https?:\/\/\S+/g,'')).join('\n')
        for(let w of cut(text,true)){
            if(!stop.has(w)&&/^[\p{L}]{2,10}$/u.test(w))inc(counts,w)
        }
        for(let m of part){
            if(m.k==='表情'&&m.c.length<=18&&m.c)inc(emoji,m.c)
            else for(let e of m.c.match(/\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}\uFE0F?)*/gu)||[])inc(emoji,e)
        }
        if(j)await new Promise(r=>setTimeout(r,0))
    }
    return {freq:top(counts),emoji:top(emoji)}
}
export function cloud(u){
    if(u.hide)return blank('隐私模式已开启','显示内容后再查看词云与表情。',false)
    return '<section class="panel">'+heading('藏在字里的日常',segment('cloudSide',{all:'两个人',a:u.names[0],b:u.names[1]},u.cloudSide))+'<div id="wordart" class="cloud"><p>正在本机分词…</p></div></section><div id="ranks" class="grid2 equal"></div>'
}
function paintCloud(canvas,freq){
    canvas.width=1000;canvas.height=580
    let ctx=canvas.getContext('2d'),used=[]
    ctx.textBaseline='middle';ctx.textAlign='center'
    let colors=['#db606c','#ed927b','#b5617b','#8899c3','#ce7a76','#9e7893','#719e99']
    function inside(x,y){
        x=(x-500)/323;y=(295-y)/230
        return (x*x+y*y-1)**3-x*x*y*y*y<=0
    }
    for(let i=0;i<Math.min(135,freq.length);i++){
        let word=freq[i][0],size=Math.max(17,Math.floor(70/Math.pow(1+i,.32)))
        ctx.font='600 '+size+'px Microsoft YaHei'
        let w=ctx.measureText(word).width+8,h=size+6
        for(let j=0;j<2400;j++){
            let angle=j*2.4+i*1.3,rad=Math.sqrt(j/2400)
            let x=500+Math.cos(angle)*rad*420,y=245+Math.sin(angle)*rad*320
            if(![-1,1].every(a=>[-1,1].every(b=>inside(x+a*w/2,y+b*h/2))))continue
            if(used.some(o=>Math.abs(x-o.x)*2<w+o.w&&Math.abs(y-o.y)*2<h+o.h))continue
            used.push({x,y,w,h});ctx.fillStyle=colors[i%colors.length];ctx.fillText(word,x,y);break
        }
    }
}
export async function loadCloud(u){
    let el=document.querySelector('#wordart');if(!el)return
    const rows=u.rows.filter(m=>u.cloudSide==='all'||m.s===(u.cloudSide==='a'?0:1))
    const {freq,emoji}=await frequencies(rows)
    if(!el.isConnected)return
    el.innerHTML=freq.length?'<canvas id="cloud"></canvas>'+btn('saveCloud','保存词云','Download'):'<p>没有足够的文字生成词云。</p>'
    if(freq.length)paintCloud(el.querySelector('canvas'),freq)
    document.querySelector('#ranks').innerHTML=[freq,emoji].map((arr,i)=>'<section class="panel">'+heading(i?'常用表情与标记':'聊天高频词')+(arr.slice(0,10).map(([w,n],j)=>'<div class="rank"><small>'+pad(j+1)+'</small><strong>'+esc(w)+'</strong><div class="grow"><i style="width:'+n/arr[0][1]*100+'%"></i></div><span>'+num(n)+' 次</span></div>').join('')||'<p>没有可识别的记录</p>')+'</section>').join('')
}
export function memories(u){
    const {rows,db}=u
    let list=[{d:db.since,label:'我们在一起了'},...db.events.map((x,i)=>({...x,editable:i}))]
    for(let k of [1,100,520,1314,5200,10000,52000,100000,200000,500000,520000,1000000]){
        let m=rows[k-1];if(m)list.push({label:k===1?'记录中的第一句话':'第 '+num(k)+' 条消息',m,d:day(m.t)})
    }
    for(let t of db.terms){let m=rows.find(m=>m.c.includes(t));if(m)list.push({label:'第一次说「'+t+'」',m,d:day(m.t)})}
    list.sort((a,b)=>a.d.localeCompare(b.d))
    u.timeline=list
    let today=day(),past=[...u.st.dates.keys()].filter(d=>d<today&&d.slice(4)===today.slice(4))
    const next=[100,200,365,520,730,999,1000,1314,2000,3650,5200,10000].find(n=>n>span(db.since,today))
    return '<div class="grid2 equal"><section class="panel">'+heading('那年今日',icon('CalendarHeart'))+(past.length?past.map(d=>btn('pickday:'+d,fmt(d)+' · '+u.st.dates.get(d).reduce((a,b)=>a+b)+' 条消息','BookOpen')).join(''):'<p>暂时没有往年今天的记录。先抽一段过去的对话吧。</p>')+'<div class="actions">'+btn('random','随机回忆','Dices','primary')+btn('favorites','收藏夹','Star')+'</div></section><section class="panel warm">'+heading('下一次小纪念',icon('Heart'))+'<h2>'+(next?'相爱 '+next+' 天':'我们的每一天')+'</h2><p>'+(next?fmt(shift(db.since,next-1))+'　·　还有 '+(next-span(db.since,today))+' 天':'')+'</p></section></div><section class="panel">'+heading('我们的时间轴',btn('event:new','添加纪念日','Plus'))+'<div class="timeline">'+list.map((x,i)=>'<div><small>'+fmt(x.d)+'</small><article><strong>'+esc(u.hide?'纪念事件':x.label)+'</strong>'+(x.m?'<p>'+messageTime(x.m)+'　'+esc(u.names[x.m.s])+'　'+esc(u.hide?'[已隐藏]':messageLabel(x.m).slice(0,120))+'</p>':x.note&&!u.hide?'<p>'+esc(x.note)+'</p>':'')+(x.pic&&!u.hide?'<img class="photo" src="'+esc(x.pic)+'">':'')+'</article>'+(x.m?ib('moment:'+i,'ChevronRight','回到这一天'):x.editable!=null?ib('event:'+x.editable,'SquarePen','编辑纪念日'):'')+'</div>').join('')+'</div></section>'
}
export function report(u){
    const years=[...new Set(u.rows.map(m=>day(m.t).slice(0,4)))].reverse()
    if(!years.includes(u.year))u.year='all'
    const rows=u.rows.filter(m=>u.year==='all'||day(m.t).startsWith(u.year)),s=stats(rows,u.db.gap),year=u.year==='all'?'一路走来':u.year+' 年'
    const terms=words(rows,u.db.terms).sort((a,b)=>b.total-a.total)
    const night=s.hr.slice(0,5).flat().reduce((n,x)=>n+x,0),hours=s.hr.map(a=>a[0]+a[1]),busy=hours.indexOf(Math.max(...hours))
    const title=rows.some(m=>m.estimated)?'含画面估算 · '+year:year
    const period=fmt(day(rows[0].t))+'  —  '+fmt(day(rows.at(-1).t))
    const slides=[
        [title,'我们的聊天纪念册',period,u.names.join('  ♥  ')],
        ['01　/　每一次分享',num(rows.length)+' 条消息',u.names[0]+'发出了 '+num(s.sides[0].n)+' 条',u.names[1]+'发出了 '+num(s.sides[1].n)+' 条'],
        ['02　/　有你回应的日子',num(s.both)+' 天',s.dates.size+' 天里留下了消息，其中 '+s.both+' 天彼此都有回应。','最长连续 '+s.best+' 天有聊天记录。'],
        ['03　/　想再看一遍的那天',dateLong(s.peak),'那天一共留下了 '+num(s.peakN)+' 条消息。','还记得我们聊了些什么吗？'],
        ['04　/　日常的节奏',pad(busy)+':00 — '+pad(busy)+':59','这是消息最多的一个时段。','凌晨零点到五点，我们还留下了 '+num(night)+' 条消息。'],
        ['05　/　我们的字里行间',num(s.sides[0].chars+s.sides[1].chars)+' 个字','把每一天的小事，慢慢写成了我们的故事。','文字消息统计已略去空白。'],
        ['06　/　常挂在嘴边',u.hide?'每一句都值得收藏':terms[0]?.total?'「'+terms[0].term+'」 '+num(terms[0].total)+' 次':'每一句都值得收藏',u.hide?'':terms.slice(1,4).filter(x=>x.total).map(x=>x.term+' '+num(x.total)+' 次').join('  ·  '),'只统计选定的词语'],
        ['07　/　写给明天','还有好多话，想慢慢说',u.hide?'':u.db.letter,'我们之间  ♥']
    ]
    u.slides=slides
    if(!u.hide&&u.db.photos?.[2])slides[0].cover=u.db.photos[2]
    return '<section class="panel">'+heading('恋爱纪念册','<select id="year"><option value="all">全部时光</option>'+years.map(y=>'<option '+(u.year===y?'selected':'')+' value="'+y+'">'+y+' 年</option>').join('')+'</select>')+'<div id="stage"><div id="slide"></div></div><div class="line wrap"><div class="actions">'+ib('slide:-1','ChevronLeft','上一页')+'<small id="counter"></small>'+ib('slide:1','ChevronRight','下一页')+btn('play','播放','Play')+ib('full','Maximize2','全屏播放')+'</div><div class="actions wrap">'+btn('song','本地配乐','Music')+btn('letter','写给她','NotebookPen')+'</div></div><p>报告只统计已导入的记录。打开隐私模式后，导出会隐藏昵称、封面照片、关键词和自写的信。配乐只在本机预览时播放。</p></section><section class="panel">'+heading('保存这一段时光')+'<div class="actions wrap">'+btn('out:png','高清长图','Photo')+btn('out:pdf','PDF','FileText')+btn('out:html','独立网页','BookOpen')+btn('out:webm','无声视频','Play')+'</div><p id="videoHint">导出的文件可以直接分享，保存前请确认展示内容。</p></section>'
}
let scene
export async function illustration(){
    if(scene)return scene
    let image=new Image();image.src='scene.svg';await image.decode();scene=image
    return scene
}
function wrap(ctx,str,max){
    let out=[],line=''
    for(let c of str){if(ctx.measureText(line+c).width>max||c==='\n'){out.push(line);line='';if(c==='\n')continue}line+=c}
    out.push(line);return out
}
export async function paint(slide,i){
    const scene=await illustration()
    const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=820
    let ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff1e8';ctx.fillRect(0,0,1440,820)
    if(slide.cover){
        let cover=new Image();cover.src=slide.cover;await cover.decode()
        let ratio=Math.max(890/cover.width,820/cover.height)
        ctx.drawImage(cover,995-cover.width*ratio/2,(820-cover.height*ratio)/2,cover.width*ratio,cover.height*ratio)
    }else ctx.drawImage(scene,-195,0,2015,820)
    let gr=ctx.createLinearGradient(0,0,1320,0)
    gr.addColorStop(0,'#fff1e8');gr.addColorStop(.43,'#fff1e8');gr.addColorStop(.75,'#fff1e800')
    ctx.fillStyle=gr;ctx.fillRect(0,0,1440,820)
    ctx.fillStyle='#b55c5d';ctx.font='bold 27px Microsoft YaHei';ctx.fillText(slide[0],92,140,700)
    ctx.font='bold 56px Microsoft YaHei';ctx.fillStyle='#603f46';ctx.fillText(slide[1],87,294,670)
    ctx.font='32px Microsoft YaHei';let y=389
    for(let text of slide.slice(2)){
        let lines=wrap(ctx,text,640)
        for(let [j,line] of lines.entries()){
            if(y>687)break
            ctx.fillText(j===6&&lines.length>7?line.slice(0,17)+'…':line,90,y)
            y+=48
        }
        y+=12
    }
    ctx.font='24px Microsoft YaHei';ctx.fillStyle='#bd776e';ctx.fillText('我们之间    /    '+pad(i+1),92,759)
    return canvas
}
export async function renderSlide(u){
    let target=document.getElementById('slide');if(!target)return
    let index=u.slide
    let canvas=await paint(u.slides[index],index)
    if(!target.isConnected||index!==u.slide)return
    target.replaceChildren(canvas)
    document.getElementById('counter').textContent=(index+1)+' / '+u.slides.length
}
export const toBlob=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('图片生成失败'))))
export async function exportReport(u,ext){
    let pages=await Promise.all(u.slides.map(paint)),name='我们之间-'+(u.year==='all'?'纪念册':u.year)+'.'+ext
    if(ext==='webm'){
        const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=820
        const ctx=canvas.getContext('2d'),stream=canvas.captureStream(15)
        const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3200000}),chunks=[]
        let done=new Promise((ok,no)=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=()=>ok(new Blob(chunks,{type:'video/webm'}));rec.onerror=()=>no(Error('视频导出失败'))})
        const hint=document.getElementById('videoHint')
        rec.start()
        for(let i=0;i<pages.length;i++){
            hint.textContent='正在录制纪念视频，保持此窗口打开　'+(i+1)+' / '+pages.length
            for(let f=0;f<45;f++){ctx.globalAlpha=i?Math.min(1,(f+1)/8):1;ctx.drawImage(pages[i],0,0);await new Promise(r=>setTimeout(r,66))}
        }
        rec.stop();stream.getTracks().forEach(t=>t.stop())
        hint.textContent='已完成录制'
        return saveAs(name,await done)
    }
    if(ext==='png'){
        let c=document.createElement('canvas');c.width=1440;c.height=820*pages.length
        pages.forEach((p,i)=>c.getContext('2d').drawImage(p,0,820*i))
        return saveAs(name,await toBlob(c))
    }
    let html=pages.map(p=>'<img alt="恋爱纪念册" src="'+p.toDataURL('image/jpeg',.94)+'">').join('')
    if(ext==='html')return saveAs(name,'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我们之间</title><style>html{scroll-snap-type:y mandatory;background:#fff1e8}body{margin:0}img{display:block;width:100%;height:100vh;object-fit:contain;scroll-snap-align:start}</style>'+html+'</html>')
    let el=document.getElementById('print');el.innerHTML=html
    try{await Promise.all([...el.children].map(img=>img.decode()));return await saveAs(name,null)}
    finally{el.innerHTML=''}
}
