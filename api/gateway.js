export const config={maxDuration:30};
import crypto from 'node:crypto';
const ALLOWED=new Set([
'auth.login','auth.logout','dashboard.get','analytics.get','billing.summary','knowledge.list','knowledge.add','knowledge.delete','assistant.chat',
'widget.chat','widget.history','widget.handoff','inbox.list','inbox.assignees','inbox.messages','inbox.reply','inbox.assign',
'tickets.list','tickets.create','tickets.update','settings.get','settings.save','team.list','team.accept','team.updateRole','team.remove'
]);
const json=(res,status,data)=>res.status(status).json(data);
export default async function handler(req,res){
 const origin=req.headers.origin||'';const allowedOrigins=(process.env.CORS_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
 if(origin&&allowedOrigins.length&&!allowedOrigins.includes(origin))return json(res,403,{ok:false,error:'Origin not allowed'});
 if(origin&&(!allowedOrigins.length||allowedOrigins.includes(origin)))res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Max-Age','600');res.setHeader('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.status(204).end();if(req.method!=='POST')return json(res,405,{ok:false,error:'Method not allowed'});
 const url=process.env.APPS_SCRIPT_URL,secret=process.env.APPS_SCRIPT_SHARED_SECRET;if(!url||!secret)return json(res,503,{ok:false,error:'API is not configured'});
 let p=req.body;if(typeof p==='string'){try{p=JSON.parse(p)}catch{return json(res,400,{ok:false,error:'Invalid JSON'})}}
 if(!p||Array.isArray(p)||typeof p!=='object'||!ALLOWED.has(p.action))return json(res,400,{ok:false,error:'Action is not available through the public gateway'});
 if(JSON.stringify(p).length>18000)return json(res,413,{ok:false,error:'Request is too large'});
 const ts=String(Date.now()),ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim().slice(0,80),signed={...p,_requestOrigin:origin,_requestIp:ip};const sig=crypto.createHmac('sha256',secret).update(ts+'.'+JSON.stringify(signed)).digest('base64');
 try{const upstream=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...signed,_gatewayTimestamp:ts,_gatewaySignature:sig}),redirect:'follow',signal:AbortSignal.timeout(25000)});const raw=await upstream.text();let data;try{data=JSON.parse(raw)}catch{return json(res,502,{ok:false,error:'Backend returned an invalid response'})}return json(res,upstream.ok?200:upstream.status,data)}catch{return json(res,502,{ok:false,error:'Backend is temporarily unavailable'})}
}
