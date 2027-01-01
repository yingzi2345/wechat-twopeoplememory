import {day,stamp} from './core.mjs'
import {btn,field,esc,num} from './views.mjs'
import {host} from './io.mjs'
import {historyPage,joinPage,forImport} from './history.mjs'
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))

export function openHistory({modal,inspect,initial}){
    modal('单聊记录直读','<div id="historyReader"></div>',true)
    const root=document.querySelector('#historyReader'),dialog=root.closest('dialog')
    const get=id=>root.querySelector('#'+id)
    const control=(key,name,major=false)=>'<button type="button" data-listop="'+key+'" class="'+(major?'primary':'')+'">'+name+'</button>'
    let alive=true,busy=false,pause=false,rows=[],last=[],base=day(),seen=new Set()
    const end=()=>{alive=false;host('historyEnd').catch(()=>{});dialog.removeEventListener('close',end)}
    dialog.addEventListener('close',end)
    root.innerHTML='<p>在电脑微信打开你们的单聊，点击「查找聊天记录」，选「全部」，清空搜索条件并停在最新一条。保持记录窗口展开。</p>'+
        field('单聊备注名或记录窗口完整标题','historyName',initial,'text','placeholder="请输入单聊备注名"')+
        '<div class="probeReport">只读该会话的列表控件，包括已加载的屏外条目。首批不翻页，不截图，不需要标记头像。确认前不写入档案。</div>'+
        '<div class="actions wrap">'+control('first','读取已加载的消息',true)+btn('close','取消')+'</div><div id="historyInfo" role="status"></div>'
    function status(txt){if(alive)get('historyInfo').textContent=txt}
    function display(info){
        if(!alive)return
        root.innerHTML='<div class="line"><h2>'+num(rows.length)+' 条消息</h2><small>列表直读 · 未导入</small></div>'+
            '<div id="historyInfo" role="status" class="probeReport">'+esc(info)+'</div>'+
            '<p>'+stamp(rows.at(-1).t).slice(0,16)+' 至 '+stamp(rows[0].t).slice(0,16)+' · '+Array.from(seen).map(s=>esc(s)+' '+num(rows.filter(m=>m.s===s).length)+' 条').join('　')+'</p>'+
            '<div class="scroll preview">'+rows.slice(0,4).map(m=>'<p>'+esc(stamp(m.t).slice(5,16)+'　'+m.s+'　'+(m.c||'['+m.k+']').slice(0,72))+'</p>').join('')+'</div>'+
            '<div class="actions wrap"><select id="histLimit" aria-label="读取上限"><option value="5">试读 5 批</option><option value="50">50 批</option><option value="500">500 批</option><option value="5000">5000 批</option></select>'+control('older','向下读取更早消息')+control('inspect','核对并导入',true)+'</div>'+
            '<small>请先核对发送人、日期和条数。时间以列表为准，可能只有分钟。未必覆盖完整历史。建议分批导入，关闭前请先核对。</small>'
    }
    root.onclick=async e=>{
        const cmd=e.target.closest('[data-listop]')?.dataset.listop
        if(!cmd||!alive)return
        if(cmd==='pause'){pause=true;status('正在停止…');return}
        if(busy)return
        busy=true;pause=false
        const began=performance.now(),start=rows.length
        try{
            if(cmd==='inspect'){
                inspect({method:'单聊列表',list:[forImport(rows)],system:0,invalid:0})
                end();return
            }
            const first=cmd==='first'
            let title=first?get('historyName').value.trim():''
            if(first&&!title)throw Error('请输入她的备注名或记录窗口标题。')
            const limit=first?1:+get('histLimit').value
            if(!first)root.innerHTML='<div class="line"><strong>正在读取更早消息</strong>'+control('pause','暂停')+'</div><div id="historyInfo" role="status"></div>'
            let note=''
            for(let i=0;i<limit&&alive&&!pause;i++){
                if(base!==day())throw Error('日期已变化，请先核对本批数据。')
                status(first?'正在检测消息列表…':'已读 '+num(rows.length)+' 条 · 第 '+(i+1)+' 批')
                let page,extra
                for(let trial=0;trial<4;trial++){
                    if(trial)await sleep([0,90,180,350][trial])
                    if(!alive||pause)break
                    const data=await host(first?'historyStart':trial?'historyCheck':'historyNext',title)
                    if(!alive)break
                    page=historyPage(data.items,base)
                    if(page.unknown)throw Error('有 '+page.unknown+' 个条目缺少时间或发送人，已暂停，未加入本批。请检查所选列表或改用其他方式。')
                    extra=joinPage(last,page.rows)
                    if(extra.length)break
                }
                if(!alive||pause&&!extra?.length)break
                if(!extra?.length){note='列表未变化，可能已到开头或未响应。';break}
                const who=new Set([...seen,...extra.map(m=>m.s)])
                if(who.size>2)throw Error('出现第三位发送人，本批已停止。')
                seen=who
                for(const m of extra)rows.push(m)
                last=page.rows
            }
            const ms=Math.round(performance.now()-began)
            if(rows.length)display((pause?'已暂停。':note)+' 本次新增读取 '+num(rows.length-start)+' 条，耗时 '+num(ms)+' 毫秒。')
        }catch(err){if(rows.length)display(err.message);else status(err.message)}
        finally{busy=false}
    }
}
