import {handle} from "../lib/finance/service";

type ApiEnv = {APP_ORIGIN: string};
export default {
  async fetch(req:Request,env:ApiEnv) {
    const url=new URL(req.url);
    if(!env.APP_ORIGIN || !url.pathname.startsWith("/api/"))
      return new Response("Not found",{status:404});
    if(req.method==="POST" && req.body) {
      const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
      while(true){const {done,value}=await reader.read();if(done)break;
        size+=value.byteLength;if(size>6*1024*1024){await reader.cancel();return new Response("Payload too large",{status:413})}
        chunks.push(value);
      }
      const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length}
      req=new Request(req,{body});
    }
    // All data routes require a valid session and company membership.
    // POST requests also require the exact browser origin.
    return handle(req,{appOrigin:env.APP_ORIGIN,allowSeed:false});
  }
};
