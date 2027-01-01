import {day,shift,time,stamp,span,clock,range,stats,parse,merge,mergeDay,overlapDays,undoBatch,messageLabel,messageTime} from './core.mjs'
import {host,native,draft,dataURL,saveAs} from './io.mjs'
import {home,calendar,trends,chat,shell,blank,btn,esc,icon,ib,field,heading,chatList,keyOf,fmt,dateLong,num} from './views.mjs'
import {insight,cloud,loadCloud,termDetails,memories,report,renderSlide,paint,exportReport,toBlob} from './extras.mjs'
import {fresh,source,settings,help,checkBackup,editor,readBatch,mapped,defaultMap,preview} from './data.mjs'
import {openPages,changePages} from './archive.mjs'
import {openHistory} from './reader.mjs'
import {openScanner} from './scanner.mjs'
const $=q=>document.querySelector(q),val=id=>$('#'+id)?.value.trim()||''
const app=$('#app'),dialog=$('#modal'),tip=$('#tip'),toasts=$('#toasts')
let real,linked='',locked=false,busy=false,toastTimer,selection,picture,answer,playing,song,guide,editing,picFile,review,realNotice='',captureIssue=''
const u={db:null,tab:'home',period:14,unit:'day',scope:'all',lineStyle:'bar',cloudSide:'all',slide:0,year:'all',month:day().slice(0,7)}
const views={home,calendar,trends,chat,insight,cloud,report,memories,settings,source}
function clearQuery(){Object.assign(u,{query:'',date:'',type:'',person:'all',page:1,favs:false})}
function scope(v){
    const today=day()
    u.scope=v
    u.b=v==='all'&&u.db.rows.length?day(u.db.rows.at(-1).t):today
    u.a=v==='day'?today:v==='week'?shift(today,-((new Date().getDay()+6)%7)):v==='month'?today.slice(0,7)+'-01':v==='year'?today.slice(0,4)+'-01-01':u.db.rows.length?day(u.db.rows[0].t):shift(today,-51)
    u.unit=v==='day'?'hour':v==='year'?'month':span(u.a,u.b)>760?'year':span(u.a,u.b)>60?'month':'day'
}
function reset(db){
    u.db=db;u.tab='home';u.hide=db.hidden;u.link=linked
    u.month=day().slice(0,7);u.year='all';u.slide=0;u.cloudSide='all'
    clearQuery();scope('all');refreshStats()
}
function refreshStats(){
    u.rows=u.db.rows;u.st=stats(u.rows,u.db.gap);u.approx=u.rows.some(m=>m.estimated)
    u.notice=realNotice;u.link=linked
}
function stop(){
    clearInterval(playing);playing=null
    if(song)song.pause()
}
function draw(top=false){
    tip.hidden=true
    if(locked)return lockPage()
    if(u.tab!=='report')stop()
    u.pending=review;u.captureError=captureIssue
    u.names=u.hide?['我','她']:u.db.names
    u.notice=realNotice
    document.body.dataset.theme=u.db.theme
    const has=u.rows.length||['home','source','settings','memories','calendar'].includes(u.tab)
    let estimated=u.approx&&['home','trends','chat','calendar','report','insight'].includes(u.tab)
    app.innerHTML=shell(u,(estimated?'<div class="note slim">含微信画面估算记录。时间来自分组标记，数量、日期及回复速度仅供参考。</div>':'')+(has?views[u.tab](u):blank()))
    if(top)window.scrollTo(0,0)
    if(u.tab==='cloud'&&u.rows.length)loadCloud(u).catch(e=>{if($('#wordart'))$('#wordart').textContent='分词失败，'+e.message})
    if(u.tab==='report'&&u.rows.length)renderSlide(u).catch(fail)
}
function msg(s){
    clearTimeout(toastTimer)
    const t=dialog.open?$('#msg'):toasts
    if(!t)return
    t.textContent=s;t.classList.add('show')
    toastTimer=setTimeout(()=>{t.classList.remove('show');toasts.classList.remove('show')},4200)
}
function fail(e){msg(e.message||String(e))}
function modal(title,html,wide=false){
    dialog.className=wide?'wide':'';toasts.classList.remove('show')
    dialog.innerHTML=heading(title,ib('close','X','关闭'))+'<div class="modalBody">'+html+'</div><div id="msg" role="status"></div>'
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0
}
function close(){dialog.close();dialog.innerHTML='';answer=null}
function confirmText(title,text,doIt,label='确定'){
    answer=doIt
    modal(title,'<p>'+esc(text)+'</p><div class="actions">'+btn('yes',label,'','primary')+btn('close','取消')+'</div>')
}
let indexed=false,archiveIndex=null
async function saveDb(next,keys=archiveIndex?.fingerprints||[],source){
    if(!indexed)return host('save',JSON.stringify(next))
    const {index,delta}=changePages(archiveIndex,next,keys)
    if(source!==undefined)delta[-1]=source
    await host('savePages',JSON.stringify(delta))
    archiveIndex=index
}
async function persist(changes={},keys,source){
    const next={...u.db,...changes}
    await saveDb(next,keys,source);real=next
    u.db=next
    if(changes.rows||changes.gap)refreshStats()
}
function ensureReal(){
    if(u.hide)throw Error('请先点击顶部眼睛，退出隐私模式后核对数据。')
}
function choose(accept,multiple=false){
    return new Promise(ok=>{
        let input=document.createElement('input');input.type='file';input.accept=accept;input.multiple=multiple
        input.onchange=()=>ok(Array.from(input.files));input.oncancel=()=>ok([]);input.click()
    })
}
function backHome(){u.tab='home';scope('all');draw(true)}
function go(tab){
    u.tab=tab
    draw(true)
}
function openChat(d='',q='',fav=false){
    clearQuery();u.date=d;u.query=q;u.favs=fav;go('chat')
}
function summary(r){
    return '新增 '+num(r.added)+' 条，'+(r.filled?'补全原记录正文 '+num(r.filled)+' 条，':'')+'跳过重复 '+num(r.duplicate)+' 条。'+(r.conflicts?'另有 '+num(r.conflicts)+' 条与已有扫描的时间组不匹配，保留旧记录，跳过整组。':'')
}
function prepareMerge(b,groups,auto=false){
    const overlaps=b.overlaps||overlapDays(u.rows,groups)
    if(!auto&&val('replaceDay'))return mergeDay(u.rows,groups,val('replaceDay'))
    const blocked=new Set(overlaps.filter(a=>a.mixed).map(a=>a.date))
    if(!blocked.size)return merge(u.rows,groups)
    throw Error('画面估算和精确记录在 '+[...blocked].sort()[0]+' 重叠。请用单次导入核对并替换完整日期，或移除重叠日期。')
}
function estimate(){
    let el=$('#estimate')
    if(!el)return
    try{
        const r=prepareMerge(selection,mapped(selection,[val('map0'),val('map1')]))
        el.textContent=(r.removed?'只替换 '+val('replaceDay')+'，移除原 '+r.removed.length+' 条，其他日期不导入。':'')+'预计'+summary(r)+(r.ambiguous?'无 ID 的重复消息按时间、内容和次数判断。':'')
    }catch(e){el.textContent=e.message}
}
function inspect(b){
    if(!b.list.some(r=>r.length)&&!b.label)throw Error('没有识别到同时带有时间和发送人的记录，请检查格式。')
    if(b.relative&&b.label)throw Error('自动关联需要完整日期。含有昨天或今天的文本请用单次导入。')
    const map=defaultMap(u.db,b);selection=b
    b.overlaps=overlapDays(u.rows,b.list)
    modal('核对双方和时间',preview(b,map),true)
    if(b.overlaps.length&&!b.label&&!b.invalid){
        $('#estimate').insertAdjacentHTML('beforebegin','<div class="scanSample"><b>与已有扫描日期重叠</b><p>默认按时间组去重。若有日期偏差或更换来源，可只替换完整的一天。选择替换后，本批其余日期不会导入。</p><select id="replaceDay" aria-label="重叠日期处理"><option value="">按原方式合并</option>'+b.overlaps.filter(a=>a.next!==3).map(a=>'<option value="'+a.date+'">只替换 '+a.date+' · 原 '+a.before+' 条，本次 '+a.incoming+' 条</option>').join('')+'</select><label id="dayGuard" hidden><input type="checkbox" id="dayConsent" style="width:18px"> 我核对过当天完整记录，同意替换</label></div>')
    }
    estimate()
}
async function commit(b,map,auto=false){
    const batch=crypto.randomUUID()
    let groups=mapped(b,map).map(a=>a.map(m=>({...m,batch})))
    for(const group of groups)if(group.some(m=>day(m.t)>day()))throw Error('包含未来日期，请先检查时间。')
    let r=prepareMerge(b,groups,auto)
    if(r.removed&&!$('#dayConsent')?.checked)throw Error('请先核对当天记录并勾选确认。')
    let when=Date.now(),method=auto?'启动或手动检查':b.label?'首次关联':b.method||'文件导入'
    if(r.removed)method='整日替换 '+val('replaceDay')
    let history=[{when,removed:r.removed,n:r.added,dup:r.duplicate,filled:r.filled,conflicts:r.conflicts,method,batch},...u.db.history].slice(0,60)
    if(r.added||r.filled||!auto||b.keys)await persist({rows:r.added||r.filled?r.rows:u.rows,history,...(b.label&&!auto?{map}:{})},b.keys,b.label||undefined)
    if(b.label&&!auto){if(!indexed)await host('bind',b.label);linked=b.label}
    if(b.fromDraft&&indexed&&!b.retainDraft&&!r.removed&&!r.conflicts){
        try{await host('draftClear')}catch{b.retainDraft=true}
    }
    realNotice=(auto?'已检查数据源':'已保存')+' · '+time(when).slice(0,5)+'　'+summary(r)+(b.system?'排除系统消息 '+b.system+' 条。':'')+(b.invalid?'未识别 '+b.invalid+' 条。':'')
    if(b.fromDraft&&(b.retainDraft||r.removed||r.conflicts))realNotice+=' 已保留扫描草稿，请核对剩余日期。'
    if(!auto){selection=null;picture=null;close();backHome()}
}
async function sync(){
    if(!linked)return
    try{
        let f=await host('read',JSON.stringify(archiveIndex?.fingerprints||[]))
        if(!f)throw Error('未关联文件。')
        if(!f.files.length){realNotice='已检查 · 文件内容没有新增，跳过解析。';return}
        const b=await readBatch(f.files)
        b.keys=f.keys
        if(b.relative||b.invalid)throw Error('有相对日期或未识别的内容，请修正后重试。')
        await commit(b,u.db.map,true)
    }catch(e){realNotice='未更新，保留原记录。'+e.message}
}
async function capture(){
    review=null;captureIssue=''
    if(u.db.windowName&&!u.hide){
        try{review=await host('shot',u.db.windowName);realNotice+=' 有一屏微信消息待核对。'}
        catch(e){captureIssue=e.message;realNotice+=' 窗口识别未完成，请查看数据管理。'}
    }
}
let queue=null
async function receivePaste(event){
    if(busy||locked||u.hide||!['home','source'].includes(u.tab)||dialog.open)return
    const files=Array.from(event.clipboardData?.files||[]).filter(f=>/^image\/(png|jpeg|bmp)$/.test(f.type))
    const text=event.clipboardData?.getData('text/plain')||''
    if(!files.length&&!text.trim())return
    event.preventDefault()
    queue=null
    if(!files.length){startDraft(null,false,text);return}
    if(files.some(f=>f.size>25*1024*1024))throw Error('图片超过 25 MB，请分段截图。')
    busy=true
    try{queue={files,list:[],system:0};await nextPhoto()}
    catch(e){queue=null;throw e}
    finally{busy=false}
}
async function nextPhoto(){
    let file=queue.files[queue.list.length]
    let pic=await host('ocr',(await dataURL(file)).split(',')[1])
    startDraft(pic)
}
async function getPhoto(limit){
    let [file]=await choose('image/png,image/jpeg,image/webp')
    if(!file)return
    let img=await createImageBitmap(file),scale=Math.min(1,limit/Math.max(img.width,img.height))
    let c=document.createElement('canvas');c.width=img.width*scale;c.height=img.height*scale
    c.getContext('2d').drawImage(img,0,0,c.width,c.height)
    img.close();return c.toDataURL('image/jpeg',.86)
}
function startDraft(pic,shot=false,raw=null){
    picture=pic
    if(pic)pic.windowShot=shot
    let progress=queue?'第 '+(queue.list.length+1)+' / '+queue.files.length+' 张。':''
    modal(pic?'核对识别结果':'粘贴聊天记录',editor(raw??(pic?draft(pic,day(),shot):''),pic,progress),true)
    if(!pic){
        const input=$('#draft')
        const check=document.createElement('div')
        check.className='probeReport'
        input.after(check)
        let timer
        const detect=()=>{
            const text=input.value.trim()
            if(!text){check.textContent='粘贴后会检查发送人、时间和内容，确认前不写入。';return}
            try{
                const {messages,invalid}=parse(text,'txt',val('refDate')||day())
                const n=new Set(messages.map(m=>m.s)).size
                check.textContent=messages.length?'可读 '+num(messages.length)+' 条 · '+n+' 位发送人 · 有正文 '+num(messages.filter(m=>m.c).length)+' 条'+(invalid?' · 待核对 '+invalid+' 行':''):'缺少完整日期、时间或发送人，请调整格式或改用批量扫描。'
            }catch(e){check.textContent=e.message}
        }
        input.oninput=()=>{clearTimeout(timer);timer=setTimeout(detect,220)}
        $('#refDate').onchange=detect
        detect();input.focus()
    }
}
async function passDigest(p,salt){
    let enc=new TextEncoder()
    let key=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits'])
    return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:600000,hash:'SHA-256'},key,256)).toBase64()
}
function lockPage(){
    stop();close();toasts.textContent='';tip.textContent=''
    document.body.dataset.theme=u.db.theme
    app.innerHTML='<div class="locked"><section class="panel"><img src="icon.svg" width="60"><h2>我们之间</h2>'+field('启动口令','unlockKey','','password')+btn('unlock','打开纪念册','LockKeyhole','primary')+'</section></div>'
    $('#unlockKey').focus()
}
async function unlock(){
    locked=false;busy=true
    try{
        await sync();await capture();scope('all');draw(true)
    }finally{busy=false}
}
async function restore(){
    let [f]=await choose('.json');if(!f)return
    const obj=checkBackup(JSON.parse(await f.text()))
    confirmText('恢复本地档案','备份中有 '+obj.rows.length+' 条记录。恢复将替换当前档案并取消原有数据源，保留当前启动锁。',async()=>{
        obj.lock=real.lock;await saveDb(obj,[],null);if(indexed)await host('draftClear');else await host('unbind');linked='';realNotice='已恢复备份。';review=null
        real=obj;reset(real);draw(true)
    },'替换并恢复')
}
function dayModal(d){
    let list=range(u.rows,d,d),pair=u.st.dates.get(d)||[0,0]
    u.day=d
    let events=u.db.events.filter(x=>x.d===d)
    if(u.db.since===d)events.unshift({label:'我们在一起了'})
    modal(dateLong(d)+'　周'+'日一二三四五六'[new Date(d+'T12:00').getDay()],(events.length&&!u.hide?'<p>'+events.map(x=>esc(x.label)).join(' · ')+'</p>':'')+(list.length?'<h2>'+num(list.length)+' 条消息</h2><p>'+esc(u.names[0])+' '+pair[0]+' 条　·　'+esc(u.names[1])+' '+pair[1]+' 条</p><p>最早 '+time(list[0].t)+'　最晚 '+time(list.at(-1).t)+'</p>':'<p>未导入这一天的记录，无法判断是否聊过天。</p>')+'<div class="actions wrap">'+(list.length?btn('openDay','查看聊天','MessagesSquare','primary')+btn('hourly','按小时统计','ChartColumn'):'')+btn('event:day','加纪念日','Plus')+'</div>')
}
function eventEditor(idx){
    editing=/^\d+$/.test(idx)?+idx:-1
    let event=u.db.events[editing]||{d:idx==='day'?u.day:day()}
    picFile=event.pic||''
    modal('我们的纪念日',field('日期','eventDate',event.d,'date')+field('值得记住的事','eventLabel',event.label||'','text','maxlength="46"')+'<textarea id="eventNote" rows="4" maxlength="600" placeholder="写点什么吧">'+esc(event.note||'')+'</textarea><div class="actions wrap">'+btn('eventPic',picFile?'更换照片':'添加照片','Photo')+btn('eventSave','保存','Check','primary')+(editing>=0?btn('eventDelete','删除','Trash2','danger'):'')+'</div>')
}
function changeSlide(delta){u.slide=(u.slide+delta+u.slides.length)%u.slides.length;renderSlide(u).catch(fail)}
function play(){
    if(playing){stop();msg('已暂停');return}
    if(u.slide===u.slides.length-1)changeSlide(1)
    if(song){song.currentTime=0;song.play().catch(()=>msg('配乐暂时无法播放'))}
    playing=setInterval(()=>{if(u.slide===u.slides.length-1)stop();else changeSlide(1)},4100)
}
const manualExt='.txt,.csv,.json,.jsonl,.tsv,.xlsx,.html,.htm'
async function action(op){
    let [k,v]=op.split(':')
    if(locked&&k!=='unlock')return
    switch(k){
        case 'close':close();break
        case 'yes':{const f=answer;close();if(f)await f();break}
        case 'go':go(v);break

        case 'hide':u.hide=!u.hide;await persist({hidden:u.hide});if(u.hide){clearQuery();review=null;picture=null;selection=null}draw();break
        case 'lock':locked=true;lockPage();break
        case 'unlock':if(await passDigest(val('unlockKey'),u.db.lock.salt)!==u.db.lock.hash)throw Error('口令不正确。');await unlock();break
        case 'password':ensureReal();modal('设置启动锁',(u.db.lock?field('原口令','old','','password'):'')+field('新口令（至少 6 位）','new','','password')+field('再输入一次','again','','password')+'<p>请妥善保管口令，本机没有找回服务。</p><div class="actions">'+btn('passSave','保存口令','Check','primary')+(u.db.lock?btn('passOff','关闭启动锁'):'')+'</div>');break
        case 'passOff':
        case 'passSave':{
            if(u.db.lock&&await passDigest(val('old'),u.db.lock.salt)!==u.db.lock.hash)throw Error('原口令不正确。')
            let lock=null
            if(k==='passSave'){
                if(val('new').length<6||val('again')!==val('new'))throw Error('请填写两个一致且至少 6 位的口令。')
                let salt=crypto.randomUUID();lock={salt,hash:await passDigest(val('new'),salt)}
            }
            await persist({lock});close();draw();msg('启动锁设置已保存');break
        }
        case 'scope':scope(v);go('trends');break
        case 'period':u.period=+v;draw();break
        case 'unit':u.unit=v;draw();break
        case 'chart':u.lineStyle=v;draw();break
        case 'dates':{
            let a=val('from'),b=val('until')
            if(!isFinite(clock(a))||!isFinite(clock(b))||a>b)throw Error('请选择正确的起止日期。')
            u.a=a;u.b=b;u.scope='';u.unit=a===b?'hour':span(a,b)>760?'year':span(a,b)>60?'month':'day';draw();break
        }
        case 'drill':{
            if(u.unit==='week'){u.a=v;u.b=shift(v,6);u.unit='day'}
            else if(v.length===4){u.a=v+'-01-01';u.b=v+'-12-31';u.unit='month'}
            else if(v.length===7){u.a=v+'-01';u.b=day(new Date(+v.slice(0,4),+v.slice(5),0));u.unit='day'}
            else {dayModal(v);return}
            u.scope='';draw(true);break
        }
        case 'csv':{
            const csvCell=x=>'"'+String(x).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
            let csv=[['时间',...u.names,'合计'],...u.table.map(([k,p])=>[k,...p,p[0]+p[1]])].map(r=>r.map(csvCell).join(',')).join('\r\n')
            await saveAs('消息统计-'+u.a+'-'+u.b+'.csv','\uFEFF'+csv);break
        }
        case 'month':u.month=day(new Date(+u.month.slice(0,4),+u.month.slice(5)-1+(+v),1)).slice(0,7);draw();break
        case 'today':u.month=day().slice(0,7);draw();dayModal(day());break
        case 'pickday':dayModal(v);break
        case 'openDay':close();openChat(u.day);break
        case 'hourly':close();u.scope='';u.a=u.b=u.day;u.unit='hour';go('trends');break
        case 'search':u.query=val('query');u.date=val('chatDate');u.type=val('type');u.page=1;draw(true);break
        case 'clearSearch':openChat();break
        case 'person':u.person=v==='all'?v:v==='a'?0:1;u.page=1;draw();break
        case 'page':u.page+=+v;draw(true);break
        case 'favorites':openChat('','',true);break
        case 'favs':u.favs=!u.favs;u.page=1;draw();break
        case 'star':{
            let id=keyOf(u.chatRows[+v]),favs=new Set(u.db.favs)
            if(favs.has(id))favs.delete(id);else favs.add(id)
            await persist({favs:[...favs]});draw();break
        }
        case 'card':{
            let m=u.chatRows[+v],canvas=await paint([day(m.t)+' '+messageTime(m),u.names[m.s]+' 说',u.hide?'[已隐藏]':messageLabel(m).slice(0,112),''],0)
            await saveAs('聊天卡片-'+day(m.t)+'.png',await toBlob(canvas));break
        }
        case 'moment':
        case 'random':{
            if(!u.rows.length)throw Error('请先添加聊天记录。')
            let index=k==='moment'?u.rows.indexOf(u.timeline[+v].m):Math.floor(Math.random()*u.rows.length)
            const m=u.rows[index]
            u.day=day(m.t)
            const list=u.rows.slice(Math.max(0,index-2),index+3)
            guide=u.chatRows;u.chatRows=list
            modal(k==='random'?'从时光里抽一段回忆':'那时的我们','<div class="sample">'+chatList(u,list)+'</div><div class="actions">'+btn('openDay','查看这一天','MessagesSquare','primary')+btn('random','再来一次','Dices')+'</div>',true)
            break
        }
        case 'term':if(!u.hide)modal(u.terms[v].term,termDetails(u,+v));else msg('请先退出隐私模式');break
        case 'findterm':close();openChat('',u.terms[v].term);break
        case 'cloudSide':u.cloudSide=v;draw();break
        case 'saveCloud':await saveAs('我们的词云.png',await toBlob($('#cloud')));break
        case 'event':if(u.hide)throw Error('请先退出隐私模式。');eventEditor(v);break
        case 'eventPic':{
            const pic=await getPhoto(900);if(!pic)return
            picFile=pic;msg('照片已添加，点保存后生效');break
        }
        case 'photo':
        case 'removePhoto':{
            const photos=(u.db.photos||['','','']).slice()
            const img=k==='photo'?await getPhoto(v==='2'?1600:240):''
            if(img==null)return
            photos[+v]=img
            const values=['me','her','since','terms','gap'].map(id=>[id,val(id)])
            await persist({photos});draw()
            for(const [id,value] of values)$('#'+id).value=value
            msg('图片已更新');break
        }
        case 'eventSave':{
            let events=u.db.events.slice(),entry={d:val('eventDate'),label:val('eventLabel'),note:val('eventNote'),pic:picFile}
            if(!entry.label||!isFinite(clock(entry.d)))throw Error('请填写日期和标题。')
            if(editing>=0)events[editing]=entry;else events.push(entry)
            await persist({events});close();go('memories');break
        }
        case 'eventDelete':confirmText('删除纪念日','只删除这条手动纪念日及其附图。',async()=>{await persist({events:u.db.events.filter((x,i)=>i!==editing)});draw()},'删除');break
        case 'slide':stop();changeSlide(+v);break
        case 'play':play();break
        case 'full':await $('#stage').requestFullscreen();if(!playing)play();break
        case 'song':{
            let [file]=await choose('audio/*');if(!file)return
            stop();if(song)URL.revokeObjectURL(song.src)
            song=new Audio(URL.createObjectURL(file));song.loop=true;msg('已选择配乐，点击播放即可试听。');break
        }
        case 'letter':if(u.hide)throw Error('请先退出隐私模式。');modal('给未来的我们','<textarea id="letter" rows="5" maxlength="90">'+esc(u.db.letter)+'</textarea><p>最多 90 个字，以最后一页预览为准。</p>'+btn('saveLetter','保存并预览','Check','primary'));break
        case 'saveLetter':await persist({letter:val('letter')});u.slide=7;close();draw();break
        case 'out':stop();if(await exportReport(u,v))msg('报告已保存');break
        case 'theme':await persist({theme:v});draw();break
        case 'saveSettings':{
            let names=[val('me'),val('her')],since=val('since'),gap=+val('gap'),terms=[...new Set(val('terms').split(/[\n，,]/).map(x=>x.trim()).filter(Boolean))]
            if(names.some(n=>!n)||!isFinite(clock(since))||since>day()||gap<1||gap>48||terms.length>24||terms.some(x=>x.length>20))throw Error('请检查昵称、日期、间隔和关键词，单个词最多 20 个字。')
            await persist({names,since,gap,terms});draw();msg('已保存');break
        }
        case 'help':modal('支持哪些聊天记录？',help(),true);break
        case 'template':await saveAs('聊天记录模板.csv','\uFEFF时间,发送人,内容,类型,消息ID\r\n');break
        case 'bind':{
            ensureReal();let f=await host('choose',v);if(!f)return
            let b=await readBatch(f.files);inspect({...b,label:f.label,keys:f.keys});break
        }
        case 'once':{
            ensureReal();let files=await choose(manualExt,true);if(!files.length)return
            if(files.reduce((n,x)=>n+x.size,0)>75*1024*1024)throw Error('单次最多 75 MB，请分批导入。')
            inspect(await readBatch(files));break
        }
        case 'unlink':if(indexed)await persist({},[],null);else await host('unbind');linked='';u.link='';realNotice='已取消关联，现有记录保留。';draw();break
        case 'reload':await sync();await capture();scope('all');draw();msg('检查完成');break
        case 'paste':ensureReal();queue=null;startDraft();break

        case 'ocr':{
            ensureReal();let files=await choose('image/png,image/jpeg,image/bmp',true);if(!files.length)return
            if(files.some(file=>file.size>25*1024*1024))throw Error('单张图片超过 25 MB，请分段截图。')
            queue={files,list:[],system:0}
            try{await nextPhoto()}catch(e){queue=null;throw e}
            break
        }
        case 'historyList':ensureReal();openHistory({modal,inspect,initial:real.windowName});break
        case 'batchScan':ensureReal();await openScanner({modal,inspect,initial:real.windowName,indexed,existing:real.rows});break
        case 'window':ensureReal();modal('识别微信独立窗口',field('独立聊天窗口的完整标题','windowName',real.windowName)+'<p>在电脑微信里双击她的会话，单独打开聊天窗口并保持展开。软件只尝试读取标题完全一致的一个微信窗口，不接受微信主窗口。</p><p>启动识别仅在本软件打开或手动检查时运行。画面可能包含输入框等内容，请先清空草稿，确认当前画面适合识别。画面不会写入档案；核对后仅保存确认的消息。部分版本可能不提供可识别画面。</p><div class="actions wrap">'+btn('readWindow','仅识别一次','Camera')+btn('linkWindow','开启启动识别','Check','primary')+(real.windowName?btn('noWindow','关闭启动识别'):'')+'</div>');break
        case 'linkWindow':
        case 'readWindow':{
            let title=val('windowName')
            let pic=await host('shot',title)
            if(k==='linkWindow'){await persist({windowName:title});captureIssue='';draw()}
            startDraft(pic,true);break
        }
        case 'noWindow':await persist({windowName:''});captureIssue='';review=null;close();draw();break
        case 'reviewShot':ensureReal();startDraft(review,true);break
        case 'reDraft':$('#draft').value=draft(picture,val('refDate')||day(),picture.windowShot);break
        case 'parse':{
            const raw=val('draft')
            if(raw.includes('??:??'))throw Error('请先补齐 ?? 与缺失的时间，或删除无关行。')
            const {messages,...meta}=parse(raw,'txt',val('refDate')||day())
            if(picture)for(const m of messages){m.estimated=true;m.scanMode='text'}
            if(queue){
                if(meta.invalid||!messages.length)throw Error('请核对当前图片的日期和发送人，删除未识别的行。')
                queue.list.push(messages);queue.system+=meta.system
                try{
                    if(queue.list.length<queue.files.length)await nextPhoto()
                    else{
                        inspect({list:queue.list,estimated:true,method:'截图识别',invalid:0,system:queue.system,raw:queue.files.length===1?raw:null})
                        queue=null
                    }
                }catch(e){queue.list.pop();queue.system-=meta.system;throw e}
            }else inspect({...meta,estimated:!!picture,list:[messages],method:picture?'画面识别':'粘贴文本',raw})
            break
        }
        case 'backDraft':startDraft(picture,picture?.windowShot,selection.raw);break
        case 'flip':{let t=val('map0');$('#map0').value=val('map1');$('#map1').value=t;estimate();break}
        case 'commit':{
            const wasReview=picture===review
            await commit(selection,[val('map0'),val('map1')])
            if(wasReview)review=null
            break
        }
        case 'backup':ensureReal();confirmText('导出明文备份','包含全部消息原文、纪念日和照片。请存放在私人目录，不要放进自动关联的文件夹。',async()=>{await saveAs('我们之间-备份-'+day()+'.json',JSON.stringify({...real,lock:null,windowName:''}))},'选择保存位置');break
        case 'restore':ensureReal();await restore();break
        case 'undo':{
            ensureReal();let b=real.history.find(x=>x.n>0||x.filled>0);if(!b)throw Error('没有可撤销的导入。')
            confirmText('撤销最近一批',(b.removed?'将恢复该日原来的 '+b.removed.length+' 条。':'')+'将移除本批新增的 '+b.n+' 条消息'+(b.filled?'，撤回 '+b.filled+' 条补全的正文':'')+'，并暂停文件关联。原文件不受影响。',async()=>{
                if(!indexed)await host('unbind');let rows=undoBatch(real.rows,b.batch);if(b.removed)rows=rows.concat(b.removed).sort((a,b)=>a.t-b.t)
                let ids=new Set(rows.map(keyOf))
                await persist({rows,history:real.history.filter(x=>x.batch!==b.batch),favs:real.favs.filter(x=>ids.has(x))},[],null);linked=''
                realNotice='已撤销这一批。';scope('all');draw()
            },'撤销');break
        }
        case 'erase':ensureReal();confirmText('清空当前档案','将永久移除软件中的全部聊天、设置、收藏、纪念日、扫描草稿和旧版回退档案。原文件和微信中的数据不受影响。',async()=>{
            await host('erase');archiveIndex=null;real=fresh();linked='';realNotice='';review=null;captureIssue='';reset(real);draw(true)
        },'确认清空');break
    }
}
async function run(op){
    if(busy||!op)return
    busy=true
    try{await action(op)}catch(e){fail(e)}finally{busy=false}
}
document.addEventListener('click',e=>{let hit=e.target.closest('[data-a]');if(hit)run(hit.dataset.a)})
document.addEventListener('paste',e=>receivePaste(e).catch(fail))
document.addEventListener('input',e=>{if(['map0','map1'].includes(e.target.id))estimate()})
document.addEventListener('change',e=>{
    if(e.target.id==='replaceDay'){
        $('#dayGuard').hidden=!e.target.value;$('#dayConsent').checked=false;estimate()
    }
    if(e.target.id==='month'&&e.target.value){u.month=e.target.value;draw()}
    if(e.target.id==='year'){stop();u.year=e.target.value;u.slide=0;draw()}
})
document.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.id==='unlockKey')run('unlock')
    if(e.key==='Enter'&&e.target.id==='query')run('search')
    if(!dialog.open&&u.tab==='report'&&u.slides&&['ArrowLeft','ArrowRight'].includes(e.key))run(e.key==='ArrowLeft'?'slide:-1':'slide:1')
})
document.addEventListener('pointermove',e=>{
    let n=e.target.closest('[data-tip]')
    if(!n||dialog.open){tip.hidden=true;return}
    tip.textContent=n.dataset.tip;tip.hidden=false
    tip.style.left=Math.max(4,Math.min(e.clientX+15,innerWidth-tip.offsetWidth-8))+'px'
    tip.style.top=(e.clientY>innerHeight-70?e.clientY-tip.offsetHeight-12:e.clientY+16)+'px'
})
window.addEventListener('scroll',()=>tip.hidden=true)
dialog.addEventListener('close',()=>{if(!dialog.open){dialog.innerHTML='';selection=null;picture=null;queue=null;answer=null;if(guide&&u.tab==='chat'){guide=null;draw()}}})
async function initApp(){
    const loaded=await host('load')
    indexed=!!loaded.indexed
    archiveIndex=openPages(loaded.pages)
    real=archiveIndex?.db||(loaded.value?JSON.parse(loaded.value):fresh());linked=loaded.label||''
    if(indexed&&!archiveIndex&&loaded.value)await saveDb(real,[])
    reset(real)
    if(real.lock){locked=true;lockPage();return}
    await unlock()
}
initApp().catch(e=>{app.textContent='档案打开失败，原文件已保留。'+e.message})
