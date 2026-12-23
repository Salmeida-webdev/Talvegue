"use client";
import {useEffect,useState,type ComponentType} from "react";
import {Welcome} from "./Welcome";
import {api} from "../../lib/finance/ui";

const hint="talvegue-session-hint";
function sessionHint(value?:boolean){try{if(value===true)localStorage.setItem(hint,"1");else if(value===false)localStorage.removeItem(hint);return localStorage.getItem(hint)==="1"}catch{return false}}
type Session={data:any; Workspace:ComponentType<{initialMe:any;onLogout:()=>void}>};
export function FinanceApp(){
 const [session,setSession]=useState<Session|null>(null);
 useEffect(()=>{
  let active=true;
  if(!sessionHint())return()=>{active=false};
  api("me").then(async data=>{
   const {Workspace}=await import("./Workspace");
   if(active)setSession({data,Workspace});
  }).catch(()=>{sessionHint(false)});
  return()=>{active=false};
 },[]);
 async function login(email:string,password:string){
  const [_,module]=await Promise.all([api("login",{email,password}),import("./Workspace")]);
  const data=await api("me");
  sessionHint(true);setSession({data,Workspace:module.Workspace});
 }
 if(!session)return <Welcome onLogin={login}/>;
 const Workspace=session.Workspace;
 return <Workspace initialMe={session.data} onLogout={()=>{sessionHint(false);setSession(null)}}/>;
}
