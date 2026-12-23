// Optional local browser test. Set CHROMIUM_PATH if Chromium is installed elsewhere.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const dir=await mkdtemp(join(tmpdir(),"talvegue-browser-"));
const dev=spawn(process.execPath,["scripts/dev.mjs"],{stdio:"pipe"});
const chrome=spawn(process.env.CHROMIUM_PATH||"chromium",["--headless","--no-sandbox","--disable-gpu","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+dir,"about:blank"],{stdio:"pipe"});
let endpoint="",devlog="";
chrome.stderr.on("data",d=>{const m=String(d).match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m)endpoint=m[1]});
dev.stdout.on("data",d=>devlog+=d);dev.stderr.on("data",d=>devlog+=d);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn){for(let i=0;i<150;i++){try{const x=await fn();if(x)return x}catch{}await sleep(100)}throw new Error("Tempo esgotado. "+devlog.slice(-1000))}
let ws;
try{
 await wait(()=>endpoint&&devlog.includes("5173"));
 const host=new URL(endpoint).host;
 const target=await wait(async()=> (await (await fetch("http://"+host+"/json/list")).json()).find(x=>x.type==="page"));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(m.error):resolve(m.result)}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{let id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{let r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
 await send("Page.enable");await send("Runtime.enable");
 await send("Page.navigate",{url:"http://127.0.0.1:5173/"});
 await wait(()=>evaluate('!!document.querySelector(".welcome-hero")'));
 for(const width of [360,390,768,1024,1440]){
  await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
  await sleep(150);
  const size=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
  assert.ok(size.scroll<=size.width+1,"Landing com rolagem horizontal em "+width+": "+JSON.stringify(size));
 }
 await evaluate('document.querySelector(".lime-btn").click()');
 await wait(()=>evaluate('!!document.querySelector(".login-modal")'));
 await evaluate('Array.from(document.querySelectorAll(".profile-grid button")).find(b=>b.textContent.includes("Gestor financeiro")).click()');
 assert.equal(await evaluate('document.querySelector(".login-modal input[type=email]").value'),"gestor@talvegue.demo");
 assert.equal(await evaluate('document.querySelector(".login-modal input[type=password]").value'),"Talvegue@2026");
 await evaluate('document.querySelector(".login-modal form").requestSubmit()');
 await wait(()=>evaluate('!!document.querySelector(".app-main")'));
 for(const width of [360,390,768,1024,1440]){
  await send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});await sleep(150);
  const size=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
  assert.ok(size.scroll<=size.width+1,"Painel com rolagem horizontal em "+width+": "+JSON.stringify(size));
 }
 console.log("Responsividade e preenchimento de perfil validados em 5 larguras.");
}finally{ws?.close();dev.kill("SIGTERM");chrome.kill("SIGTERM");await sleep(300);await rm(dir,{recursive:true,force:true})}
