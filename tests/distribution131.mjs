// Exercise boot failures in a clean browser without touching a real profile.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.env.MF_TEST_GAME||'.');
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,args:['--disable-webgl']});
try{
 const page=await browser.newPage({locale:'zh-CN'});
 await page.route('http://127.0.0.1:18339/**',r=>r.fulfill({path:resolve(root,new URL(r.request().url()).pathname.slice(1)||'index.html')}).catch(()=>r.fulfill({status:404,body:''})));
 for(const [url,expected] of [[pathToFileURL(resolve(root,'index.html')).href,/launch\.cmd/],['http://127.0.0.1:18339/',/WebGL 2/]]){
  await page.goto(url);await page.waitForFunction(pattern=>new RegExp(pattern).test(document.querySelector('#loadText').innerText),expected.source,{timeout:20000});
  const message=await page.locator('#loadText').innerText();console.log(message);assert.match(message,expected);
 }
}finally{await browser.close()}
