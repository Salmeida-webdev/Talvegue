const origin="https://talveguelmx.netlify.app";
const upstream="https://talvegue-api.segundolmx.workers.dev";
export default async function api(request) {
  const url=new URL(request.url);
  const error=(status,message)=>Response.json({error:message},{status,headers:{"Cache-Control":"no-store"}});
  if(url.origin!==origin || (request.method==="POST" && request.headers.get("origin")!==origin))
    return error(403,"Origem inválida.");
  let path=url.pathname;
  if(path.startsWith("/.netlify/functions/api/"))path="/api/"+path.slice("/.netlify/functions/api/".length);
  if(!path.startsWith("/api/")||!["GET","POST"].includes(request.method))return error(404,"Rota não encontrada.");
  if(Number(request.headers.get("content-length")||0)>6*1024*1024)return error(413,"Solicitação muito grande.");
  const headers=new Headers();
  for(const name of ["content-type","cookie","accept","origin"]) {
    const value=request.headers.get(name);if(value)headers.set(name,value);
  }
  try {
    const body=request.method==="POST"?await request.arrayBuffer():undefined;
    if(body && body.byteLength>6*1024*1024)return error(413,"Solicitação muito grande.");
    const response=await fetch(new URL(path+url.search,upstream),{
      method:request.method,headers,body,redirect:"error",signal:AbortSignal.timeout(55000)
    });
    const out=new Headers();
    for(const name of ["content-type","content-disposition","set-cookie","x-content-type-options","retry-after"]) {
      const value=response.headers.get(name);if(value)out.set(name,value);
    }
    out.set("Cache-Control","no-store");
    out.set("X-Content-Type-Options","nosniff");
    return new Response(response.body,{status:response.status,headers:out});
  } catch {return error(502,"A API financeira está indisponível. Tente novamente.");}
}
