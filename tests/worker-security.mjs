import assert from "node:assert/strict";
import {build} from "esbuild";
import {Miniflare} from "miniflare";
import {readFile} from "node:fs/promises";
const b=await build({entryPoints:["worker/api.ts"],bundle:true,format:"esm",platform:"neutral",external:["cloudflare:workers"],write:false});
const mf=new Miniflare({modules:true,script:b.outputFiles[0].text,compatibilityDate:"2026-05-15",
 d1Databases:{DB:"test"},r2Buckets:["BUCKET"],bindings:{APP_ORIGIN:"https://talvegue.netlify.app"}});
try{
 const db=await mf.getD1Database("DB");
 for(const s of (await readFile("drizzle/0000_talvegue.sql","utf8")).split("--> statement-breakpoint"))if(s.trim())await db.exec(s.trim());
 const url="https://api.example/api/me";
 assert.equal((await mf.dispatchFetch(url)).status,401);

 assert.equal((await mf.dispatchFetch(url,{headers:{"x-talvegue-proxy":"test-only"}})).status,401);
 assert.equal((await mf.dispatchFetch("https://api.example/api/login",{method:"POST",headers:{origin:"https://evil.example","content-type":"application/json"},body:'{}'})).status,403);
 assert.equal((await mf.dispatchFetch("https://api.example/api/login",{method:"POST",headers:{origin:"https://talvegue.netlify.app","content-type":"application/json"},body:'{"email":"proprietario@talvegue.demo","password":"Talvegue@2026"}'})).status,401);
}finally{await mf.dispose()}
console.log("Worker security tests passed");
