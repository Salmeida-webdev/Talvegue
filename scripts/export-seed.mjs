// Generate parameterized D1 statements offline. No network or production credentials required.
import {build} from "esbuild";
import {mkdir,writeFile,readdir} from "node:fs/promises";
const bundle=await build({stdin:{contents:'export {ensureSeed} from "./lib/finance/seed.ts"',resolveDir:process.cwd(),loader:"ts"},bundle:true,format:"esm",platform:"node",write:false});
const {ensureSeed}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const statements=[];let lock;
class Statement {
 constructor(sql,args=[]){this.sql=sql;this.args=args}
 bind(...args){return new Statement(this.sql,args)}
 async first(){return this.sql.includes("seed_lock")&&lock?{value:lock}:null}
 async run(){
   if(this.sql.startsWith("INSERT OR IGNORE INTO settings"))lock=this.args[0];
   else if(!this.sql.includes("seed_lock"))statements.push({sql:this.sql,params:this.args.map(String)});
 }
}
const db={prepare:sql=>new Statement(sql),batch:async ss=>{for(const s of ss)statements.push({sql:s.sql,params:s.args.map(String)})}};
await ensureSeed(db);
const dir=process.argv[2]||".seed-export";
await mkdir(dir,{recursive:true});
if((await readdir(dir)).length)throw new Error("Use um diretório vazio para exportar.");
// Keep requests comfortably below the D1 statement and HTTP payload limits.
let batches=[],batch=[],size=0;
for(const s of statements){
 const n=Buffer.byteLength(JSON.stringify(s));
 if(batch.length && (size+n>90000 || batch.length>=30)){batches.push(batch);batch=[];size=0}
 batch.push(s);size+=n;
}
if(batch.length)batches.push(batch);
for(let i=0;i<batches.length;i++)await writeFile(dir+"/"+String(i).padStart(3,"0")+".json",JSON.stringify(batches[i]));
console.log(JSON.stringify({statements:statements.length,batches:batches.length}));
