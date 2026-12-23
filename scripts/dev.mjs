import {createServer} from "vite";
import react from "@vitejs/plugin-react";
import {build} from "esbuild";
import {Miniflare} from "miniflare";
import {readFile} from "node:fs/promises";
const bundle=await build({stdin:{contents:'import {handle} from "./lib/finance/service"; export default {fetch:handle}',resolveDir:process.cwd(),loader:"ts"},bundle:true,format:"esm",platform:"neutral",external:["cloudflare:workers"],write:false});
const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:{DB:"talvegue-local"},r2Buckets:["BUCKET"],d1Persist:".local-state/d1",r2Persist:".local-state/r2"});
const db=await mf.getD1Database("DB");
if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").first()){
  const sql=await readFile("drizzle/0000_talvegue.sql","utf8");
  for(const stmt of sql.split("--> statement-breakpoint"))if(stmt.trim())await db.exec(stmt.trim());
}
const localApi={name:"talvegue-local-api",configureServer(server){
 server.middlewares.use(async(req,res,next)=>{
  if(!req.url?.startsWith("/api/"))return next();
  try {
   let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>6*1024*1024){res.writeHead(413);res.end();return}chunks.push(chunk)}
   const url="http://"+req.headers.host+req.url;
   const response=await mf.dispatchFetch(url,{method:req.method,headers:req.headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   res.statusCode=response.status;for(const [key,value] of response.headers)if(key!=="set-cookie")res.setHeader(key,value);
   const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader("set-cookie",cookies);
   res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end("Falha na API local.")}
 });
}};
const server=await createServer({configFile:false,plugins:[react(),localApi],server:{host:"127.0.0.1",port:5173}});
await server.listen();server.printUrls();
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,async()=>{await server.close();await mf.dispose();process.exit(0)});
