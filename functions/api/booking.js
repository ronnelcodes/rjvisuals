import { autoReply, firstName, niceDate, niceTime } from './_reply.mjs';
const SESSIONS={foundation:"Family, Foundation",generation:"Family, Generation",legacy:"Family, Legacy",vibe:"Personal Brand and Pride, Vibe",iconic:"Personal Brand and Pride, Iconic",luxe:"Personal Brand and Pride, Luxe"};
export async function onRequestPost(context){
  const {request,env}=context;
  const form=await request.formData();
  if(form.get("bot-field")) return Response.redirect(new URL("/thank-you.html",request.url),303);
  const get=n=>String(form.get(n)||"").trim();
  const data={first_name:get("first-name"),last_name:get("last-name"),email:get("email"),phone:get("phone"),session:get("session"),date:get("date"),time:get("time"),location:get("location"),message:get("message")};
  if(!data.first_name||!data.last_name||!data.email||!data.phone||!data.session||!data.date||!data.time||!data.location) return new Response("Missing required fields.",{status:400});
  const token=form.get("cf-turnstile-response");
  const verify=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({secret:env.TURNSTILE_SECRET_KEY,response:token})});
  const result=await verify.json().catch(()=>({}));
  if(!result.success) return new Response("Security check failed. Please go back and try again.",{status:400});
  await env.CONTACT_DB.prepare("CREATE TABLE IF NOT EXISTS rjvisuals_bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, first_name TEXT, last_name TEXT, email TEXT, phone TEXT, session TEXT, date TEXT, time TEXT, location TEXT, message TEXT, email_status TEXT)").run();
  const inserted=await env.CONTACT_DB.prepare("INSERT INTO rjvisuals_bookings (created_at,first_name,last_name,email,phone,session,date,time,location,message) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(new Date().toISOString(),data.first_name,data.last_name,data.email,data.phone,data.session,data.date,data.time,data.location,data.message).run();
  let status="not sent";
  try{
    const res=await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/sending/send`,{method:"POST",headers:{Authorization:`Bearer ${env.CF_EMAIL_API_TOKEN}`,"Content-Type":"application/json"},body:JSON.stringify({from:env.EMAIL_FROM,to:env.NOTIFY_EMAIL,subject:`RJ Visuals booking request: ${data.first_name} ${data.last_name}`,text:Object.entries(data).map(([k,v])=>`${k}: ${v}`).join("\n")})});
    status=`${res.status} ${(await res.text()).slice(0,300)}`;
  }catch(e){status=String(e)}
  await env.CONTACT_DB.prepare("UPDATE rjvisuals_bookings SET email_status=? WHERE id=?").bind(status,inserted.meta.last_row_id).run();
  const send=autoReply(env,{db:env.CONTACT_DB,table:"rjvisuals_bookings",to:data.email,first:firstName(data.first_name),address:"hello@rjvisuals.online",who:"me",brand:"RJ Visuals",site:"https://www.rjvisuals.online/",subject:"I’ve got your session request",dark:"#293B46",accent:"#B66A50",ink:"#252525",pale:"#F8F4EE",sign:"Ronnel, RJ Visuals",
    lines:["Thank you for asking me to photograph you. I have your request.","Your date isn’t booked yet. I’ll check it and write back with availability. Once it’s approved, the 25% deposit and a signed agreement confirm your session.","If a detail changes, just reply to this email."],
    rows:[["Session",SESSIONS[data.session]],["Preferred date",niceDate(data.date)],["Preferred time",niceTime(data.time)]]});
  if(context.waitUntil)context.waitUntil(send);else await send;
  return Response.redirect(new URL("/thank-you.html",request.url),303);
}
