"use client";
import {useState} from "react";
import {UploadCloud,FileText,CheckCircle2} from "lucide-react";
import {api,money,isoToday} from "../../lib/finance/ui";
type Row={title:string;date:string;amount:number;line:number};
const parseDate=(v:any)=>{
 if(v instanceof Date)return v.toISOString().slice(0,10);
 const s=String(v??"").trim();if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);
 const m=s.match(/^(\d\d)[/.-](\d\d)[/.-](\d{4})/);if(m)return m[3]+"-"+m[2]+"-"+m[1];return "";
};
const cents=(v:any)=>{if(typeof v==="number")return Math.round(v*100);let s=String(v??"").replace(/R\$|\s/g,"");if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");return Math.round(Number(s)*100)};
export function Importer({company,accounts,documentMode,onDone}:{company:string;accounts:any[];documentMode:boolean;onDone:()=>void}){
 const [account,setAccount]=useState(accounts[0]?.id||""),[rows,setRows]=useState<Row[]>([]),[raw,setRaw]=useState<any[][]>([]),[map,setMap]=useState([0,1,2]),[files,setFiles]=useState<File[]>([]),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[name,setName]=useState("");
 async function read(fs:FileList|null){
  if(!fs?.length)return;setErr("");setRows([]);setRaw([]);const list=Array.from(fs);setFiles(list);setName(list.map(f=>f.name).join(", "));
  if(documentMode)return;
  try{
   const result:Row[]=[];let matrix:any[][]=[];
   for(const f of list){
    if(f.size>5*1024*1024)throw new Error("Cada arquivo deve ter até 5 MB.");
    if(/\.ofx$/i.test(f.name)){
      const txt=await f.text();const blocks=txt.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi)||[];
      blocks.forEach((b,i)=>{const tag=(t:string)=>b.match(new RegExp("<"+t+">([^<\\r\\n]+)","i"))?.[1]?.trim()||"";const d=tag("DTPOSTED");result.push({title:tag("MEMO")||tag("NAME")||"Movimentação",date:d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6,8),amount:cents(tag("TRNAMT")),line:i+1})});
    }else if(/\.pdf$/i.test(f.name)){
      const pdf=await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdf.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs",import.meta.url).toString();
      const doc=await pdf.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;
      for(let i=1;i<=doc.numPages;i++){
       const content=await (await doc.getPage(i)).getTextContent();const lines=(content.items as any[]).map(x=>x.str).filter(Boolean).join(" ");
       for(const match of lines.matchAll(/(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?[\d.]+,\d{2})(?=\s|$)/g))result.push({date:parseDate(match[1]),title:match[2],amount:cents(match[3]),line:result.length+1});
      }
    }else{
      const XLSX=await import("xlsx");const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true});const m=XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true});matrix.push(...m);
    }
   }
   if(matrix.length){setRaw(matrix);const h=matrix[0].map(x=>String(x).toLowerCase());const cols=[h.findIndex(x=>/descr|hist|nome|memo/.test(x)),h.findIndex(x=>/data|date/.test(x)),h.findIndex(x=>/valor|amount/.test(x))];const a=cols.map((x,i)=>x<0?i:x);setMap(a);setRows(matrix.slice(1).map((r,i)=>({title:String(r[a[0]]||""),date:parseDate(r[a[1]]),amount:cents(r[a[2]]),line:i+2})))}
   else setRows(result);
   if(!matrix.length&&!result.length)setErr("Não foi possível extrair linhas. Use PDF com texto selecionável no formato data, descrição e valor.");
  }catch(e:any){setErr(e.message||"Falha ao ler arquivo.")}
 }
 function remap(a:number[]){setMap(a);setRows(raw.slice(1).map((r,i)=>({title:String(r[a[0]]||""),date:parseDate(r[a[1]]),amount:cents(r[a[2]]),line:i+2})))}
 async function submit(){
  setBusy(true);setErr("");
  try{
   if(documentMode){
    for(const f of files){
      let metadata:any={};
      if(/\.xml$/i.test(f.name)){const doc=new DOMParser().parseFromString(await f.text(),"application/xml");const t=(tag:string)=>doc.getElementsByTagName(tag)[0]?.textContent||"";metadata={issuer:t("xNome"),recipient:doc.getElementsByTagName("dest")[0]?.getElementsByTagName("xNome")[0]?.textContent||"",total:t("vNF"),date:t("dhEmi").slice(0,10)||t("dEmi"),tax:t("vTotTrib"),products:Array.from(doc.getElementsByTagName("det")).map(n=>n.getElementsByTagName("xProd")[0]?.textContent)}}
      else if(/\.pdf$/i.test(f.name)){const pdf=await import("pdfjs-dist/legacy/build/pdf.mjs");pdf.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs",import.meta.url).toString();const d=await pdf.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise;metadata={text:((await (await d.getPage(1)).getTextContent()).items as any[]).map(x=>x.str).join(" ").slice(0,4000)}}
      const fd=new FormData();fd.append("file",f);fd.append("metadata",JSON.stringify(metadata));
      const res=await fetch("/api/files?company="+encodeURIComponent(company),{method:"POST",body:fd});const j=await res.json() as any;if(!res.ok)throw new Error(j.error);
    }
   }else{
    const good=rows.filter(r=>r.title&&r.date&&Number.isSafeInteger(r.amount)&&r.amount!==0);
    if(!good.length)throw new Error("Nenhuma linha válida.");
    const batch=crypto.randomUUID();for(let i=0;i<good.length;i+=300)await api("action",{company,action:"import",account,filename:name,batch,rows:good.slice(i,i+300)});
   }onDone();
  }catch(e:any){setErr(e.message||"Falha na importação.")}finally{setBusy(false)}
 }
 return <div className="importer">
  {!documentMode&&<label>Conta bancária<select value={account} onChange={e=>setAccount(e.target.value)}>{accounts.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>}
  <label className="upload-zone"><UploadCloud size={30}/><b>Selecionar arquivos</b><small>{documentMode?"XML ou PDF":"OFX, CSV, Excel ou PDF com texto"} · até 5 MB por arquivo</small><input type="file" multiple accept={documentMode?".xml,.pdf":".ofx,.csv,.xlsx,.xls,.pdf"} onChange={e=>read(e.target.files)}/></label>
  {name&&<p className="file-name"><FileText size={16}/> {name}</p>}
  {raw.length>0&&<div className="form-grid">{["Descrição","Data","Valor"].map((v,i)=><label key={v}>Coluna de {v.toLowerCase()}<select value={map[i]} onChange={e=>{const a=[...map];a[i]=+e.target.value;remap(a)}}>{raw[0].map((h,j)=><option key={j} value={j}>{String(h)}</option>)}</select></label>)}</div>}
  {rows.length>0&&<div className="preview-list"><b>Prévia · {rows.length} linhas</b>{rows.slice(0,8).map((r,i)=><div key={i}><span>{r.title||"Sem descrição"}<small>{r.date||"Data inválida"}</small></span><strong>{money(r.amount)}</strong></div>)}</div>}
  {err&&<p className="error">{err}</p>}
  <button className="primary full" disabled={busy||!files.length||(!documentMode&&!rows.length)} onClick={submit}><CheckCircle2 size={17}/> {busy?"Importando…":"Confirmar importação"}</button>
 </div>
}
