import { DurableObject } from "cloudflare:workers";
const zone="America/Bogota";
const day=t=>new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(t));
export class VisitCounter extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.sql=ctx.storage.sql;this.sql.exec("CREATE TABLE IF NOT EXISTS counts (hour INTEGER PRIMARY KEY, day TEXT NOT NULL, visits INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0)");}
 async fetch(request){
  const {event,time}=await request.json();
  const hour=Math.floor(time/3600000);
  if(event==="visit"||event==="amazon_click"){
   this.sql.exec("INSERT INTO counts(hour,day,visits,clicks) VALUES(?,?,?,?) ON CONFLICT(hour) DO UPDATE SET visits=visits+excluded.visits, clicks=clicks+excluded.clicks",hour,day(time),event==="visit"?1:0,event==="amazon_click"?1:0);
   return new Response("OK");
  }
  const total=this.sql.exec("SELECT COALESCE(SUM(visits),0) AS n FROM counts WHERE hour < ?",hour).one().n;
  const today=this.sql.exec("SELECT COALESCE(SUM(visits),0) AS n, COALESCE(SUM(clicks),0) AS clicks FROM counts WHERE day=? AND hour < ?",day(time),hour).one();
  const last=this.sql.exec("SELECT COALESCE(SUM(visits),0) AS n FROM counts WHERE hour=?",hour-1).one().n;
  return Response.json({total,today:today.n,clicks:today.clicks,last});
 }
}
const counter=(env,event,time)=>env.COUNTER.get(env.COUNTER.idFromName("global")).fetch("https://internal/",{method:"POST",body:JSON.stringify({event,time})});
export default {
 async fetch(request,env){
  const origin="https://ajcnazar.github.io";
  const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store"};
  if(request.method==="GET")return new Response("DrawAndFill Analytics Online - hourly");
  if(request.headers.get("Origin")!==origin)return new Response("Forbidden",{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers});
  try{
   const limit=await env.NOTIFY_LIMIT.limit({key:"global"});
   if(!limit.success)return new Response("Rate limited",{status:429,headers});
   const body=await request.text();
   if(body.length>256)return new Response("Invalid",{status:400,headers});
   const {event,book}=JSON.parse(body);
   if(event!=="visit"&&!(event==="amazon_click"&&["B0HSJCWQ61","B0HSKW3LLR","B0HSQGY3Q5","B0HSR1GF47"].includes(book)))return new Response("Invalid",{status:400,headers});
   const result=await counter(env,event,Date.now());
   return new Response(result.ok?"OK":"Error",{status:result.ok?200:502,headers});
  }catch{return new Response("Error",{status:500,headers});}
 },
 async scheduled(controller,env){
  const time=controller.scheduledTime;
  const response=await counter(env,"report",time);
  if(!response.ok)throw new Error("Counter unavailable");
  const s=await response.json();
  const date=new Date(time).toLocaleString("es-CO",{timeZone:zone});
  const message=["📊 DrawAndFill Analytics",date,"","Visitas totales: "+s.total,"Visitas de hoy: "+s.today,"Visitas última hora: "+s.last,"Clics Amazon hoy: "+s.clicks].join("\n");
  const sent=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:message})});
  if(!sent.ok)throw new Error("Telegram delivery failed: "+sent.status);
 }
};