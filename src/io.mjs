import {unzipSync,strFromU8} from 'fflate'
import {parse,tableObjects,day,shift,pad,clock} from './core.mjs'
const bridge=window.chrome?.webview,pending=new Map()
let next=1
bridge?.addEventListener('message',e=>{
  let {id,value,error}=e.data,call=pending.get(+id)
  if(!call)return
  pending.delete(+id)
  if(error)call.reject(Error(error));else call.resolve(value)
})
export const native=!!bridge
export function host(op,arg=''){
  if(!bridge){
    if(op==='load')return Promise.resolve({value:null,label:''})
    if(op==='save'||op==='erase')return Promise.resolve()
    throw Error('此功能请在 Windows 桌面版中使用。')
  }
  return new Promise((resolve,reject)=>{
    let id=next++;pending.set(id,{resolve,reject})
    bridge.postMessage(JSON.stringify({op,id:String(id),arg}))
  })
}
export const dataURL=blob=>new Promise((ok,no)=>{let f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(blob)})
export async function saveAs(name,blob){
    if(native){
        let b64=blob?(await dataURL(blob instanceof Blob?blob:new Blob([blob]))).split(',')[1]:''
        return host('export',name+','+b64)
    }
    if(!blob){window.print();return true}
    let a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([blob]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    return true
}
const xml=t=>new DOMParser().parseFromString(t,'application/xml')
function xlsx(bytes){
    let n=0
    const files=unzipSync(bytes,{filter:f=>{
        if(!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(f.name))return false
        n+=f.originalSize
        if(n>100*1024*1024)throw Error('表格过大，请另存为 CSV。')
        return true
    }})
    if(!files['xl/worksheets/sheet1.xml'])throw Error('请将记录放在 Excel 第一张工作表或另存为 CSV。')
    const read=path=>xml(strFromU8(files['xl/'+path+'.xml']||new Uint8Array))
    const strings=Array.from(read('sharedStrings').querySelectorAll('si'),a=>a.textContent)
    let table=Array.from(read('worksheets/sheet1').querySelectorAll('sheetData row'),tr=>{
        let row=[]
        for(let c of tr.querySelectorAll('c')){
            let ix=0;for(let ch of (c.getAttribute('r')||'').replace(/\d/g,''))ix=ix*26+(ch.charCodeAt(0)-64)
            let v=c.querySelector('v')?.textContent??c.querySelector('is')?.textContent??''
            row[ix-1]=c.getAttribute('t')==='s'?strings[+v]:v
        }
        return Array.from(row,x=>x??'')
    })
    return tableObjects(table)
}
function html(text){
    const template=document.createElement('template');template.innerHTML=text
    let d=template.content
    if(d.querySelector('tr'))return tableObjects(Array.from(d.querySelectorAll('tr'),r=>Array.from(r.querySelectorAll('th,td'),c=>c.textContent)))
    let rows=Array.from(d.querySelectorAll('[data-sender],.message,.msg'),r=>({
        sender:r.dataset.sender||r.querySelector('.sender,.name')?.textContent,
        time:r.dataset.time||r.querySelector('time,.time')?.textContent,
        content:r.querySelector('.content,.text')?.textContent??r.textContent,type:r.dataset.type}))
    if(rows.length)return rows
    return d.textContent
}
export async function parseFile(f){
    const bytes=f.content?Uint8Array.fromBase64(f.content):new Uint8Array(await f.arrayBuffer())
    const ext=f.name.split('.').pop().toLowerCase()
    let text
    if(ext==='xlsx')text=xlsx(bytes)
    else{
        try{text=new TextDecoder(bytes[0]===255&&bytes[1]===254?'utf-16le':'utf-8',{fatal:true}).decode(bytes)}
        catch{text=new TextDecoder('gb18030').decode(bytes)}
        if(ext.startsWith('htm'))text=html(text)
    }
    return parse(text,ext)
}
// Display OCR guesses as an editable draft only. A timestamp labels a group, not each bubble.
export function draft(pic,date=day(),windowShot=false){
    const {width:w,height:h}=pic
    let lines=pic.lines.slice().sort((a,b)=>a.y-b.y)
    let hour='',d=date,out=[],prev,who
    for(const l of lines){
        if(windowShot&&(l.y<38||l.y>h-40))continue
        let text=l.text.replace(/(?<=[\u3000-\u9fff]) +(?=[\u3000-\u9fff])/g,'').trim()
        let compact=text.replace(/\s/g,'').replace(/：/g,':')
        let a=compact.match(/^(?:(昨天|今天|前天|星期[一二三四五六日]|(?:\d{4}年)?\d{1,2}月\d{1,2}日))?(上午|晚上|下午|凌晨)?(\d{1,2}):(\d\d)$/)
        if(a&&Math.abs(l.x+l.w/2-w/2)<w*.24){
            if(a[1]){
                if(/月/.test(a[1])){let t=clock((a[1].includes('年')?'':date.slice(0,4)+'年')+a[1]);if(isFinite(t))d=day(t)}
                else if(a[1].includes('星期'))d=shift(date,-((new Date(date+'T12:00').getDay()-'日一二三四五六'.indexOf(a[1][2])+7)%7||7))
                else d=shift(date,a[1]==='昨天'?-1:a[1]==='前天'?-2:0)
            }
            hour=pad(a[2]?+a[3]%12+(/晚上|下午/.test(a[2])?12:0):+a[3])+':'+a[4]
            prev=null;continue
        }
        if(!text||l.x+l.w<w*.078||l.x>w*.925||/^(微信|发送|返回|更多|按住说话|聊天信息|查找聊天记录)$/.test(compact))continue
        let side=l.x+l.w/2>w/2?'我':'她'
        if(prev&&l.y-(prev.y+prev.h)<l.h*.55&&Math.abs(l.x-prev.x)<l.h*1.5&&l.y>prev.y){
            out[out.length-1]+=text
        }else{
            who=side
            out.push(d+' '+(hour||'??:??')+'  '+who+'  '+text)
        }
        prev=l
    }
    return out.join('\n')
}
