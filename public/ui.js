import icons from './icons.js';
export const $=(q,el=document)=>el.querySelector(q);
export const $$=(q,el=document)=>[...el.querySelectorAll(q)];
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ic=(n,s=19)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||''}</svg>`;
export const rup=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
export const fmtDay=(d,long=false)=>new Date(d+'T12:00:00').toLocaleDateString('id-ID',long?{weekday:'long',day:'numeric',month:'long',year:'numeric'}:{day:'numeric',month:'short',year:'numeric'});
export const dayAgo=(d,n)=>new Date(Date.parse(d)-n*86400000).toISOString().slice(0,10);
export const stamp=d=>new Date(d).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export const initials=s=>s.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
export const types={DEPOSIT:'Deposit',PERAWATAN:'Perawatan',MANUAL:'Manual'};
export const statuses={BELUM:'Belum dibayar',SEBAGIAN:'Sebagian',LUNAS:'Lunas',BATAL:'Batal'};
export const roles={kasir:'Kasir',admin:'Admin',manajemen:'Manajemen'};
export const methods={Tunai:'Tunai',QRIS:'QRIS',Transfer:'Transfer bank',Debit:'Kartu debit',Kredit:'Kartu kredit'};
export const badge=k=>`<span class="badge ${k}">${statuses[k]||types[k]||k}</span>`;
export const btn=(a,text,icon='',cls='secondary',attrs='')=>`<button type="button" class="btn ${cls}" data-act="${a}" ${attrs} title="${esc(text)}">${icon?ic(icon,17):''}${text}</button>`;
export const iconBtn=(a,icon,label,attrs='')=>`<button type="button" class="iconbtn" data-act="${a}" title="${esc(label)}" aria-label="${esc(label)}" ${attrs}>${ic(icon)}</button>`;
export const link=(p,label,icon='',cls='primary')=>`<a class="btn ${cls}" href="#${p}">${icon?ic(icon,17):''}${label}</a>`;
export const submit=(label,icon='Check',cls='primary')=>`<button type="submit" class="btn ${cls}">${ic(icon,17)}${label}</button>`;
export const field=(n,label,inside,cls='')=>`<label class="field ${cls}" data-field="${n}"><span>${label}</span>${inside}<small class="error"></small></label>`;
export const input=(n,label,value='',type='text',attrs='',cls='')=>field(n,label,`<input type="${type}" name="${n}" value="${esc(value)}" ${attrs}>`,cls);
export const amount=(n,label,v='',attrs='')=>field(n,label,`<span class="money"><span>Rp</span><input inputmode="numeric" autocomplete="off" maxlength="19" data-money name="${n}" value="${v?Number(v).toLocaleString('id-ID'):''}" placeholder="0" ${attrs}></span>`);
export const options=(data,selected)=>Object.entries(data).map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(t)}</option>`).join('');
export const select=(n,label,opts,v='',cls='')=>field(n,label,`<select name="${n}">${options(opts,v)}</select>`,cls);
export const empty=(title,desc='',extra='')=>`<div class="empty">${ic('Inbox',34)}<h3>${title}</h3><p>${desc}</p>${extra}</div>`;
export const brand=()=>`<div class="brand"><img src="/tooth.svg" alt=""><div>Euro<span>Dent</span><small>DENTAL CLINIC</small></div></div>`;
export const intro=(title,sub='',tools='')=>`<div class="intro"><div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="actions">${tools}</div></div>`;
export const row=(key,v,style='')=>`<div class="line ${style}"><span>${key}</span><strong>${v}</strong></div>`;
export const box=(title,body,tools='',cls='')=>`<section class="box ${cls}">${title?`<header><h2>${title}</h2><div class="actions">${tools}</div></header>`:''}${body}</section>`;
export const stat=(label,n,icon,c='blue',help='')=>`<div class="stat"><span class="tint ${c}">${ic(icon,22)}</span><div><span>${label}</span><b>${n}</b>${help?`<small>${help}</small>`:''}</div></div>`;
export const table=(headers,rows,none='Belum ada data')=>rows.length?`<div class="scroll"><table><thead><tr>${headers.map(h=>`<th class="${h.startsWith('>')?'num':''}">${h.replace(/^>/,'')}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty(none);
export const pager=(d)=>d.count>d.size?`<div class="pager">${btn('page','Sebelumnya','ChevronLeft','ghost',`data-page="${d.page-1}" ${d.page===1?'disabled':''}`)}<span>${d.page} / ${Math.ceil(d.count/d.size)}</span>${btn('page','Berikutnya','ChevronRight','ghost',`data-page="${d.page+1}" ${d.page*d.size>=d.count?'disabled':''}`)}</div>`:'';
export function register(rows,canOpen=true,none='Tidak ada transaksi yang cocok'){
  return table(['Nomor transaksi','Pasien','Jenis','Tanggal','>Total','Status',...(canOpen?['']:[])],rows.map(r=>`<tr>
    <td>${canOpen?btn('detail',esc(r.number),'','text',`data-id="${r.id}"`):esc(r.number)}</td><td>${esc(r.patientName||'Tanpa pasien')}</td>
    <td>${badge(r.type)}</td><td>${fmtDay(r.date)}</td><td class="num"><b>${rup(r.total)}</b></td>
    <td>${badge(r.status)}</td>${canOpen?`<td>${iconBtn('detail','ChevronRight','Buka '+r.number,`data-id="${r.id}"`)}</td>`:''}</tr>`),none);
}
export function auditTable(data){
  return table(['Waktu (WIB)','Pengguna','Aktivitas','Referensi','Rincian'],data.map(r=>`<tr><td>${stamp(r.at)}</td><td>${esc(r.name)}</td><td>${esc(r.action)}</td><td>${esc(r.ref)}</td><td class="wrap">${esc(r.detail)}</td></tr>`));
}
export const promptErr='<div role="alert" class="message" hidden></div>';
export const numVal=v=>Number(String(v||'').replaceAll('.',''))||0;
export function readForm(form){
  const result=Object.fromEntries(new FormData(form));
  for(const i of $$('input[data-money],input[type="number"]',form))result[i.name]=numVal(i.value);
  return result;
}
export function showError(err,form){
  if(!form)return toast(err.message,true);
  const f=$$('[data-field]',form).find(l=>l.dataset.field===err.field);
  const msg=$('.message',form);
  if(f&&$('.error',f)){
    f.classList.add('invalid');$('.error',f).textContent=err.message;
    $('input,select,textarea',f)?.focus();
  }else if(msg){msg.textContent=err.message;msg.hidden=false;msg.scrollIntoView({block:'nearest'})}
  else toast(err.message,true);
}
export function clearError(form){
  for(const f of $$('.invalid',form)){f.classList.remove('invalid');$('.error',f).textContent=''}
  const msg=$('.message',form);if(msg)msg.hidden=true;
}
let timer;
export function toast(text,danger=false){
  const el=$('#toast');el.innerHTML=ic(danger?'CircleAlert':'CircleCheck',18)+esc(text);
  el.className=danger?'show bad':'show';clearTimeout(timer);timer=setTimeout(()=>el.className='',3400);
}
