"use client";
import {useEffect,useState} from "react";
import {X,Search,CheckCircle2} from "lucide-react";
import {api,money,fmtDate,isoToday} from "../../lib/finance/ui";
export function Dialog({title,subtitle,onClose,children}:{title:string;subtitle?:string;onClose:()=>void;children:React.ReactNode}){
 useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose()};window.addEventListener("keydown",f);return()=>window.removeEventListener("keydown",f)},[onClose]);
 return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal" role="dialog" aria-modal="true" aria-label={title}>
  <button className="close-btn" onClick={onClose} aria-label="Fechar"><X size={20}/></button><span className="eyebrow">TALVEGUE</span><h2>{title}</h2>{subtitle&&<p className="muted">{subtitle}</p>}{children}
 </section></div>
}
function Lookup({company,kind,value,onChange,optional=false}:{company:string;kind:string;value:string;onChange:(v:string)=>void;optional?:boolean}){
 const [q,setQ]=useState(""),[items,setItems]=useState<any[]>([]),[chosen,setChosen]=useState("");
 useEffect(()=>{let active=true;const t=setTimeout(()=>api("state?"+new URLSearchParams({company,kind,q})).then(d=>{if(active)setItems(d.items)}).catch(()=>{}),200);return()=>{active=false;clearTimeout(t)}},[company,kind,q]);
 return <div className="lookup"><div className="input-icon"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Pesquisar registro"/></div>
  <select required={!optional} value={value} onChange={e=>{onChange(e.target.value);setChosen(items.find(x=>x.id===e.target.value)?.title||"")}}>
   <option value="">{chosen||"Selecione um registro"}</option>{value&&!items.some(x=>x.id===value)&&<option value={value}>Registro selecionado</option>}
   {items.map(x=><option key={x.id} value={x.id}>{x.title}{x.amount?" · "+money(Math.abs(x.amount)):""}</option>)}
  </select></div>
}
type Field={key:string;label:string;type?:string;options?:string[];kind?:string;optional?:boolean};
const f=(key:string,label:string,type="text",extra:Partial<Field>={}):Field=>({key,label,type,...extra});
const lookup=(key:string,label:string,kind:string)=>f(key,label,"lookup",{kind});
const date=f("date","Data","date"),amount=f("amount","Valor (R$)","money"),title=f("title","Descrição"),category=f("category","Categoria");
export function ActionDialog({spec,company,onClose,onDone}:{spec:any;company:string;onClose:()=>void;onDone:(message?:string)=>void}){
 const [values,setValues]=useState<Record<string,any>>({...spec.defaults,date:spec.defaults?.date||isoToday(),competence:spec.defaults?.competence||isoToday(),period:isoToday().slice(0,7)}),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[checks,setChecks]=useState<boolean[]>(Array(5).fill(false));
 const action=spec.action,kind=spec.kind;
 let fields:Field[]=[];
 if(action==="create"){
  fields=[title];
  if(kind==="entry"){
   fields.push(amount,f("date","Vencimento","date"),f("competence","Competência","date"),category,lookup("account","Conta bancária","account"),f("party",spec.direction==="in"?"Cliente":"Fornecedor","lookup",{kind:spec.direction==="in"?"customer":"supplier",optional:true}),f("center","Centro de custo","lookup",{kind:"center",optional:true}),f("schedule","Periodicidade","select",{options:["Única","Parcelada","Recorrente"]}));
   if(["Parcelada","Recorrente"].includes(values.schedule))fields.push(f("count","Número de meses ou parcelas","number"));
  }
  if(kind==="account")fields.push(f("type","Tipo","select",{options:["Corrente","Investimento","Carteira","Caixa"]}),f("opening","Saldo inicial (R$)","money",{optional:true}));
  if(kind==="product")fields.push(f("sku","SKU"),f("price","Preço de venda (R$)","money"),f("cost","Custo unitário (R$)","money"),f("stock","Estoque inicial","number"),f("min","Estoque mínimo","number"));
  if(kind==="rule")fields.push(f("pattern","Termo da descrição"),category);
 }
 if(action==="settle")fields=[amount];
 if(action==="requestApproval")fields=[];
 if(action==="decide")fields=[f("decision","Decisão","select",{options:["Aprovar","Rejeitar","Esclarecer"]}),f("reason","Justificativa","textarea",{optional:true})];
 if(action==="classDecision")fields=[f("decision","Decisão","select",{options:["Aceita","Corrigida","Rejeitada","Em revisão"]}),category];
 if(action==="classify")fields=[];
 if(action==="reconcile")fields=[lookup("ledger","Movimentação correspondente","ledger"),amount];
 if(action==="stock")fields=[f("qty","Ajuste de quantidade (+/−)","number"),f("reason","Motivo","textarea")];
 if(action==="sale"||action==="quote")fields=[lookup("product","Produto","product"),f("qty","Quantidade","number"),f("customer","Cliente","lookup",{kind:"customer",optional:true}),date];
 if(action==="sale")fields.push(f("discount","Desconto total (R$)","money",{optional:true}),f("parts","Parcelas mensais","number",{optional:true}));
 if(action==="warehouseMove")fields=[f("from","Depósito de origem"),f("to","Depósito de destino"),f("qty","Quantidade","number"),f("reason","Motivo","textarea")];
 if(action==="inventory")fields=[f("from","Depósito"),f("qty","Quantidade contada","number"),f("reason","Motivo","textarea")];
 if(action==="linkDocument")fields=[lookup("entry","Lançamento vinculado","entry")];
 if(action==="policy")fields=[f("dualFrom","Limite para dupla aprovação (R$)","money")];
 if(action==="reverseImport")fields=[f("reason","Justificativa","textarea")];
 if(action==="undoMatch")fields=[f("reason","Justificativa","textarea")];
 if(action==="transfer")fields=[lookup("from","Conta de origem","account"),lookup("to","Conta de destino","account"),amount];
 if(action==="close"||action==="reopen")fields=[f("period","Período","month"),...(action==="reopen"?[f("reason","Justificativa","textarea")]:[])];
 if(action==="resolveAlert"||action==="cancel"||action==="returnSale")fields=[f("reason","Justificativa","textarea")];
 if(action==="createUser")fields=[f("name","Nome"),f("email","E-mail","email"),f("password","Senha","password"),f("role","Perfil","select",{options:spec.roles||[]})];
 if(action==="createCompany")fields=[f("name","Nome da empresa"),f("sector","Segmento"),f("group","Grupo empresarial")];
 if(action==="membership")fields=[f("email","E-mail do usuário existente","email"),f("operation","Vínculo","select",{options:["Adicionar","Remover"]})];
 if(action==="permission")fields=[lookup("user","Usuário","user"),f("module","Módulo","select",{options:["account","entry","ledger","statement","document","product","sale","approval","suggestion","alert","closing"]}),f("access","Acesso","select",{options:["none","read","write","default"]})];
 const labels=["Saldos conferidos","Importações validadas","Conciliações revisadas","Classificações revisadas","Documentos conferidos"];
 const set=(k:string,v:any)=>setValues(o=>({...o,[k]:v}));
 const parseMoney=(v:any)=>{let s=String(v??"0").replace(/R\$|\s/g,"");if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");return Math.round(Number(s)*100)};
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setErr("");
  try{
   const body:any={...values,company,action,kind,id:spec.item?.id,key:spec.key||crypto.randomUUID(),checks,...(spec.item?.kind==="quote"?{quote:spec.item.id}:{})};
   fields.forEach(x=>{if(x.type==="select"&&body[x.key]===undefined)body[x.key]=x.options?.[0];if(x.type==="money")body[x.key]=parseMoney(values[x.key]);if(x.type==="number")body[x.key]=Number(values[x.key])});
   if(kind==="entry")body.direction=spec.direction||"out";
   if(kind==="product")body.amount=body.price;
   if(action==="settle"&&!body.amount)throw new Error("Informe o valor.");
   await api("action",body);onDone("Operação registrada.");
  }catch(e:any){setErr(e.message)}finally{setBusy(false)}
 }
 return <Dialog title={spec.title} subtitle={spec.item?.title||spec.subtitle} onClose={onClose}><form onSubmit={submit}>
  {action==="scanAlerts"&&<p className="muted">Verifica pagamentos duplicados, contas vencidas, documentos ausentes e vendas pendentes. Alertas existentes são preservados.</p>}
  {action==="autoMatch"&&<p className="muted">Serão conciliadas até 20 linhas com valor e conta iguais, data próxima e uma única correspondência. Os demais registros ficam para revisão.</p>}
  {fields.map(x=><label key={x.key}>{x.label}
   {x.type==="lookup"?<Lookup company={company} kind={x.kind!} optional={x.optional} value={values[x.key]||""} onChange={v=>set(x.key,v)}/>:
   x.type==="select"?<select value={values[x.key]??x.options?.[0]??""} onChange={e=>set(x.key,e.target.value)}>{x.options?.map(o=><option key={o}>{o}</option>)}</select>:
   x.type==="textarea"?<textarea required={!x.optional} value={values[x.key]||""} onChange={e=>set(x.key,e.target.value)}/>:
   <input required={!x.optional} type={x.type==="money"?"text":x.type} inputMode={x.type==="money"?"decimal":undefined} step={x.type==="number"?"1":undefined} value={values[x.key]??""} onChange={e=>set(x.key,e.target.value)} placeholder={x.type==="money"?"0,00":undefined}/>}
  </label>)}
  {action==="close"&&<div className="checks">{labels.map((l,i)=><label key={l}><input type="checkbox" checked={checks[i]} onChange={e=>setChecks(a=>a.map((v,j)=>j===i?e.target.checked:v))}/>{l}</label>)}</div>}
  {err&&<p className="error">{err}</p>}<button className="primary full" disabled={busy}><CheckCircle2 size={17}/> {busy?"Salvando…":"Confirmar"}</button>
 </form></Dialog>
}
export function Detail({item,onClose,actions}:{item:any;onClose:()=>void;actions:{label:string;run:()=>void}[]}){
 return <Dialog title={item.title} subtitle={item.kind==="ledger"?"Movimentação financeira":"Detalhes do registro"} onClose={onClose}>
  <div className="detail-amount"><small>Valor</small><strong>{money(item.amount)}</strong></div>
  <div className="detail-grid"><div><small>Estado</small><b>{item.status}</b></div><div><small>Data</small><b>{fmtDate(item.date)}</b></div><div><small>Categoria</small><b>{item.category||"—"}</b></div>
   {Object.entries(item.data||{}).filter(([k,v])=>["direction","stock","min","cost","sku","balance","settled","confidence","reason","level","type","method","issuer","tax","pattern","qty","resolution"].includes(k)&&["number","string"].includes(typeof v)).map(([k,v])=><div key={k}><small>{{direction:"Natureza",stock:"Estoque",min:"Mínimo",cost:"Custo em centavos",sku:"SKU",balance:"Saldo em centavos",settled:"Baixado em centavos",confidence:"Confiança",reason:"Justificativa",level:"Nível",type:"Tipo",method:"Método",issuer:"Emitente",tax:"Impostos",pattern:"Padrão",qty:"Quantidade",resolution:"Resolução"}[k]}</small><b>{String(v)}</b></div>)}
  </div>
  {item.data?.decisions?.length>0&&<div className="preview-list"><b>Decisões</b>{item.data.decisions.map((d:any,i:number)=><p key={i}>{d.name} · {d.decision} · {d.reason}</p>)}</div>}
  <div className="dialog-actions">{actions.map(a=><button key={a.label} className="secondary" onClick={a.run}>{a.label}</button>)}</div>
 </Dialog>
}
