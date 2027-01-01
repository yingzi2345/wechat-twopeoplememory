import {day,stamp,clock,parse,merge,kinds,messageLabel,messageTime} from './core.mjs'
import {btn,ib,esc,field,heading,icon,num,entryCards} from './views.mjs'
import {host,parseFile,saveAs,draft,dataURL} from './io.mjs'
export function fresh(){
    return {version:1,names:['我','她'],since:day(),photos:['','',''],gap:3,theme:'peach',terms:[],letter:'',events:[],favs:[],rows:[],history:[],map:['我','她'],windowName:'',lock:null,hidden:false}
}
export function source(u){
    let {db,link,rows}=u
    let detail=rows.length?stamp(rows[0].t)+'  至  '+stamp(rows.at(-1).t):'还没有导入记录'
    return '<section class="panel scanentry"><span class="tile c0">'+icon('Monitor',23)+'</span><div class="grow"><h3>从微信读取</h3><p>先试「列表直读」，无需截图。若微信不提供列表，请用批量扫描的「流水线加速」。</p></div><div class="actions wrap">'+btn('historyList','列表直读','MessagesSquare','primary')+btn('batchScan','批量扫描','ArrowUpRight')+'</div>'+'</section>'+
    '<section class="panel">'+heading('启动时更新',btn('help','格式说明','Info'))+'<div class="sourcebox"><span class="tile c1">'+icon('FolderSync',26)+'</span><div class="grow"><strong>'+(!link?'还没有关联数据源':u.hide?'已绑定数据源':esc(link))+'</strong><p>'+(link?'每次启动会读取这份可读文件或文件夹，自动合并新消息。':'选择一个聊天文件，或只存放你们两人聊天记录的专用文件夹。')+'</p></div></div><div class="actions wrap">'+(link?btn('reload','立即检查','RefreshCw','primary')+btn('unlink','取消关联','X'):btn('bind:file','关联文件','FileText','primary')+btn('bind:folder','关联专用文件夹','FolderOpen'))+btn('once','单次导入文件','Upload')+'</div>'+(u.notice?'<div class="note">'+esc(u.notice)+'</div>':'')+'<p>仅检查源文件的变化。微信里有新消息时，需要先让可读文件更新。微信的加密备份和数据库不能直接导入。</p></section><div class="stack">'+heading('也可以直接添加')+entryCards()+'</div>'+
    '<section class="panel">'+heading('微信独立聊天窗口　·　试用',btn('window',db.windowName?'更改或关闭':'设置窗口','Monitor'))+'<p>'+(db.windowName?'启动时尝试识别指定窗口'+(u.hide?'':'「'+esc(db.windowName)+'」')+'。核对之前不会计入消息。':'可选择在启动时识别指定微信独立窗口的当前一屏。不会翻页、操作微信或在后台持续读取。')+'</p>'+(u.pending?btn('reviewShot','核对待处理画面','Camera','primary'):'')+(u.captureError?'<p>'+esc(u.captureError)+'</p>':'')+'</section>'+
    '<section class="panel">'+heading('我的档案','<strong>'+num(rows.length)+' 条</strong>')+'<p>'+detail+'</p><div class="actions wrap">'+btn('backup','备份档案','Download')+btn('restore','恢复备份','Upload')+btn('undo','撤销最近一批','RefreshCw')+btn('erase','清空档案','Trash2','danger')+'</div><p>本地版使用加密分区保存消息。原版首次迁移后保留原档，两版不会互相更新。备份文件为明文。删除外部源文件不会删掉已保存的消息。</p></section><section class="panel">'+heading('最近的导入')+(db.history.length?db.history.slice(0,12).map(x=>'<div class="line log"><small>'+stamp(x.when)+'</small><span>'+esc(x.method)+'</span><b>新增 '+num(x.n)+' 条'+(x.filled?' · 补全 '+num(x.filled)+' 条':'')+'</b><small>重复 '+num(x.dup)+' 条'+(x.conflicts?' · 未匹配 '+num(x.conflicts)+' 条':'')+'</small></div>').join(''):'<p>导入或刷新后，新增和跳过的数量会显示在这里。</p>')+'</section>'
}
export function settings(u){
    let d=u.db
    if(u.hide)return '<section class="panel"><p>为保护昵称和纪念日期，请先退出隐私模式。</p>'+btn('hide','显示内容','Eye')+'</section>'
    return '<section class="panel">'+heading('我和她')+'<div class="actions wrap">'+['我的头像','她的头像','报告封面'].map((name,i)=>'<div class="actions">'+(d.photos?.[i]?'<img class="avatar" src="'+esc(d.photos[i])+'">':'')+btn('photo:'+i,name,'Photo')+(d.photos?.[i]?ib('removePhoto:'+i,'X','移除图片'):'')+'</div>').join('')+'</div><div class="two">'+field('我的昵称','me',d.names[0],'text','maxlength="16"')+field('她的昵称','her',d.names[1],'text','maxlength="16"')+field('在一起的第一天','since',d.since,'date','min="2000-01-01" max="'+day()+'"')+field('间隔多少小时视为新话题','gap',d.gap,'number','min="1" max="48"')+'</div><p>将恋爱当天计作第 1 天。恋爱日期只影响纪念日，不会裁掉之前的聊天记录。更换图片会即时保存。</p><label class="field">爱意关键词　·　换行或逗号分隔，最多 24 个<textarea id="terms" rows="3">'+esc(d.terms.join('，'))+'</textarea></label><div class="actions">'+btn('saveSettings','保存设置','Check','primary')+'</div></section>'+
    '<section class="panel">'+heading('颜色主题')+'<div class="actions wrap">'+[['peach','樱花来信'],['oat','时光相册'],['night','星河与你']].map(([k,v])=>btn('theme:'+k,v,d.theme===k?'Check':'',d.theme===k?'primary':'')).join('')+'</div></section><section class="panel">'+heading('隐私和启动锁')+'<p>隐藏原文时，昵称和关键词会一同隐藏。启动锁用于防止临时查看，档案仍使用当前 Windows 用户加密。</p><div class="actions wrap">'+btn('hide','隐藏原文','EyeOff')+btn('password',d.lock?'修改或关闭启动锁':'设置启动锁','LockKeyhole')+'</div></section>'
}
export function help(){
    return '<h3>一份文件只放你们两人的对话</h3><p>文件支持 CSV、TSV、XLSX 第一张表、JSON / JSONL、TXT 和带表格的 HTML。时间和发送人必填，原文可选。粘贴时尽量保留完整日期和时间。</p><pre>YYYY-MM-DD HH:mm:ss  发送人  内容</pre><p>也支持「昵称 时间」下一行接正文。表格可以使用以下列名。</p><pre>时间,发送人,内容,类型,消息ID</pre><p>消息 ID 请保留为文本。没有 ID 时，按时间、发送人、类型和正文匹配，同一批中相同消息按出现次数保留。多个来源精度不同时可能漏计或重复，优先选用一份完整来源。</p><p>截图须是两人的单聊。左侧为她，右侧为我。请手动补齐缺失的时间，图片、语音等无文字气泡可能无法识别。</p>'+btn('template','保存空白表格模板','Download','primary')
}
export async function readBatch(files){
    let list=[],invalid=0,system=0,relative=false
    for(let file of files){
        const parsed=await parseFile(file)
        if(!parsed.messages.length)throw Error('有文件未识别到有效消息，请检查日期、列名和格式。整批未写入。')
        list.push(parsed.messages);invalid+=parsed.invalid;system+=parsed.system;relative||=parsed.relative
    }
    return {list,invalid,system,relative}
}
export function mapped(b,map){
    if(!map[0]||!map[1]||map[0]===map[1])throw Error('请为双方填写不同的原始发送人名称。')
    return b.list.map(rows=>rows.map(m=>{
        let s=map.indexOf(m.s)
        if(s===-1)throw Error('出现未匹配的发送人。请确认只有你们两人的消息，再重新关联文件。')
        return {...m,s}
    }))
}
export function defaultMap(db,b){
    let all=new Set(b.list.flatMap(a=>a.map(m=>m.s)))
    if(all.size>2)throw Error('检测到超过两位发送人。请仅选择两人的单聊记录，或检查文本格式。')
    let names=[...all]
    let me=names.find(n=>[db.map[0],db.names[0],'我','自己','me','Me','1'].includes(n))
    if(!me)me=names.find(n=>![db.map[1],db.names[1],'她','0'].includes(n))
    return [me||db.map[0],names.find(n=>n!==me)||db.map[1]]
}
export function preview(b,map){
    let rows=b.list.flat(),names=[...new Set(rows.map(m=>m.s))]
    const sorted=rows.slice().sort((a,b)=>a.t-b.t)
    return (b.estimated?'<div class="note">画面识别结果为估算，请核对日期和双方方向。不同来源可能重复，请避免混用。确认后可在数据管理撤销该批。</div>':'')+'<p>读到 '+num(rows.length)+' 条，系统消息 '+b.system+' 条，无法识别 '+b.invalid+' 条。</p>'+(rows.length?'<p>'+stamp(sorted[0].t)+' 至 '+stamp(sorted.at(-1).t)+'</p>':'<p>文件夹目前为空。以后只会自动导入发送人匹配的文件。</p>')+'<div class="two">'+field('代表我的发送人','map0',map[0],'text','maxlength="100"')+field('代表她的发送人','map1',map[1],'text','maxlength="100"')+'</div><div class="line"><p>请按原始发送人填写，不影响显示昵称。</p>'+btn('flip','对调','RefreshCw')+'</div><div class="scroll preview">'+rows.slice(0,5).map(m=>'<p>'+esc(day(m.t)+' '+messageTime(m))+'　<b>'+esc(m.s)+'</b>　'+esc(messageLabel(m).slice(0,90))+'</p>').join('')+'</div><p id="estimate"></p>'+(b.invalid?'<div class="note">存在无法识别的记录。建议取消后检查，手动确认只保存已识别部分。</div>':'')+'<div class="actions">'+btn('commit',b.label?'确认并关联':'确认添加','Check','primary')+btn('backDraft','返回修改','','',b.raw?'':'hidden')+btn('close','取消')+'</div>'
}
export function editor(raw='',pic=null,progress=''){
    return (pic?'<div class="note">'+esc(progress)+' 识别结果仅为草稿。请核对日期、气泡方向、换行及时间。??:?? 需要自行补齐。未标时间的消息沿用上一时间，精确回复速度可能失真。</div><div class="shot"><img src="'+esc(pic.img)+'"></div>':'<p>在微信中复制带时间和发送人的消息，在此粘贴。不同微信版本的复制格式可能不同。</p>')+field('“今天 / 昨天”的参照日期','refDate',day(),'date')+'<textarea id="draft" spellcheck="false" rows="9" placeholder="请粘贴带有时间和发送人的记录">'+esc(raw)+'</textarea><div class="actions">'+btn('parse',progress?'核对本张并继续':'预览记录','ArrowRight','primary')+(pic?btn('reDraft','按日期重新排版'):'')+'</div>'
}
export function checkBackup(b){
    if(b?.version!==1||!Array.isArray(b.rows)||!Array.isArray(b.names)||b.names.length!==2||!Array.isArray(b.terms)||!Array.isArray(b.events)||!Array.isArray(b.favs)||!Array.isArray(b.history)||!Number.isFinite(clock(b.since))||!Array.isArray(b.map)||!['peach','oat','night'].includes(b.theme))throw Error('无效的档案备份。')
    if(!b.rows.every(m=>[0,1].includes(m.s)&&typeof m.c==='string'&&kinds.includes(m.k)&&typeof m.t==='number'&&Number.isFinite(clock(m.t)))||!b.events.every(x=>Number.isFinite(clock(x.d))&&(!x.pic||/^data:image\/(jpeg|png);base64,/.test(x.pic)))||![...b.terms,...b.names,...b.map,b.letter].every(x=>typeof x==='string'))throw Error('备份中的消息或设置不完整。')
    if(b.photos&&(!Array.isArray(b.photos)||!b.photos.every(x=>!x||/^data:image\/(jpeg|png);base64,/.test(x))))throw Error('备份中的图片格式不正确。')
    for(const h of b.history)if(h.removed&&(!Array.isArray(h.removed)||!h.removed.every(m=>[0,1].includes(m.s)&&typeof m.c==='string'&&kinds.includes(m.k)&&typeof m.t==='number'&&Number.isFinite(clock(m.t)))))throw Error('历史撤销记录不完整。')
    b.rows.sort((a,b)=>a.t-b.t)
    return {...b,lock:null,windowName:''}
}
