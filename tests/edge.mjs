import assert from "node:assert/strict";
import {build} from "esbuild";
import proxy from "../netlify/functions/api.mjs";
const bundle=await build({entryPoints:["netlify/edge-functions/security.ts"],bundle:true,format:"esm",platform:"node",write:false});
const {default:security}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const html='<html><script type="module" src="/assets/index-abc.js"></script><script src="https://example.org/injected.js"></script></html>';
const next=async()=>new Response(html,{headers:{"content-type":"text/html","content-length":"100"}});
const a=await security(new Request("https://talvegue.netlify.app/"),{next});
const b=await security(new Request("https://talvegue.netlify.app/"),{next});
const policy=a.headers.get("content-security-policy");
const nonce=policy.match(/'nonce-([^']+)'/)[1];
const body=await a.text();
assert.ok(policy.includes("'strict-dynamic'") && !policy.includes("script-src 'unsafe-inline'"));
assert.ok(body.includes('nonce="'+nonce+'"'));
assert.ok(body.includes('<script src="https://example.org/injected.js">'));
assert.notEqual(policy,b.headers.get("content-security-policy"));
assert.equal(a.headers.get("content-length"),null);
let forwarded;
const original=globalThis.fetch;
try{
 globalThis.fetch=async(url,init)=>{forwarded={url:String(url),init};return new Response('{"ok":true}',{headers:{"content-type":"application/json","set-cookie":"tal_session=test; HttpOnly; Secure; SameSite=Strict; Path=/"}})};
 const req=new Request("https://talveguelmx.netlify.app/api/login",{method:"POST",headers:{origin:"https://talveguelmx.netlify.app","content-type":"application/json"},body:'{"email":"test"}'});
 const response=await proxy(req,{ip:"192.0.2.1"});
 assert.equal(response.status,200);assert.ok(response.headers.get("set-cookie").includes("HttpOnly"));
 assert.equal(forwarded.url,"https://talvegue-api.segundolmx.workers.dev/api/login");
 assert.equal((await proxy(new Request("https://talveguelmx.netlify.app/api/login",{method:"POST",headers:{origin:"https://evil.example"},body:"{}"}),{})).status,403);
}finally{globalThis.fetch=original}
console.log("Edge and proxy tests passed");
