export const config={maxDuration:60};
import {gas,sendEmail} from '../../lib/gas.js';
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base=()=>String(process.env.APP_URL||'').replace(/\/$/,'');
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({ok:false,error:'Method not allowed'});
 try{const {action}=req.body||{},app=base();if(!app)throw new Error('APP_URL is not configured');
  if(action==='register'){
   const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'').split(',')[0].trim().slice(0,80);const out=await gas('auth.register',{email:req.body.email,businessName:req.body.businessName,password:req.body.password,clientIp:ip});
   const link=app+'/?verify='+encodeURIComponent(out.verificationToken);
   await sendEmail({to:out.email,subject:'Verify your ChatGenius email',text:`Verify your ChatGenius account: ${link}\nThis link expires in 24 hours.`,html:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Welcome to ChatGenius</h2><p>Confirm your email address to activate your workspace.</p><p><a href="${esc(link)}" style="background:#0d8b79;color:white;padding:13px 20px;border-radius:8px;text-decoration:none">Verify email address</a></p><p>This link expires in 24 hours. If you did not create this account, ignore this email.</p></div>`});
   return res.status(200).json({ok:true,message:'Workspace created. Check your email for the verification link.'});
  }
  if(action==='resend'){
   const out=await gas('auth.resendVerification',{email:req.body.email});
   if(out.verificationToken){const link=app+'/?verify='+encodeURIComponent(out.verificationToken);await sendEmail({to:out.email,subject:'Verify your ChatGenius email',text:`Verify your ChatGenius account: ${link}`,html:`<div style="font-family:Arial,sans-serif"><h2>Verify your email</h2><p><a href="${esc(link)}">Verify email address</a></p><p>This link expires in 24 hours.</p></div>`})}
   return res.status(200).json({ok:true,message:'If verification is pending, a new email has been sent.'});
  }
  if(action==='verify')return res.status(200).json({ok:true,...await gas('auth.verifyEmail',{token:req.body.token})});
  if(action==='forgot'){
   const out=await gas('auth.forgotPassword',{email:req.body.email});
   if(out.resetToken){const link=app+'/?reset='+encodeURIComponent(out.resetToken);await sendEmail({to:out.email,subject:'Reset your ChatGenius password',text:`Reset your password: ${link}\nThis link expires in 30 minutes.`,html:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Password reset</h2><p>We received a request to reset your ChatGenius password.</p><p><a href="${esc(link)}" style="background:#0d8b79;color:white;padding:13px 20px;border-radius:8px;text-decoration:none">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p></div>`})}
   return res.status(200).json({ok:true,message:'If the account exists, a recovery email has been sent.'});
  }
  if(action==='reset')return res.status(200).json({ok:true,...await gas('auth.resetPassword',{token:req.body.token,password:req.body.password})});
  return res.status(400).json({ok:false,error:'Unknown email action'});
 }catch(e){return res.status(400).json({ok:false,error:String(e.message||'Email request failed').slice(0,220)})}
}
