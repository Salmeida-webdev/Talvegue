"use client";
import {useState} from "react";
import {ArrowDownLeft,ArrowUpRight,ArrowRight,BarChart3,Boxes,CheckCircle2,FileText,Landmark,LockKeyhole,MessagesSquare,Network,RefreshCw,ShieldCheck,Sparkles,Users,Wallet,ChevronDown,Plus,Minus} from "lucide-react";
import {profiles} from "../../lib/finance/seed";

const features=[
 {icon:Wallet,number:"01",title:"Caixa e contas",text:"Acompanhe o saldo por conta e os valores a pagar e receber.",items:["Lançamentos únicos, parcelados e recorrentes","Baixas parciais e transferências simuladas","Projeções de 30, 60 e 90 dias"]},
 {icon:RefreshCw,number:"02",title:"Conciliação bancária",text:"Compare extratos importados com as movimentações internas.",items:["Importação OFX, CSV, Excel e PDF com texto","Correspondência automática por conta, valor e data","Revisão, conciliação parcial e estorno"]},
 {icon:FileText,number:"03",title:"Documentos fiscais",text:"Centralize arquivos e associe documentos aos lançamentos.",items:["Leitura de XML e armazenamento de PDF","Extração de dados disponíveis no XML","Identificação de arquivos duplicados"]},
 {icon:ShieldCheck,number:"04",title:"Aprovações",text:"Acompanhe solicitações e decisões por responsável.",items:["Limites de aprovação por empresa","Segregação entre solicitante e aprovador","Mensagens e decisões no simulador interno"]},
 {icon:Boxes,number:"05",title:"Vendas e estoque",text:"Conecte pedidos, produtos e contas a receber.",items:["Orçamentos, descontos e vendas parceladas","Atualização de estoque e recebíveis","Inventário, depósitos e devoluções"]},
 {icon:Sparkles,number:"06",title:"Copiloto financeiro",text:"Consulte dados e revise sugestões de classificação.",items:["Respostas baseadas em registros autorizados","Classificador local com justificativas","Revisão humana antes de alterações"]}
];
const steps=[
 {title:"Saldo inicial",detail:"A conta operacional começa com R$ 10.000,00.",amount:10000,delta:10000},
 {title:"Recebimento de cliente",detail:"A entrada de R$ 5.000,00 aumenta o caixa disponível.",amount:15000,delta:5000},
 {title:"Pagamento de fornecedor",detail:"A saída de R$ 1.200,00 reduz o saldo da conta.",amount:13800,delta:-1200},
 {title:"Despesa de energia",detail:"O pagamento de R$ 350,00 é registrado na operação.",amount:13450,delta:-350},
 {title:"Tarifa bancária",detail:"Após a tarifa de R$ 50,00, o saldo chega a R$ 13.400,00.",amount:13400,delta:-50}
];
const roleInfo=[
 "Gerencia empresas e os vínculos de acesso dos usuários.",
 "Configura acessos, empresas e políticas de aprovação.",
 "Revisa solicitações e acompanha resultados financeiros.",
 "Importa extratos, classifica e concilia movimentações.",
 "Consulta documentos, demonstrativos e exportações.",
 "Investiga registros e decisões com acesso de consulta.",
 "Administra produtos e acompanha vendas e movimentações de estoque."
];
const questions=[
 ["Como funciona o acesso por empresa?","Cada usuário possui vínculos com empresas autorizadas. O servidor verifica o vínculo e as permissões do módulo em cada operação."],
 ["Quais arquivos posso importar?","Extratos em OFX, CSV, Excel e PDF com texto selecionável. Na central de documentos, é possível armazenar XML e PDF. A extração depende do conteúdo do arquivo."],
 ["O copiloto altera dados sozinho?","As consultas usam registros disponíveis ao perfil. Para alterar dados, o usuário abre o módulo indicado e confirma a operação."],
 ["As transferências movimentam dinheiro real?","As transferências e aprovações deste ambiente são simuladas. Não há conexão bancária para executar pagamentos nem emissão fiscal junto à SEFAZ."],
 ["É possível revisar uma conciliação?","Sim. A central permite conferir correspondências, registrar conciliações parciais e estornar uma conciliação quando o período estiver aberto."],
 ["Como acompanho o fechamento?","O checklist registra a conferência do período. O fechamento bloqueia alterações financeiras abrangidas pelo controle e a reabertura exige justificativa."]
];
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n);
function CashJourney(){
 const [step,setStep]=useState(0);const s=steps[step];
 return <section id="jornada" className="cash-journey">
  <div className="landing-heading"><span className="eyebrow">EXEMPLO INTERATIVO</span><h2>Do extrato ao saldo final.</h2><p>Explore uma sequência de movimentações e veja como cada lançamento altera o caixa.</p></div>
  <div className="cash-layout"><div className="cash-display" aria-live="polite">
   <span className="story-tag"><Landmark size={17}/> CONTA OPERACIONAL</span>
   <small>Saldo após a etapa {step+1} de {steps.length}</small><strong>{money(s.amount)}</strong>
   <div className="cash-bars" aria-hidden="true">{steps.map((x,i)=><div key={x.title} className={i<=step?"lit":""}><i style={{height:(x.amount/15000*100)+"%"}}/><span>{i+1}</span></div>)}</div>
   <div className="cash-change">{step===0?<Wallet size={17}/>:s.delta>0?<ArrowDownLeft size={17}/>:<ArrowUpRight size={17}/>} {step===0?"Saldo de abertura":(s.delta>0?"+ ":"− ")+money(Math.abs(s.delta))}</div>
  </div><div className="cash-steps">
   {steps.map((x,i)=><button key={x.title} aria-pressed={step===i} onClick={()=>setStep(i)}><span className="cash-step-num">{i<step?<CheckCircle2 size={17}/>:String(i+1).padStart(2,"0")}</span><span><b>{x.title}</b>{step===i&&<small>{x.detail}</small>}</span></button>)}
   <div className="step-controls"><button className="secondary" disabled={step===0} onClick={()=>setStep(step-1)}>Anterior</button><button className="primary" onClick={()=>setStep(step===steps.length-1?0:step+1)}>{step===steps.length-1?"Reiniciar":"Próxima etapa"} <ArrowRight size={16}/></button></div>
  </div></div>
 </section>
}
function Roles(){
 const [role,setRole]=useState(0);
 return <section id="perfis" className="roles-section">
  <div className="landing-heading"><span className="eyebrow">ACESSOS</span><h2>Uma visão para cada função.</h2><p>Selecione um perfil e conheça sua atuação na plataforma.</p></div>
  <div className="roles-layout"><div className="roles-list" aria-label="Perfis de acesso">{profiles.map((p,i)=><button key={p.id} aria-pressed={i===role} onClick={()=>setRole(i)}>{p.role}<ArrowRight size={15}/></button>)}</div>
   <article className="role-detail"><span className="role-symbol"><Users size={28}/></span><span className="eyebrow">PERFIL {String(role+1).padStart(2,"0")}</span><h3>{profiles[role].role}</h3><p>{roleInfo[role]}</p><div className="role-note"><LockKeyhole size={17}/> Acesso conforme empresa e permissões atribuídas.</div></article>
  </div>
 </section>
}
export function LandingDetails({onAccess}:{onAccess:()=>void}){
 return <>
  <section id="recursos" className="capabilities-section">
   <div className="landing-heading"><span className="eyebrow">RECURSOS DA PLATAFORMA</span><h2>O que você pode fazer.</h2><p>Explore os módulos e abra cada área para conhecer os fluxos disponíveis.</p></div>
   <div className="capability-grid">{features.map(({icon:I,number,title,text,items})=><details className="capability" key={title}>
    <summary><span className="cap-icon"><I size={23}/></span><span className="cap-number">{number}</span><h3>{title}</h3><p>{text}</p><span className="cap-expand"><Plus size={16}/> <span className="cap-show">Ver recursos</span><span className="cap-hide">Ocultar recursos</span></span></summary>
    <ul>{items.map(item=><li key={item}><CheckCircle2 size={15}/><span>{item}</span></li>)}</ul>
   </details>)}</div>
  </section>
  <CashJourney/>
  <Roles/>
  <section className="control-section"><div className="control-image" aria-hidden="true"/><div className="control-copy">
   <span className="eyebrow">CONTROLE E RASTREABILIDADE</span><h2>Decisões com histórico.</h2>
   <p>O Talvegue registra ações e permite consultar decisões financeiras por empresa. Aprovações exigem responsáveis distintos quando a política determina dupla aprovação.</p>
   <div className="control-points"><span><Network size={19}/> Isolamento por empresa</span><span><MessagesSquare size={19}/> Aprovações registradas</span><span><BarChart3 size={19}/> Relatórios por período</span></div>
   <button className="secondary" onClick={onAccess}>Explorar o painel <ArrowRight size={16}/></button>
  </div></section>
  <section id="duvidas" className="faq-section">
   <div className="landing-heading"><span className="eyebrow">PERGUNTAS FREQUENTES</span><h2>Antes de começar.</h2><p>Respostas sobre os principais fluxos e limites do ambiente.</p></div>
   <div className="faq-list">{questions.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}</div>
  </section>
 </>
}
