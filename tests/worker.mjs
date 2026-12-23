import {Miniflare} from "miniflare";
import {readFile} from "node:fs/promises";
import {build} from "esbuild";
const bundle=await build({stdin:{contents:'import {handle} from "./lib/finance/service"; export default {fetch:handle}',resolveDir:process.cwd(),loader:"ts"},bundle:true,format:"esm",platform:"neutral",external:["cloudflare:workers"],write:false});
const mf=new Miniflare({
 modules:true,script:bundle.outputFiles[0].text,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
 d1Databases:{DB:"talvegue-test"},r2Buckets:["BUCKET"]
});
try {
 const db=await mf.getD1Database("DB");
 const sql=await readFile("drizzle/0000_talvegue.sql","utf8");
 for(const stmt of sql.split("--> statement-breakpoint"))if(stmt.trim())await db.exec(stmt.trim());
 const original=globalThis.fetch;
 globalThis.fetch=(input,init)=>typeof input==="string"&&input.startsWith("http://talvegue.test/")?mf.dispatchFetch(input,init):original(input,init);
 process.env.TEST_URL="http://talvegue.test";
 await import("./smoke.mjs");
} finally {await mf.dispose()}
