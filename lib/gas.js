import crypto from 'node:crypto';
export async function gas(action,data={},timeoutMs=22000){
  const secret=process.env.APPS_SCRIPT_SHARED_SECRET,url=process.env.APPS_SCRIPT_URL;
  if(!secret||!url)throw new Error('Backend is not configured');
  const payload={action,...data};
  const ts=String(Date.now());
  const signature=crypto.createHmac('sha256',secret).update(ts+'.'+JSON.stringify(payload)).digest('base64');
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,_gatewayTimestamp:ts,_gatewaySignature:signature}),redirect:'follow',signal:AbortSignal.timeout(timeoutMs)});
  const raw=await response.text();let result;
  try{result=JSON.parse(raw)}catch{throw new Error('Apps Script returned an invalid response')}
  if(!response.ok||!result.ok)throw new Error(result.error||'Backend request failed');
  return result;
}
export function bearer(req){return String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim()}
export async function sendEmail({to,subject,html,text}){
  const key=process.env.RESEND_API_KEY,from=process.env.EMAIL_FROM;
  if(!key||!from)throw new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM.');
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to,subject,html,text}),signal:AbortSignal.timeout(15000)});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||d.name||'Email could not be sent');return d;
}
