'use strict';
(() => {
 const byId = id => document.getElementById(id);
 const ipOut = byId('net-ip'), ipInfo = byId('ip-info'), show = byId('ip-show'), copy = byId('ip-copy');
 let currentIp = '';
 async function timed(url, options, consume) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 12000);
  try {
   const response = await fetch(url, {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', ...options, signal:controller.signal});
   if (!response.ok) throw new Error('HTTP '+response.status);
   return await consume(response);
  } finally { clearTimeout(deadline); }
 }
 show.addEventListener('click', async () => {
  show.disabled = true;copy.hidden = true;currentIp = ''; ipOut.textContent = '—';
  ipInfo.textContent = 'Panda ieško tavo IP…';
  try {
   const result = await timed('https://api64.ipify.org/?format=json',{}, r=>r.json());
   if (typeof result.ip!=='string' || !/^[0-9a-f:.]{3,45}$/i.test(result.ip)) throw new Error('Invalid result');
   currentIp=result.ip; ipOut.textContent=currentIp; copy.hidden=false;
   ipInfo.textContent='Viešasis adresas pagal „ipify“.';
  } catch { ipInfo.textContent='IP nepavyko gauti. Pabandyk dar kartą.'; }
  finally { show.disabled=false; }
 });
 copy.addEventListener('click',async ()=>{
  if(!currentIp)return;
  try {await navigator.clipboard.writeText(currentIp);ipInfo.textContent='Nukopijuota.';}
  catch {ipInfo.textContent='Pažymėk adresą ir nukopijuok ranka.';}
 });
})();
