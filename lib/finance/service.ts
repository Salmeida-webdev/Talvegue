import { env } from "cloudflare:workers";
import { ensureSeed, hash, profiles, demoPassword, type Item } from "./seed";
type User={id:string;name:string;email:string;role:string};
const all=["account","entry","ledger","statement","document","product","sale","customer","supplier","category","center","approval","suggestion","alert","closing","rule","company","user","match","stockmove","quote","transfer","warehouse","importHistory"];
const roleRead:Record<string,string[]>={
  [profiles[0].role]:all,[profiles[1].role]:all,[profiles[2].role]:all.filter(k=>!["user","company"].includes(k)),
  [profiles[3].role]:all.filter(k=>!["user","company"].includes(k)),[profiles[4].role]:all.filter(k=>!["user","company","rule"].includes(k)),
  [profiles[5].role]:all.filter(k=>!["user","company","rule"].includes(k)),[profiles[6].role]:["product","sale","customer","supplier","stockmove","warehouse","quote"]
};
const writable:Record<string,string[]>={
  [profiles[0].role]:all,[profiles[1].role]:all,[profiles[2].role]:["entry","approval","suggestion","alert","closing","rule","account","sale","product"],
  [profiles[3].role]:["entry","statement","document","suggestion","approval","ledger","account","rule","customer","supplier","category","center"],
  [profiles[6].role]:["product","sale","stockmove","warehouse"]
};
const fail=(message:string,status=400)=>new Response(JSON.stringify({error:message}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const json=(obj:unknown,headers:Record<string,string>={})=>new Response(JSON.stringify(obj),{headers:{"Content-Type":"application/json","Cache-Control":"no-store",...headers}});
const id=()=>crypto.randomUUID();
const today=()=>new Date().toISOString().slice(0,10);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
const unpack=(x:any):Item=>({...x,data:JSON.parse(x.data||"{}")});
const Q=(db:D1Database,sql:string,...args:any[])=>db.prepare(sql).bind(...args);
const audit=(db:D1Database,c:string,u:string,act:string,target:string,details:unknown)=>Q(db,"INSERT INTO audit VALUES(?,?,?,?,?,?,?)",id(),c,u,act,target,JSON.stringify(details),new Date().toISOString());
const insert=(db:D1Database,c:string,kind:string,title:string,amount:number,date:string,status:string,category:string,ref:string,data:unknown,key:string,itemId=id())=>
  Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)",itemId,c,kind,title,amount,date,status,category,ref,JSON.stringify(data),key);
const validDate=(v:any)=>typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const validMoney=(v:any)=>Number.isSafeInteger(v)&&v>0&&v<=100000000000;
const clean=(v:any,n=180)=>typeof v==="string"?v.trim().slice(0,n):"";
function storesOf(data:Record<string,any>):Record<string,number>{
  return {...(data.warehouses||{Principal:Number(data.stock||0)})};
}
function takeStock(stores:Record<string,number>,qty:number){
  const taken:Record<string,number>={};let left=qty;
  for(const k of Object.keys(stores)){const n=Math.min(left,Number(stores[k]||0));if(n>0){stores[k]-=n;taken[k]=n;left-=n}if(!left)break}
  return left===0?taken:null;
}
function monthOffset(date:string,i:number){
  const d=new Date(date+"T12:00:00Z"),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i);
  const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return d.toISOString().slice(0,10);
}
async function closed(db:D1Database,c:string,date:string){
  return !!await Q(db,"SELECT id FROM items WHERE company_id=? AND kind='closing' AND unique_key=? AND status='Fechado'",c,date.slice(0,7)).first();
}
async function getItem(db:D1Database,c:string,i:string,kind?:string){
  if(!i)return null;
  const x=await Q(db,"SELECT * FROM items WHERE company_id=? AND id=?"+(kind?" AND kind=?":""),c,i,...(kind?[kind]:[])).first();
  return x?unpack(x):null;
}
async function auth(req:Request,db:D1Database):Promise<User|null>{
  const t=req.headers.get("cookie")?.match(/(?:^|;\s*)tal_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!t)return null;
  return await Q(db,"SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?",await hash(t),Date.now()).first<User>();
}
function mayWrite(u:User,k:string){return (writable[u.role]??[]).includes(k)}
async function authorized(db:D1Database,u:User,c:string){return !!await Q(db,"SELECT 1 FROM memberships WHERE user_id=? AND company_id=?",u.id,c).first()}
async function matchRecords(db:D1Database,c:string,user:string,s:Item,l:Item,amount:number,automatic=false){
  const rid=id();
  const result=await db.batch([
    Q(db,`UPDATE items SET
      status=CASE WHEN COALESCE(json_extract(data,'$.matched'),0)+?=ABS(amount) THEN 'Conciliado' ELSE 'Parcialmente conciliado' END,
      data=json_set(data,'$.matched',COALESCE(json_extract(data,'$.matched'),0)+?,'$.lastMatch',?)
      WHERE company_id=? AND id=? AND kind='statement'
        AND ABS(amount)-COALESCE(json_extract(data,'$.matched'),0)>=?
        AND EXISTS(SELECT 1 FROM items l WHERE l.company_id=? AND l.id=? AND l.kind='ledger'
          AND ABS(l.amount)-COALESCE(json_extract(l.data,'$.matched'),0)>=?)`,
      amount,amount,rid,c,s.id,amount,c,l.id,amount),
    Q(db,"UPDATE items SET data=json_set(data,'$.matched',COALESCE(json_extract(data,'$.matched'),0)+?) WHERE company_id=? AND id=? AND EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.lastMatch')=?)",amount,c,l.id,c,s.id,rid),
    Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT ?,?,'match',?,?,?,'Conciliado','',?,?,? WHERE EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.lastMatch')=?)",
      rid,c,(automatic?"Conciliação automática · ":"Conciliação · ")+s.title,amount,today(),s.id,JSON.stringify({ledger:l.id}),rid,c,s.id,rid),
    Q(db,"INSERT INTO audit SELECT ?,?,?,?, ?,?,? WHERE EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.lastMatch')=?)",
      id(),c,user,automatic?"Conciliação automática":"Conciliação registrada",rid,JSON.stringify({statement:s.id,ledger:l.id,amount}),new Date().toISOString(),c,s.id,rid)
  ]);
  return !!result[0].meta.changes;
}
async function approvalPolicy(db:D1Database,c:string){
  const r=await Q(db,"SELECT value FROM settings WHERE key=?","approval_policy:"+c).first<any>();
  return r?JSON.parse(r.value):{dualFrom:50000,segregation:true};
}
export async function handle(req:Request, options:{appOrigin?:string;allowSeed?:boolean;clientIp?:string}={}):Promise<Response>{
  const db=env.DB;if(!db)return fail("Banco D1 indisponível.",503);
  const url=new URL(req.url),path=url.pathname.replace(/^\/api\/?/,"");
  if(req.method!=="GET" && req.method!=="POST")return fail("Método inválido.",405);
  if(req.method==="POST" && req.headers.get("origin")!==(options.appOrigin||url.origin))return fail("Origem da solicitação inválida.",403);
  try{
    if(path==="login" && req.method==="POST"){
      const body=await req.json() as any,email=clean(body.email).toLowerCase(),pw=clean(body.password);
      const ip=await hash((options.clientIp||req.headers.get("cf-connecting-ip")||"local")+"|"+email);
      const limit=await Q(db,"SELECT * FROM login_limits WHERE key=?",ip).first<any>();
      if(limit && limit.reset>Date.now() && limit.attempts>=25)return fail("Muitas tentativas. Aguarde cinco minutos.",429);
      if(!email||!pw){
        await Q(db,"INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset<? THEN 1 ELSE attempts+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END",ip,Date.now()+300000,Date.now(),Date.now()).run();
        return fail("Credenciais inválidas.",401);
      }
      if(options.allowSeed!==false && profiles.some(p=>p.email===email)&&pw===demoPassword)await ensureSeed(db);
      const user=await Q(db,"SELECT id,name,email,role,password_hash FROM users WHERE email=?",email).first<any>();
      if(!user || !await verifyPassword(pw,user.password_hash)){
        await Q(db,"INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset<? THEN 1 ELSE attempts+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END",ip,Date.now()+300000,Date.now(),Date.now()).run();
        return fail("Credenciais inválidas.",401);
      }
      const t=token();await Q(db,"INSERT INTO sessions VALUES(?,?,?)",await hash(t),user.id,Date.now()+8*3600000).run();
      await Q(db,"DELETE FROM login_limits WHERE key=?",ip).run();
      const {password_hash,...safe}=user;
      return json({user:safe},{"Set-Cookie":"tal_session="+t+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800"});
    }
    const user=await auth(req,db);if(!user)return fail("Sessão expirada. Entre novamente.",401);
    if(path==="logout"&&req.method==="POST"){
      const t=req.headers.get("cookie")?.match(/tal_session=([a-f0-9]{64})/)?.[1];
      if(t)await Q(db,"DELETE FROM sessions WHERE token_hash=?",await hash(t)).run();
      return json({ok:true},{"Set-Cookie":"tal_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"});
    }
    if(path==="me"){
      const companies=(await Q(db,"SELECT c.* FROM companies c JOIN memberships m ON c.id=m.company_id WHERE m.user_id=? ORDER BY c.id",user.id).all()).results;
      const perms=(await Q(db,"SELECT company_id,module,access FROM permissions WHERE user_id=?",user.id).all()).results as any[];
      const permissions:any={};for(const c of companies as any[]){const ov=perms.filter(p=>p.company_id===c.id);const r=new Set(roleRead[user.role]||[]),w=new Set(writable[user.role]||[]);for(const p of ov){if(p.access==="none"){r.delete(p.module);w.delete(p.module)}else{r.add(p.module);if(p.access==="write")w.add(p.module);else w.delete(p.module)}}permissions[c.id]={read:[...r],write:[...w]}}
      return json({user,companies,read:roleRead[user.role]??[],write:writable[user.role]??[],permissions});
    }
    if(path==="compare"&&req.method==="GET"){
      if(!(roleRead[user.role]||[]).includes("ledger"))return fail("Sem acesso.",403);
      const from=validDate(url.searchParams.get("from"))?url.searchParams.get("from")!:today().slice(0,7)+"-01",to=validDate(url.searchParams.get("to"))?url.searchParams.get("to")!:today();
      const rows=(await Q(db,"SELECT c.id,c.name,c.sector FROM companies c JOIN memberships m ON m.company_id=c.id WHERE m.user_id=?",user.id).all()).results as any[];
      const out=[];for(const org of rows){
        const ov=await Q(db,"SELECT access FROM permissions WHERE user_id=? AND company_id=? AND module='ledger'",user.id,org.id).first<any>();if(ov?.access==="none")continue;
        const r=await Q(db,"SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense FROM items WHERE company_id=? AND kind='ledger' AND category<>'Transferência interna' AND date BETWEEN ? AND ?",org.id,from,to).first<any>();
        out.push({...org,income:r.income,expense:r.expense,result:r.income-r.expense});
      }return json({companies:out});
    }
    const c=clean(url.searchParams.get("company")||(req.method==="POST" && !req.headers.get("content-type")?.includes("multipart")?(await req.clone().json() as any).company:""));
    if(!c||!await authorized(db,user,c))return fail("Empresa sem acesso.",403);
    const overrides=(await Q(db,"SELECT module,access FROM permissions WHERE user_id=? AND company_id=?",user.id,c).all()).results as any[];
    const access=(k:string)=>overrides.find(x=>x.module===k)?.access;
    const canRead=(k:string)=>access(k)?access(k)!=="none":(roleRead[user.role]??[]).includes(k);
    const canWrite=(k:string)=>access(k)?access(k)==="write":mayWrite(user,k);
    if(path==="policy"&&req.method==="GET"){
      if(!canRead("approval"))return fail("Sem permissão.",403);
      return json(await approvalPolicy(db,c));
    }
    if(path==="report"&&req.method==="GET"){
      if(!canRead("entry"))return fail("Sem acesso.",403);
      const from=validDate(url.searchParams.get("from"))?url.searchParams.get("from")!:today().slice(0,7)+"-01",to=validDate(url.searchParams.get("to"))?url.searchParams.get("to")!:today();
      const accrual=url.searchParams.get("basis")==="competence";
      const groups=accrual?
        (await Q(db,"SELECT category,json_extract(data,'$.direction') direction,SUM(amount) value FROM items WHERE company_id=? AND kind='entry' AND status NOT IN ('Cancelada','Rejeitada') AND COALESCE(json_extract(data,'$.competence'),date) BETWEEN ? AND ? GROUP BY category,direction",c,from,to).all()).results:
        (await Q(db,"SELECT category,CASE WHEN amount>=0 THEN 'in' ELSE 'out' END direction,SUM(ABS(amount)) value FROM items WHERE company_id=? AND kind='ledger' AND category<>'Transferência interna' AND date BETWEEN ? AND ? GROUP BY category,direction",c,from,to).all()).results;
      const cost=await Q(db,"SELECT COALESCE(SUM(json_extract(data,'$.cost')*json_extract(data,'$.qty')),0) n FROM items WHERE company_id=? AND kind='sale' AND status='Concluída' AND date BETWEEN ? AND ?",c,from,to).first<any>();
      return json({groups,cost:Number(cost?.n||0),basis:accrual?"competence":"cash"});
    }
    if(path==="state" && req.method==="GET" && ["user","company"].includes(url.searchParams.get("kind")||"")){
      const k=url.searchParams.get("kind")!;if(!canRead(k))return fail("Sem permissão.",403);
      const rows=k==="user"?(await Q(db,"SELECT u.id,u.name title,u.role status,u.email category FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.company_id=? ORDER BY u.name",c).all()).results:
        (await Q(db,"SELECT c.id,c.name title,c.sector category,c.group_name status FROM companies c JOIN memberships m ON m.company_id=c.id WHERE m.user_id=?",user.id).all()).results;
      return json({items:rows.map((r:any)=>({...r,kind:k,amount:0,date:today(),data:{}})),total:rows.length});
    }
    if(path==="state"&&req.method==="GET"){
      const kind=clean(url.searchParams.get("kind")||"ledger"),offset=Math.max(0,Math.min(100000,Number(url.searchParams.get("offset"))||0));
      if(!canRead(kind))return fail("Módulo sem permissão.",403);
      const q=clean(url.searchParams.get("q")),status=clean(url.searchParams.get("status")),direction=clean(url.searchParams.get("direction")),from=url.searchParams.get("from"),to=url.searchParams.get("to");
      const where="company_id=? AND kind=?"+(q?" AND (title LIKE ? OR category LIKE ?)":"")+(status?" AND status=?":"")+(direction?" AND json_extract(data,'$.direction')=?":"")+(validDate(from)?" AND date>=?":"")+(validDate(to)?" AND date<=?":"");
      const args=[c,kind,...(q?["%"+q+"%","%"+q+"%"]:[]),...(status?[status]:[]),...(direction?[direction]:[]),...(validDate(from)?[from]:[]),...(validDate(to)?[to]:[])];
      const [list,count]=await db.batch([Q(db,"SELECT * FROM items WHERE "+where+" ORDER BY date DESC, id DESC LIMIT 60 OFFSET ?",...args,offset),Q(db,"SELECT COUNT(*) n FROM items WHERE "+where,...args)]);
      let items=list.results.map(unpack);
      if(kind==="account")for(const a of items){const r=await Q(db,"SELECT COALESCE(SUM(amount),0) n FROM items WHERE company_id=? AND kind='ledger' AND json_extract(data,'$.account')=?",c,a.id).first<any>();a.data.balance=Number(a.data.opening||0)+Number(r?.n||0)}
      return json({items,total:(count.results[0] as any)?.n??0});
    }
    if(path==="summary"&&req.method==="GET"){
      if(!canRead("ledger"))return fail("Sem acesso ao financeiro.",403);
      const from=validDate(url.searchParams.get("from"))?url.searchParams.get("from")!:today().slice(0,7)+"-01";
      const to=validDate(url.searchParams.get("to"))?url.searchParams.get("to")!:today();
      const rows=await db.batch([
        Q(db,"SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense,COALESCE(SUM(amount),0) net FROM items WHERE company_id=? AND kind='ledger' AND date BETWEEN ? AND ? AND category<>'Transferência interna'",c,from,to),
        Q(db,"SELECT COALESCE(SUM(amount),0) net FROM items WHERE company_id=? AND kind='ledger'",c),
        Q(db,"SELECT COALESCE(SUM(json_extract(data,'$.opening')),0) opening FROM items WHERE company_id=? AND kind='account'",c),
        Q(db,"SELECT json_extract(data,'$.direction') direction, SUM(amount-COALESCE(json_extract(data,'$.settled'),0)) value,COUNT(*) n FROM items WHERE company_id=? AND kind='entry' AND status NOT IN ('Paga','Recebida','Cancelada','Rejeitada') GROUP BY direction",c),
        Q(db,"SELECT substr(date,1,7) month,SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) income,SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END) expense FROM items WHERE company_id=? AND kind='ledger' AND category<>'Transferência interna' AND date>=date(?,'start of month','-11 months') GROUP BY month ORDER BY month",c,to),
        Q(db,"SELECT kind,status,COUNT(*) n FROM items WHERE company_id=? AND kind IN ('approval','alert','suggestion','statement','product','sale','document','closing') GROUP BY kind,status",c),
        Q(db,"SELECT category,SUM(-amount) value FROM items WHERE company_id=? AND kind='ledger' AND amount<0 AND category<>'Transferência interna' AND date BETWEEN ? AND ? GROUP BY category ORDER BY value DESC LIMIT 6",c,from,to),
        Q(db,"SELECT * FROM items WHERE company_id=? AND kind='ledger' ORDER BY date DESC,id DESC LIMIT 5",c),
        Q(db,"SELECT CAST(julianday(date)-julianday(?) AS INTEGER) days,SUM(CASE WHEN json_extract(data,'$.direction')='in' THEN amount-COALESCE(json_extract(data,'$.settled'),0) ELSE 0 END) income,SUM(CASE WHEN json_extract(data,'$.direction')='out' THEN amount-COALESCE(json_extract(data,'$.settled'),0) ELSE 0 END) expense FROM items WHERE company_id=? AND kind='entry' AND status NOT IN ('Paga','Recebida','Cancelada','Rejeitada') AND date BETWEEN ? AND date(?,'+90 days') GROUP BY date ORDER BY date",today(),c,today(),today())
      ]);
      const operations:any={};
      if(canRead("entry")){
        const r=await Q(db,"SELECT SUM(CASE WHEN date<? THEN 1 ELSE 0 END) overdue,SUM(CASE WHEN date BETWEEN ? AND date(?,'+7 days') THEN 1 ELSE 0 END) upcoming,SUM(CASE WHEN json_extract(data,'$.direction')='in' THEN 1 ELSE 0 END) receivables FROM items WHERE company_id=? AND kind='entry' AND status NOT IN ('Paga','Recebida','Cancelada','Rejeitada')",today(),today(),today(),c).first<any>();operations.entries=r;
      }
      for(const k of ["approval","statement","document","alert","suggestion"])if(canRead(k)){
        operations[k]=rows[5].results.filter((r:any)=>r.kind===k);
      }
      if(canRead("product")){
        const p=await Q(db,"SELECT COUNT(*) products,COALESCE(SUM(json_extract(data,'$.stock')*json_extract(data,'$.cost')),0) value,SUM(CASE WHEN json_extract(data,'$.stock')<=json_extract(data,'$.min') THEN 1 ELSE 0 END) low FROM items WHERE company_id=? AND kind='product'",c).first<any>();operations.stock=p;
      }
      if(canRead("sale")){
        operations.sales=await Q(db,"SELECT COUNT(*) count,COALESCE(SUM(amount),0) revenue,COALESCE(SUM(json_extract(data,'$.cost')*json_extract(data,'$.qty')),0) cost FROM items WHERE company_id=? AND kind='sale' AND status='Concluída' AND date BETWEEN ? AND ?",c,from,to).first<any>();
      }
      return json({period:{from,to},periodTotals:rows[0].results[0],balance:Number((rows[1].results[0] as any).net)+Number((rows[2].results[0] as any).opening),open:canRead("entry")?rows[3].results:[],months:rows[4].results,counts:rows[5].results.filter((r:any)=>canRead(r.kind)),categories:rows[6].results,recent:rows[7].results.map(unpack),forecast:canRead("entry")?rows[8].results:[],operations});
    }
    if(path==="audit"&&req.method==="GET"){
      if(!canRead("entry")||![profiles[0].role,profiles[1].role,profiles[5].role].includes(user.role))return fail("Sem acesso.",403);
      const r=await Q(db,"SELECT a.*,u.name user_name FROM audit a LEFT JOIN users u ON u.id=a.user_id WHERE company_id=? ORDER BY created DESC LIMIT 200",c).all();
      return json({items:r.results});
    }
    if(path==="export"&&req.method==="GET"){
      const kind=clean(url.searchParams.get("kind")),from=url.searchParams.get("from"),to=url.searchParams.get("to"),q=clean(url.searchParams.get("q")),st=clean(url.searchParams.get("status"));
      if(!canRead(kind))return fail("Sem acesso ao relatório.",403);
      const args:any[]=[c,kind];let sql="SELECT * FROM items WHERE company_id=? AND kind=?";
      if(validDate(from)){sql+=" AND date>=?";args.push(from)}if(validDate(to)){sql+=" AND date<=?";args.push(to)}
      if(q){sql+=" AND (title LIKE ? OR category LIKE ?)";args.push("%"+q+"%","%"+q+"%")}if(url.searchParams.get("direction")){sql+=" AND json_extract(data,'$.direction')=?";args.push(url.searchParams.get("direction"))}if(st){sql+=" AND status=?";args.push(st)}
      const r=await Q(db,sql+" ORDER BY date DESC LIMIT 10000",...args).all();return json({items:r.results.map(unpack)});
    }
    if(path==="files"&&req.method==="POST"){
      if(!canWrite("document")||!env.BUCKET)return fail("Armazenamento indisponível ou sem permissão.",403);
      const form=await req.formData();let documentMetadata:any={};const meta=String(form.get("metadata")||"{}");if(meta.length>10000)return fail("Metadados excedem o limite.");try{documentMetadata=JSON.parse(meta)}catch{return fail("Metadados inválidos.")};const f=form.get("file");if(!(f instanceof File)||!f.size||f.size>5*1024*1024||! /\.(pdf|xml)$/i.test(f.name))return fail("Envie PDF ou XML de até 5 MB.");
      const mime=/\.pdf$/i.test(f.name)?"application/pdf":"application/xml";
      const bytes=await f.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
      const old=await Q(db,"SELECT id FROM files WHERE company_id=? AND digest=?",c,digest).first();if(old)return fail("Documento já importado.",409);
      const fid=id(),key=c+"/"+fid;await env.BUCKET.put(key,bytes);
      try{await db.batch([Q(db,"INSERT INTO files VALUES(?,?,?,?,?,?,?)",fid,c,clean(f.name),mime,f.size,key,digest),insert(db,c,"document",clean(f.name),0,today(),"Armazenado","Fiscal",fid,{file:fid,metadata:documentMetadata},digest),audit(db,c,user.id,"Documento importado",fid,{name:f.name})])}
      catch(e){await env.BUCKET.delete(key);throw e}
      return json({ok:true,id:fid});
    }
    if(path.startsWith("file/")&&req.method==="GET"){
      if(!canRead("document")||!env.BUCKET)return fail("Sem acesso.",403);
      const f=await Q(db,"SELECT * FROM files WHERE company_id=? AND id=?",c,path.slice(5)).first<any>();if(!f)return fail("Arquivo não encontrado.",404);
      const o=await env.BUCKET.get(f.object_key);if(!o)return fail("Arquivo indisponível.",404);
      return new Response(o.body,{headers:{"Content-Type":f.mime,"Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(f.name),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
    }
    if(path!=="action"||req.method!=="POST")return fail("Rota não encontrada.",404);
    const b=await req.json() as any,action=clean(b.action),kind=clean(b.kind);
    if(action==="policy"){
      if(![profiles[0].role,profiles[1].role].includes(user.role)||!canWrite("approval"))return fail("Sem permissão.",403);
      const dualFrom=Number(b.dualFrom);if(!validMoney(dualFrom))return fail("Informe um limite válido.");
      await db.batch([Q(db,"INSERT OR REPLACE INTO settings VALUES(?,?)","approval_policy:"+c,JSON.stringify({dualFrom,segregation:true})),audit(db,c,user.id,"Política de aprovação atualizada",c,{dualFrom})]);return json({ok:true});
    }
    if(action==="createCompany"){
      if(user.role!==profiles[0].role)return fail("Somente o proprietário pode criar empresas.",403);
      const name=clean(b.name),sector=clean(b.sector),group=clean(b.group);if(!name||!sector||!group)return fail("Preencha os dados da empresa.");
      const cid=id();await db.batch([Q(db,"INSERT INTO companies VALUES(?,?,?,?)",cid,name,sector,group),Q(db,"INSERT INTO memberships VALUES(?,?)",user.id,cid),audit(db,c,user.id,"Empresa criada",cid,{name})]);return json({ok:true});
    }
    if(action==="createUser"){
      if(!canWrite("user")||![profiles[0].role,profiles[1].role].includes(user.role))return fail("Sem permissão.",403);
      const name=clean(b.name),email=clean(b.email).toLowerCase(),pw=clean(b.password),role=clean(b.role);
      if(!name||!/^\S+@\S+\.\S+$/.test(email)||pw.length<10||!profiles.slice(1).some(p=>p.role===role))return fail("Dados inválidos. A senha precisa de dez caracteres.");
      const uid=id();await db.batch([Q(db,"INSERT INTO users VALUES(?,?,?,?,?)",uid,name,email,role,await passwordHash(pw)),Q(db,"INSERT INTO memberships VALUES(?,?)",uid,c),audit(db,c,user.id,"Usuário criado",uid,{role,email})]);return json({ok:true});
    }
    if(action==="membership"){
      if(user.role!==profiles[0].role)return fail("Sem permissão.",403);
      const email=clean(b.email).toLowerCase(),target=await Q(db,"SELECT id,role FROM users WHERE email=?",email).first<any>();
      if(!target||target.id===user.id||target.role===profiles[0].role)return fail("Usuário indisponível.");
      const remove=b.operation==="Remover";
      await db.batch([remove?Q(db,"DELETE FROM memberships WHERE user_id=? AND company_id=?",target.id,c):Q(db,"INSERT OR IGNORE INTO memberships VALUES(?,?)",target.id,c),audit(db,c,user.id,remove?"Vínculo removido":"Vínculo criado",target.id,{email})]);return json({ok:true});
    }
    if(action==="permission"){
      if(!canWrite("user")||![profiles[0].role,profiles[1].role].includes(user.role))return fail("Sem permissão.",403);
      const uid=clean(b.user),module=clean(b.module),a=clean(b.access);
      const target=await Q(db,"SELECT u.role FROM users u JOIN memberships m ON u.id=m.user_id WHERE u.id=? AND m.company_id=?",uid,c).first<any>();
      if(!target||uid===user.id||target.role===profiles[0].role||!all.includes(module)||!["none","read","write","default"].includes(a)||["user","company"].includes(module))return fail("Permissão inválida.");
      await db.batch([a==="default"?Q(db,"DELETE FROM permissions WHERE user_id=? AND company_id=? AND module=?",uid,c,module):Q(db,"INSERT OR REPLACE INTO permissions VALUES(?,?,?,?)",uid,c,module,a),audit(db,c,user.id,"Permissão atualizada",uid,{module,access:a})]);return json({ok:true});
    }
    if(action==="ask"){
      const question=clean(b.question,600),answer=await ask(db,c,user,question,canRead);
      await audit(db,c,user.id,"Consulta ao copiloto","",{question}).run();return json(answer);
    }
    if(action==="scanAlerts"){
      if(!canWrite("alert"))return fail("Sem permissão.",403);
      const checks=[
        {name:"Possível pagamento duplicado",severity:"Alta",reason:"Mesmo valor, descrição e data em mais de uma movimentação.",sql:"SELECT MIN(id) id,MAX(title) title,ABS(amount) amount FROM items WHERE company_id=? AND kind='ledger' AND amount<0 GROUP BY lower(title),amount,date HAVING COUNT(*)>1 LIMIT 30"},
        {name:"Conta vencida",severity:"Média",reason:"Lançamento ainda pendente após o vencimento.",sql:"SELECT id,title,amount FROM items WHERE company_id=? AND kind='entry' AND date<'"+today()+"' AND status IN ('Em aberto','Parcialmente paga','Aguardando aprovação') ORDER BY date LIMIT 30"},
        {name:"Pagamento sem documento",severity:"Média",reason:"Pagamento realizado sem documento fiscal vinculado.",sql:"SELECT l.id,l.title,ABS(l.amount) amount FROM items l WHERE l.company_id=? AND l.kind='ledger' AND l.amount<0 AND l.category<>'Transferência interna' AND NOT EXISTS(SELECT 1 FROM items d WHERE d.company_id=l.company_id AND d.kind='document' AND d.ref_id=l.ref_id) ORDER BY l.date DESC LIMIT 30"},
        {name:"Venda sem recebimento",severity:"Média",reason:"Venda concluída com conta a receber ainda pendente.",sql:"SELECT s.id,s.title,s.amount FROM items s JOIN items e ON e.id=s.ref_id AND e.company_id=s.company_id WHERE s.company_id=? AND s.kind='sale' AND s.status='Concluída' AND e.status IN ('Em aberto','Parcialmente paga') ORDER BY s.date DESC LIMIT 30"}
      ];
      let added=0;
      for(const check of checks){
        const rows=(await Q(db,check.sql,c).all()).results as any[];
        const statements=rows.map(r=>Q(db,"INSERT OR IGNORE INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) VALUES(?,?,'alert',?,?,?,'Pendente','Revisão',?,?,?)",id(),c,check.name+" · "+r.title,Number(r.amount||0),today(),r.id,JSON.stringify({severity:check.severity,reason:check.reason,recommendation:"Consultar o registro vinculado e revisar a movimentação.",responsible:user.id}),check.name+"|"+r.id));
        if(statements.length){const result=await db.batch(statements);added+=result.reduce((n,x)=>n+x.meta.changes,0)}
      }
      await audit(db,c,user.id,"Verificação de inconsistências","",{added}).run();return json({ok:true,added});
    }
    if(action==="classify"){
      if(!canWrite("suggestion"))return fail("Sem permissão.",403);
      const item=await getItem(db,c,clean(b.id));if(!item||!["ledger","entry"].includes(item.kind))return fail("Lançamento inválido.");
      let prediction=classify(item.title);
      const rules=(await Q(db,"SELECT data FROM items WHERE company_id=? AND kind='rule' AND status='Ativo'",c).all()).results as any[];
      for(const r of rules){const rule=JSON.parse(r.data);if(rule.pattern&&item.title.toLowerCase().includes(String(rule.pattern).toLowerCase())){prediction={...prediction,category:rule.category,confidence:99,reason:"Regra da empresa correspondente ao termo "+rule.pattern+".",method:"Regra da empresa"};break}}
      const sid=id();await db.batch([insert(db,c,"suggestion","Classificação · "+item.title,Math.abs(item.amount),today(),"Pendente",prediction.category,item.id,prediction,"suggestion-"+item.id,sid),audit(db,c,user.id,"Classificação sugerida",item.id,prediction)]);
      return json({ok:true,prediction});
    }
    if(action==="create"){
      if(!canWrite(kind)||!["entry","account","product","customer","supplier","category","center","rule"].includes(kind))return fail("Criação sem permissão.",403);
      const title=clean(b.title),date=clean(b.date)||today(),amount=Number(b.amount||0),category=clean(b.category);
      if(!title||!validDate(date)||(!["customer","supplier","category","center","rule","account","product"].includes(kind)&&!validMoney(amount)))return fail("Preencha os campos corretamente.");
      if(await closed(db,c,date))return fail("Período encerrado.",409);
      if(!Number.isSafeInteger(amount)||amount<0||amount>100000000000)return fail("Valor inválido.");
      const data:any={};
      if(kind==="entry"){
        data.direction=b.direction==="in"?"in":"out";data.settled=0;data.competence=validDate(b.competence)?b.competence:date;data.party=clean(b.party);data.center=clean(b.center);
        if(!await getItem(db,c,clean(b.account),"account"))return fail("Conta bancária inválida.");
        const mode=clean(b.schedule),n=mode==="Parcelada"||mode==="Recorrente"?Number(b.count):1;
        if(!Number.isSafeInteger(n)||n<1||n>24||(mode==="Parcelada"&&amount<n))return fail("Quantidade de parcelas inválida.");
        if(n>1){
          const key=clean(b.key)||id(),existing=await Q(db,"SELECT id FROM items WHERE company_id=? AND kind='entry' AND unique_key=?",c,key+"-0").first<any>();
          if(existing)return json({ok:true,id:existing.id});
          const shift=(v:string,i:number)=>{const d=new Date(v+"T12:00:00Z"),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return d.toISOString().slice(0,10)};
          const dates=Array.from({length:n},(_,i)=>shift(date,i));
          const closedMonths=(await Q(db,"SELECT unique_key FROM items WHERE company_id=? AND kind='closing' AND status='Fechado'",c).all()).results.map((r:any)=>r.unique_key);
          if(dates.some(d=>closedMonths.includes(d.slice(0,7))))return fail("Uma parcela cai em período encerrado.",409);
          const ids=dates.map(()=>id()),base=Math.floor(amount/n),rem=amount%n;
          await db.batch([...dates.map((d,i)=>insert(db,c,"entry",title+" · "+(i+1)+"/"+n,mode==="Recorrente"?amount:base+(i<rem?1:0),d,"Em aberto",category,clean(b.account),{...data,competence:shift(data.competence,i),schedule:mode,series:key,part:i+1,parts:n},key+"-"+i,ids[i])),audit(db,c,user.id,"Série criada",ids[0],{mode,count:n,amount})]);
          return json({ok:true,id:ids[0]});
        }
      }
      if(kind==="product"){data.sku=clean(b.sku)||"TV-"+id().slice(0,6);data.stock=Math.max(0,Math.floor(Number(b.stock)||0));data.min=Math.max(0,Math.floor(Number(b.min)||10));data.cost=Math.max(0,Math.round(Number(b.cost)||0));}
      if(kind==="account"){data.opening=Number.isSafeInteger(b.opening)?b.opening:0;data.type=clean(b.type)||"Corrente"}
      if(kind==="rule"){data.pattern=clean(b.pattern);data.category=category;if(!data.pattern||!category)return fail("Informe padrão e categoria.")}
      const newId=id();await db.batch([insert(db,c,kind,title,amount,date,kind==="entry"?"Em aberto":"Ativo",category,kind==="entry"?clean(b.account):"",data,clean(b.key)||newId,newId),audit(db,c,user.id,"Criado · "+kind,newId,{title,amount,data})]);
      return json({ok:true,id:newId});
    }
    if(action==="settle"){
      if(!canWrite("ledger"))return fail("Sem permissão para baixa.",403);
      const item=await getItem(db,c,clean(b.id),"entry"),amount=Number(b.amount);
      if(!item||!validMoney(amount)||["Cancelada","Rejeitada","Aguardando aprovação"].includes(item.status))return fail("Lançamento indisponível.");
      if(await closed(db,c,today())||await closed(db,c,item.date))return fail("Período encerrado.",409);
      const settled=Number(item.data.settled||0);if(amount>item.amount-settled)return fail("Valor supera o saldo pendente.");
      const ledgerId=id(),key=clean(b.key)||id(),sign=item.data.direction==="in"?1:-1;
      const res=await db.batch([
        Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT ?,company_id,'ledger',title,?,?, 'Realizado',category,id,?,? FROM items WHERE company_id=? AND id=? AND amount-COALESCE(json_extract(data,'$.settled'),0)>=? AND status NOT IN ('Cancelada','Rejeitada','Aguardando aprovação')",ledgerId,amount*sign,today(),JSON.stringify({account:item.ref_id,direction:item.data.direction}),key,c,item.id,amount),
        Q(db,"UPDATE items SET data=json_set(data,'$.settled',COALESCE(json_extract(data,'$.settled'),0)+?),status=CASE WHEN COALESCE(json_extract(data,'$.settled'),0)+?>=amount THEN ? ELSE 'Parcialmente paga' END WHERE company_id=? AND id=? AND EXISTS(SELECT 1 FROM items WHERE id=?)",amount,amount,sign===1?"Recebida":"Paga",c,item.id,ledgerId),
        audit(db,c,user.id,"Baixa registrada",item.id,{amount,ledgerId})
      ]);
      if(!res[0].meta.changes)return fail("Baixa não aplicada.",409);return json({ok:true});
    }
    if(action==="cancel"){
      const target=await getItem(db,c,clean(b.id)),reason=clean(b.reason,500);
      if(!target||!canWrite(target.kind)||!reason||await closed(db,c,target.date))return fail("Cancelamento indisponível.",403);
      if(target.kind==="entry"&&Number(target.data.settled||0)===0&&!["Cancelada","Rejeitada"].includes(target.status)){
        await db.batch([Q(db,"UPDATE items SET status='Cancelada' WHERE company_id=? AND id=?",c,target.id),audit(db,c,user.id,"Lançamento cancelado",target.id,{reason})]);return json({ok:true});
      }
      return fail("Este registro não pode ser cancelado diretamente.");
    }
    if(action==="quote"){
      if(!canWrite("sale"))return fail("Sem permissão.",403);
      const p=await getItem(db,c,clean(b.product),"product"),qty=Number(b.qty),date=clean(b.date)||today();
      if(!p||!Number.isSafeInteger(qty)||qty<1||qty>10000||!validDate(date)||!validMoney(p.amount*qty))return fail("Orçamento inválido.");
      const qid=id();await db.batch([insert(db,c,"quote","Orçamento · "+p.title,p.amount*qty,date,"Aberto","Receita de vendas","",{product:p.id,qty,customer:clean(b.customer)},qid,qid),audit(db,c,user.id,"Orçamento criado",qid,{qty})]);return json({ok:true});
    }
    if(action==="requestApproval"){
      if(!canWrite("approval"))return fail("Sem permissão.",403);
      const item=await getItem(db,c,clean(b.id),"entry");if(!item||item.status!=="Em aberto")return fail("Lançamento indisponível.");
      if(await closed(db,c,item.date))return fail("Período encerrado.",409);
      const aid=id();await db.batch([
        insert(db,c,"approval","Aprovação · "+item.title,item.amount,today(),"Pendente",item.category,item.id,{requester:user.id,level:1,decisions:[],expires:new Date(Date.now()+7*86400000).toISOString()},item.id,aid),
        Q(db,"UPDATE items SET status='Aguardando aprovação' WHERE company_id=? AND id=?",c,item.id),
        audit(db,c,user.id,"Solicitação de aprovação",item.id,{approval:aid})
      ]);return json({ok:true});
    }
    if(action==="decide"){
      if(!canWrite("approval"))return fail("Sem permissão para decidir.",403);
      const a=await getItem(db,c,clean(b.id),"approval"),decision=clean(b.decision),reason=clean(b.reason,500);
      if(!a||a.status!=="Pendente"||!["Aprovar","Rejeitar","Esclarecer"].includes(decision))return fail("Solicitação indisponível.",409);
      const policy=await approvalPolicy(db,c);
      if(policy.segregation&&a.data.requester===user.id)return fail("O solicitante não pode aprovar a própria operação.",403);
      if(a.data.expires && Date.parse(a.data.expires)<Date.now())return fail("Solicitação expirada.",409);
      if(![profiles[0].role,profiles[1].role,profiles[2].role].includes(user.role))return fail("Perfil sem alçada de aprovação.",403);
      const decisions=Array.isArray(a.data.decisions)?a.data.decisions:[];
      if(decisions.some((d:any)=>d.user===user.id))return fail("Responsável já decidiu.",409);
      if(decision!=="Aprovar"&&!reason)return fail("Informe a justificativa.");
      if(decisions.length===0 && user.role!==profiles[2].role && decision==="Aprovar")return fail("A primeira aprovação cabe ao gestor financeiro.",403);
      if(a.amount>policy.dualFrom && decisions.length===1 && ![profiles[0].role,profiles[1].role].includes(user.role) && decision==="Aprovar")return fail("A segunda aprovação cabe ao administrador.",403);
      const ds=[...decisions,{user:user.id,name:user.name,decision,reason,date:new Date().toISOString()}];
      const complete=decision==="Aprovar"&&ds.length>=(a.amount>policy.dualFrom?2:1);
      const status=decision==="Rejeitar"?"Rejeitada":decision==="Esclarecer"?"Em esclarecimento":complete?"Aprovada":"Pendente";
      const target=complete?await getItem(db,c,a.ref_id):null;
      const decisionId=id(),effects:D1PreparedStatement[]=[];
      if(target?.kind==="transfer"){
        for(const [suffix,amount,account,direction] of [
          ["out",-target.amount,target.data.from,"out"],["in",target.amount,target.data.to,"in"]
        ] as const){
          effects.push(Q(db,`INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key)
            SELECT ?,?,'ledger','Transferência interna',?,?,'Realizado','Transferência interna',?,?,?
            WHERE EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.decisionId')=?)`,
            id(),c,amount,today(),target.id,JSON.stringify({transfer:target.id,account,direction}),target.id+"-"+suffix,c,a.id,decisionId));
        }
      }
      const result=await db.batch([
        Q(db,"UPDATE items SET status=?,data=? WHERE company_id=? AND id=? AND status='Pendente' AND data=?",status,JSON.stringify({...a.data,decisions:ds,decisionId}),c,a.id,JSON.stringify(a.data)),
        ...(complete||decision==="Rejeitar"?[Q(db,"UPDATE items SET status=? WHERE company_id=? AND id=? AND EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.decisionId')=?)",complete?"Aprovada":"Rejeitada",c,a.ref_id,c,a.id,decisionId)]:[]),
        ...effects,
        Q(db,"INSERT INTO audit SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM items WHERE company_id=? AND id=? AND json_extract(data,'$.decisionId')=?)",
          id(),c,user.id,"Decisão de aprovação",a.id,JSON.stringify({decision,reason,status}),new Date().toISOString(),c,a.id,decisionId)
      ]);
      if(!result[0].meta.changes)return fail("Solicitação alterada. Atualize e tente novamente.",409);
      return json({ok:true,status});
    }
    if(action==="classDecision"){
      if(!canWrite("suggestion"))return fail("Sem permissão.",403);
      const a=await getItem(db,c,clean(b.id),"suggestion"),decision=clean(b.decision),category=clean(b.category);
      if(!a||a.status!=="Pendente"||!["Aceita","Corrigida","Rejeitada","Em revisão"].includes(decision))return fail("Sugestão indisponível.");
      if((decision==="Aceita"||decision==="Corrigida")&&!category)return fail("Informe a categoria.");
      const target=await getItem(db,c,a.ref_id);if(target&&await closed(db,c,target.date))return fail("Período encerrado.",409);
      await db.batch([
        Q(db,"UPDATE items SET status=?,category=? WHERE company_id=? AND id=? AND status='Pendente'",decision,category||a.category,c,a.id),
        ...(["Aceita","Corrigida"].includes(decision)&&target?[Q(db,"UPDATE items SET category=? WHERE company_id=? AND id=?",category,c,target.id)]:[]),
        audit(db,c,user.id,"Classificação · "+decision,a.id,{category})
      ]);return json({ok:true});
    }
    if(action==="import"){
      if(!canWrite("statement"))return fail("Sem permissão.",403);
      if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>300)return fail("Importe até 300 linhas por lote.");
      const account=await getItem(db,c,clean(b.account),"account");if(!account)return fail("Selecione uma conta.");
      const closedMonths=(await Q(db,"SELECT unique_key FROM items WHERE company_id=? AND kind='closing' AND status='Fechado'",c).all()).results.map((r:any)=>r.unique_key);
      const statements=[];
      for(const row of b.rows){
        const title=clean(row.title),date=clean(row.date),amount=Number(row.amount);
        if(!title||!validDate(date)||!validMoney(Math.abs(amount))||closedMonths.includes(date.slice(0,7)))return fail("Linha inválida ou período fechado.");
        const key=await hash([account.id,date,amount,title.toLowerCase()].join("|"));
        statements.push(Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) VALUES(?,?,'statement',?,?,?,'Sem correspondência','',?,?,?) ON CONFLICT(company_id,kind,unique_key) DO UPDATE SET status='Sem correspondência',data=excluded.data WHERE items.status='Importação estornada'",id(),c,title,amount,date,account.id,JSON.stringify({batch:clean(b.batch)||"Importação",line:Number(row.line)||0,source:clean(b.filename)}),key));
      }
      let count=0;for(let i=0;i<statements.length;i+=40){const r=await db.batch(statements.slice(i,i+40));count+=r.reduce((s,x)=>s+x.meta.changes,0)}
      const batch=clean(b.batch)||id(),filename=clean(b.filename)||"Extrato";
      await db.batch([
        Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) VALUES(?,?,'importHistory',?,0,?,'Importado','Extrato',?,?,?) ON CONFLICT(company_id,kind,unique_key) DO UPDATE SET data=json_set(data,'$.count',COALESCE(json_extract(data,'$.count'),0)+json_extract(excluded.data,'$.count'),'$.duplicates',COALESCE(json_extract(data,'$.duplicates'),0)+json_extract(excluded.data,'$.duplicates'))",id(),c,filename,today(),account.id,JSON.stringify({batch,count,duplicates:b.rows.length-count}),batch),
        audit(db,c,user.id,"Extrato importado",account.id,{count,duplicates:b.rows.length-count,filename,batch})
      ]);
      return json({ok:true,count,duplicates:b.rows.length-count});
    }
    if(action==="reverseImport"){
      if(!canWrite("statement"))return fail("Sem permissão.",403);
      const h=await getItem(db,c,clean(b.id),"importHistory"),reason=clean(b.reason);
      if(!h||h.status!=="Importado"||!reason)return fail("Informe a justificativa.");
      const rows=(await Q(db,"SELECT id,date,data,status FROM items WHERE company_id=? AND kind='statement' AND json_extract(data,'$.batch')=?",c,h.unique_key||h.data.batch).all()).results as any[];
      for(const r of rows)if(Number(JSON.parse(r.data).matched||0)>0||await closed(db,c,r.date))return fail("Há linhas conciliadas ou períodos encerrados.",409);
      await db.batch([
        Q(db,"UPDATE items SET status='Importação estornada' WHERE company_id=? AND kind='statement' AND json_extract(data,'$.batch')=?",c,h.data.batch),
        Q(db,"UPDATE items SET status='Estornado' WHERE company_id=? AND id=?",c,h.id),
        audit(db,c,user.id,"Importação estornada",h.id,{reason,count:rows.length})
      ]);return json({ok:true});
    }
    if(action==="autoMatch"){
      if(!canWrite("ledger"))return fail("Sem permissão.",403);
      const rows=(await Q(db,"SELECT * FROM items WHERE company_id=? AND kind='statement' AND status IN ('Sem correspondência','Correspondência sugerida','Parcialmente conciliado') ORDER BY date DESC LIMIT 20",c).all()).results.map(unpack);
      let matched=0,review=0;
      for(const s of rows){
        const remaining=Math.abs(s.amount)-Number(s.data.matched||0);if(remaining<=0||await closed(db,c,s.date))continue;
        const candidates=(await Q(db,"SELECT * FROM items WHERE company_id=? AND kind='ledger' AND json_extract(data,'$.account')=? AND amount=? AND ABS(julianday(date)-julianday(?))<=3 AND COALESCE(json_extract(data,'$.matched'),0)=0 LIMIT 3",c,s.ref_id,Math.sign(s.amount)*remaining,s.date).all()).results.map(unpack);
        if(candidates.length!==1||await closed(db,c,candidates[0].date)){review++;continue}
        const l=candidates[0];
        if(await matchRecords(db,c,user.id,s,l,remaining,true))matched++;else review++;
      }return json({ok:true,matched,review});
    }
    if(action==="reconcile"){
      if(!canWrite("ledger"))return fail("Sem permissão.",403);
      const s=await getItem(db,c,clean(b.id),"statement"),l=await getItem(db,c,clean(b.ledger),"ledger"),amount=Number(b.amount);
      if(!s||!l||!validMoney(amount)||s.ref_id!==l.data.account||Math.sign(s.amount)!==Math.sign(l.amount))return fail("Selecione registros compatíveis.");
      if(await closed(db,c,s.date)||await closed(db,c,l.date))return fail("Período encerrado.",409);
      const sr=Math.abs(s.amount)-Number(s.data.matched||0),lr=Math.abs(l.amount)-Number(l.data.matched||0);
      if(amount>sr||amount>lr)return fail("Valor superior ao saldo disponível.");
      if(!await matchRecords(db,c,user.id,s,l,amount))return fail("Saldo alterado. Atualize e tente novamente.",409);
      return json({ok:true});
    }
    if(action==="undoMatch"){
      if(!canWrite("ledger"))return fail("Sem permissão.",403);
      const m=await getItem(db,c,clean(b.id),"match");if(!m||m.status!=="Conciliado")return fail("Conciliação indisponível.");
      const s=await getItem(db,c,m.ref_id,"statement"),l=await getItem(db,c,m.data.ledger,"ledger");
      if(!s||!l||await closed(db,c,s.date)||await closed(db,c,l.date))return fail("Período encerrado ou registro ausente.");
      await db.batch([
        Q(db,"UPDATE items SET status='Estornado' WHERE id=? AND company_id=?",m.id,c),
        Q(db,"UPDATE items SET data=json_set(data,'$.matched',MAX(0,COALESCE(json_extract(data,'$.matched'),0)-?)),status=? WHERE id=? AND company_id=?",m.amount,Number(s.data.matched)-m.amount>0?"Parcialmente conciliado":"Sem correspondência",s.id,c),
        Q(db,"UPDATE items SET data=json_set(data,'$.matched',MAX(0,COALESCE(json_extract(data,'$.matched'),0)-?)) WHERE id=? AND company_id=?",m.amount,l.id,c),
        audit(db,c,user.id,"Conciliação estornada",m.id,{reason:clean(b.reason)})
      ]);return json({ok:true});
    }
    if(action==="sale"){
      if(!canWrite("sale"))return fail("Sem permissão.",403);
      const p=await getItem(db,c,clean(b.product),"product"),qty=Number(b.qty),date=clean(b.date)||today();
      if(!p||!Number.isSafeInteger(qty)||qty<1||qty>10000||!validDate(date)||await closed(db,c,date))return fail("Venda inválida.");
      const discount=Number(b.discount||0),parts=Number(b.parts||1),amount=p.amount*qty-discount;
      if(!Number.isSafeInteger(discount)||discount<0||!validMoney(amount)||!Number.isSafeInteger(parts)||parts<1||parts>24||amount<parts)return fail("Valor ou parcelamento inválido.");
      const due=Array.from({length:parts},(_,i)=>monthOffset(date,i));
      const closedMonths=(await Q(db,"SELECT unique_key FROM items WHERE company_id=? AND kind='closing' AND status='Fechado'",c).all()).results.map((r:any)=>r.unique_key);
      if(due.some(d=>closedMonths.includes(d.slice(0,7))))return fail("Uma parcela cai em período encerrado.",409);
      const quote=b.quote?await getItem(db,c,clean(b.quote),"quote"):null;
      if(b.quote&&(!quote||quote.status!=="Aberto"||quote.data.product!==p.id||Number(quote.data.qty)!==qty))return fail("Orçamento indisponível.");
      const stores=storesOf(p.data),allocation=takeStock(stores,qty);if(!allocation)return fail("Estoque insuficiente.",409);
      const sid=id(),eid=id(),key=quote?"quote-"+quote.id:clean(b.key)||id(),account=await Q(db,"SELECT id FROM items WHERE company_id=? AND kind='account' LIMIT 1",c).first<any>();
      if(!account)return fail("Cadastre uma conta bancária.");
      const result=await db.batch([
        Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT ?,company_id,'sale',?,?,?,'Concluída','Receita de vendas',?,?,? FROM items WHERE company_id=? AND id=? AND kind='product' AND data=? AND NOT EXISTS(SELECT 1 FROM items WHERE company_id=? AND kind='sale' AND unique_key=?)",sid,"Venda · "+p.title,amount,date,eid,JSON.stringify({product:p.id,qty,cost:p.data.cost,price:p.amount,discount,parts,customer:clean(b.customer),allocation}),key,c,p.id,JSON.stringify(p.data),c,key),
        Q(db,"UPDATE items SET data=? WHERE company_id=? AND id=? AND EXISTS(SELECT 1 FROM items WHERE id=?)",JSON.stringify({...p.data,stock:Number(p.data.stock)-qty,warehouses:stores}),c,p.id,sid),
        ...due.map((d,i)=>Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT ?,company_id,'entry',?,?,?,'Em aberto',category,?,?,? FROM items WHERE id=? AND company_id=?",i===0?eid:id(),"Venda · "+p.title+(parts>1?" · "+(i+1)+"/"+parts:""),Math.floor(amount/parts)+(i<amount%parts?1:0),d,account.id,JSON.stringify({direction:"in",settled:0,sale:sid,party:clean(b.customer),part:i+1,parts}),"sale-"+sid+"-"+i,sid,c)),
        ...(quote?[Q(db,"UPDATE items SET status='Convertido' WHERE id=? AND company_id=? AND EXISTS(SELECT 1 FROM items WHERE id=?)",quote.id,c,sid)]:[]),
        audit(db,c,user.id,"Venda registrada",sid,{product:p.id,qty,amount})
      ]);if(!result[0].meta.changes)return fail("Estoque insuficiente ou venda já registrada.",409);return json({ok:true,id:sid});
    }
    if(action==="returnSale"){
      if(!canWrite("sale"))return fail("Sem permissão.",403);
      const sale=await getItem(db,c,clean(b.id),"sale"),reason=clean(b.reason);
      if(!sale||sale.status!=="Concluída"||!reason||await closed(db,c,sale.date)||await closed(db,c,today()))return fail("Devolução indisponível.");
      const p=await getItem(db,c,sale.data.product,"product"),entry=await getItem(db,c,sale.ref_id,"entry");
      if(!p||!entry)return fail("Vínculos da venda indisponíveis.");
      const linked=(await Q(db,"SELECT id,date,data FROM items WHERE company_id=? AND kind='entry' AND (id=? OR json_extract(data,'$.sale')=?)",c,entry.id,sale.id).all()).results as any[];
      for(const e of linked)if(await closed(db,c,e.date))return fail("Uma parcela está em período encerrado.");
      const settled=linked.reduce((n,e)=>n+Number(JSON.parse(e.data).settled||0),0),marker=id();
      const stores=storesOf(p.data),allocation=sale.data.allocation||{Principal:Number(sale.data.qty)};
      for(const [k,n] of Object.entries(allocation))stores[k]=Number(stores[k]||0)+Number(n);
      const result=await db.batch([
        Q(db,"UPDATE items SET status='Devolvida',data=json_set(data,'$.returnId',?) WHERE id=? AND company_id=? AND status='Concluída' AND EXISTS(SELECT 1 FROM items WHERE id=? AND data=?)",marker,sale.id,c,p.id,JSON.stringify(p.data)),
        Q(db,"UPDATE items SET data=? WHERE id=? AND company_id=? AND EXISTS(SELECT 1 FROM items WHERE id=? AND json_extract(data,'$.returnId')=?)",JSON.stringify({...p.data,stock:Number(p.data.stock)+Number(sale.data.qty),warehouses:stores}),p.id,c,sale.id,marker),
        Q(db,"UPDATE items SET status='Cancelada' WHERE company_id=? AND kind='entry' AND (id=? OR json_extract(data,'$.sale')=?) AND EXISTS(SELECT 1 FROM items WHERE id=? AND json_extract(data,'$.returnId')=?)",c,entry.id,sale.id,sale.id,marker),
        ...(settled>0?[Q(db,"INSERT INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT ?,?,'entry',?,?,?,'Em aberto','Devolução de venda',?,?,? WHERE EXISTS(SELECT 1 FROM items WHERE id=? AND json_extract(data,'$.returnId')=?)",id(),c,"Reembolso · "+sale.title,settled,today(),entry.ref_id,JSON.stringify({direction:"out",settled:0}),marker,sale.id,marker)]:[]),
        audit(db,c,user.id,"Venda devolvida",sale.id,{reason,settled})
      ]);if(!result[0].meta.changes)return fail("Venda já devolvida.",409);return json({ok:true});
    }
    if(action==="convertQuote"){
      const q=await getItem(db,c,clean(b.id),"quote");if(!q||q.status!=="Aberto"||!canWrite("sale"))return fail("Orçamento indisponível.");
      // The sale form is prefilled in the interface for review and confirmation.
      return fail("Abra a confirmação de venda pelo orçamento.");
    }
    if(action==="warehouseMove"||action==="inventory"){
      if(!canWrite("product"))return fail("Sem permissão.",403);
      const p=await getItem(db,c,clean(b.id),"product"),reason=clean(b.reason);
      if(!p||!reason||await closed(db,c,today()))return fail("Movimentação indisponível.");
      const stores:Record<string,number>={...(p.data.warehouses||{Principal:Number(p.data.stock||0)})};
      let qty=Number(b.qty),from=clean(b.from)||"Principal",to=clean(b.to);
      if(!Number.isSafeInteger(qty)||qty<0||qty>1000000)return fail("Quantidade inválida.");
      if(action==="warehouseMove"){
        if(!qty||!to||from===to||Number(stores[from]||0)<qty)return fail("Saldo insuficiente ou depósito inválido.");
        stores[from]-=qty;stores[to]=(stores[to]||0)+qty;
      }else {from=clean(b.from)||"Principal";stores[from]=qty}
      const stock=Object.values(stores).reduce((a,n)=>a+n,0),marker=id();
      const result=await db.batch([
        Q(db,"UPDATE items SET data=? WHERE id=? AND company_id=? AND data=?",JSON.stringify({...p.data,stock,warehouses:stores}),p.id,c,JSON.stringify(p.data)),
        insert(db,c,"stockmove",reason,0,today(),"Registrado","",p.id,{qty,from,to,action},marker,marker),
        audit(db,c,user.id,"Estoque · "+action,p.id,{qty,from,to,reason})
      ]);if(!result[0].meta.changes)return fail("Estoque alterado. Atualize e tente novamente.",409);return json({ok:true});
    }
    if(action==="linkDocument"){
      if(!canWrite("document"))return fail("Sem permissão.",403);
      const doc=await getItem(db,c,clean(b.id),"document"),entry=await getItem(db,c,clean(b.entry),"entry");
      if(!doc||!entry||await closed(db,c,entry.date))return fail("Vínculo inválido.");
      await db.batch([Q(db,"UPDATE items SET ref_id=?,status='Vinculado' WHERE id=? AND company_id=?",entry.id,doc.id,c),audit(db,c,user.id,"Documento vinculado",doc.id,{entry:entry.id})]);return json({ok:true});
    }
    if(action==="stock"){
      if(!canWrite("product"))return fail("Sem permissão.",403);
      const p=await getItem(db,c,clean(b.id),"product"),qty=Number(b.qty),reason=clean(b.reason);
      if(!p||!Number.isSafeInteger(qty)||qty===0||Math.abs(qty)>100000||!reason||Number(p.data.stock)+qty<0||await closed(db,c,today()))return fail("Ajuste inválido.");
      const stores=storesOf(p.data);if(qty<0){if(!takeStock(stores,-qty))return fail("Estoque insuficiente.")}else stores.Principal=Number(stores.Principal||0)+qty;
      const result=await db.batch([Q(db,"UPDATE items SET data=? WHERE company_id=? AND id=? AND data=?",JSON.stringify({...p.data,stock:Number(p.data.stock)+qty,warehouses:stores}),c,p.id,JSON.stringify(p.data)),insert(db,c,"stockmove",reason,0,today(),"Registrado","",p.id,{qty},id()),audit(db,c,user.id,"Ajuste de estoque",p.id,{qty,reason})]);if(!result[0].meta.changes)return fail("Estoque alterado. Atualize e tente novamente.",409);return json({ok:true});
    }
    if(action==="transfer"){
      if(!canWrite("account"))return fail("Sem permissão.",403);
      const from=await getItem(db,c,clean(b.from),"account"),to=await getItem(db,c,clean(b.to),"account"),amount=Number(b.amount);
      if(!from||!to||from.id===to.id||!validMoney(amount)||await closed(db,c,today()))return fail("Transferência inválida.");
      const tid=id(),aid=id();
      await db.batch([
        insert(db,c,"transfer","Transferência · "+from.title+" para "+to.title,amount,today(),"Aguardando aprovação","Transferência interna","",{from:from.id,to:to.id},tid,tid),
        insert(db,c,"approval","Aprovação · transferência",amount,today(),"Pendente","Transferência interna",tid,{requester:user.id,level:1,decisions:[],expires:new Date(Date.now()+7*86400000).toISOString()},tid,aid),
        audit(db,c,user.id,"Transferência solicitada",tid,{from:from.id,to:to.id,amount,approval:aid})
      ]);return json({ok:true});
    }
    if(action==="close"||action==="reopen"){
      if(!canWrite("closing")||![profiles[0].role,profiles[1].role,profiles[2].role].includes(user.role))return fail("Sem permissão.",403);
      const period=clean(b.period,7);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return fail("Período inválido.");
      const old=await Q(db,"SELECT * FROM items WHERE company_id=? AND kind='closing' AND unique_key=?",c,period).first<any>();
      if(action==="reopen"){
        if(!old||old.status!=="Fechado"||!clean(b.reason))return fail("Informe a justificativa.");
        await db.batch([Q(db,"UPDATE items SET status='Reaberto' WHERE id=? AND company_id=?",old.id,c),audit(db,c,user.id,"Período reaberto",old.id,{period,reason:b.reason})]);
      }else{
        if(!Array.isArray(b.checks)||b.checks.length!==5||!b.checks.every(Boolean))return fail("Conclua os cinco itens do checklist.");
        if(old?.status==="Fechado")return fail("Período já fechado.",409);
        await db.batch([old?Q(db,"UPDATE items SET status='Fechado',data=? WHERE id=? AND company_id=?",JSON.stringify({checks:b.checks}),old.id,c):insert(db,c,"closing","Fechamento "+period,0,period+"-01","Fechado","","",{checks:b.checks},period),audit(db,c,user.id,"Fechamento mensal",period,{checks:b.checks})]);
      }return json({ok:true});
    }
    if(action==="resolveAlert"){
      if(!canWrite("alert"))return fail("Sem permissão.",403);
      const a=await getItem(db,c,clean(b.id),"alert");if(!a||!clean(b.reason))return fail("Informe a resolução.");
      await db.batch([Q(db,"UPDATE items SET status='Resolvido',data=json_set(data,'$.resolution',?) WHERE id=? AND company_id=?",clean(b.reason),a.id,c),audit(db,c,user.id,"Alerta resolvido",a.id,{reason:b.reason})]);return json({ok:true});
    }
    return fail("Ação desconhecida.");
  }catch(e:any){
    if(String(e?.message).includes("UNIQUE"))return fail("Registro já existente.",409);
    if(String(e?.message).includes("base demonstrativa"))return fail(e.message,503);
    console.error("Talvegue request failed",e?.message);return fail("Não foi possível concluir a operação.",500);
  }
}
// A compact local text classifier. Its training examples are fictional and auditable.
const training:Record<string,string[]>={
 "Despesas administrativas":["internet telefone escritório software assinatura aluguel administrativo","pagamento provedor internet licenças de software","material de escritório contabilidade"],
 "Despesas operacionais":["energia elétrica água manutenção operação combustível","pagamento de energia elétrica","serviços técnicos manutenção equipamentos"],
 "Despesas financeiras":["tarifa bancária juros cobrança bancária multa","taxas do banco tarifa de transferência","encargos financeiros"],
 "Receita de vendas":["recebimento cliente venda pedido mercadoria","receita de vendas pagamento cliente","venda de produtos"],
 "Aquisição de estoque":["compra de mercadorias fornecedor aquisição estoque","reposição de produtos compra fornecedor","entrada de insumos"],
 "Serviços prestados":["receita de serviços contrato prestação consultoria","recebimento agência projeto serviços","pagamento cliente manutenção serviços prestados"]
};
function classify(title:string){
  const words=(s:string):string[]=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/[a-z]{3,}/g)||[];
  const tokens=words(title),models=Object.entries(training).map(([category,examples])=>({category,words:words(examples.join(" "))}));
  const vocab=new Set(models.flatMap(m=>m.words));let scores=models.map(m=>({category:m.category,score:tokens.reduce((s,t)=>s+Math.log(((m.words.filter(w=>w===t).length)+1)/(m.words.length+vocab.size)),0),hits:tokens.filter(t=>m.words.includes(t)).length})).sort((a,b)=>b.score-a.score);
  let best=scores[0],second=scores[1],confidence=best.hits===0?38:Math.min(97,55+best.hits*9+Math.max(0,Math.round((best.score-second.score)*3)));
  return {category:best.category,confidence,reason:best.hits? "Termos da descrição correspondem aos exemplos de "+best.category.toLowerCase()+".":"Descrição sem correspondência suficiente. Revisão humana necessária.",method:"Classificador local",subCategory:best.category,center:best.category.includes("administrativas")?"Administrativo":"Operações"};
}
async function ask(db:D1Database,c:string,user:User,question:string,canRead:(k:string)=>boolean){
  if(!question)return {answer:"Escreva uma pergunta sobre os dados financeiros.",sources:[]};
  if(!canRead("entry")||!canRead("ledger"))return {answer:"Seu perfil não tem acesso aos dados financeiros do copiloto.",sources:[]};
  const q=question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
  if(/criar|gerar|preparar|sugerir|alterar|aprovar/.test(q))return {answer:"Posso preparar uma ação para sua confirmação. Escolha o módulo indicado e revise os dados antes de salvar.",action:/classific/.test(q)?"suggestion":/relat|previs|fluxo/.test(q)?"reports":"entry",sources:[]};
  const startMonth=new Date();startMonth.setUTCDate(1);const current=startMonth.toISOString().slice(0,10);
  const prev=new Date(startMonth);prev.setUTCMonth(prev.getUTCMonth()-1);const previous=prev.toISOString().slice(0,10);
  if(/qual empresa|melhor resultado|comparar empresas/.test(q)){
    const orgs=(await Q(db,"SELECT c.id,c.name FROM companies c JOIN memberships m ON m.company_id=c.id WHERE m.user_id=?",user.id).all()).results as any[];
    const results=[];for(const org of orgs){
      const p=await Q(db,"SELECT access FROM permissions WHERE user_id=? AND company_id=? AND module='ledger'",user.id,org.id).first<any>();
      if(p?.access==="none")continue;
      const r=await Q(db,"SELECT COALESCE(SUM(amount),0) n FROM items WHERE company_id=? AND kind='ledger' AND category<>'Transferência interna' AND date>=? AND date<=?",org.id,current,today()).first<any>();results.push({name:org.name,n:Number(r?.n||0)});
    }
    results.sort((a,b)=>b.n-a.n);return {answer:results.length?"Neste mês, "+results.map(r=>r.name+" · "+money(r.n)).join(" | ")+".":"Não há empresas autorizadas para comparação.",sources:[{kind:"compare",label:"Comparação entre empresas"}]};
  }
  if(/fornecedor|pagaram mais|receberam mais/.test(q)){
    const rows=(await Q(db,"SELECT json_extract(data,'$.party') party,SUM(amount) n FROM items WHERE company_id=? AND kind='entry' AND status IN ('Paga','Parcialmente paga') AND date>=? AND date<=? GROUP BY party ORDER BY n DESC LIMIT 5",c,current,today()).all()).results as any[];
    const names=[];for(const r of rows){const p=await getItem(db,c,String(r.party||""),"supplier");names.push((p?.title||r.party||"Fornecedor não identificado")+" · "+money(r.n))}
    return {answer:names.length?"Maiores pagamentos do mês por fornecedor: "+names.join(" | ")+".":"Não há pagamentos vinculados a fornecedores no mês.",sources:[{kind:"pay",label:"Contas a pagar"}]};
  }
  if(/aumentaram|comparar.*mes|mes anterior/.test(q)){
    const rows=(await Q(db,"SELECT category,SUM(CASE WHEN date>=? THEN -amount ELSE 0 END) current,SUM(CASE WHEN date<? THEN -amount ELSE 0 END) previous FROM items WHERE company_id=? AND kind='ledger' AND amount<0 AND category<>'Transferência interna' AND date>=? AND date<=? GROUP BY category",current,current,c,previous,today()).all()).results as any[];
    const increased=rows.filter(r=>r.current>r.previous).sort((a,b)=>(b.current-b.previous)-(a.current-a.previous)).slice(0,5);
    return {answer:increased.length?"As maiores altas em relação ao mês anterior foram "+increased.map(r=>r.category+" · +"+money(r.current-r.previous)).join(" | ")+".":"Não encontrei categorias com aumento no período.",sources:[{kind:"reports",label:"Demonstrativos"}]};
  }
  if(/saldo|caixa|disponivel/.test(q)){
    if(!canRead("account"))return {answer:"Seu perfil não tem acesso às contas bancárias.",sources:[]};
    const a=await Q(db,"SELECT COALESCE(SUM(json_extract(data,'$.opening')),0) n FROM items WHERE company_id=? AND kind='account'",c).first<any>();
    const l=await Q(db,"SELECT COALESCE(SUM(amount),0) n FROM items WHERE company_id=? AND kind='ledger'",c).first<any>();
    return {answer:"O saldo disponível da empresa é "+money(Number(a?.n||0)+Number(l?.n||0))+". O cálculo considera os saldos iniciais e todas as movimentações realizadas.",sources:[{kind:"account",label:"Contas bancárias"},{kind:"ledger",label:"Movimentações"}]};
  }
  if(/venc|pagar|receber|inadimpl/.test(q)){
    const end=new Date(Date.now()+7*86400000).toISOString().slice(0,10),dir=/receber|inadimpl/.test(q)?"in":"out";
    const rows=(await Q(db,"SELECT title,amount,date,data FROM items WHERE company_id=? AND kind='entry' AND status NOT IN ('Paga','Recebida','Cancelada','Rejeitada') AND json_extract(data,'$.direction')=? AND date<=? ORDER BY date LIMIT 5",c,dir,end).all()).results as any[];
    return {answer:rows.length?"Há lançamentos pendentes até "+end+". Os primeiros são "+rows.map(r=>r.title+" · "+money(r.amount)+" ("+r.date+")").join("; ")+".":"Não encontrei lançamentos nesse intervalo.",sources:[{kind:dir==="in"?"receive":"pay",label:dir==="in"?"Contas a receber":"Contas a pagar"}]};
  }
  if(/concili|diverg|duplic/.test(q)){
    if(!canRead("statement")||!canRead("alert"))return {answer:"Seu perfil não tem acesso às pendências de conciliação e alertas.",sources:[]};
    const n=await Q(db,"SELECT COUNT(*) n FROM items WHERE company_id=? AND kind='statement' AND status<>'Conciliado'",c).first<any>();
    const a=await Q(db,"SELECT COUNT(*) n FROM items WHERE company_id=? AND kind='alert' AND status='Pendente'",c).first<any>();
    return {answer:"Há "+n?.n+" linhas de extrato pendentes de conciliação e "+a?.n+" alertas aguardando revisão.",sources:[{kind:"statement",label:"Conciliação"},{kind:"alert",label:"Alertas"}]};
  }
  if(/receita|despesa|resultado|fornecedor|mes|trimestre|faturamento|margem/.test(q)){
    const start=new Date();start.setUTCDate(1);if(/trimestre/.test(q))start.setUTCMonth(start.getUTCMonth()-2);
    const from=start.toISOString().slice(0,10);
    const r=await Q(db,"SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense FROM items WHERE company_id=? AND kind='ledger' AND category<>'Transferência interna' AND date>=?",c,from).first<any>();
    return {answer:"Desde "+from+", as entradas realizadas somam "+money(r.income)+" e as saídas "+money(r.expense)+". O resultado de caixa é "+money(r.income-r.expense)+". Para detalhes por fornecedor, consulte o relatório de movimentações.",sources:[{kind:"ledger",label:"Movimentações realizadas"}]};
  }
  return {answer:"Posso consultar saldo, vencimentos, entradas, saídas, resultado de caixa e pendências de conciliação. Reformule a pergunta com um desses temas.",sources:[]};
}
async function passwordHash(pw:string){
 const salt=token();const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:new TextEncoder().encode(salt),iterations:100000},key,256);
 return "pbkdf2:"+salt+":"+Array.from(new Uint8Array(bits),v=>v.toString(16).padStart(2,"0")).join("");
}
async function verifyPassword(pw:string,stored:string){
 if(!stored.startsWith("pbkdf2:"))return await hash(pw)===stored;
 const [,salt,expected]=stored.split(":");const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:new TextEncoder().encode(salt),iterations:100000},key,256);
 return Array.from(new Uint8Array(bits),v=>v.toString(16).padStart(2,"0")).join("")===expected;
}
