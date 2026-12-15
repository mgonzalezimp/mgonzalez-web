"use strict";
const endpoint="https://gjjxukrgkrasimkpyber.supabase.co/functions/v1/mgihacs-consultar";
const el=id=>document.getElementById(id);
const valid=t=>/^[a-f0-9]{64}$/.test(t);
function mensaje(t){el("mensaje").textContent=t;}
function reset(){el("resultado").hidden=true;for(const id of ["codigo","fecha","total","sello","estado"])el(id).textContent="";}
async function consultar(token){
 reset();
 if(!valid(token)){mensaje("El token debe contener 64 caracteres hexadecimales.");return;}
 el("consultar").disabled=true;mensaje("Consultando documento...");
 try{
  const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token}),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(r.status===429){mensaje("Límite temporal de consultas. Intenta nuevamente más tarde.");return;}
  if(!r.ok)throw new Error("Servicio");
  const b=await r.json(),d=b.documento;
  if(!d){mensaje("No se encontró un documento asociado al token.");return;}
  const estado={VIGENTE:"Documento vigente",ANULADO:"Documento anulado",NO_INTEGRO:"Documento no íntegro"}[d.estado];
  if(!estado){mensaje("No fue posible determinar el estado del documento.");return;}
  el("estado").textContent=estado;el("estado").className=d.estado==="VIGENTE"?"valido":"invalido";
  el("codigo").textContent=String(d.codigo_presupuesto??"—");el("fecha").textContent=String(d.fecha_presupuesto??"—");
  el("total").textContent=d.total==null?"—":Number(d.total).toLocaleString("es-DO",{minimumFractionDigits:2,maximumFractionDigits:2});
  el("sello").textContent=String(d.codigo_hash??"—");el("resultado").hidden=false;mensaje("Consulta realizada.");
 }catch{mensaje("El servicio no está disponible en este momento.");}finally{el("consultar").disabled=false;}
}
el("form").addEventListener("submit",e=>{e.preventDefault();consultar(el("token").value.trim().toLowerCase());});
const url=new URL(location.href),token=url.searchParams.get("token");if(token!==null){url.searchParams.delete("token");history.replaceState(null,"",url.pathname+url.search+url.hash);if(valid(token.toLowerCase())){el("token").value=token.toLowerCase();consultar(token.toLowerCase());}else mensaje("El QR contiene un token inválido.");}