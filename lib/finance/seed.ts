export const profiles = [
  {id:"owner", name:"Marina Costa", role:"Proprietário da plataforma", email:"proprietario@talvegue.demo"},
  {id:"admin", name:"Rafael Moura", role:"Administrador empresarial", email:"administrador@talvegue.demo"},
  {id:"manager", name:"Helena Duarte", role:"Gestor financeiro", email:"gestor@talvegue.demo"},
  {id:"analyst", name:"Lucas Nunes", role:"Analista financeiro", email:"analista@talvegue.demo"},
  {id:"accountant", name:"Clara Ribeiro", role:"Contador", email:"contador@talvegue.demo"},
  {id:"auditor", name:"Pedro Lima", role:"Auditor", email:"auditor@talvegue.demo"},
  {id:"stock", name:"João Vieira", role:"Operador de estoque", email:"estoque@talvegue.demo"},
];
export const demoPassword = "Talvegue@2026";
export const companies = [
  {id:"c1",name:"Distribuidora Central",sector:"Distribuição",group:"Grupo Horizonte"},
  {id:"c2",name:"Agência Vértice",sector:"Marketing",group:"Grupo Horizonte"},
  {id:"c3",name:"Oficina Norte",sector:"Serviços técnicos",group:"Grupo Horizonte"}
];
export async function hash(s:string) {
  const buf = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,"0")).join("");
}
export type Item = {id:string;company_id:string;kind:string;title:string;amount:number;date:string;status:string;category:string;ref_id:string;data:Record<string,any>;unique_key:string};
const categories=["Receita de vendas","Serviços prestados","Despesas operacionais","Despesas administrativas","Despesas financeiras","Aquisição de estoque"];
const iso=(d:Date)=>d.toISOString().slice(0,10);
const dateOffset=(days:number)=>{let d=new Date();d.setUTCDate(d.getUTCDate()+days);return iso(d)};
export async function ensureSeed(db:D1Database) {
  if (await db.prepare("SELECT value FROM settings WHERE key='seed_done'").first()) return;
  const now=Date.now();
  await db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('seed_lock',?)").bind(String(now)).run();
  const lock=await db.prepare("SELECT value FROM settings WHERE key='seed_lock'").first<{value:string}>();
  if (!lock || +lock.value!==now) {
    if (lock && now-Number(lock.value)>120000) {
      await db.prepare("DELETE FROM settings WHERE key='seed_lock' AND value=?").bind(lock.value).run();
    }
    throw new Error("A base demonstrativa está sendo preparada. Tente novamente em alguns segundos.");
  }
  try {
    const ph=await hash(demoPassword);
    let users=[...profiles,...Array.from({length:17},(_,i)=>({id:"u"+i,name:["Alice","Bruno","Daniela","Eduardo","Fernanda","Gabriel"][i%6]+" "+["Alves","Melo","Rocha"][i%3],role:profiles[1+i%6].role,email:"equipe"+i+"@talvegue.demo"}))];
    await db.batch([
      ...companies.map(c=>db.prepare("INSERT OR IGNORE INTO companies VALUES(?,?,?,?)").bind(c.id,c.name,c.sector,c.group)),
      ...users.map(u=>db.prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)").bind(u.id,u.name,u.email,u.role,ph)),
      ...users.flatMap((u,i)=>companies.filter((_,j)=>i===0 || j===0 || (i>=7 && (i+j)%2===0)).map(c=>db.prepare("INSERT OR IGNORE INTO memberships VALUES(?,?)").bind(u.id,c.id)))
    ]);
    const items:Item[]=[];
    const add=(c:string,kind:string,id:string,title:string,amount:number,date:string,status:string,category="",ref_id="",data:Record<string,any>={})=>{
      items.push({id,company_id:c,kind,title,amount,date,status,category,ref_id,data,unique_key:id});
    };
    const products=Array.from({length:250},(_,i)=>({id:"p"+i,c:"c"+(i%3+1),name:["Kit de suprimentos","Material técnico","Componente","Equipamento","Insumo"][i%5]+" "+String(i+1).padStart(3,"0"),price:8500+(i*1379)%44000,cost:4100+(i*631)%21000,stock:110}));
    const parties=["Comercial Nordeste","Aliança Distribuição","Mercado Aurora","Oficina Atlântica","Estúdio Norte","Casa Lima","Rede Pontal"];
    companies.forEach((c,ci)=>{
      for(let a=0;a<4;a++) add(c.id,"account",c.id+"a"+a,["Conta operacional","Reserva financeira","Carteira digital","Caixa físico"][a],0,dateOffset(-730),"Ativa","","",{opening:ci===0&&a===0?1000000:2500000+(ci+1)*1200000+a*350000,type:["Corrente","Investimento","Carteira","Caixa"][a]});
      for(let k=0;k<50;k++) add(c.id,"category",c.id+"cat"+k,categories[k%6]+(k>=6?" · "+(Math.floor(k/6)+1):""),0,dateOffset(0),"Ativa");
      for(let k=0;k<6;k++) add(c.id,"center",c.id+"cc"+k,["Operações","Administrativo","Comercial","Logística","Tecnologia","Projetos"][k],0,dateOffset(0),"Ativo");
      for(let k=0;k<100;k++) add(c.id,"customer",c.id+"cu"+k,parties[k%7]+" "+String(k+1).padStart(3,"0"),0,dateOffset(0),"Ativo");
      for(let k=0;k<50;k++) add(c.id,"supplier",c.id+"su"+k,parties[(k+2)%7]+" "+String(k+1).padStart(3,"0"),0,dateOffset(0),"Ativo");
    });
    for(let i=0;i<5000;i++){
      const c=companies[i%3].id, p=products.filter(x=>x.c===c)[Math.floor(i/3)%products.filter(x=>x.c===c).length], sale=i<800, incoming=sale||i%5<3;
      const amount=sale?p.price:12500+(i*7919)%780000;
      const date=i<4?dateOffset(0):dateOffset(-Math.floor((i*37)%720));
      const category=incoming?categories[i%2]:categories[2+i%4];
      const title=sale?"Venda · "+p.name:incoming?"Recebimento · "+parties[i%7]:["Energia elétrica","Serviços de operação","Fornecedor","Tarifa bancária"][i%4]+" · "+parties[i%7];
      const account=c+"a"+(c==="c1"?1+i%3:i%4);
      add(c,"entry","e"+i,title,amount,date,incoming?"Recebida":"Paga",category,account,{direction:incoming?"in":"out",settled:amount,center:c+"cc"+i%6,party:c+(incoming?"cu":"su")+i%(incoming?100:50),sale:sale?"s"+i:""});
      add(c,"ledger","l"+i,title,incoming?amount:-amount,date,"Realizado",category,"e"+i,{account,direction:incoming?"in":"out"});
      if(sale){p.stock--;add(c,"sale","s"+i,title,amount,date,"Concluída",category,"e"+i,{product:p.id,qty:1,cost:p.cost,price:p.price,customer:c+"cu"+i%100});}
    }
    const scenario=[
      ["Recebimento de cliente",500000,"Receita de vendas"],["Pagamento de fornecedor",-120000,"Aquisição de estoque"],
      ["Despesa de energia",-35000,"Despesas operacionais"],["Tarifa bancária",-5000,"Despesas financeiras"]
    ] as const;
    scenario.forEach(([title,amount,category],i)=>{
      const entry="demo-entry-"+i,ledger="demo-ledger-"+i,account="c1a0",date=dateOffset(0);
      add("c1","entry",entry,title,Math.abs(amount),date,amount>0?"Recebida":"Paga",category,account,{direction:amount>0?"in":"out",settled:Math.abs(amount)});
      add("c1","ledger",ledger,title,amount,date,"Realizado",category,entry,{account,direction:amount>0?"in":"out"});
      add("c1","statement","demo-statement-"+i,title,amount,date,"Correspondência sugerida",category,account,{source:"Cenário de demonstração",line:i+1});
      add("c1","suggestion","demo-suggestion-"+i,title,Math.abs(amount),date,"Pendente",category,ledger,{confidence:92,reason:"Descrição compatível com a categoria do lançamento."});
    });
    for(let i=0;i<120;i++){
      const c=companies[i%3].id,idx=1200+i, incoming=idx%5<3,amount=12500+(idx*7919)%780000;
      add(c,"statement","statement"+i,incoming?"Recebimento · "+parties[idx%7]:"Movimentação · "+parties[idx%7],incoming?amount:-amount,dateOffset(-Math.floor((idx*37)%720)),"Sem correspondência","",c+"a"+(c==="c1"?1+idx%3:idx%4),{source:"Extrato demonstrativo",line:i+1});
    }
    for(let i=0;i<2100;i++){
      const c=companies[i%3].id, incoming=i<1200, amount=18000+(i*6137)%650000, date=dateOffset((i%42)-9);
      const status=i%11===0&&!incoming?"Aguardando aprovação":"Em aberto";
      add(c,"entry","open"+i,(incoming?"Receita prevista · ":"Despesa prevista · ")+parties[i%7],amount,date,status,incoming?categories[0]:categories[2+i%4],c+"a"+i%4,{direction:incoming?"in":"out",settled:0,party:c+(incoming?"cu":"su")+i%(incoming?100:50),center:c+"cc"+i%6});
      if(!incoming&&i%11===0) add(c,"approval","ap"+i,"Aprovação · "+parties[i%7],amount,date,"Pendente","","open"+i,{level:1,requester:"analyst",expires:dateOffset(7)});
    }
    for(const p of products) add(p.c,"product",p.id,p.name,p.price,dateOffset(0),"Ativo","Produtos","",{sku:"TV-"+p.id,stock:p.stock,min:10,cost:p.cost,warehouse:"Principal"});
    for(let i=0;i<500;i++) add(companies[i%3].id,"document","doc"+i,"Documento demonstrativo "+String(i+1).padStart(4,"0"),15000+i*350,dateOffset(-i%90),"Vinculado","Fiscal","e"+i,{issuer:parties[i%7],tax:0,simulated:true});
    for(let i=0;i<80;i++) add(companies[i%3].id,"alert","alert"+i,["Possível duplicidade","Valor divergente","Documento ausente","Movimentação sem classificação"][i%4],12000+i*257,dateOffset(-i%30),"Pendente","Revisão","l"+i,{severity:i%3===0?"Alta":"Média",reason:"Registro demonstrativo sinalizado para conferência."});
    for(let i=0;i<60;i++) add(companies[i%3].id,"suggestion","sg"+i,"Classificação sugerida "+(i+1),25000+i*150,dateOffset(-i%20),"Pendente",categories[2+i%4],"l"+i,{confidence:i%5===0?58:92,reason:"Descrição compatível com o histórico da categoria."});
    const sql="INSERT OR IGNORE INTO items(id,company_id,kind,title,amount,date,status,category,ref_id,data,unique_key) SELECT json_extract(value,'$.id'),json_extract(value,'$.company_id'),json_extract(value,'$.kind'),json_extract(value,'$.title'),json_extract(value,'$.amount'),json_extract(value,'$.date'),json_extract(value,'$.status'),json_extract(value,'$.category'),json_extract(value,'$.ref_id'),json_extract(value,'$.data'),json_extract(value,'$.unique_key') FROM json_each(?)";
    let stmts=[];
    for(let i=0;i<items.length;i+=120){
      stmts.push(db.prepare(sql).bind(JSON.stringify(items.slice(i,i+120))));
      if(stmts.length===10){await db.batch(stmts);stmts=[]}
    }
    if(stmts.length)await db.batch(stmts);
    await db.prepare("INSERT OR REPLACE INTO settings VALUES('seed_done','1')").run();
  } finally {await db.prepare("DELETE FROM settings WHERE key='seed_lock' AND value=?").bind(String(now)).run()}
}
