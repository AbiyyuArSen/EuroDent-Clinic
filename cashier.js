import {$,$$,esc,ic,rup,fmtDay,types,methods,badge,btn,iconBtn,link,submit,field,input,amount,select,empty,intro,row,box,table,auditTable,promptErr,numVal,readForm,brand} from './ui.js';
let doc,people,mode,session;
const patientOptions=optional=>({'':optional?'Tanpa pasien':'Pilih pasien',...Object.fromEntries(people.map(p=>[p.id,p.name+' · '+p.rm]))});
const dateInput=()=>input('date',doc?'Tanggal pembayaran':'Tanggal transaksi',session.today,'date',`required max="${session.today}" ${doc?'min="'+doc.date+'"':''}`);
const back=()=>link('kasir','Kembali','ArrowLeft','ghost');
const addPayment=()=>btn('add-payment','Tambah metode','Plus','ghost small');
function itemLine(i,item={}){
  const k='items.'+i+'.';
  return `<div class="item-line nested">
    ${input(k+'label',mode==='PERAWATAN'?'Tindakan':'Deskripsi',item.label,'text','placeholder="Nama rincian" required maxlength="120"','desc')}
    ${mode==='PERAWATAN'?input(k+'tooth','No. gigi',item.tooth,'text','maxlength="12" placeholder="Opsional"'):''}
    ${input(k+'qty','Jumlah',item.qty??1,'number','min="1" max="999" required')}
    ${amount(k+'price','Harga satuan',item.price,'required')}
    ${amount(k+'discount','Diskon item',item.discount)}
    ${iconBtn('remove-line','Trash2','Hapus rincian')}
  </div>`;
}
function payLine(i,p={}){
  const k='payments.'+i+'.',method=p.method??'Tunai';
  return `<div class="payment-line nested">
  ${select(k+'method','Metode',methods,method)}
  ${amount(k+'amount','Nominal',p.amount)}
  ${input(k+'reference','No. referensi',p.reference,'text','maxlength="80" placeholder="Opsional"',method==='Tunai'?'hidden':'')}
  ${iconBtn('remove-line','Trash2','Hapus pembayaran')}</div>`;
}
function breakdown(items){
  return table(['Rincian','>Jml','>Harga','>Total'],items.map(i=>`<tr><td class="wrap">${esc(i.label)}${i.tooth?' · Gigi '+esc(i.tooth):''}${i.discount?`<small>Diskon ${rup(i.discount)}</small>`:''}</td><td class="num">${i.qty}</td><td class="num">${rup(i.price)}</td><td class="num">${rup(i.qty*i.price-i.discount)}</td></tr>`));
}
export function checkout(s,list,type,t=null,patient=''){
  session=s;people=list;mode=type;doc=t;
  const isDp=type==='DEPOSIT', manual=type==='MANUAL';
  const title=doc?'Pembayaran perawatan':isDp?'Terima deposit':manual?'Invoice manual':'Tagihan perawatan baru';
  const heading=doc?esc(t.number)+' · '+esc(t.patientName):isDp?'Catat setoran pasien dan terbitkan kuitansi.':manual?'Catat transaksi di luar tagihan perawatan.':'Catat tindakan, lalu simpan tagihan atau langsung bayar.';
  const patientBlock=doc?box('Rincian tagihan',`<p class="note">${esc(t.patientName)} · RM ${esc(t.rm)} · ${fmtDay(t.date)}</p>${breakdown(t.items)}<div class="grid">${dateInput()}</div>`,badge(t.status)):
    box(isDp?'Data setoran':'Data transaksi',`<div class="grid">${select('patient','Pasien'+(manual?' (opsional)':''),patientOptions(manual),patient)}${dateInput()}
    ${isDp?input('category','Tujuan deposit','','text','placeholder="Misalnya, perawatan saluran akar" maxlength="140" required','full')+amount('amount','Nominal deposit','','required')+select('method','Metode pembayaran',methods,'QRIS')+input('reference','Nomor referensi (opsional)','','text','placeholder="Nomor bukti pembayaran" maxlength="80"','full'):manual?input('category','Kategori','','text','placeholder="Contoh, administrasi" maxlength="100" required','full'):''}</div><div id="patient-balance"></div>`,btn('new-patient','Pasien baru','UserPlus','ghost small'));
  return intro(title,heading,doc?back():'')+`<form id="checkout" class="split checkout"><div class="stack">
    ${patientBlock}
    ${!isDp&&!doc?box('Rincian '+(manual?'invoice':'tindakan'),`<div id="items">${itemLine(0)}</div><div class="grid top-gap">${amount('discount','Diskon tambahan')}${amount('fee','Biaya admin')}</div>`,btn('add-item','Tambah rincian','Plus','ghost small')):''}
    ${type==='PERAWATAN'?box('Gunakan deposit',`<div id="balance-info"></div><div class="pair">${amount('used','Nilai deposit')}${btn('max-deposit','Pakai maksimal','','secondary')}</div>`):''}
    ${isDp?'':box('Pembayaran',`<div id="payments">${payLine(0)}</div><div class="actions top-gap">${addPayment()}${btn('fill-due','Isi sisa tagihan','Calculator','ghost small')}</div>${!doc&&!manual?'<p class="note">Kosongkan pembayaran untuk membuat tagihan yang belum dibayar.</p>':''}`)}
  </div><aside class="box summary"><h2>${isDp?'Pratinjau kuitansi':'Ringkasan pembayaran'}</h2><div id="preview"></div>${promptErr}${submit(isDp?'Simpan dan terbitkan kuitansi':doc?'Simpan pembayaran':'Simpan invoice','ReceiptText')}<div class="actions center">${link(doc?'kasir':'dashboard','Batal','','ghost')}</div></aside></form>`;
}
function collect(){
  const form=$('#checkout'), d=readForm(form);
  const group=(cls)=>$$(cls,form).map(el=>Object.fromEntries($$('input,select',el).map(i=>[i.name.split('.').pop(),d[i.name]])));
  const items=group('.item-line'), payments=group('.payment-line');
  return {type:mode,category:d.category,amount:d.amount,method:d.method,reference:d.method==='Tunai'?'':d.reference,
    patient:doc?doc.patient:Number(d.patient)||null,date:d.date,discount:d.discount||0,fee:d.fee||0,
    used:d.used||0,items,payments,revision:doc?.revision};
}
function totals(d){
  const chosen=people.find(p=>p.id===d.patient),balance=doc?doc.balance:chosen?.balance||0;
  const sub=doc?doc.subtotal:d.items.reduce((s,i)=>s+i.qty*i.price-i.discount,0);
  const total=doc?doc.total:sub-d.discount+d.fee, due=doc?doc.due:total;
  const paid=d.payments.reduce((s,p)=>s+p.amount,0), rest=due-d.used-paid;
  return {chosen,balance,sub,total,due,paid,rest};
}
export function preview(){
  if(!$('#checkout'))return;
  const d=collect(),{chosen,balance,sub,total,due,paid,rest}=totals(d);
  if($('#patient-balance'))$('#patient-balance').innerHTML=chosen?`<p class="hint">${ic('Wallet',16)} Saldo deposit saat ini <strong>${rup(balance)}</strong></p>`:'';
  if($('#balance-info'))$('#balance-info').innerHTML=`<p class="hint">${ic('Wallet',16)} Saldo tersedia <strong>${rup(balance)}</strong></p>`;
  for(const line of $$('.payment-line'))$('.field:last-of-type',line).classList.toggle('hidden',$('select',line).value==='Tunai');
  if(mode==='DEPOSIT'){
    $('#preview').innerHTML=`<div class="receipt-brand">${brand()}</div>`+row('Pasien',esc(chosen?.name||'—'))+row('No. RM',esc(chosen?.rm||'—'))+row('Tanggal',d.date?fmtDay(d.date):'—')+row('Tujuan',esc(d.category||'—'))+row('Metode',methods[d.method])+row('Setoran',rup(d.amount))+row('Saldo setelah setoran',rup(balance+d.amount),'total-line');
    return;
  }
  const over=d.used>balance||d.used>due;
  const noncash=d.payments.filter(p=>p.method!=='Tunai').reduce((s,p)=>s+p.amount,0);
  const problem=over?'Deposit melebihi saldo atau sisa tagihan.':noncash>due-d.used?'Pembayaran nontunai terlalu besar.':'';
  $('#preview').innerHTML=row('Subtotal',rup(sub))+row('Diskon',rup(doc?.discount??d.discount))+row('Biaya admin',rup(doc?.fee??d.fee))+row('Total tagihan',rup(total),'rule')+
    (doc&&doc.total>due?row('Sudah dibayar',rup(doc.total-due)):'')+(mode==='PERAWATAN'?row('Deposit terpakai',rup(d.used)):'')+row('Pembayaran baru',rup(paid))+
    (problem?`<p class="alert">${problem}</p>`:row(rest<0?'Kembalian':'Sisa tagihan',rup(Math.abs(rest)),'total-line')+
    (mode==='PERAWATAN'?row('Sisa saldo deposit',rup(balance-d.used)):'')+(total>0?badge(rest<=0?'LUNAS':rest<total?'SEBAGIAN':'BELUM'):''));
}
export function adjust(action,b){
  const d=collect(),{due,balance,rest}=totals(d);
  if(action==='max-deposit')$('[name=used]').value=Math.max(0,Math.min(due,balance)).toLocaleString('id-ID');
  if(action==='fill-due'){
    if(!d.payments.length)$('#payments').innerHTML=payLine(0);
    const last=$$('.payment-line').at(-1);
    $('input[data-money]',last).value=Math.max(0,rest+(d.payments.at(-1)?.amount||0)).toLocaleString('id-ID');
  }
  if(action==='add-item'&&d.items.length<50)$('#items').insertAdjacentHTML('beforeend',itemLine(d.items.length));
  if(action==='add-payment'&&d.payments.length<10)$('#payments').insertAdjacentHTML('beforeend',payLine(d.payments.length));
  if(action==='remove-line'){
    const el=b.closest('.nested'), which=el.classList.contains('item-line')?'items':'payments';
    d[which].splice([...el.parentNode.children].indexOf(el),1);
    if(which==='items'&&!d.items.length)d.items.push({});
    $('#'+which).innerHTML=d[which].map((v,i)=>which==='items'?itemLine(i,v):payLine(i,v)).join('');
  }
  preview();
}
export function addOption(p){
  people.push(p);
  const el=$('[name=patient]');
  el.add(new Option(p.name+' · '+p.rm,p.id));el.value=p.id;preview();
}
export function paymentPayload(){
  const d=collect();
  if(d.payments.length>1){
    const unused=d.payments.findIndex(p=>p.amount<=0);
    if(unused!==-1)throw Object.assign(new Error('Isi nominal atau hapus metode ini.'),{field:'payments.'+unused+'.amount'});
  }
  d.payments=d.payments.filter(p=>p.amount>0).map(p=>({...p,reference:p.method==='Tunai'?'':p.reference}));
  return [doc?'transactions/'+doc.id+'/pay':'transactions',d];
}
export function receipt(t,s){
  const isDp=t.type==='DEPOSIT',isAdmin=s.user.role==='admin',paid=t.status==='LUNAS',cancel=t.status==='BATAL';
  const change=t.payments.reduce((s,p)=>s+p.tendered-p.amount,0);
  return `<div class="modal-head"><div>${badge(t.type)} ${badge(t.status)}</div>${iconBtn('close','X','Tutup')}</div>
  <article class="paper">
    <header class="paper-logo"><div>${brand()}<strong>${esc(s.clinic.name)} · ${esc(s.clinic.branch)}</strong><small>${esc(s.clinic.address)} ${esc(s.clinic.phone)}</small></div>
    <div><h2>${isDp?'Kuitansi deposit':t.type==='MANUAL'?'Invoice manual':'Invoice perawatan'}</h2><strong>${esc(t.number)}</strong><small>${fmtDay(t.date)} · ${statusesLabel(t.status)}</small></div></header>
    <div class="paper-data">${row('Pasien',esc(t.patientName||'Tanpa pasien'))}${row('No. RM',esc(t.rm||'—'))}${row('Kasir',esc(t.cashierName))}${row(isDp?'Tujuan':'Kategori',esc(t.category))}</div>
    ${cancel?`<div class="alert"><b>Transaksi batal</b> · ${esc(t.reason)}</div>`:''}
    ${isDp?'':breakdown(t.items)}
    <div class="receipt-sums">
    ${t.discount?row('Diskon tambahan',rup(t.discount)):''}${t.fee?row('Biaya admin',rup(t.fee)):''}
    ${row(isDp?'Nominal setoran':'Total tagihan',rup(t.total),'rule')}
    ${t.uses.map(x=>row('Deposit · '+esc(x.source)+' · '+fmtDay(x.date),rup(x.amount))).join('')}
    ${t.payments.map(p=>row(methods[p.method]+' · '+fmtDay(p.date)+(p.reference?' · '+esc(p.reference):''),rup(p.tendered))).join('')}
    ${change?row('Kembalian',rup(change)):''}
    ${cancel?'':isDp?row('Saldo awal setoran',rup(t.total),'total-line'):row('Sisa tagihan',rup(t.due),'total-line')+(t.type==='PERAWATAN'?row('Saldo deposit saat ini',rup(t.balance)):'' )}</div>
    <footer>Simpan dokumen ini sebagai bukti transaksi.<br>Simulasi Euro Dent Clinic · Data fiktif</footer>
  </article>
  ${isAdmin?`<details><summary>Jejak audit (${t.history.length})</summary>${auditTable(t.history)}</details>`:''}
  <div class="actions modal-actions">${isAdmin&&!cancel?btn('cancel-invoice','Batalkan transaksi','CircleX','danger'):''}
  ${!isAdmin&&!paid&&!cancel?btn('pay-this','Bayar tagihan','Wallet','primary'):''}${btn('print','Cetak / PDF','Printer','secondary')}</div>`;
}
function statusesLabel(status){return ({LUNAS:'Lunas',BATAL:'Batal',BELUM:'Belum dibayar',SEBAGIAN:'Sebagian'})[status]}
