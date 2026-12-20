export const config={maxDuration:60};
import crypto from 'node:crypto';
const PLANS={starter:{name:'Starter',amount:1499,currency:'KES'},growth:{name:'Growth',amount:3499,currency:'KES'},scale:{name:'Scale',amount:7999,currency:'KES'}};
async function gas(action,data={}){
 const secret=process.env.APPS_SCRIPT_SHARED_SECRET,url=process.env.APPS_SCRIPT_URL;if(!secret||!url)throw new Error('Backend not configured');
 const p={action,...data},ts=String(Date.now()),sig=crypto.createHmac('sha256',secret).update(ts+'.'+JSON.stringify(p)).digest('base64');
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...p,_gatewayTimestamp:ts,_gatewaySignature:sig}),redirect:'follow',signal:AbortSignal.timeout(10000)});
 const out=await r.json();if(!r.ok||!out.ok)throw new Error(out.error||'Backend request failed');return out;
}
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({ok:false,error:'Method not allowed'});
 try{
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const {plan}=req.body||{};if(!token)return res.status(401).json({ok:false,error:'Sign in required'});
  const selected=PLANS[String(plan||'')];if(!selected)return res.status(400).json({ok:false,error:'Choose a valid plan'});
  const order=await gas('billing.prepare',{token,plan,amount:selected.amount,currency:selected.currency,planName:selected.name});
  const pub=process.env.INTASEND_PUBLISHABLE_KEY;if(!pub)return res.status(503).json({ok:false,error:'Billing is not configured'});
  const payload={amount:String(selected.amount),currency:selected.currency,email:order.email,first_name:order.firstName||'ChatGenius',last_name:order.lastName||'Customer',api_ref:order.reference,unique_api_ref:true,redirect_url:`${process.env.APP_URL||'https://'+req.headers.host}/?billing=return`,host:process.env.APP_URL||`https://${req.headers.host}`,channel:'WEBSITE'};
  const r=await fetch('https://api.intasend.com/api/v1/checkout/',{method:'POST',headers:{'Content-Type':'application/json','X-IntaSend-Public-API-Key':pub},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
  const result=await r.json();if(!r.ok||!result.url)throw new Error(result.detail||result.message||'Could not create checkout');
  await gas('billing.recordCheckout',{token,reference:order.reference,checkoutId:result.id||'',trackingId:result.tracking_id||'',url:result.url,plan,amount:selected.amount,currency:selected.currency});
  return res.status(200).json({ok:true,url:result.url,reference:order.reference});
 }catch(e){return res.status(400).json({ok:false,error:String(e.message||'Checkout failed').slice(0,220)})}
}
