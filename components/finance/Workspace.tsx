"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {Menu,X,ChevronDown,ChevronRight,LogOut,Search,Plus,UploadCloud,Download,CalendarDays,ArrowUpRight,ArrowDownLeft,MessageCircle,Send,Sparkles,FileText,SlidersHorizontal,RefreshCw,ShieldCheck,CheckCircle2,MoreHorizontal,Building2,Wallet,PanelLeftClose} from "lucide-react";
import {Brand,Footer} from "./Welcome";
import {Dashboard,FlowChart} from "./Dashboard";
import {ActionDialog,Dialog,Detail} from "./Dialogs";
import {Importer} from "./Importer";
import {api,icons,modules,money,fmtDate,isoToday} from "../../lib/finance/ui";
import {profiles} from "../../lib/finance/seed";
const extra:Record<string,any>={
 importHistory:{label:"Histórico de importações",kind:"importHistory",desc:"Lotes importados e estornos"},
 quote:{label:"Orçamentos",kind:"quote",desc:"Propostas comerciais"},
 category:{label:"Categorias",kind:"category",desc:"Plano de categorias financeiras"},
 center:{label:"Centros de custo",kind:"center",desc:"Centros de custo da empresa"},
 rule:{label:"Regras de classificação",kind:"rule",desc:"Regras para descrições recorrentes"},
 match:{label:"Conciliações",kind:"match",desc:"Histórico de conciliações"},
 user:{label:"Usuários",kind:"user",desc:"Acessos e permissões"},
 company:{label:"Empresas",kind:"company",desc:"Empresas e grupos"}
};
const views={...modules,...extra};
const today=isoToday();
const first=today.slice(0,7)+"-01";
const actionTitles:Record<string,string>={scanAlerts:"Verificar inconsistências",policy:"Política de aprovação",autoMatch:"Conciliar automaticamente",reverseImport:"Estornar importação",quote:"Novo orçamento",returnSale:"Devolver venda",warehouseMove:"Mover entre depósitos",inventory:"Registrar inventário",linkDocument:"Vincular documento",undoMatch:"Desfazer conciliação",create:"Novo registro",settle:"Registrar baixa",requestApproval:"Solicitar aprovação",decide:"Decidir solicitação",classify:"Gerar classificação",classDecision:"Revisar classificação",reconcile:"Conciliar movimentação",stock:"Ajustar estoque",sale:"Registrar venda",transfer:"Transferência simulada",close:"Fechar período",reopen:"Reabrir período",resolveAlert:"Resolver alerta",cancel:"Cancelar registro"};
const labelKind:Record<string,string>={entry:"lançamento",account:"conta bancária",product:"produto",customer:"cliente",supplier:"fornecedor",category:"categoria",center:"centro de custo",rule:"regra"};
const iconFile=(v:string)=>["account","pay","receive","statement","document","approval","suggestion","sale","product","alert","closing","reports"].includes(v)?v:v==="ledger"?"statement":"reports";
function dreRows(r:any){
 const g=r?.groups||[],sum=(f:(x:any)=>boolean)=>g.filter(f).reduce((n:number,x:any)=>n+Number(x.value||0),0);
 const income=sum(x=>x.direction==="in"),cost=Number(r?.cost||0),tax=sum(x=>x.direction==="out"&&/imposto|tribut/.test(x.category?.toLowerCase()||"")),
 financial=sum(x=>x.direction==="out"&&/financeir|tarifa|juros/.test(x.category?.toLowerCase()||"")),
 operating=sum(x=>x.direction==="out"&&!/aquisição de estoque|custo|imposto|tribut|financeir|tarifa|juros/.test(x.category?.toLowerCase()||""));
 return [["Receita bruta",income],["Tributos", -tax],["Custo das mercadorias vendidas",-cost],["Despesas operacionais",-operating],["Despesas financeiras",-financial],["Resultado gerencial",income-tax-cost-operating-financial]] as [string,number][];
}
function statusClass(s:string){return /Paga|Recebida|Aprovada|Conciliado|Ativo|Concluída|Fechado|Resolvido|Realizado/.test(s)?"ok":/Vencida|Rejeitada|Divergente|Cancelada|Alta/.test(s)?"bad":"pending"}
export function Workspace({initialMe,onLogout}:{initialMe:any;onLogout:()=>void}){
 const [comparison,setComparison]=useState<any[]>([]),[report,setReport]=useState<any>(null),[basis,setBasis]=useState("cash");
 const me=initialMe;
 const [summaryError,setSummaryError]=useState("");
 const [company,setCompany]=useState(initialMe.companies[0]?.id||""),[view,setView]=useState(initialMe.read.includes("entry")?"overview":"product"),[side,setSide]=useState(false),[summary,setSummary]=useState<any>(null),[list,setList]=useState<any[]>([]),[total,setTotal]=useState(0),[loading,setLoading]=useState(false),[error,setError]=useState(""),[toast,setToast]=useState(""),[query,setQuery]=useState(""),[status,setStatus]=useState(""),[offset,setOffset]=useState(0),[from,setFrom]=useState(first),[to,setTo]=useState(today),[periodOpen,setPeriodOpen]=useState(false),[dialog,setDialog]=useState<any>(null),[detail,setDetail]=useState<any>(null),[importMode,setImportMode]=useState<"statement"|"document"|null>(null),[accounts,setAccounts]=useState<any[]>([]),[channel,setChannel]=useState(false),[refresh,setRefresh]=useState(0),[reportKind,setReportKind]=useState("ledger"),[exportFormat,setExportFormat]=useState("PDF"),[sim,setSim]=useState(0),[chat,setChat]=useState<any[]>([]),[question,setQuestion]=useState(""),[asking,setAsking]=useState(false);
 const info:any=views[view]||(view==="compare"?{label:"Comparação entre empresas",desc:"Resultados das empresas autorizadas",group:"Análise",kind:""}:modules.overview),org=me?.companies?.find((c:any)=>c.id===company);
 const canRead=(k:string)=>(me?.permissions?.[company]?.read||me?.read)?.includes(k);
 const canWrite=(k:string)=>(me?.permissions?.[company]?.write||me?.write)?.includes(k);
 const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(""),3500)};
 useEffect(()=>{if(!me||!company)return;let active=true;
  if(view==="compare")api("compare?"+new URLSearchParams({from,to})).then(d=>{if(active)setComparison(d.companies)}).catch(e=>{if(active)setError(e.message)});
  if(view==="reports")api("report?"+new URLSearchParams({company,from,to,basis})).then(d=>{if(active)setReport(d)}).catch(e=>{if(active)setError(e.message)});
  return()=>{active=false};
 },[view,me,company,from,to,basis,refresh]);
 const logout=async()=>{try{await api("logout",{})}catch{}finally{onLogout()}};
 const go=useCallback((v:string,q="")=>{setView(v);setQuery(q);setStatus("");setOffset(0);setSide(false);setDetail(null);setDialog(null);setError("");setChannel(false);window.scrollTo({top:0,behavior:"smooth"})},[]);
 useEffect(()=>{if(!me||!company)return;let active=true;setSummary(null);setSummaryError("");
  if(canRead("ledger"))api("summary?"+new URLSearchParams({company,from,to})).then(d=>{if(active)setSummary(d)}).catch(()=>{if(active)setSummaryError("Não foi possível atualizar os indicadores.")});
  api("state?"+new URLSearchParams({company,kind:"account"})).then(d=>{if(active)setAccounts(d.items)}).catch(()=>{});
  return()=>{active=false};
 },[me,company,from,to,refresh]);
 useEffect(()=>{if(!me||!company||["overview","flow","reports","copilot","settings","compare"].includes(view))return;
  let active=true;setLoading(true);const timer=setTimeout(()=>{
   const params=new URLSearchParams({company,kind:info.kind,q:query,status,offset:String(offset),...(info.direction?{direction:info.direction}:{}),...(view==="ledger"?{from,to}:{})});
   api((view==="audit"?"audit":"state")+"?"+params).then(d=>{if(active){setList(d.items||[]);setTotal(d.total??d.items?.length??0);setError("")}}).catch(e=>{if(active){setList([]);setError(e.message)}}).finally(()=>{if(active)setLoading(false)});
  },180);return()=>{active=false;clearTimeout(timer)};
 },[me,company,view,info.kind,info.direction,query,status,offset,refresh,from,to]);
 useEffect(()=>{setOffset(0)},[query,status,company]);
 const openAction=(action:string,item?:any,kind?:string,defaults:any={})=>{
  const k=kind||info.kind;setDetail(null);setDialog({action,kind:k,item,direction:info.direction,defaults,title:action==="create"?"Novo "+(labelKind[k]||"registro") : ({createUser:"Novo usuário",createCompany:"Nova empresa",permission:"Permissões por módulo",membership:"Vínculo de usuário"} as any)[action]||actionTitles[action]||action,key:crypto.randomUUID()});
 };
 const done=(message?:string)=>{setDialog(null);setImportMode(null);setDetail(null);setRefresh(x=>x+1);notify(message||"Operação concluída.")};
 const itemActions=(item:any)=>{
  const a:{label:string;run:()=>void}[]=[];const add=(label:string,action:string,kind?:string)=>a.push({label,run:()=>openAction(action,item,kind)});
  if(item.kind==="entry"&&canWrite("ledger")&&["Em aberto","Parcialmente paga","Aprovada","Agendada"].includes(item.status))add("Registrar baixa","settle");
  if(item.kind==="entry"&&canWrite("approval")&&item.status==="Em aberto")add("Solicitar aprovação","requestApproval");
  if(["entry","ledger"].includes(item.kind)&&canWrite("suggestion"))add("Classificar com IA","classify");
  if(item.kind==="suggestion"&&item.status==="Pendente"&&canWrite("suggestion"))add("Revisar sugestão","classDecision");
  if(item.kind==="approval"&&item.status==="Pendente"&&canWrite("approval"))add("Decidir","decide");
  if(item.kind==="statement"&&item.status!=="Conciliado"&&canWrite("ledger"))add("Conciliar","reconcile");
  if(item.kind==="product"&&canWrite("product")){add("Ajustar estoque","stock");add("Mover entre depósitos","warehouseMove");add("Registrar inventário","inventory")}
  if(item.kind==="entry"&&canWrite("entry")&&item.status==="Em aberto")add("Cancelar lançamento","cancel");
  if(item.kind==="sale"&&item.status==="Concluída"&&canWrite("sale"))add("Devolver venda","returnSale");
  if(item.kind==="quote"&&item.status==="Aberto"&&canWrite("sale"))a.push({label:"Converter em venda",run:()=>openAction("sale",item,undefined,{product:item.data.product,qty:item.data.qty,customer:item.data.customer})});
  if(item.kind==="importHistory"&&item.status==="Importado"&&canWrite("statement"))add("Estornar importação","reverseImport");
  if(item.kind==="match"&&item.status==="Conciliado"&&canWrite("ledger"))add("Desfazer conciliação","undoMatch");
  if(item.kind==="document"&&canWrite("document"))add("Vincular lançamento","linkDocument");
  if(item.kind==="alert"&&item.status==="Pendente"&&canWrite("alert"))add("Resolver alerta","resolveAlert");
  if(item.kind==="closing"&&item.status==="Fechado"&&canWrite("closing"))add("Reabrir período","reopen");
  if(item.kind==="document"&&item.data?.file)a.push({label:"Baixar documento",run:()=>window.open("/api/file/"+item.data.file+"?company="+company,"_blank","noopener")});
  return a;
 };
 const onMonth=(m:string)=>{const d=new Date(m+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);setFrom(m+"-01");setTo(d.toISOString().slice(0,10));go("ledger")};
 async function ask(q:string){
  if(!q.trim())return;setChat(a=>[...a,{type:"user",text:q}]);setQuestion("");setAsking(true);
  try{const r=await api("action",{company,action:"ask",question:q});setChat(a=>[...a,{type:"bot",text:r.answer,sources:r.sources,action:r.action}])}
  catch(e:any){setChat(a=>[...a,{type:"bot",text:e.message}])}finally{setAsking(false)}
 }
 async function exportReport(){
  setError("");try{
   const params=new URLSearchParams({company,kind:reportKind,from,to,q:query,status});
   let rows:any[];
   if(reportKind==="dre"){const r=await api("report?"+new URLSearchParams({company,from,to,basis}));rows=dreRows(r).map(([label,value])=>({"Descrição":label,"Data":fmtDate(to),"Categoria":"DRE gerencial","Valor":value/100,"Estado":basis==="cash"?"Caixa":"Competência"}))}
   else{const r=await api("export?"+params);rows=r.items.map((x:any)=>({"Descrição":x.title,"Data":fmtDate(x.date),"Categoria":x.category,"Valor":x.amount/100,"Estado":x.status}))}
   const filename="Talvegue-"+reportKind+"-"+from;
   if(exportFormat==="Excel"){const x=await import("xlsx");const wb=x.utils.book_new();x.utils.book_append_sheet(wb,x.utils.json_to_sheet(rows),"Relatório");x.writeFile(wb,filename+".xlsx")}
   else if(exportFormat==="CSV"){const x=await import("xlsx");const csv=x.utils.sheet_to_csv(x.utils.json_to_sheet(rows),{FS:";"});download(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),filename+".csv")}
   else {const {jsPDF}=await import("jspdf");const pdf=new jsPDF();let y=27;pdf.setFontSize(16);pdf.text("Talvegue · "+org?.name,14,15);pdf.setFontSize(10);pdf.text("Relatório "+reportKind+" | "+from+" a "+to,14,22);
    for(const row of rows){if(y>280){pdf.addPage();y=16}const line=String(row["Descrição"]).slice(0,62)+" | "+row["Data"]+" | "+money(row.Valor*100);pdf.text(line,14,y);y+=6}pdf.save(filename+".pdf")}
   notify("Relatório exportado.");
  }catch(e:any){setError(e.message)}
 }
 function download(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement("a");a.href=u;a.download=name;a.click();URL.revokeObjectURL(u)}
 const visibleGroups=["Financeiro","Governança","Operação","Análise"];
 const isList=!["overview","flow","reports","copilot","settings","compare"].includes(view);
 const cardValue=(x:any)=>x.kind==="account"?money(x.data.balance):x.kind==="product"?x.data.stock+" un.":x.amount?money(x.amount):"";
 const dateLabel=new Date().toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
 return <div className="app-shell">
  {side&&<button className="side-backdrop" onClick={()=>setSide(false)} aria-label="Fechar menu"/>}
  <aside className={"sidebar "+(side?"shown":"")}><div className="side-brand"><Brand dark/><button className="side-close" onClick={()=>setSide(false)} aria-label="Fechar menu"><X size={20}/></button></div>
   <div className="side-scroll"><button className={"nav-item "+(view==="overview"?"active":"")} onClick={()=>go(canRead("entry")?"overview":"product")}><icons.overview size={19}/> Visão geral</button>
    {visibleGroups.map(g=><div className="nav-group" key={g}><span>{g}</span>{Object.entries(modules).filter(([k,v])=>v.group===g&&(!v.kind||canRead(v.kind))).map(([k,v])=>{const Icon=icons[k]||icons.reports;return <button className={"nav-item "+(view===k?"active":"")} onClick={()=>go(k)} key={k}><Icon size={18}/>{v.label}</button>})}</div>)}
   </div><div className="side-user"><span className="avatar">{me.user.name.split(" ").map((x:string)=>x[0]).slice(0,2).join("")}</span><div><b>{me.user.name}</b><small>{me.user.role}</small></div><button onClick={logout} aria-label="Sair"><LogOut size={18}/></button></div>
  </aside>
  <div className="app-main"><header className="topbar"><button className="mobile-menu" onClick={()=>setSide(true)} aria-label="Abrir menu"><Menu size={22}/></button>
   <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><b>{info.label}</b></div>
   <div className="top-actions"><div className="company-select"><Building2 size={18}/><select aria-label="Empresa ativa" value={company} onChange={e=>{setCompany(e.target.value);setChat([]);setDetail(null);setDialog(null);setRefresh(x=>x+1)}}>{me.companies.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown size={15}/></div>
    <span className="top-avatar" title={me.user.name}>{me.user.name[0]}</span></div></header>
   <main className="workspace">
    <div className="page-heading"><div><span className="eyebrow">{view==="overview"?"PAINEL EXECUTIVO":info.group||"GESTÃO"}</span><h1>{info.label}</h1><p>{view==="overview"?org?.name+" · "+dateLabel:info.desc}</p></div>
     {["overview","flow","reports","ledger","compare"].includes(view)&&<div className="period-wrap"><button className="secondary" onClick={()=>setPeriodOpen(!periodOpen)}><CalendarDays size={17}/>{fmtDate(from)} – {fmtDate(to)} <ChevronDown size={15}/></button>
      {periodOpen&&<div className="period-pop"><label>De<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Até<input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label><button className="primary" onClick={()=>setPeriodOpen(false)}>Aplicar período</button></div>}</div>}
    </div>
    {["statement","document","approval","suggestion"].includes(view)&&<div className={"module-art art-"+view} aria-hidden="true"><span>{({statement:"Conciliação bancária",document:"Documentos fiscais",approval:"Governança financeira",suggestion:"Inteligência de classificação"} as Record<string,string>)[view]}</span></div>}
    {error&&<div className="error-banner">{error}<button onClick={()=>setError("")} aria-label="Fechar"><X size={16}/></button></div>}
    {view==="overview"&&me.companies.length>1&&<div className="compare-link"><button className="secondary" onClick={()=>go("compare")}><Building2 size={16}/> Comparar empresas</button></div>}
    {view==="overview"&&(summary?<Dashboard summary={summary} go={go} onMonth={onMonth}/>:summaryError?<div className="empty"><b>{summaryError}</b><button className="secondary" onClick={()=>setRefresh(x=>x+1)}>Tentar novamente</button></div>:<div className="skeleton-panel" role="status" aria-label="Preparando indicadores"><div className="skeleton-line"/><div className="skeleton-line"/><div className="skeleton-line"/></div>)}
    {isList&&<>
      <div className="toolbar"><div className="input-icon search-field"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar registros"/></div>
       <select className="filter-select" aria-label="Filtrar estado" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos os estados</option>{["Em aberto","Pendente","Aguardando aprovação","Aprovada","Paga","Recebida","Conciliado","Sem correspondência","Resolvido","Ativo","Fechado"].map(s=><option key={s}>{s}</option>)}</select>
       <div className="toolbar-actions">
        {view==="alert"&&canWrite("alert")&&<button className="primary" onClick={()=>openAction("scanAlerts")}><RefreshCw size={17}/> Verificar inconsistências</button>}
        {view==="statement"&&canWrite("ledger")&&<button className="secondary" onClick={()=>openAction("autoMatch")}><RefreshCw size={16}/> Conciliar automaticamente</button>}
        {["statement","document"].includes(view)&&canWrite(view)&&<button className="primary" onClick={()=>setImportMode(view as any)}><UploadCloud size={17}/> Importar</button>}
        {["pay","receive","account","product","customer","supplier","category","center","rule"].includes(view)&&canWrite(info.kind)&&<button className="primary" onClick={()=>openAction("create",undefined,info.kind)}><Plus size={18}/> Novo</button>}
        {view==="account"&&canWrite("account")&&<button className="secondary" onClick={()=>openAction("transfer")}><RefreshCw size={16}/> Transferir</button>}
        {view==="sale"&&canWrite("sale")&&<><button className="secondary" onClick={()=>go("quote")}>Orçamentos</button><button className="primary" onClick={()=>openAction("sale")}><Plus size={17}/> Nova venda</button></>}
        {view==="quote"&&canWrite("sale")&&<button className="primary" onClick={()=>openAction("quote")}><Plus size={17}/> Novo orçamento</button>}
        {view==="closing"&&canWrite("closing")&&<button className="primary" onClick={()=>openAction("close")}><Plus size={17}/> Fechar período</button>}
       </div></div>
      {view==="statement"&&<div className="tabs"><button className={view==="statement"?"selected":""}>Extratos</button><button onClick={()=>go("match")}>Histórico de conciliações</button><button onClick={()=>go("importHistory")}>Importações</button></div>}
      {view==="match"&&<div className="tabs"><button onClick={()=>go("statement")}>Extratos</button><button className="selected">Histórico de conciliações</button><button onClick={()=>go("importHistory")}>Importações</button></div>}
      {view==="importHistory"&&<div className="tabs"><button onClick={()=>go("statement")}>Extratos</button><button onClick={()=>go("match")}>Histórico de conciliações</button><button className="selected">Importações</button></div>}
      {view==="approval"&&<div className="tabs"><button className={!channel?"selected":""} onClick={()=>setChannel(false)}>Central</button><button className={channel?"selected":""} onClick={()=>setChannel(true)}><MessageCircle size={16}/> WhatsApp simulado</button></div>}
      {loading?<div className="skeleton-panel" role="status" aria-label="Preparando registros"><div className="skeleton-line"/><div className="skeleton-line"/><div className="skeleton-line"/></div>:list.length===0?<div className="empty"><FileText size={28}/><b>Nenhum registro encontrado</b><span>Altere os filtros ou crie um registro.</span></div>:
      channel&&view==="approval"?<div className="chat-preview">{list.map(x=><article className="message-card" key={x.id}><span className="eyebrow">SOLICITAÇÃO FINANCEIRA</span><h3>{x.title}</h3><strong>{money(x.amount)}</strong><p>{fmtDate(x.date)} · {x.status}</p><button className="primary" onClick={()=>setDetail(x)}>Ver solicitação</button></article>)}</div>:
      <div className="record-grid">{list.map((x:any)=>view==="audit"?<button key={x.id} className="record-card" onClick={()=>setDetail({...x,title:x.action,kind:"audit",status:"Registrado",date:x.created,amount:0,category:x.user_name,data:{reason:x.details}})}>
       <span className="record-icon"><img src="/media/icon-approval.png" alt=""/></span><h3>{x.action}</h3><p>{x.user_name} · {fmtDate(x.created)}</p><span className="record-link">Abrir registro <ChevronRight size={15}/></span></button>:
       <button className="record-card" key={x.id} onClick={()=>setDetail(x)}>
        <div className="record-top"><span className="record-icon"><img src={"/media/icon-"+iconFile(view)+".png"} alt=""/></span><span className={"badge "+statusClass(x.status)}>{x.status}</span></div>
        <h3>{x.title}</h3><p>{x.category||info.label} · {fmtDate(x.date)}</p>
        <div className="record-bottom"><strong>{cardValue(x)||"Ver detalhes"}</strong><ChevronRight size={17}/></div>
       </button>)}</div>}
      <div className="pagination"><span>{total?offset+1:0}–{Math.min(offset+60,total)} de {total}</span><div><button className="secondary" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-60))}>Anterior</button><button className="secondary" disabled={offset+60>=total} onClick={()=>setOffset(offset+60)}>Próxima</button></div></div>
    </>}
    {view==="compare"&&<div className="record-grid">{comparison.map(c=><button className="record-card" key={c.id} onClick={()=>{setCompany(c.id);go("overview")}}><span className="record-icon"><Building2 size={22}/></span><h3>{c.name}</h3><p>{c.sector}</p><div className="detail-grid"><div><small>Entradas</small><b>{money(c.income)}</b></div><div><small>Saídas</small><b>{money(c.expense)}</b></div></div><div className="record-bottom"><strong>{money(c.result)}</strong><ChevronRight size={16}/></div></button>)}</div>}
    {view==="flow"&&summary&&<div className="stack">
     <section className="panel"><div className="panel-heading"><div><span className="eyebrow">HISTÓRICO</span><h2>Evolução do caixa</h2></div></div><FlowChart months={summary.months||[]} onMonth={onMonth}/></section>
     <section className="panel"><span className="eyebrow">SIMULAÇÃO</span><h2>Projeção financeira</h2><p className="muted">Ajuste as despesas previstas para explorar o saldo projetado.</p>
      <label>Variação das despesas · {sim}%<input type="range" min="-50" max="100" value={sim} onChange={e=>setSim(+e.target.value)}/></label>
      <div className="projection-grid">{[30,60,90].map(days=>{const d=(summary.forecast||[]).filter((x:any)=>x.days<=days),value=Number(summary.balance)+d.reduce((a:number,x:any)=>a+Number(x.income)-Number(x.expense)*(1+sim/100),0);return <article key={days}><small>{days} dias</small><strong>{money(Math.round(value))}</strong><span>{value<0?"Risco de saldo negativo":"Saldo projetado"}</span></article>})}</div>
     </section></div>}
    {view==="reports"&&<div className="stack">
     {summary&&<section className="panel"><span className="eyebrow">DEMONSTRATIVO GERENCIAL</span><h2>Resultado do período</h2>
      <div className="projection-grid">{[["Entradas",summary.periodTotals?.income],["Saídas",summary.periodTotals?.expense],["Resultado de caixa",summary.periodTotals?.net]].map(([l,v])=><article key={String(l)}><small>{l}</small><strong>{money(Number(v))}</strong></article>)}</div>
      <div className="tabs">{[["cash","Regime de caixa"],["competence","Competência"]].map(([k,l])=><button key={k} className={basis===k?"selected":""} onClick={()=>setBasis(k)}>{l}</button>)}</div>
      {report&&<div className="dre-block"><h3>DRE gerencial</h3><div className="cat-legend">{dreRows(report).map(([label,value])=><div className="dre-row" key={label}><span>{label}</span><b>{money(value)}</b></div>)}</div><small className="muted">CMV calculado a partir das vendas registradas no período. Aquisições de estoque não são despesa operacional.</small></div>}
      {report&&<div className="cat-legend">{report.groups.map((g:any)=><button key={g.category+g.direction} onClick={()=>go("ledger",g.category)}><i style={{background:g.direction==="in"?"#92a93e":"#a68abc"}}/><span>{g.category||"Sem categoria"}</span><b>{money(g.value)}</b></button>)}</div>}
      <p className="muted">Demonstrativo gerencial · {basis==="cash"?"Movimentações realizadas":"Lançamentos por competência"}.</p>
     </section>}
     <section className="panel"><span className="eyebrow">EXPORTAÇÃO</span><h2>Gerar relatório</h2><div className="form-grid">
      <label>Relatório<select value={reportKind} onChange={e=>setReportKind(e.target.value)}>{["ledger","entry","account","statement","document","product","sale","approval","alert","closing","suggestion","dre"].filter(k=>canRead(k==="dre"?"entry":k)).map(k=><option key={k} value={k}>{k==="dre"?"DRE gerencial":views[k]?.label||k}</option>)}</select></label>
      <label>Formato<select value={exportFormat} onChange={e=>setExportFormat(e.target.value)}>{["PDF","Excel","CSV"].map(k=><option key={k}>{k}</option>)}</select></label>
      <label>Filtro de descrição<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Opcional"/></label>
      <label>Estado<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos</option>{["Em aberto","Pendente","Paga","Recebida","Realizado","Fechado"].map(s=><option key={s}>{s}</option>)}</select></label>
     </div><button className="primary" onClick={exportReport}><Download size={17}/> Exportar período</button></section>
    </div>}
    {view==="copilot"&&<section className="copilot-panel panel"><div className="copilot-head"><span className="metric-icon"><Sparkles size={23}/></span><div><h2>Copiloto financeiro</h2><p className="muted">Consultas à empresa selecionada com fontes rastreáveis.</p></div></div>
     <div className="chat-log">{!chat.length&&<div className="chat-welcome"><Sparkles size={32}/><h3>O que deseja analisar?</h3><div className="prompt-grid">{["Qual é o saldo disponível?","Quais contas vencem nos próximos sete dias?","Qual foi o resultado do mês?","Há divergências na conciliação?"].map(q=><button key={q} onClick={()=>ask(q)}>{q}<ChevronRight size={16}/></button>)}</div></div>}
      {chat.map((m,i)=><div className={"chat-bubble "+m.type} key={i}><small>{m.type==="user"?"Você":"Talvegue"}</small><p>{m.text}</p>{m.sources?.map((s:any)=><button className="source-link" key={s.kind} onClick={()=>go(s.kind)}><FileText size={14}/> {s.label}</button>)}{m.action&&<button className="source-link" onClick={()=>go(m.action)}>Abrir módulo</button>}</div>)}
      {asking&&<p className="muted">Consultando registros…</p>}</div>
     <form className="chat-input" onSubmit={e=>{e.preventDefault();ask(question)}}><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Pergunte sobre as finanças da empresa…" required/><button className="primary" disabled={asking} aria-label="Enviar"><Send size={18}/></button></form>
    </section>}
    {view==="settings"&&<div className="settings-grid">
     {["company","user","category","center","rule","account"].filter(k=>canRead(k)).map(k=>{const I=icons[k]||SlidersHorizontal;return <button className="record-card" key={k} onClick={()=>go(k)}><span className="record-icon"><I size={24}/></span><h3>{views[k].label}</h3><p>{views[k].desc}</p><span className="record-link">Gerenciar <ChevronRight size={16}/></span></button>})}
     {canWrite("approval")&&["Proprietário da plataforma","Administrador empresarial"].includes(me.user.role)&&<button className="record-card" onClick={async()=>{try{const p=await api("policy?company="+company);openAction("policy",undefined,undefined,{dualFrom:String(p.dualFrom/100)})}catch(e:any){setError(e.message)}}}><span className="record-icon"><ShieldCheck size={24}/></span><h3>Política de aprovação</h3><p>Limite para dupla aprovação e segregação.</p><span className="record-link">Configurar <ChevronRight size={16}/></span></button>}
     {canWrite("user")&&<button className="record-card" onClick={()=>openAction("permission")}><span className="record-icon"><ShieldCheck size={24}/></span><h3>Permissões por módulo</h3><p>Acessos individuais por empresa.</p><span className="record-link">Configurar <ChevronRight size={16}/></span></button>}
    </div>}
    {view==="user"&&canWrite("user")&&<div className="toolbar"><button className="primary" onClick={()=>openAction("createUser")}><Plus size={17}/> Novo usuário</button><button className="secondary" onClick={()=>openAction("permission")}><ShieldCheck size={17}/> Permissões</button>{me.user.role==="Proprietário da plataforma"&&<button className="secondary" onClick={()=>openAction("membership")}><Building2 size={17}/> Vincular empresa</button>}</div>}
    {view==="company"&&canWrite("company")&&<div className="toolbar"><button className="primary" onClick={()=>openAction("createCompany")}><Plus size={17}/> Nova empresa</button></div>}
    <Footer/>
   </main>
  </div>
  {detail&&<Detail item={detail} onClose={()=>setDetail(null)} actions={itemActions(detail)}/>}
  {dialog&&<ActionDialog key={dialog.key} spec={{...dialog,roles:profiles.slice(1).map(p=>p.role)}} company={company} onClose={()=>setDialog(null)} onDone={done}/>}
  {importMode&&<Dialog title={importMode==="document"?"Importar documentos":"Importar extratos"} onClose={()=>setImportMode(null)}><Importer company={company} accounts={accounts} documentMode={importMode==="document"} onDone={()=>done("Importação concluída.")}/></Dialog>}
  {toast&&<div className="toast" role="status"><CheckCircle2 size={18}/>{toast}</div>}
 </div>
}
