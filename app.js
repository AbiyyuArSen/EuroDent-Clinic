import {$,$$,esc,ic,rup,fmtDay,dayAgo,initials,types,statuses,roles,badge,btn,iconBtn,link,submit,input,select,empty,intro,row,box,stat,table,pager,register,auditTable,brand,promptErr,readForm,showError,clearError,toast,methods} from './ui.js';
import {checkout,preview,adjust,addOption,paymentPayload,receipt} from './cashier.js';
const app=$('#app'),dialog=$('#dialog');
let S={},route='',serial=0,reportData,current,accounts=[],patients=[];
const routes={
  dashboard:['Beranda','LayoutDashboard','Semua'],
  deposit:['Terima deposit','Wallet','Kasir'],
  kasir:['Bayar perawatan','CreditCard','Kasir'],
  manual:['Invoice manual','FilePlus2','Kasir'],
  transaksi:['Transaksi','ReceiptText','Data klinik'],
  pasien:['Pasien & saldo','UsersRound','Data klinik'],
  laporan:['Laporan','ChartNoAxesCombined','Data klinik'],
  audit:['Jejak audit','History','Administrasi'],
  pengguna:['Pengguna','UserRoundCog','Administrasi'],
  klinik:['Identitas klinik','Hospital','Administrasi'],
  baru:['Tagihan baru','FilePlus2','Kasir'],bayar:['Pembayaran','Wallet','Kasir']
};
const menus={kasir:['dashboard','deposit','kasir','manual','transaksi','pasien'],admin:['dashboard','transaksi','pasien','laporan','audit','pengguna','klinik'],manajemen:['dashboard','laporan']};
async function api(path,data,key){
  const r=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json','X-EuroDent':'1','Idempotency-Key':key||crypto.randomUUID()},body:JSON.stringify(data)}:{});
  const out=await r.json();
  if(!r.ok){
    if(r.status===401&&S.user){S.user=null;loginScreen()}
    throw Object.assign(new Error(out.error),{field:out.field});
  }
  return out;
}
const formData=f=>Object.fromEntries(new FormData(f));
const params=()=>new URLSearchParams((location.hash.split('?')[1]||''));
const goto=h=>{if(location.hash==='#'+h)render();else location.hash=h};
const loading=()=>'<div class="loading">Memuat data…</div>';
const demoPass='Artemia5!';
function loginScreen(){
  dialog.close();
  document.title='Masuk · Euro Dent Clinic';
  app.innerHTML=`<main class="auth">
    <section class="auth-art">${brand()}<div class="auth-copy"><span class="eyebrow">EURO DENT CLINIC</span><h1>Administrasi<br>klinik gigi</h1><p>Kelola tagihan, deposit, dan pembayaran pasien dalam satu tempat.</p></div><small>ARTEMIA &nbsp; / &nbsp; Sistem Informasi</small></section>
    <div class="auth-wrap"><form id="login" class="auth-form"><div class="mobile-brand">${brand()}</div><div class="tag">${ic('MapPin',16)} ${esc(S.clinic.branch)}</div>
    <h1>Selamat datang</h1><p>Masuk ke ${esc(S.clinic.name)} untuk melanjutkan.</p>
    <div class="login-fields">${input('username','Nama pengguna','kasir','text','autocomplete="username" required')}
    <div class="password">${input('password','Kata sandi',demoPass,'password','autocomplete="current-password" required')}${iconBtn('reveal','Eye','Tampilkan kata sandi')}</div>
    ${promptErr}${submit('Masuk','ArrowRight')}</div>
    <div class="demo"><b>Akun demo</b><div class="choices">${Object.entries(roles).map(([k,v])=>btn('choose',v,'',k==='kasir'?'chosen':'',`data-role="${k}"`)).join('')}</div>
    <small>Pilih peran untuk mengisi akun. Gunakan data fiktif selama simulasi.</small></div>
    </form></div></main>`;
}
function shell(){
  const u=S.user,menu=menus[u.role],active=['baru','bayar'].includes(route)?'kasir':route;
  let group='';
  app.innerHTML=`<div class="layout">
    <div class="shade" data-act="menu"></div>
    <aside id="sidebar"><a class="brand-link" href="#dashboard">${brand()}</a>
      <nav>${menu.map(k=>{
        const [label,icon,g]=routes[k];const heading=g!==group&&g!=='Semua'?`<small>${g}</small>`:'';group=g;
        return heading+`<a href="#${k}" class="${k===active?'active':''}">${ic(icon,20)}${label}</a>`;
      }).join('')}</nav>
      <div class="side-end"><div class="account"><span class="avatar">${esc(initials(u.name))}</span><div><strong>${esc(u.name)}</strong><small>${roles[u.role]}</small></div>${iconBtn('logout','LogOut','Keluar')}</div></div>
    </aside>
    <div class="main"><header class="topbar">${iconBtn('menu','Menu','Buka menu')}<div class="branch">${ic('Hospital',20)}<strong>${esc(S.clinic.name)}</strong><span>${esc(S.clinic.branch)}</span></div>
    <div class="top-end"><span class="calendar">${ic('CalendarDays',16)} ${fmtDay(S.today,true)}</span><span class="test-tag">Demo</span>${iconBtn('guide','CircleHelp','Panduan demo')}${iconBtn('logout','LogOut','Keluar akun')}</div></header>
    <main id="main">${loading()}</main><footer class="sitefoot">Euro Dent Clinic &nbsp;·&nbsp; ARTEMIA &nbsp;·&nbsp; Data simulasi</footer></div></div>`;
}
function graph(series){
  const days=Array.from({length:7},(_,i)=>dayAgo(S.today,6-i)),max=Math.max(1,...series.map(m=>m.cash));
  return `<div class="bars">${days.map(date=>{
    const value=series.find(s=>s.date===date)?.cash||0;
    return `<div title="${fmtDay(date)} · ${rup(value)}"><small>${value?new Intl.NumberFormat('id-ID',{notation:'compact',maximumFractionDigits:1}).format(value):'—'}</small><div class="bartrack"><i style="height:${100*value/max}%"></i></div><small>${new Date(date+'T12:00:00').toLocaleDateString('id-ID',{weekday:'short'})}</small></div>`;
  }).join('')}</div>`;
}
async function dashboard(){
  const d=await api('dashboard'),cash=d.series.reduce((s,x)=>s+x.cash,0);
  const k=S.user.role==='kasir',m=S.user.role==='manajemen';
  const actions=k?link('deposit','Terima deposit','Plus','mint')+link('kasir','Bayar perawatan','Wallet','glass'):link('laporan','Lihat laporan','ChartNoAxesCombined','mint')+(m?'':link('transaksi','Cari transaksi','Search','glass'));
  return `<section class="hero"><div><div class="eyebrow">RINGKASAN KLINIK</div><h1>Halo, ${esc(S.user.name)}!</h1>
  <p>${d.stats.count?`Ada <b>${d.stats.count} tagihan</b> yang belum lunas.`:'Semua tagihan sudah lunas.'}</p><div class="actions">${actions}</div></div></section>
  <div class="stats">${stat('Kas masuk · 7 hari',rup(cash),'Banknote','blue')}${stat('Saldo deposit aktif',rup(d.balance),'Wallet','green')}${stat('Sisa tagihan',rup(d.stats.due),'ReceiptText','orange')}</div>
  <div class="dashrow">${box('Transaksi terbaru',register(d.recent,!m),link(m?'laporan':'transaksi','Lihat semua','ArrowRight','ghost small'),'flat recent')}
    ${box('Kas masuk',`<p class="muted">7 hari terakhir · Rupiah</p>${graph(d.series)}<div class="rule">${row('Hari ini',rup(d.series.find(x=>x.date===S.today)?.cash))}</div>`,'','trend')}</div>`;
}
const searchBar=(q,pending=false)=>`<form id="search" class="filters">${input('q','Pencarian',q.q,'search','placeholder="Pasien, no. RM, nomor transaksi"','fill')}
  ${pending?'':select('type','Jenis',{'':'Semua jenis',...types},q.type)+select('status','Status',{'':'Semua status',...statuses},q.status)+input('from','Dari',q.from,'date')+input('to','Sampai',q.to,'date')}
  ${submit('Cari','Search')}${link(route,'Reset','','ghost')}${promptErr}</form>`;
async function transactions(q,pending){
  const p=new URLSearchParams(q);if(pending){p.set('pending',1);p.set('type','PERAWATAN')}
  const d=await api('transactions?'+p);
  return intro(pending?'Bayar perawatan':'Transaksi',pending?'Pilih tagihan pasien atau buat tagihan baru.':'Telusuri kuitansi, pembayaran, dan invoice.',pending?link('baru','Buat tagihan','Plus'):'')+
    box('',searchBar(q,pending))+
    box((pending?'Tagihan aktif':'Daftar transaksi')+` <small class="counter">${d.count}</small>`,(pending?
    table(['Pasien','No. invoice','Tanggal','>Total','>Sisa tagihan',''],d.rows.map(t=>`<tr><td><b>${esc(t.patientName)}</b><small>RM ${t.rm}</small></td><td>${btn('detail',esc(t.number),'','text',`data-id="${t.id}"`)}</td><td>${fmtDay(t.date)}</td><td class="num">${rup(t.total)}</td><td class="num"><b>${rup(t.due)}</b></td><td>${link('bayar?id='+t.id,'Bayar','ArrowRight','secondary small')}</td></tr>`),'Tidak ada tagihan yang cocok'):register(d.rows))+pager(d),'','flat');
}
function patientList(q=''){
  const entries=patients.filter(p=>(p.name+' '+p.rm+' '+p.phone).toLowerCase().includes(q.toLowerCase()));
  return table(['Nama pasien','No. RM','Telepon','>Saldo deposit','>Sisa tagihan',''],entries.map(p=>`<tr><td>${btn('person',esc(p.name),'','text',`data-id="${p.id}"`)}</td><td>${p.rm}</td><td>${esc(p.phone||'—')}</td><td class="num good"><b>${rup(p.balance)}</b></td><td class="num">${rup(p.due)}</td><td>${iconBtn('person','ChevronRight','Rincian pasien',`data-id="${p.id}"`)}</td></tr>`),'Pasien tidak ditemukan');
}
async function patientPage(){
  patients=await api('patients');
  return intro('Pasien & saldo','Lihat saldo, riwayat deposit, dan tagihan per pasien.',btn('new-patient','Tambah pasien','UserPlus','primary'))+
    box('Daftar pasien',`<div id="patient-list">${patientList()}</div>`,'<input id="find-patient" type="search" placeholder="Cari nama, RM, telepon" aria-label="Cari pasien">','flat');
}
function personDialog(d){
  const p=d.patient;
  return modalTitle(esc(p.name))+`<p class="note">RM ${esc(p.rm)} · ${esc(p.phone||'Telepon belum diisi')}<br>${esc(p.address)}</p>`+
    row('Saldo tersedia',rup(p.balance),'total-line')+row('Sisa tagihan',rup(p.due))+
    (S.user.role==='kasir'?`<div class="actions">${link('deposit?patient='+p.id,'Terima deposit','Plus')}${link('kasir?q='+p.rm,'Cari tagihan','Search','secondary')}</div>`:'')+
    '<h3>Setoran deposit</h3>'+table(['Kuitansi','Tanggal','>Awal','>Tersedia'],d.deposits.map(x=>`<tr><td>${esc(x.number)}${x.status==='BATAL'?' · Batal':''}</td><td>${fmtDay(x.date)}</td><td class="num">${rup(x.amount)}</td><td class="num">${rup(x.balance)}</td></tr>`),'Belum ada setoran')+'<h3>Riwayat transaksi</h3>'+register(d.transactions);
}
function reportPage(q,d){
  reportData=d;
  const t=d.totals;
  return intro('Laporan transaksi','Rekap '+fmtDay(d.from)+' – '+fmtDay(d.to)+' · '+(types[q.type]||'Semua jenis')+' · '+(d.byPayment?'Tanggal pembayaran':'Tanggal transaksi'),
    btn('csv','Unduh CSV','Download')+btn('print','Cetak','Printer','primary'))+
  box('',`<form id="report" class="filters">${input('from','Dari',d.from,'date','required')}${input('to','Sampai',d.to,'date','required')}
    ${select('type','Jenis',{'':'Semua jenis',...types},q.type)}${select('basis','Dasar tanggal',{payment:'Tanggal pembayaran',transaction:'Tanggal transaksi'},q.basis)}
    ${submit('Terapkan','ListFilter')}${promptErr}</form>`,'','filterbox')+
  `<div class="stats">${stat('Kas diterima',rup(t.cash),'Banknote')}${stat('Deposit terpakai',rup(t.used),'Wallet','green')}${stat('Sisa tagihan saat ini',rup(t.due),'ReceiptText','orange')}</div>
  <div class="twocol">${box('Kas menurut jenis',Object.entries(types).map(([k,v])=>row(v,rup(d.rows.filter(i=>i.type===k).reduce((s,i)=>s+i.cash,0)))).join(''))}
  ${box('Metode pembayaran',d.breakdown.map(p=>row(methods[p.method],rup(p.total))).join('')||'<p>Belum ada penerimaan kas.</p>')}</div>`+
  box('Rincian transaksi <small class="counter">'+d.rows.length+'</small>',
    `<p class="notice">Deposit yang dipakai tidak menambah kas. Transaksi batal tidak disertakan. ${d.byPayment?'Kas dan deposit terpakai hanya mencakup pembayaran dalam periode terpilih.':'Kas mencakup seluruh pembayaran untuk transaksi pada periode terpilih.'}</p>`+
    table(['Nomor','Pasien','Jenis','Tanggal transaksi','>Tagihan','>Deposit dipakai','>Kas masuk','>Sisa'],d.rows.map(r=>`<tr><td>${S.user.role==='admin'?btn('detail',r.number,'','text',`data-id="${r.id}"`):r.number}</td><td>${esc(r.patientName||'Tanpa pasien')}</td><td>${types[r.type]}</td><td>${fmtDay(r.date)}</td>${['total','used','cash','due'].map(k=>`<td class="num">${rup(r[k])}</td>`).join('')}</tr>`)),'','flat');
}
function csv(){
  const d=reportData;
  const lines=[['Nomor','Pasien','Jenis','Tanggal transaksi','Tagihan','Deposit terpakai','Kas diterima','Sisa tagihan saat ini','Status'],...d.rows.map(r=>[r.number,r.patientName||'Tanpa pasien',r.type,r.date,r.total,r.used,r.cash,r.due,r.status]),['Total','','','',d.totals.total,d.totals.used,d.totals.cash,d.totals.due,'']];
  const file='\uFEFF'+lines.map(a=>a.map(c=>'"'+String(c).replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([file],{type:'text/csv;charset=utf-8'}));a.download='EuroDent-'+d.from+'-'+d.to+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
async function users(){
  accounts=await api('users');
  return intro('Pengguna','Kelola peran, kata sandi, dan status akun.',btn('edit-user','Tambah pengguna','UserPlus','primary'))+
    box('Akun klinik',table(['Nama','Nama pengguna','Peran','Status',''],accounts.map(x=>`<tr><td>${esc(x.name)} ${x.id===S.user.id?'(Anda)':''}</td><td>${esc(x.username)}</td><td>${roles[x.role]}</td><td>${x.active?'Aktif':'Nonaktif'}</td><td>${btn('edit-user','Ubah','Pencil','secondary small',`data-id="${x.id}"`)}</td></tr>`)),'','flat');
}
const clinicPage=()=>intro('Identitas klinik','Informasi ini tampil di kuitansi dan invoice yang dicetak.')+
  box('Profil cabang',`<form class="grid" id="clinic">${input('name','Nama klinik',S.clinic.name,'text','required maxlength="70"')}${input('branch','Cabang',S.clinic.branch,'text','required maxlength="60"')}
    ${input('address','Alamat',S.clinic.address,'text','maxlength="240"','full')}${input('phone','Telepon',S.clinic.phone,'tel','maxlength="32"','full')}${promptErr}<div class="full">${submit('Simpan perubahan')}</div></form>`);
async function content(q){
  switch(route){
    case 'dashboard':return dashboard();
    case 'kasir':return transactions(q,true);
    case 'transaksi':return transactions(q,false);
    case 'pasien':return patientPage();
    case 'laporan':return reportPage(q,await api('report?'+new URLSearchParams(q)));
    case 'audit':return intro('Jejak audit','Maksimal 200 aktivitas terbaru, diurutkan berdasarkan waktu pencatatan.')+box('',searchBar(q,true).replace('Pasien, no. RM, nomor transaksi','Pengguna, aktivitas, atau nomor'))+box('Riwayat aktivitas',auditTable(await api('audit?'+new URLSearchParams(q))),'','flat');
    case 'pengguna':return users();
    case 'klinik':return clinicPage();
    case 'bayar':{
      const t=await api('transactions/'+Number(q.id));
      if(t.type!=='PERAWATAN'||!t.due)return empty('Tagihan tidak aktif','Periksa kembali status transaksi.',link('kasir','Daftar tagihan'));
      return checkout(S,[],t.type,t);
    }
    default:return checkout(S,await api('patients'),{deposit:'DEPOSIT',manual:'MANUAL',baru:'PERAWATAN'}[route],null,q.patient);
  }
}
export async function render(){
  const n=++serial;
  dialog.close();dialog.innerHTML='';window.scrollTo(0,0);
  try{
    const s=await api('session');
    if(n!==serial)return;
    S=s;if(!S.user)return loginScreen();
    route=location.hash.slice(1).split('?')[0]||'dashboard';
    if(!menus[S.user.role].includes(route)&&!(S.user.role==='kasir'&&['bayar','baru'].includes(route))){
      toast('Anda tidak memiliki akses ke halaman ini.',true);return goto('dashboard');
    }
    shell();
    document.title=routes[route][0]+' · Euro Dent Clinic';
    const html=await content(Object.fromEntries(params()));
    if(n!==serial)return;
    $('#main').innerHTML=html;preview();
  }catch(err){
    if(n!==serial)return;
    const area=$('#main')||(!S.user&&$('#login')?null:app);
    if(area)area.innerHTML=empty('Halaman belum dapat dimuat',esc(err.message),btn('reload','Coba lagi','RefreshCw')+link('dashboard','Beranda'));
    else toast(err.message,true);
  }
}
function openDialog(html,wide=false){
  dialog.className=wide?'wide':'';dialog.innerHTML=html;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
const modalTitle=title=>`<div class="modal-head"><h2>${title}</h2>${iconBtn('close','X','Tutup')}</div>`;
async function detail(id){
  current=await api('transactions/'+id);
  openDialog(receipt(current,S),true);
}
function editUser(id){
  const u=accounts.find(x=>x.id===id)||{};
  openDialog(modalTitle(id?'Ubah pengguna':'Tambah pengguna')+`<form id="edit-user" data-id="${id||''}" class="stack">
    ${input('name','Nama lengkap',u.name,'text','required')+input('username','Nama pengguna',u.username,'text','required minlength="3" autocomplete="off"')}
    ${select('role','Peran',roles,u.role||'kasir')+select('active','Status',{yes:'Aktif',no:'Nonaktif'},u.active===0?'no':'yes')}
    ${input('password',id?'Kata sandi baru (opsional)':'Kata sandi','','password',`minlength="8" maxlength="128" autocomplete="new-password" placeholder="Minimal 8 karakter" ${id?'':'required'}`)}
    ${promptErr}${submit('Simpan pengguna')}</form>`);
}
async function action(b){
  const a=b.dataset.act,id=Number(b.dataset.id);
  switch(a){
    case 'choose':{
      const f=$('#login');f.elements.username.value=b.dataset.role;f.elements.password.value=demoPass;
      for(const c of $$('.choices button'))c.classList.toggle('chosen',b===c);
      clearError(f);break;
    }
    case 'reveal':{
      const el=$('[name=password]');el.type=el.type==='password'?'text':'password';b.innerHTML=ic(el.type==='text'?'EyeOff':'Eye');break;
    }
    case 'menu':$('.layout').classList.toggle('expanded');break;
    case 'close':dialog.close();break;
    case 'logout':await api('logout',{});S.user=null;history.replaceState(null,'',location.pathname);loginScreen();break;
    case 'reload':return render();
    case 'guide':return openDialog(modalTitle('Panduan demo')+`<div class="guide">
      <h3>Kasir</h3><p>Pilih Bayar perawatan, lalu buka tagihan Budi Santoso. Pakai deposit Rp500.000 dan tambahkan QRIS Rp700.000. Sisa tagihan menjadi Rp0 dan saldo menjadi Rp300.000.</p>
      <h3>Admin</h3><p>Buka Transaksi untuk melihat invoice dan membatalkannya dengan alasan. Periksa pengembalian saldo pada Pasien & saldo dan Jejak audit.</p>
      <h3>Manajemen</h3><p>Buka Laporan, pilih periode, lalu cetak atau unduh CSV. Deposit terpakai dicatat terpisah dari penerimaan kas.</p>
      <p class="hint">Keluar untuk berganti peran. Semua perubahan tersimpan di database lokal. Gunakan data fiktif saja.</p></div>`+btn('logout','Keluar dan ganti peran','LogOut'));
    case 'page':{const q=params();q.set('page',b.dataset.page);goto(route+'?'+q);break}
    case 'detail':return detail(id);
    case 'pay-this':dialog.close();return goto('bayar?id='+current.id);
    case 'new-patient':return openDialog(modalTitle('Tambah pasien')+`<form id="new-patient" class="stack"><p class="note">Nomor rekam medis dibuat otomatis. Gunakan data fiktif.</p>
      ${input('name','Nama pasien','','text','required maxlength="100"')+input('phone','Telepon (opsional)','','tel','maxlength="25"')+input('address','Alamat (opsional)','','text','maxlength="200"')}${promptErr}${submit('Simpan pasien')}</form>`);
    case 'person':return openDialog(personDialog(await api('patients/'+id)),true);
    case 'edit-user':return editUser(id);
    case 'cancel-invoice':return openDialog(modalTitle('Batalkan '+esc(current.number))+`<form id="cancel-invoice" class="stack">
      <p>Transaksi senilai <b>${rup(current.total)}</b> akan dikeluarkan dari laporan. ${current.used?'Deposit '+rup(current.used)+' akan dikembalikan.':''} Riwayatnya tetap tersimpan.</p>
      ${input('reason','Alasan pembatalan','','text','maxlength="300" required placeholder="Jelaskan alasan pembatalan"')}${promptErr}
      <div class="actions">${btn('detail','Kembali','ArrowLeft','secondary',`data-id="${current.id}"`)}${submit('Ya, batalkan','CircleX','danger')}</div></form>`);
    case 'print':window.print();break;
    case 'csv':csv();break;
    default:adjust(a,b);
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b)action(b).catch(err=>{if(dialog.open)showError(err,$('form',dialog));else toast(err.message,true)});
  if(e.target.closest('a')){$('.layout')?.classList.remove('expanded');dialog.close()}
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='find-patient'){$('#patient-list').innerHTML=patientList(el.value);return}
  if(el.hasAttribute('data-money')){
    const digits=el.value.replace(/\D/g,'').slice(0,12);
    const tail=el.value.slice(el.selectionStart).replace(/\D/g,'').length;
    el.value=digits?Number(digits).toLocaleString('id-ID'):'';
    let pos=el.value.length;
    for(let i=0;pos>0&&i<tail;pos--)if(/\d/.test(el.value[pos-1]))i++;
    el.setSelectionRange(pos,pos);
  }
  if(el.form)clearError(el.form);
  if(el.form?.id==='checkout')preview();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('.layout')?.classList.remove('expanded')});
async function send(f){
  const d=formData(f),key=f.dataset.key??=crypto.randomUUID();
  switch(f.id){
    case 'login':
      S=await api('login',d);return goto('dashboard');
    case 'search':case 'report':
      if(d.from&&d.to&&d.to<d.from)throw Object.assign(new Error('Periksa rentang tanggal.'),{field:'to'});
      return goto(route+'?'+new URLSearchParams(d));
    case 'checkout':{
      const [path,data]=paymentPayload();
      const res=await api(path,data,key);
      history.replaceState(null,'','#transaksi?q='+encodeURIComponent(res.number));await render();return detail(res.id);
    }
    case 'cancel-invoice':{
      const id=current.id;await api('transactions/'+id+'/cancel',{reason:d.reason,revision:current.revision},key);
      await render();return detail(id);
    }
    case 'clinic':await api('clinic',d,key);await render();toast('Identitas berhasil disimpan.');break;
    case 'edit-user':await api('users'+(f.dataset.id?'/'+f.dataset.id:''),{...d,active:d.active==='yes'},key);
      await render();toast('Pengguna berhasil disimpan.');break;
    case 'new-patient':{
      const user=await api('patients',d,key);
      dialog.close();
      if($('#checkout')){addOption({...d,...user,balance:0,due:0});}else await render();
      toast('Pasien tersimpan · RM '+user.rm);break;
    }
  }
}
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=e.target;if(f.dataset.busy)return;
  clearError(f);f.dataset.busy='1';const b=$('button[type=submit]',f);if(b)b.disabled=true;
  try{await send(f)}catch(err){if(f.isConnected)showError(err,f);else toast(err.message,true)}
  finally{delete f.dataset.busy;if(b)b.disabled=false}
});
window.addEventListener('hashchange',render);
if(document.documentElement)render();

