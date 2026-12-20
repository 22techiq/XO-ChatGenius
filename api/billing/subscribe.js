export const config={maxDuration:60};
import crypto from 'node:crypto';
import {gas,bearer} from '../../lib/gas.js';
const PLANS={starter:{name:'ChatGenius Starter Monthly',amount:1499},growth:{name:'ChatGenius Growth Monthly',amount:3499},scale:{name:'ChatGenius Scale Monthly',amount:7999}};
async function inta(path,body){const key=process.env.INTASEND_SECRET_KEY;if(!key)throw new Error('IntaSend secret key is not configured');const r=await fetch('https://api.intasend.com/api/v1/'+path,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||d.message||d.errors?.[0]?.detail||'IntaSend subscription setup failed');return d}
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({ok:false,error:'Method not allowed'});
 let reservationId='',createdSubscriptionId='';
 try{
  const token=bearer(req),planKey=String(req.body?.plan||''),plan=PLANS[planKey];
  if(!token)return res.status(401).json({ok:false,error:'Sign in required'});
  if(!plan)return res.status(400).json({ok:false,error:'Select a valid plan'});
  if(req.body?.consent!==true)return res.status(400).json({ok:false,error:'Explicit recurring billing consent is required'});
  const user=await gas('billing.prepareRecurring',{token,plan:planKey});reservationId=user.reservationId;
  const customer=await inta('subscriptions-customers/',{email:user.email,first_name:user.firstName,last_name:user.lastName,country:'KE',reference:user.businessId.slice(0,45)});
  const providerPlan=await inta('subscriptions-plans/',{name:plan.name,amount:String(plan.amount),currency:'KES',frequency:1,frequency_unit:'M',billing_cycles:120,reference:'cg-'+planKey});
  const reference='CGSUB-'+crypto.randomBytes(12).toString('hex').toUpperCase();
  const subscription=await inta('subscriptions/',{customer_id:customer.customer_id,plan_id:providerPlan.plan_id,reference,redirect_url:(process.env.APP_URL||'')+'/?subscription=return'});createdSubscriptionId=subscription.subscription_id;if(!createdSubscriptionId||!subscription.setup_url)throw new Error('IntaSend did not return a subscription setup link');
  await gas('billing.saveSubscription',{businessId:user.businessId,reservationId,subscriptionId:subscription.subscription_id,customerId:customer.customer_id,planId:providerPlan.plan_id,plan:planKey,status:subscription.status,nextDate:''});
  return res.status(200).json({ok:true,url:subscription.setup_url,subscriptionId:subscription.subscription_id,message:'Complete card setup to activate automatic monthly renewals.'});
 }catch(e){let canceled=false;if(createdSubscriptionId&&process.env.INTASEND_SECRET_KEY){try{const r=await fetch(`https://api.intasend.com/api/v1/subscriptions/${encodeURIComponent(createdSubscriptionId)}/unsubscribe/`,{method:'POST',headers:{Authorization:`Bearer ${process.env.INTASEND_SECRET_KEY}`},signal:AbortSignal.timeout(8000)});canceled=r.ok}catch(_){}}if(reservationId){try{await gas('billing.failSubscription',{reservationId,subscriptionId:createdSubscriptionId,canceled:canceled?'TRUE':'FALSE'})}catch(_){}}return res.status(400).json({ok:false,error:String(e.message||'Could not start recurring billing').slice(0,220)})}
}
