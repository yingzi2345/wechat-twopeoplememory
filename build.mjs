import fs from 'node:fs'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import pngToIco from 'png-to-ico'
fs.mkdirSync('app/web',{recursive:true})
fs.mkdirSync('dist',{recursive:true})
fs.mkdirSync('build',{recursive:true})
await build({entryPoints:['src/main.mjs'],outfile:'app/web/main.js',bundle:true,format:'esm',minify:true})
for(let name of ['index.html','icon.svg','style.css','scene.svg'])fs.copyFileSync('src/'+name,'app/web/'+name)
fs.copyFileSync('node_modules/jieba-wasm/pkg/web/jieba_rs_wasm_bg.wasm','app/web/jieba_rs_wasm_bg.wasm')
if(!process.argv.includes('--fast')){
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try {
    let page=await browser.newPage({viewport:{width:256,height:256}})
    await page.setContent('<style>*{margin:0}</style>'+fs.readFileSync('src/icon.svg','utf8'))
    await page.screenshot({path:'build/icon.png',omitBackground:true})
    fs.writeFileSync('build/diary.ico',await pngToIco('build/icon.png'))
  }finally{await browser.close()}
}
