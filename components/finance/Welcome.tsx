"use client";
import {useState} from "react";
import {ArrowRight,ArrowUpRight,LockKeyhole,X,Check,ChartNoAxesCombined,ShieldCheck,Sparkles,Menu,MoveRight,Activity} from "lucide-react";
import {LandingDetails} from "./LandingDetails";
import {profiles,demoPassword} from "../../lib/finance/seed";

export function Brand({dark=false}:{dark?:boolean}){
 return <span className={"brand "+(dark?"brand-dark":"")}><img src="/mark.svg" alt="" width="43" height="43"/><span>Talvegue</span></span>
}
export function Footer(){return <footer className="footer"><span>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</span><span>DEMO</span></footer>}

const stories=[
 {name:"Visão financeira",tag:"01 / FLUXO",title:"O caixa em perspectiva.",text:"Acompanhe saldos, entradas e saídas por empresa. Explore períodos e projete o caixa com cenários ajustáveis.",image:"strata",icon:ChartNoAxesCombined},
 {name:"Inteligência",tag:"02 / ANÁLISE",title:"Decisões com contexto.",text:"Revise classificações justificadas e consulte o copiloto com fontes vinculadas aos registros financeiros.",image:"glass",icon:Sparkles},
 {name:"Governança",tag:"03 / CONTROLE",title:"Cada decisão rastreável.",text:"Concilie movimentações, acompanhe aprovações e consulte o histórico de decisões em um só lugar.",image:"approval",icon:ShieldCheck}
];
const scenarios=[
 {name:"Fluxo de caixa",value:"R$ 184.320",delta:"+12,8%",values:[28,39,34,51,46,61,53,67,62,81,72,88]},
 {name:"Recebimentos",value:"R$ 246.800",delta:"+18,4%",values:[27,33,48,41,53,49,65,59,73,68,84,92]},
 {name:"Despesas",value:"R$ 62.480",delta:"−4,2%",values:[65,58,69,52,61,48,55,42,50,37,43,32]}
];
function Preview(){
 const [selected,setSelected]=useState(0);const s=scenarios[selected];
 const pts=s.values.map((v,i)=>[10+i*330/11,112-v*.94]);
 const path=pts.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join(" ");
 return <div className="hero-visual">
  <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/>
  <div className="preview-card">
   <div className="preview-head"><span className="preview-icon"><Activity size={20}/></span><div><small>VISÃO FINANCEIRA</small><b>Indicadores</b></div><span className="preview-live"><i/> 12 meses</span></div>
   <div className="preview-metric"><div><small>{s.name}</small><strong>{s.value}</strong></div><span>{s.delta} <ArrowUpRight size={14}/></span></div>
   <svg className="preview-chart" viewBox="0 0 350 124" role="img" aria-label={"Tendência ilustrativa de "+s.name}>
    <defs><linearGradient id="previewFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#d9ef65" stopOpacity=".34"/><stop offset="1" stopColor="#d9ef65" stopOpacity="0"/></linearGradient></defs>
    {[22,52,82,112].map(y=><line key={y} x1="10" x2="340" y1={y} y2={y} stroke="#ffffff25" strokeDasharray="3 5"/>)}
    <path d={path+" L340 112 L10 112 Z"} fill="url(#previewFill)"/><path d={path} fill="none" stroke="#d9ef65" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round"/>
    <circle cx={pts[11][0]} cy={pts[11][1]} r="5" fill="#d9ef65" stroke="#39263c" strokeWidth="2"/>
   </svg>
   <div className="preview-tabs" aria-label="Indicadores ilustrativos">{scenarios.map((x,i)=><button key={x.name} aria-pressed={i===selected} onClick={()=>setSelected(i)}>{x.name}</button>)}</div>
  </div>
  <div className="visual-caption"><span/> CENÁRIO ILUSTRATIVO</div>
 </div>
}
export function Welcome({onLogin}:{onLogin:(email:string,password:string)=>Promise<void>}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(0),[email,setEmail]=useState(profiles[0].email),[password,setPassword]=useState(demoPassword),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[menu,setMenu]=useState(false),[story,setStory]=useState(0);
 const launch=()=>{void import("./Workspace").catch(()=>{});setOpen(true);setErr("");setMenu(false)};const s=stories[story];const Icon=s.icon;
 return <div className="welcome">
  <header className="welcome-nav"><a href="#inicio" aria-label="Talvegue, início"><Brand dark/></a><button className="mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><Menu/></button>
   <nav className={menu?"nav-open":""}><a href="#solucao" onClick={()=>setMenu(false)}>A plataforma</a><a href="#recursos" onClick={()=>setMenu(false)}>Recursos</a><a href="#jornada" onClick={()=>setMenu(false)}>Jornada</a><a href="#perfis" onClick={()=>setMenu(false)}>Perfis</a><button className="nav-access" onClick={launch}><LockKeyhole size={16}/> Acessar painel</button></nav></header>
  <main id="inicio">
   <section className="welcome-hero">
    <div className="hero-landscape" aria-hidden="true"/>
    <div className="hero-inner">
     <div className="welcome-copy"><span className="hero-kicker"><i/> GESTÃO FINANCEIRA MULTIEMPRESA</span>
      <h1>O financeiro em <em>movimento.</em></h1>
      <p>Conecte caixa, operação e inteligência para acompanhar cada decisão financeira.</p>
      <div className="hero-actions"><button className="lime-btn" onClick={launch}>Acessar painel <ArrowRight size={19}/></button><a href="#solucao">Explorar a plataforma <ArrowUpRight size={17}/></a></div>
     </div>
     <Preview/>
    </div>
    <div className="hero-foot"><span>CAIXA</span><i/><span>CONCILIAÇÃO</span><i/><span>INTELIGÊNCIA</span><i/><span>GOVERNANÇA</span></div>
   </section>
   <section id="solucao" className="welcome-section">
    <div className="section-intro"><span className="eyebrow">A PLATAFORMA</span><h2>Da movimentação à decisão.</h2><p>Explore as áreas que conectam a rotina financeira à visão estratégica.</p></div>
    <div className="story-layout">
     <div className="story-tabs" aria-label="Áreas da plataforma">{stories.map((x,i)=><button key={x.name} aria-pressed={story===i} onClick={()=>setStory(i)}><x.icon size={21}/><span>{x.name}</span><ArrowUpRight size={17}/></button>)}</div>
     <article className="story-panel" style={{backgroundImage:"linear-gradient(90deg,rgba(30,16,34,.94),rgba(30,16,34,.72) 48%,rgba(30,16,34,.08)),url(/media/"+s.image+".webp)"}}>
      <span className="story-tag"><Icon size={16}/> {s.tag}</span><h3>{s.title}</h3><p>{s.text}</p>
     </article>
    </div>
   </section>
   <LandingDetails onAccess={launch}/>
   <section className="welcome-cta"><div><span className="eyebrow">TALVEGUE</span><h2>Explore o painel financeiro.</h2></div><button className="lime-btn" onClick={launch}>Acessar painel <MoveRight size={18}/></button></section>
  </main><Footer/>
  {open&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setOpen(false)}}>
   <section className="modal login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title">
    <button className="close-btn" onClick={()=>setOpen(false)} aria-label="Fechar"><X size={20}/></button>
    <span className="eyebrow">ACESSO AO PAINEL</span><h2 id="login-title">Escolha um perfil</h2><p className="muted">Selecione um perfil para preencher as credenciais de acesso.</p>
    <div className="profile-grid">{profiles.map((p,i)=><button key={p.id} className={selected===i?"selected":""} onClick={()=>{setSelected(i);setEmail(p.email);setPassword(demoPassword);setErr("")}}><span>{p.role}</span>{selected===i&&<Check size={15}/>}</button>)}</div>
    <form onSubmit={async e=>{e.preventDefault();setBusy(true);setErr("");try{await onLogin(email,password);setOpen(false)}catch(e:any){setErr(e.message)}finally{setBusy(false)}}}>
     <label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
     <label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>
     {err&&<p className="error">{err}</p>}<button className="primary full" disabled={busy}>{busy?"Preparando acesso…":"Entrar no painel"} <ArrowRight size={17}/></button>
    </form>
   </section>
  </div>}
 </div>
}
