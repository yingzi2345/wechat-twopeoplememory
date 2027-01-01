import {day} from './core.mjs'

// Only advance the in-memory manifest after SQLite has committed the whole patch.
export function openPages(data){
    if(!data?.[0])return null
    const {schema,db,parts,serial,total,fingerprints}=JSON.parse(data[0])
    if(schema!==1||Object.keys(data).length!==parts.length+1)throw Error('分区档案不完整。')
    const rows=[],pages=new Map()
    for(const [key,id,n] of parts){
        const chunk=JSON.parse(data[id])
        if(chunk.length!==n||pages.has(key))throw Error('分区记录数不符。')
        pages.set(key,{id,chunk})
        for(const row of chunk){
            if(!Number.isFinite(row.t)||row.t<rows.at(-1)?.t)throw Error('分区时间顺序异常。')
            rows.push(row)
        }
    }
    if(rows.length!==total)throw Error('总条数与分区数量不符。')
    return {db:{...db,rows},pages,serial,fingerprints}
}
export function changePages(prev,next,fingerprints){
    const {rows,...db}=next
    const delta=Object.create(null)
    let pages=prev?.pages,serial=prev?.serial||0
    if(!pages||prev.db.rows!==rows){
        pages=new Map()
        let i=0
        while(i<rows.length){
            const date=day(rows[i].t)
            let part=0
            while(i<rows.length&&day(rows[i].t)===date){
                const start=i,key=date+'/'+part++,old=prev?.pages.get(key)
                while(i<rows.length&&i-start<2048&&day(rows[i].t)===date)i++
                if(old&&old.chunk.length===i-start&&old.chunk.every((m,j)=>m===rows[start+j])){
                    pages.set(key,old);continue
                }
                const chunk=rows.slice(start,i),id=old?.id||++serial
                delta[id]=JSON.stringify(chunk)
                pages.set(key,{id,chunk})
            }
        }
        if(prev)for(const [key,page] of prev.pages)if(!pages.has(key))delta[page.id]=null
    }
    const parts=Array.from(pages,([key,p])=>[key,p.id,p.chunk.length])
    delta[0]=JSON.stringify({schema:1,db,serial,parts,total:rows.length,fingerprints})
    return {delta,index:{db:next,serial,pages,fingerprints}}
}
