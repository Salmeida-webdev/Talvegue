"use client";
import {useState} from "react";
import {ArrowUpRight,ArrowDownLeft,Wallet,TrendingUp,ChevronRight,CalendarDays,Landmark,ShieldAlert,Sparkles,Activity} from "lucide-react";
import {money,monthLabel,fmtDate} from "../../lib/finance/ui";
export function Spark({values,color="#77628b"}:{values:number[];color?:string}){
 const v=values.length?values:[0,0];const min=Math.min(...v),max=Math.max(...v);
 const pts=v.map((n,i)=>[2+i*96/Math.max(1,v.length-1),29-(n-min)*24/Math.max(1,max-min)]);
 return <svg className="spark" viewBox="0 0 100 34" aria-hidden="true"><polyline points={pts.map(p=>p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
}
export function FlowChart({months,onMonth}:{months:any[];onMonth:(m:string)=>void}){
 const [hover,setHover]=useState<number|null>(null);
 const ms=months.slice(-12);const max=Math.max(1,...ms.flatMap(m=>[Number(m.income),Number(m.expense)]));
 const X=(i:number)=>48+i*502/Math.max(1,ms.length-1),Y=(n:number)=>172-Number(n)*140/max;
 const path=(k:string)=>ms.map((m,i)=>(i?"L":"M")+X(i)+","+Y(m[k])).join(" ");
 const active=hover===null?null:ms[hover];
 return <div className="chart-wrap">
  <svg viewBox="0 0 570 207" className="flow-chart" role="img" aria-label="Entradas e saídas mensais">
   <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#9d82b4" stopOpacity=".32"/><stop offset="1" stopColor="#9d82b4" stopOpacity=".02"/></linearGradient></defs>
   {[0,.25,.5,.75,1].map(f=><g key={f}><line x1="48" x2="550" y1={Y(max*f)} y2={Y(max*f)} stroke="#e6dfe7" strokeDasharray="3 4"/><text x="40" y={Y(max*f)+4} textAnchor="end" className="axis">{Math.round(max*f/100/1000)}k</text></g>)}
   {ms.length>0&&<><path d={path("income")+" L"+X(ms.length-1)+",172 L48,172 Z"} fill="url(#area)"/><path d={path("income")} stroke="#654778" strokeWidth="3" fill="none" strokeLinejoin="round"/><path d={path("expense")} stroke="#92a93e" strokeWidth="2.5" fill="none" strokeLinejoin="round"/></>}
   {ms.map((m,i)=><g key={m.month} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)} onClick={()=>onMonth(m.month)} tabIndex={0} role="button" aria-label={"Abrir "+m.month} onKeyDown={e=>{if(e.key==="Enter")onMonth(m.month)}} style={{cursor:"pointer"}}>
    <rect x={X(i)-12} y="20" width="24" height="157" fill="transparent"/>
    {hover===i&&<circle cx={X(i)} cy={Y(m.income)} r="5" fill="#654778" stroke="white" strokeWidth="2"/>}
    <text x={X(i)} y="195" className="axis" textAnchor="middle">{monthLabel(m.month)}</text></g>)}
  </svg>
  {active&&<div className="chart-tip">{monthLabel(active.month)} · Entradas {money(active.income)} · Saídas {money(active.expense)}</div>}
 </div>
}
const catColors=["#654778","#a68abc","#c7b4d8","#9bad42","#d2e65e","#756477"];
export function Dashboard({summary:s,go,onMonth}:{summary:any;go:(v:string,q?:string)=>void;onMonth:(v:string)=>void}){
 const t=s.periodTotals||{},open=s.open||[],incoming=open.find((x:any)=>x.direction==="in")?.value||0;
 const cats=s.categories||[],total=cats.reduce((n:number,x:any)=>n+Number(x.value),0);let offset=0;
 const op=s.operations||{};
 const count=(k:string,status?:string)=>(op[k]||[]).filter((x:any)=>!status||x.status===status).reduce((n:number,x:any)=>n+Number(x.n),0);
 const cards=[
  {label:"Entradas realizadas",value:t.income,icon:ArrowDownLeft,style:"mint",target:"ledger",vals:s.months?.map((x:any)=>x.income)||[]},
  {label:"Saídas realizadas",value:t.expense,icon:ArrowUpRight,style:"rose",target:"pay",vals:s.months?.map((x:any)=>x.expense)||[]},
  {label:"A receber",value:incoming,icon:Wallet,style:"lilac",target:"receive",vals:s.months?.map((x:any)=>x.income+x.expense)||[]}
 ];
 return <>
  <section className="balance-hero">
   <div className="balance-content"><span className="eyebrow light"><span className="live-dot"/> SALDO CONSOLIDADO</span>
   <strong className="balance-value">{money(s.balance)}</strong>
   <div className="balance-bottom"><span>Disponível nas contas da empresa</span><button onClick={()=>go("account")}>Ver contas <ChevronRight size={16}/></button></div></div>
   <div className="hero-contours" aria-hidden="true"/>
  </section>
  <div className="metric-grid">{cards.map(({label,value,icon:Icon,style,target,vals})=><button className={"metric-card "+style} key={label} onClick={()=>go(target)}>
    <div className="metric-top"><span className="metric-icon"><Icon size={20}/></span><ArrowUpRight className="card-arrow" size={17}/></div>
    <span className="metric-label">{label}</span><strong>{money(value)}</strong><Spark values={vals} color={style==="mint"?"#577a4f":style==="rose"?"#a55a72":"#755389"}/>
  </button>)}</div>
  <div className="analytics-grid">
   <section className="panel chart-panel"><div className="panel-heading"><div><span className="eyebrow">EVOLUÇÃO</span><h2>Fluxo financeiro</h2></div><button className="text-btn" onClick={()=>go("flow")}>Explorar <ChevronRight size={16}/></button></div>
    <div className="legend"><span><i style={{background:"#654778"}}/> Entradas</span><span><i style={{background:"#92a93e"}}/> Saídas</span><span className="muted">Últimos 12 meses</span></div>
    <FlowChart months={s.months||[]} onMonth={onMonth}/>
   </section>
   <section className="panel distribution"><div className="panel-heading"><div><span className="eyebrow">COMPOSIÇÃO</span><h2>Despesas por categoria</h2></div></div>
    {total>0?<><div className="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="43" fill="none" stroke="#ece7ed" strokeWidth="16"/>
      {cats.map((x:any,i:number)=>{const len=Number(x.value)/total*270.177,off=offset;offset+=len;return <circle key={x.category} cx="60" cy="60" r="43" fill="none" stroke={catColors[i%6]} strokeWidth="16" strokeDasharray={len+" "+(270.177-len)} strokeDashoffset={-off} transform="rotate(-90 60 60)"/>})}</svg><div><small>Total</small><strong>{money(total)}</strong></div></div>
     <div className="cat-legend">{cats.map((x:any,i:number)=><button key={x.category} onClick={()=>go("ledger",x.category)}><i style={{background:catColors[i%6]}}/><span>{x.category||"Sem categoria"}</span><b>{Math.round(x.value/total*100)}%</b></button>)}</div></>:<p className="muted">Sem despesas no período.</p>}
   </section>
  </div>
  <div className="bottom-grid"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">ATIVIDADE</span><h2>Movimentações recentes</h2></div><button className="text-btn" onClick={()=>go("ledger")}>Ver todas <ChevronRight size={16}/></button></div>
   <div className="activity-list">{(s.recent||[]).map((r:any)=><button key={r.id} onClick={()=>go("ledger",r.title)}><span className={"activity-icon "+(r.amount>0?"positive":"negative")}>{r.amount>0?<ArrowDownLeft size={19}/>:<ArrowUpRight size={19}/>}</span><span className="activity-title"><b>{r.title}</b><small>{r.category} · {fmtDate(r.date)}</small></span><strong>{money(r.amount)}</strong></button>)}</div>
  </section><section className="panel insights"><span className="eyebrow">INTELIGÊNCIA</span><h2>Copiloto Talvegue</h2><p>Consulte os dados da empresa e acompanhe as decisões financeiras.</p><button className="primary" onClick={()=>go("copilot")}><Sparkles size={17}/> Abrir copiloto</button>
   <div className="insight-links"><button onClick={()=>go("alert")}><ShieldAlert size={18}/> Inconsistências <ChevronRight size={15}/></button><button onClick={()=>go("approval")}><CalendarDays size={18}/> Aprovações <ChevronRight size={15}/></button></div>
  </section></div>
  <section className="panel operations-panel"><div className="panel-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Operação financeira</h2></div></div>
   <div className="operation-cards">
    {op.entries&&[["Contas vencidas",op.entries.overdue,"pay"],["Próximos 7 dias",op.entries.upcoming,"pay"],["Recebimentos pendentes",op.entries.receivables,"receive"]].map(([label,value,target])=><button key={String(label)} onClick={()=>go(String(target))}><small>{label}</small><strong>{Number(value)||0}</strong><ChevronRight size={16}/></button>)}
    {op.approval&&<button onClick={()=>go("approval")}><small>Aprovações pendentes</small><strong>{count("approval","Pendente")}</strong><ChevronRight size={16}/></button>}
    {op.statement&&<button onClick={()=>go("statement")}><small>Extratos sem correspondência</small><strong>{count("statement","Sem correspondência")}</strong><ChevronRight size={16}/></button>}
    {op.alert&&<button onClick={()=>go("alert")}><small>Alertas pendentes</small><strong>{count("alert","Pendente")}</strong><ChevronRight size={16}/></button>}
   </div>
  </section>
  {(op.suggestion||op.stock||op.sales)&&<section className="panel operations-panel"><div className="panel-heading"><div><span className="eyebrow">ANÁLISE E OPERAÇÃO</span><h2>Inteligência, estoque e vendas</h2></div></div>
   <div className="operation-cards">
    {op.suggestion&&<button onClick={()=>go("suggestion")}><small>Sugestões pendentes</small><strong>{count("suggestion","Pendente")}</strong><ChevronRight size={16}/></button>}
    {op.suggestion&&<button onClick={()=>go("suggestion")}><small>Sugestões aceitas ou corrigidas</small><strong>{count("suggestion","Aceita")+count("suggestion","Corrigida")}</strong><ChevronRight size={16}/></button>}
    {op.stock&&<button onClick={()=>go("product")}><small>Valor do estoque</small><strong>{money(op.stock.value)}</strong><ChevronRight size={16}/></button>}
    {op.stock&&<button onClick={()=>go("product")}><small>Produtos abaixo do mínimo</small><strong>{Number(op.stock.low)||0}</strong><ChevronRight size={16}/></button>}
    {op.sales&&<button onClick={()=>go("sale")}><small>Margem bruta das vendas</small><strong>{op.sales.revenue?Math.round((op.sales.revenue-op.sales.cost)/op.sales.revenue*100):0}%</strong><ChevronRight size={16}/></button>}
   </div>
  </section>}
 </>
}
