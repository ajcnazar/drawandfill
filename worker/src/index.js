export default {
 async fetch(request, env) {
  const origin = "https://ajcnazar.github.io";
  const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store"};
  if(request.method==="GET") return new Response("DrawAndFill Analytics Online");
  if(request.headers.get("Origin")!==origin) return new Response("Forbidden",{status:403});
  if(request.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(request.method!=="POST") return new Response("Method not allowed",{status:405,headers});
  try {
   const limit=await env.NOTIFY_LIMIT.limit({key:"global"});
   if(!limit.success) return new Response("Rate limited",{status:429,headers});
   const body=await request.text();
   if(body.length>256) return new Response("Invalid",{status:400,headers});
   const {event,book}=JSON.parse(body);
   const books={B0HSJCWQ61:"Navidad con Dinosaurios",B0HSKW3LLR:"Camiones de Navidad",B0HSQGY3Q5:"Mi Primer Libro de Navidad",B0HSR1GF47:"Camiones y Vehículos"};
   if(event!=="visit" && !(event==="amazon_click" && Object.hasOwn(books,book))) return new Response("Invalid",{status:400,headers});
   const date=new Date().toLocaleString("es-CO",{timeZone:"America/Bogota"});
   const message=(event==="visit"?"Nueva visita a DrawAndFill":"Clic hacia Amazon: "+books[book])+"\n"+date;
   const result=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:message})});
   return new Response(result.ok?"OK":"Delivery failed",{status:result.ok?200:502,headers});
  } catch {return new Response("Error",{status:500,headers});}
 }
};