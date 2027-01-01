import {marker} from './sequence.mjs'
// Trust a label only within exactly one visible bubble. A wide ListItem
// often includes sender names and timestamps, so require a known message class.
export function matchLabels(nodes,hits,cal,base){
    const entries=[],times=[],r=cal.radius
    const mid=cal.w/2
    for(const n of nodes){
        const text=n.text.trim(),x=n.x+n.w/2,y=n.y+n.h/2
        if(!text||/^(查看更多消息|加载中|以下为新消息|查看更多聊天记录)$/.test(text))continue
        if(Math.abs(x-mid)<cal.w*.065&&marker(text,base)&&!hits.some(p=>Math.abs(p.y-cal.top-y)<r)){
            times.push({...n,text});continue
        }
        let ix=hits.findIndex((p,j)=>y>=p.y-cal.top-r*1.5&&y<(hits[j+1]?.y??cal.bottom)-cal.top-r*1.5)
        if(ix<0)continue
        const p=hits[ix],cy=p.y-cal.top
        const label=({__proto__:null,ChatImageItemView:'[图片]',ChatVideoItemView:'[视频]',ChatVoiceItemView:'[语音]',ChatEmojiItemView:'[表情]'})[n.kind?.split('::').at(-1)]
        if(n.item){
            if(!label&&!/ChatTextItemView$/.test(n.kind))continue
            if(n.y>cy+r||n.y+n.h<cy-r||/[\r\n]/.test(text))continue
        }else{
            if(x<=cal.patterns[1].x+r||x>=cal.patterns[0].x-r||Math.abs(n.y-cy)>r*2.2)continue
            if(p.s?x>=mid-8:x<=mid+8)continue
        }
        entries.push({ix,item:n.item,text:label||text,x:cal.w*(p.s ? .25 : .75)-1,w:2,y:cy-2,h:4,direct:true})
    }
    const body=[]
    for(let i=0;i<hits.length;i++){
        let cand=entries.filter(n=>n.ix===i)
        if(cand.some(n=>!n.item))cand=cand.filter(n=>!n.item)
        if(cand.length&&cand.every(n=>n.text===cand[0].text))body.push(cand[0])
    }
    return {body,times}
}
