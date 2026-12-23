export default async function security(request:Request,context:{next:()=>Promise<Response>}) {
  const response=await context.next();
  const headers=new Headers(response.headers);
  headers.set("X-Content-Type-Options","nosniff");
  headers.set("Referrer-Policy","strict-origin-when-cross-origin");
  headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  headers.set("X-Frame-Options","DENY");
  if(!headers.get("content-type")?.includes("text/html"))return new Response(response.body,{status:response.status,headers});
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  const html=(await response.text()).replace(/<script\b([^>]*?)\bsrc="(\/assets\/[^"]+\.js)"([^>]*)><\/script>/g,
    (_match,pre,src,post)=>`<script${pre}src="${src}"${post} nonce="${nonce}"></script>`);
  headers.set("Content-Security-Policy",`default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic' 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`);
  headers.set("Cache-Control","no-store");
  for(const name of ["content-length","etag","content-encoding"])headers.delete(name);
  return new Response(html,{status:response.status,headers});
}
