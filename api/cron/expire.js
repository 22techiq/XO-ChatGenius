export const config={maxDuration:30};
import {gas} from '../../lib/gas.js';
export default async function handler(req,res){const auth=String(req.headers.authorization||'');if(!process.env.CRON_SECRET||auth!==`Bearer ${process.env.CRON_SECRET}`)return res.status(401).json({ok:false,error:'Unauthorized'});try{return res.status(200).json({ok:true,...await gas('billing.expireSweep')})}catch(e){return res.status(500).json({ok:false,error:'Expiry sweep failed'})}}
