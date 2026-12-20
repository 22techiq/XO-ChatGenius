export const config={maxDuration:60};
import {gas} from '../../lib/gas.js';
const key=()=>process.env.INTASEND_SECRET_KEY;
async function providerGet(path){const r=await fetch('https://api.intasend.com/api/v1/'+path,{headers:{Authorization:`Bearer ${key()}`},signal:AbortSignal.timeout(7000)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||'IntaSend lookup failed');return d}
async function providerPost(path,body){const r=await fetch('https://api.intasend.com/api/v1/'+path,{method:'POST',headers:{Authorization:`Bearer ${key()}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||'IntaSend status lookup failed');return d}
export default async function handler(req,res){
 const auth=String(req.headers.authorization||'');
 if(!process.env.CRON_SECRET||auth!==`Bearer ${process.env.CRON_SECRET}`)return res.status(401).json({ok:false,error:'Unauthorized'});
 if(!key())return res.status(503).json({ok:false,error:'IntaSend is not configured'});
 try{
  const todo=await gas('billing.listReconcile',{},7000);
  const subResults=await Promise.all((todo.subscriptions||[]).map(async item=>{try{const d=await providerGet(`subscriptions/${encodeURIComponent(item.subscriptionId)}/`);await gas('billing.subscriptionEvent',{subscriptionId:d.subscription_id,status:d.status,nextDate:d.next_date||'',planId:d.plan?.plan_id,amount:d.plan?.amount,currency:d.plan?.currency,payments:(d.payments||[]).map(x=>({invoice:{invoice_id:x.invoice?.invoice_id,state:x.invoice?.state,value:x.invoice?.value,currency:x.invoice?.currency,mpesa_reference:x.invoice?.mpesa_reference,provider_ref:x.invoice?.provider_ref,created_at:x.invoice?.created_at,updated_at:x.invoice?.updated_at}}))},7000);return true}catch(e){return false}}));
  const payResults=await Promise.all((todo.payments||[]).map(async item=>{try{const d=await providerPost('payment/status/',{invoice_id:item.invoiceId});const state=String(d.state||d.status||'').toUpperCase();if(state==='COMPLETE')await gas('billing.confirm',{invoiceId:item.invoiceId,apiRef:d.api_ref||'',value:String(d.value??''),currency:d.currency||'',providerRef:d.mpesa_reference||d.provider_ref||''},7000);else await gas('billing.updateStatus',{invoiceId:item.invoiceId,state},7000);return true}catch(e){return false}}));
  const subscriptionsReconciled=subResults.filter(Boolean).length,paymentsReconciled=payResults.filter(Boolean).length;
  return res.status(200).json({ok:true,subscriptionsReconciled,paymentsReconciled,failures:subResults.length-subscriptionsReconciled+payResults.length-paymentsReconciled});
 }catch(e){return res.status(500).json({ok:false,error:'Payment reconciliation failed'})}
}
