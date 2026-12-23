import {LayoutDashboard,Landmark,ArrowUpRight,ArrowDownLeft,RefreshCw,Files,ShieldCheck,Sparkles,ShoppingBag,Boxes,CalendarCheck,ChartNoAxesCombined,History,Settings2,Building2,Users,FolderOpen,Layers3,Tags,Target,Wallet,Package,FileText,BookOpen,MessageCircle,Activity,ClipboardCheck} from "lucide-react";
export const icons:any={overview:LayoutDashboard,account:Landmark,pay:ArrowUpRight,receive:ArrowDownLeft,statement:RefreshCw,document:Files,approval:ShieldCheck,suggestion:Sparkles,copilot:Sparkles,sale:ShoppingBag,product:Boxes,closing:CalendarCheck,reports:ChartNoAxesCombined,audit:History,settings:Settings2,company:Building2,user:Users,ledger:Activity,alert:ClipboardCheck,category:Tags,center:Target,customer:Users,supplier:FolderOpen,rule:Layers3,flow:Wallet,stock:Package,files:FileText,guide:BookOpen,chat:MessageCircle};
export const modules:Record<string,{label:string;kind:string;desc:string;group:string;direction?:string}>={
 overview:{label:"Visão geral",kind:"ledger",desc:"Panorama financeiro da empresa",group:""},
 account:{label:"Contas bancárias",kind:"account",desc:"Saldos e movimentações por conta",group:"Financeiro"},
 pay:{label:"Contas a pagar",kind:"entry",direction:"out",desc:"Despesas, vencimentos e pagamentos",group:"Financeiro"},
 receive:{label:"Contas a receber",kind:"entry",direction:"in",desc:"Receitas, parcelas e inadimplência",group:"Financeiro"},
 ledger:{label:"Movimentações",kind:"ledger",desc:"Histórico financeiro realizado",group:"Financeiro"},
 statement:{label:"Conciliação",kind:"statement",desc:"Extratos e correspondências bancárias",group:"Financeiro"},
 document:{label:"Documentos",kind:"document",desc:"Central de documentos fiscais",group:"Financeiro"},
 approval:{label:"Aprovações",kind:"approval",desc:"Solicitações e decisões financeiras",group:"Governança"},
 suggestion:{label:"Classificações IA",kind:"suggestion",desc:"Sugestões justificadas para revisão",group:"Governança"},
 alert:{label:"Inconsistências",kind:"alert",desc:"Alertas e investigação de divergências",group:"Governança"},
 copilot:{label:"Copiloto",kind:"",desc:"Consulte os dados financeiros",group:"Governança"},
 sale:{label:"Vendas",kind:"sale",desc:"Pedidos e receitas vinculadas",group:"Operação"},
 product:{label:"Estoque",kind:"product",desc:"Produtos, custos e reposição",group:"Operação"},
 customer:{label:"Clientes",kind:"customer",desc:"Cadastro de clientes",group:"Operação"},
 supplier:{label:"Fornecedores",kind:"supplier",desc:"Cadastro de fornecedores",group:"Operação"},
 flow:{label:"Fluxo de caixa",kind:"ledger",desc:"Realizado, previsto e cenários",group:"Análise"},
 reports:{label:"Relatórios",kind:"",desc:"Demonstrativos e exportações",group:"Análise"},
 closing:{label:"Fechamento",kind:"closing",desc:"Checklist e bloqueio de períodos",group:"Análise"},
 audit:{label:"Auditoria",kind:"",desc:"Trilha de decisões e alterações",group:"Análise"},
 settings:{label:"Configurações",kind:"",desc:"Cadastros e regras da empresa",group:"Análise"},
};
export const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((Number(v)||0)/100);
export const fmtDate=(v:string)=>v?new Date(v.slice(0,10)+"T12:00:00").toLocaleDateString("pt-BR"):"—";
export const isoToday=()=>new Date().toISOString().slice(0,10);
export const monthLabel=(v:string)=>new Date(v+"-01T12:00:00").toLocaleDateString("pt-BR",{month:"short"}).replace(".","");
export async function api(path:string,body?:any,method?:string){
 const signal=AbortSignal.timeout(path==="login"?90000:path==="me"?8000:45000);
 const res=await fetch("/api/"+path,body===undefined?{cache:"no-store",signal}:{method:method||"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal});
 const data=await res.json() as any;if(!res.ok)throw new Error(data.error||"Falha na solicitação.");return data;
}
