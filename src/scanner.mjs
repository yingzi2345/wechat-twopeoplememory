import {btn,esc,field,num} from './views.mjs'
import {day,stamp} from './core.mjs'
import {host,saveAs} from './io.mjs'
import {openDraft,draftDelta,matchPoint,recentAnchor,checkpointLabel} from './progress.mjs'
import {matchLabels} from './controls.mjs'
import {inflateSync} from 'fflate'
import {marker,calibrate,avatars,profile,displacement,newSequence,append,summarize,scanCSV} from './sequence.mjs'

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export const toFrame=async payload=>{
    if(!payload?.img&&!payload?.bands)throw Error('已停止扫描。')
    const img=payload.img?new Image():null
    if(img)img.src=payload.img
    const ready=img?.decode()
    const {width,height,rev}=payload
    if(payload.bands){
        const decode=data=>inflateSync(Uint8Array.fromBase64(data))
        const frame={width,height,lum:decode(payload.lum),bands:decode(payload.bands)}
        await ready;return {image:img,frame,rev}
    }
    await ready;const image=document.createElement('canvas')
    image.width=img.width;image.height=img.height
    const ctx=image.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(img,0,0)
    return {image,frame:ctx.getImageData(0,0,img.width,img.height),rev}
}
export function scanRegion(cal,keep,dy=0){
    const margin=Math.round(cal.radius*1.6)
    const inset=keep?Math.min(Math.floor(cal.w*.26),Math.min(cal.patterns[1].x,cal.w-cal.patterns[0].x)+margin):0
    const width=keep?cal.w-2*inset:Math.min(470,Math.ceil(.66*cal.w))
    const left=Math.floor((cal.w-width)/2)
    const overlap=Math.max(80,cal.radius*7)
    const height=dy?Math.min(cal.bottom-cal.top,dy+overlap):cal.bottom-cal.top
    return [left,cal.top,width,height]
}
async function readRegion(pic,cal,keep,dy=0){
    const [left,top,width,height]=scanRegion(cal,keep,dy)
    const r=await host('scanText',JSON.stringify([pic.rev,left,top,width,height]))
    const kx=width/r.width,ky=height/r.height
    return r.lines.filter(l=>l.y+l.h<r.height-1).map(l=>({x:l.x*kx+left,y:l.y*ky,w:l.w*kx,h:l.h*ky,text:l.text}))
}
function duration(ms){
    const sec=Math.ceil(ms/1000)
    return sec<60?sec+' 秒':Math.floor(sec/60)+' 分 '+sec%60+' 秒'
}

const command=(id,label,primary=false)=>'<button type="button" data-scan="'+id+'" class="'+(primary?'primary':'')+'">'+label+'</button>'
export async function openScanner({modal,inspect,initial,indexed=false,existing=[]}){
    let cursor={},draft=null,problem='',saved=false,title='',resumed=false,incremental=false
    const findAnchor=recentAnchor(existing)
    const hasHistory=existing.some(m=>m.estimated&&!m.id)
    if(indexed)try{
        const value=await host('draftRead')
        if(value){
            draft=openDraft(value)
            if(typeof value!=='string')cursor={people:draft.seq.people.length,lines:draft.seq.lines.length}
            if(draft.v!==1||!draft.signature||!draft.seq?.people||!draft.cal)throw Error('不支持的草稿格式')
        }
    }catch{problem='上次扫描草稿无法打开。清除草稿后才能新建扫描，已导入的消息不受影响。';draft=null}
    modal('微信读取与批量扫描','<div id="scanner"></div>',true)
    const el=document.getElementById('scanner'),dialog=el.closest('dialog')
    const get=id=>el.querySelector('#'+id)
    let alive=true,active=false,reading=false,halt=false,closing=false
    let pic,cal,points=[],current,hits,keep=false,seq=newSequence(),steps=1,unsaved=false
    let previousLimit=5,speed='pipe',lastRun=''
    let useControls=false,diagnostic=''
    async function readPage(page,visible,text,dy=0){
        if(!text||!useControls)return readRegion(page,cal,text,dy)
        let matched
        const start=performance.now()
        try{
            const result=await host('scanControls',JSON.stringify([page.rev,cal.top,cal.bottom]))
            matched=matchLabels(result.nodes,visible,cal,seq.base)
        }catch{}
        if(!matched?.body.length){
            useControls=false
            diagnostic='未找到能可靠匹配的控件，已切换到本机 OCR。'
            return readRegion(page,cal,true,dy)
        }
        const {body,times}=matched
        const elapsed=Math.round(performance.now()-start)
        const full=body.length===visible.length
        const ocr=await readRegion(page,cal,!full,dy)
        let extra=ocr.filter(l=>{
            let x=l.x+l.w/2,y=l.y+l.h/2
            if(Math.abs(x-cal.w/2)<cal.w*.065&&marker(l.text,seq.base))return !times.some(t=>Math.abs(t.y+t.h/2-y)<12)
            if(full)return false
            return !body.some(n=>y>=n.y+2-cal.radius*1.45&&y<(visible[n.ix+1]?.y??cal.bottom)-cal.top-cal.radius*1.45)
        })
        diagnostic='本屏控件匹配 '+body.length+' / '+visible.length+' 条，用时 '+elapsed+' 毫秒。'+(full?'时间由控件与 OCR 交叉补充。':'缺失部分使用 OCR。')
        if(elapsed>350||body.length<visible.length*.5){
            diagnostic+=' 控件较慢或命中率低，后续用 OCR。'
            useControls=false
        }
        return [...times,...body,...extra]
    }
    const info=t=>{if(get('scanInfo'))get('scanInfo').textContent=t}
    async function checkpoint(){
        if(!indexed||!seq.pages)return
        saved=false
        const delta=draftDelta({title,cal,seq,keep,current,hits,points,speed,steps,useControls},cursor)
        await host('draftPages',JSON.stringify(delta.pages))
        cursor=delta.cursor
        saved=true
    }
    function release(){
        if(!alive)return
        alive=false;halt=true
        host('scanEnd').catch(()=>{})
        dialog.removeEventListener('cancel',onCancel)
        dialog.removeEventListener('close',release)
        el.removeEventListener('click',onClick)
        dialog.removeEventListener('click',guard,true)
    }
    function guard(e){
        if(!e.target.closest('[data-a="close"]'))return
        if(onCancel(e))e.stopImmediatePropagation()
    }
    function onCancel(e){
        if(active||reading){
            halt=true;e.preventDefault();info('正在停止，请等待当前画面处理完。');return true
        }
        if(unsaved&&!saved&&!closing){
            e.preventDefault();closing=true
            info('本轮结果还没有保存。请先导出明细，或再次关闭以放弃本轮。');return true
        }
        return false
    }
    dialog.addEventListener('close',release)
    dialog.addEventListener('cancel',onCancel)
    dialog.addEventListener('click',guard,true)
    function setup(){
    el.innerHTML='<div class="note">只处理你指定的独立单聊。请先在电脑微信中双击她的会话，展开窗口并定位到最近的消息，确保左右各有一张完整头像。</div>'+
        field('微信独立窗口的完整标题','scanName',initial,'text','placeholder="通常是她的微信备注名"')+
        '<strong>这次扫描要保留什么？</strong><div class="scanModes"><label><input type="radio" name="scanMode" id="scanCount" checked><b>仅统计数量</b><small>更快。只记录条数和分组时间，无法查看原文。</small></label>'+
        '<label><input type="radio" name="scanMode" id="scanKeep"><b>计数并识别文字</b><small>可查看和搜索识别出的文字。图片、语音无法还原。</small></label></div>'+
        '<div class="probeChoice">可选试读 · 检测控件会识别文字，匹配不稳时使用本机 OCR。草稿每 10 屏及暂停时加密保存。</div>'+
        '<p>画面仅在本机处理。请关闭聊天资料侧栏、清空草稿，保持窗口展开。扫描模式也可在第一屏试算后调整。</p>'+
        '<div class="actions">'+command('prepare','预览当前一屏',true)+command('probe','检测控件并试读文字')+btn('close','取消')+'</div><p id="scanInfo"></p>'
    }
    function restoreMenu(){
        el.innerHTML='<div class="scanSample"><b>上次未完成的扫描</b>'+
            (draft?'<p>'+esc(draft.title)+'　·　'+(draft.keep?'文字模式':'仅计数')+'</p><p>'+esc(checkpointLabel(draft))+'</p><p>保存于 '+stamp(draft.at)+'</p>':'')+'</div>'+
            '<p>继续前请打开原独立窗口，恢复窗口尺寸，滚回上次保存位置附近。无法对齐时仍可先核对已保存的记录。</p>'+
            '<div class="actions wrap">'+(draft?command('resume','定位并继续',true)+command('recover','核对已保存部分'):'')+command('discard','放弃草稿')+btn('close','稍后再说')+'</div><p id="scanInfo">'+esc(problem)+'</p>'
    }
    if(draft||problem)restoreMenu();else setup()
    function paint(){
        const canvas=get('scanCanvas')
        if(!canvas||!pic?.image)return
        const {image}=pic
        canvas.width=image.width;canvas.height=image.height
        const ctx=canvas.getContext('2d')
        ctx.drawImage(image,0,0)
        ctx.scale(canvas.width/pic.frame.width,canvas.height/pic.frame.height)
        const {width,height}=pic.frame
        ctx.lineWidth=Math.max(3,canvas.width/300)
        ctx.strokeStyle='#cf4347';ctx.fillStyle='rgba(38,22,34,.6)'
        if(points.length>=2){
            let top=Math.min(points[0].y,points[1].y),bottom=Math.max(points[0].y,points[1].y)
            ctx.fillRect(0,0,width,top);ctx.fillRect(0,bottom,width,height)
        }
        for(let [i,p] of points.entries()){
            if(i<2){ctx.beginPath();ctx.moveTo(0,p.y);ctx.lineTo(width,p.y);ctx.stroke()}
            else if(!cal)ctx.strokeRect(p.x-17,p.y-17,34,34)
        }
        if(cal)for(let p of hits){
            ctx.strokeStyle=p.s?'#815add':'#dc4b4b'
            let r=cal.radius*1.6
            ctx.strokeRect(p.x-r,p.y-r,2*r,2*r)
        }
    }
    function calibrating(){
        const instructions=['点击消息区的上边界，避开标题栏。','点击消息区的下边界，避开工具栏和输入框。','点击她的头像中心（左侧）。','点击你的头像中心（右侧）。']
        el.innerHTML='<strong id="guide"></strong><canvas id="scanCanvas"></canvas><div class="actions wrap">'+command('reset','重新标记')+command('again','重读当前屏')+command('check','确认标记并试算',true)+'</div><p id="scanInfo"></p>'
        get('scanCanvas').onclick=e=>{
            if(reading||points.length>=4)return
            let b=e.currentTarget.getBoundingClientRect()
            points.push({x:Math.round((e.clientX-b.x)*pic.image.width/b.width),y:Math.round((e.clientY-b.y)*pic.image.height/b.height)})
            if(points.length===4){
                try{
                    cal=calibrate(pic.frame,points)
                    hits=avatars(pic.frame,cal)
                    if(!hits.some(h=>h.s===0)||!hits.some(h=>h.s===1))throw Error('请重新选择两侧清晰的头像。')
                    get('guide').textContent='框中 '+hits.length+' 条（我 '+hits.filter(h=>h.s===0).length+' 条）。核对框选的头像与实际消息是否一一对应。'
                }catch(err){cal=null;get('guide').textContent='请重新标记';info(err.message)}
            }else get('guide').textContent=(points.length+1)+' / 4　'+instructions[points.length]
            paint()
        }
        get('guide').textContent='1 / 4　'+instructions[0]
        paint()
    }
    function resultView(reason){
        let result=summarize(seq,cal.radius),missing=result.rows.length-result.known.length
        const latest=result.known.at(-1),first=result.known[0]
        const choices=[5,50,500,2000,5000].map(n=>'<option value="'+n+'" '+(n===previousLimit?'selected':'')+'>再扫 '+num(n)+' 屏</option>').join('')
        const mine=result.rows.filter(m=>m.s==='我').length
        const condensed=[...result.daily]
        const recognized=result.rows.filter(m=>m.c)
        const offline=!pic
        const detail=keep?
            '<div class="scanSample"><b>已识别文字 '+num(recognized.length)+' / '+num(result.rows.length)+' 条</b>'+
            (recognized.length?recognized.slice(0,3).map(m=>'<p>'+m.s+'　'+esc(m.c.slice(0,72))+'</p>').join(''):'<p>当前没有识别到文字。若画面有文字，请先核对头像与标记范围。</p>')+'</div>':
            '<div class="scanSample"><b>仅统计数量</b><p>本轮没有保存原文，记录页会显示计数摘要。</p></div>'
        el.innerHTML='<div class="line"><div><small>估算共计 · '+num(seq.pages)+' 屏</small><h2>'+num(result.rows.length)+' 条消息</h2></div><strong>我 '+num(mine)+' 条　她 '+num(result.rows.length-mine)+' 条</strong></div>'+
        '<div class="note" id="scanInfo">'+esc(reason)+'</div>'+
        (keep&&diagnostic?'<div class="probeReport">'+esc(diagnostic)+'</div>':'')+detail+(!offline&&!resumed&&seq.pages===1?'<div>'+command('switch',keep?'改为仅计数':'改为识别文字并重试本屏')+'</div>':'')+
        (lastRun?'<small>'+esc(lastRun)+'</small>':'')+
        (saved?'<small>已加密保存到第 '+seq.pages+' 屏 · 关闭后可恢复</small>':'')+
        (offline?'<div>'+command('resume','重新定位窗口')+'</div>':
        '<div class="actions wrap"><select id="scanLimit" aria-label="扫描屏数">'+choices+'</select><select id="scanSpeed" aria-label="扫描速度"><option value="pipe" '+(speed==='pipe'?'selected':'')+'>流水线加速</option><option value="fast" '+(speed==='fast'?'selected':'')+'>快速</option><option value="boost" '+(speed==='boost'?'selected':'')+'>提速试验</option><option value="safe" '+(speed==='safe'?'selected':'')+'>稳速</option></select>'+command('auto','自动向上翻页',true)+command('follow','跟随手动滚动')+command('manual','读取一屏')+(hasHistory?command('increment','仅扫新增'):'')+'</div>'+
        '<details><summary>试扫 5 屏，核对数量后再扩大批次 · 查看操作提示</summary><p>流水线模式并行处理上一屏和下一屏，预览间隔更新。提速试验缩短等待并加大步长，发现对齐不稳请切回快速或稳速。自动模式会向指定窗口发送向上滚轮操作，期间不要手动滚动。若微信没有响应，可选「跟随手动滚动」，再自己每次上滚约半屏，等计数刷新后继续。'+(hasHistory?'「仅扫新增」按所选屏数上限读取，遇到连续多组相符的旧记录就暂停核对。':'')+'</p></details>')+
        (latest?'<p>已识别的分组时间　'+stamp(first.t).slice(0,16)+' 至 '+stamp(latest.t).slice(0,16)+'</p>':'')+
        '<div class="scroll scanTable"><table><thead><tr><th>日期</th><th>我</th><th>她</th><th>小计</th></tr></thead><tbody>'+condensed.reverse().map(([d,p])=>'<tr><td>'+d+'</td><td>'+num(p[0])+'</td><td>'+num(p[1])+'</td><td>'+num(p[0]+p[1])+'</td></tr>').join('')+'</tbody></table></div>'+
        '<p>按头像估算，时间沿用可见分组标记。'+num(missing)+' 条时间待确认，保留在 CSV 明细中，不导入档案。'+(result.invalid?'发现时间倒序，请核对原始日期。':'')+(keep?'明细含识别的文字，可能错漏，请妥善保存。':'未保留正文。')+'重复扫描与其他来源混用可能重复计数。</p>'+
        (latest&&saved?'<label class="saveAfter"><input type="checkbox" id="retainDraft"> 导入后保留断点，方便以后继续补历史</label>':'')+
        '<div class="actions wrap scanCommit">'+command('details','导出明细 CSV')+command('dates','导出每日汇总')+(latest?command('review','核对并导入 '+num(result.known.length)+' 条',true):'')+'</div>'
        dialog.scrollTop=0
    }
    async function advance(mode){
        active=true;halt=false
        incremental=mode==='increment'
        const auto=mode==='auto'||incremental,follow=mode==='follow'
        speed=get('scanSpeed').value
        const fast=speed!=='safe'
        const pipe=auto&&speed==='pipe'
        let delay=pipe?35:speed==='boost'?82:fast?145:450
        let pending=null
        const fetchPage=(scroll,index)=>{
            const thin=pipe&&index%8!==0&&index+1!==limit
            const req=[steps,Math.round((cal.top+cal.bottom)/2),delay,cal.top,cal.bottom,cal.patterns[0].x,cal.patterns[1].x,cal.radius,thin?1:0]
            return host(scroll?'scanScroll':'scanPeek',JSON.stringify(req)).then(toFrame)
        }
        const started=performance.now(),initialPages=seq.pages,initialCount=seq.people.length
        const limit=auto||follow?+get('scanLimit').value:1
        previousLimit=auto||follow?limit:previousLimit
        el.innerHTML='<div class="line"><h3>正在读取更早的消息</h3>'+command('pause','暂停扫描',true)+'</div><progress id="scanProgress" max="'+limit+'" value="0"></progress><div class="note" id="scanInfo"></div><canvas id="scanCanvas"></canvas><p>'+(pipe?'加速中，头像预览间隔更新。':'彩框为识别到的头像。')+'按 Esc 或点击暂停，再核对数量、保存或继续。</p>'
        if(pipe)get('scanCanvas').hidden=true
        else paint()
        let reason=auto||follow?'本批已完成。可以继续向上扫描，也可以先导出检查。':'已加入新画面，重叠部分已合并。'
        let idleSince=Date.now(),blankFrames=0
        if(follow)el.querySelector('h3').textContent='请缓慢向上滚动微信，每次不超过半屏'
        try{
            for(let i=0;i<limit&&alive&&(!halt||pending);i++){
                if(seq.base!==day()){reason='日期已变化，请导出当前结果后重新开始。';break}
                const elapsed=performance.now()-started
                const eta=i>0&&auto?'　'+(i*1000/elapsed).toFixed(1)+' 屏/秒 · 本批还需约 '+duration(elapsed*(limit-i)/i):''
                info((keep?'识别文字':'仅计数')+' · 已处理 '+num(seq.pages)+' 屏，约 '+num(seq.people.length)+' 条。本批 '+(i+1)+' / '+limit+' 屏。'+eta)
                if(follow){await pause(fast?180:360);if(halt||!alive)break}
                let next,signature,dy,retried=false
                for(let attempt=0;attempt<4;attempt++){
                    if(!alive)break
                    if(attempt){retried=true;await pause((pipe?[0,40,100,250]:[0,110,240,490])[attempt]);delay=Math.min(520,delay+(pipe?18:65))}
                    if(pending){
                        const ready=await pending;pending=null
                        if(ready.error)throw ready.error
                        next=ready.page
                    }else next=await fetchPage(auto&&!attempt,i)
                    if(next.frame.width!==cal.w||next.frame.height!==cal.h)throw Error('窗口尺寸变化，无法继续对齐。')
                    signature=profile(next.frame,cal)
                    dy=displacement(current,signature)
                    if(dy>2||!auto||halt)break
                }
                if(!alive)return
                if(dy==null){
                    steps=1;reason='两屏重叠区域不足或画面重复，已停在最后一个可靠位置。请稍微向下滚回，使两屏重叠一半以上，再手动读取。'
                    break
                }
                if(dy<=2){
                    if(follow&&Date.now()-idleSince<30000){i--;continue}
                    if(follow){reason='30 秒内没有检测到滚动，已暂停。可继续跟随。';break}
                    reason='画面没有继续上移。可能已到开头，或微信未响应滚动。请在微信里核对第一条消息。'
                    break
                }
                if(pipe&&!retried)delay=Math.max(35,delay-3)
                let nextHits=avatars(next.frame,cal)
                if(auto){
                    const target=(cal.bottom-cal.top)*(pipe ? .59 : speed==='boost' ? .63 : fast ? .52 : .40)
                    steps=Math.max(1,Math.min(steps+1,5,Math.round(steps*target/dy)))
                }
                // The native OCR request clones the current crop before the next
                // scroll can replace the bitmap. Only one frame may be in flight.
                const readingPage=readPage(next,nextHits,keep,dy)
                if(pipe&&!halt&&!incremental&&!useControls&&i+1<limit&&seq.empty<2&&blankFrames<2&&seq.base===day()){
                    pending=fetchPage(true,i+1).then(page=>({page}),error=>({error}))
                }
                const lines=await readingPage
                if(!alive)return
                if(seq.base!==day()){reason='日期已变化，已停在上一屏，请核对日期。';break}
                append(seq,cal,nextHits,lines,dy,keep)
                idleSince=Date.now()

                pic=next;hits=nextHits;current=signature;unsaved=true;saved=false
                if(seq.pages%10===0)await checkpoint()
                if(incremental&&((i+1)%3===0||i+1===limit)){
                    const recent={...seq,people:seq.people.slice(-180),lines:seq.lines.slice(-1000)}
                    const anchor=findAnchor(summarize(recent,cal.radius).known)
                    if(anchor){reason='已找到与档案连续匹配的旧记录（约 '+stamp(anchor).slice(0,16)+'），已提前停止。请核对边界和预计新增。';break}
                }
                get('scanProgress').value=i+1
                if(next.image){
                    get('scanCanvas').hidden=false;paint()
                }
                if(keep)blankFrames=lines.some(l=>!marker(l.text,seq.base))?0:blankFrames+1
                if(keep&&blankFrames>=3){reason='连续多屏未识别到文字。已暂停，请检查所选区域、语言包或改用粘贴。';break}
                if(seq.empty>=3){reason='连续 3 屏没有匹配到头像，请核对头像是否改变。';break}
                if(seq.base!==day()){reason='已跨过午夜，请先保存当前结果，重新开始后再识别相对日期。';break}
            }
        }catch(e){reason=e.message}
        finally{
            if(pending)await pending
            if(halt)reason='已暂停。'+(reason.startsWith('本批')?'':reason)
            if(!saved)try{await checkpoint()}catch{reason+=' 自动保存失败，请导出明细后再关闭。'}
            active=false
            const elapsed=performance.now()-started,completed=seq.pages-initialPages
            if(completed)lastRun=(pipe?'流水线 · ':'')+'本批 '+num(completed)+' 屏 · 耗时 '+duration(elapsed)+' · 平均 '+(completed*1000/elapsed).toFixed(1)+' 屏/秒 · '+Math.round((seq.people.length-initialCount)*60000/elapsed)+' 条/分（估算）'
            if(alive)resultView(reason)
        }
    }
    async function onClick(e){
        const cmd=e.target.closest('[data-scan]')?.dataset.scan
        if(!cmd||!alive)return
        if(cmd==='pause'){halt=true;info('正在暂停…');return}
        if(reading||active)return
        closing=false
        reading=true
        try{
            if(cmd==='discard'){
                el.innerHTML='<p>确定放弃上次未导入的草稿？已导入的档案不受影响。</p><div class="actions">'+command('drop','确定放弃')+command('back','返回')+'</div><p id="scanInfo"></p>'
            }else if(cmd==='back')restoreMenu()
            else if(cmd==='drop'){
                await host('draftClear');cursor={};draft=null;problem='';setup()
            }else if(cmd==='resume'||cmd==='recover'){
                title=draft.title;cal=draft.cal;points=draft.points;hits=draft.hits;seq=draft.seq;speed=draft.speed
                keep=draft.keep;steps=draft.steps;useControls=draft.useControls;resumed=saved=true
                if(cmd==='recover'){pic=null;resultView('仅核对上次保存的部分，时间不明的记录请先导出明细。');return}
                info('正在对齐上一次的头像与画面特征…')
                let shot=await toFrame(await host('scanStart',title))
                if(shot.frame.width!==cal.w||shot.frame.height!==cal.h)throw Error('窗口尺寸不同，请恢复到 '+cal.w+' × '+cal.h+' 像素。')
                const sig=profile(shot.frame,cal),found=avatars(shot.frame,cal)
                const dy=matchPoint(draft,shot.frame,sig,found)
                if(dy===null)throw Error('与上次画面未对齐。请在微信滚回保存位置，与上次画面精确对齐，再重试。原草稿仍保留。')
                seq.base=day()
                // Never insert the checkpoint frame twice.
                current=sig;pic=shot;hits=found
                try{await checkpoint()}catch{resultView('续读成功，但保存失败，请导出明细。');return}
                resultView('断点已对齐，可以继续扫描。')
            }else if(['prepare','probe','again'].includes(cmd)){
                if(cmd!=='again'){
                    title=get('scanName').value.trim()
                    keep=cmd==='probe'||get('scanKeep').checked
                    useControls=cmd==='probe'
                }
                info('正在读取所选窗口…')
                const url=cmd!=='again'?await host('scanStart',get('scanName').value.trim()):await host('scanPeek')
                pic=await toFrame(url)
                if(!alive)return
                points=[];cal=null;calibrating()
            }else if(cmd==='reset'){
                points=[];cal=null;calibrating()
            }else if(cmd==='check'||cmd==='switch'){
                if(!cal)throw Error('需要依次点击上边界、下边界和两个头像中心。')
                const desired=cmd==='switch'?!keep:keep
                info(desired?'正在识别当前画面的文字…':'正在识别当前画面的时间标记…')
                let lines=await readPage(pic,hits,desired)
                keep=desired
                seq=newSequence();append(seq,cal,hits,lines,0,keep)
                current=profile(pic.frame,cal);unsaved=true
                try{await checkpoint()}catch{resultView('自动保存失败，请先导出明细。');return}
                resultView('已试算一屏。请核对双方、时间和文字，再翻页。')
            }else if(['auto','manual','follow','increment'].includes(cmd))await advance(cmd)
            else if(cmd==='review'){
                const r=summarize(seq,cal.radius)
                inspect({list:[r.known],method:'画面估算',fromDraft:true,retainDraft:!!get('retainDraft')?.checked,system:0,invalid:0,estimated:true})
                release()
            }else if(cmd==='details'||cmd==='dates'){
                const ok=await saveAs('微信画面估算-'+(cmd==='details'?'明细':'汇总')+'-'+day()+'.csv',scanCSV(summarize(seq,cal.radius),cmd==='details'))
                if(ok){info('已保存本轮结果。');if(cmd==='details')unsaved=false}
            }
        }catch(err){info(err.message)}
        finally{reading=false}
    }
    el.addEventListener('click',onClick)
}
