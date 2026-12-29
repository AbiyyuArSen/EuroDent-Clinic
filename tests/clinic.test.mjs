import {test,after,before,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {buildServer} from '../server.mjs';
import {Clinic,today} from '../backend/clinic.mjs';

let server,origin,cookies,invoice,budi;
const date=today(),day=today(-1);
const as=async(role,path,data,key=randomUUID(),code=200)=>{
  const response=await fetch(origin+'/api/'+path,{method:data?'POST':'GET',headers:{
    'Content-Type':'application/json','X-EuroDent':'1','Idempotency-Key':key,Cookie:cookies[role]||''
  },body:data?JSON.stringify(data):undefined});
  const out=await response.json();
  assert.equal(response.status,code,path+' '+JSON.stringify(out).slice(0,120));
  if(response.headers.has('set-cookie'))cookies[role]=response.headers.get('set-cookie').split(';')[0];
  return out;
};
const k=(...args)=>as('kasir',...args),a=(...args)=>as('admin',...args),m=(...args)=>as('manajemen',...args);
const bill=()=>k('transactions/'+invoice);
const balance=async()=>(await k('patients/'+budi)).patient.balance;
const pay=(used,amount,method='QRIS',revision=0,code=200)=>k('transactions/'+invoice+'/pay',{date,revision,used,payments:amount?[{amount,method}]:[]},undefined,code);
const dp=(patient=2,amount=1500000)=>({type:'DEPOSIT',patient,category:'Perawatan saluran akar',amount,method:'QRIS',date});
const manual={type:'MANUAL',patient:null,category:'Administrasi',items:[{label:'Biaya dokumen',price:350000,qty:1}],date,payments:[{method:'Tunai',amount:350000}]};
beforeEach(async()=>{
  if(server)await new Promise(resolve=>server.close(resolve));
  server=buildServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;cookies={};
  for(const role of ['kasir','admin','manajemen'])await as(role,'login',{username:role,password:'Artemia5!'});
  const t=(await k('transactions?q=budi&pending=1')).rows[0];invoice=t.id;budi=t.patient;
});
after(()=>server?.close());
test('TC-01 · Deposit Sari Dewi dan kuitansi',async()=>{
  const i=await k('transactions',dp());
  assert.equal(i.number,'DP-'+date.slice(0,4)+'-00002');
  const t=await k('transactions/'+i.id);
  assert.deepEqual([t.patientName,t.balance,t.cash,t.payments[0].method,t.status],['Sari Dewi',1500000,1500000,'QRIS','LUNAS']);
});
test('TC-02 · Pasien dan jumlah wajib diisi',async()=>{
  for(const item of [dp(null),dp(2,0),dp(2,-1),dp(2,0.55)])await k('transactions',item,undefined,422);
  assert.equal((await k('transactions?type=DEPOSIT')).count,1);
});
test('TC-03 · Kombinasi deposit dan QRIS',async()=>{
  await pay(500000,700000);
  const i=await bill();
  assert.deepEqual([i.due,i.balance,i.status,i.used,i.cash],[0,300000,'LUNAS',500000,700000]);
});
test('TC-04 · Deposit berlebih ditolak dan saldo tetap',async()=>{
  await pay(900000,0,'QRIS',0,422);assert.equal(await balance(),800000);
  assert.equal((await bill()).status,'BELUM');
});
test('TC-05 · Pembayaran bertahap sampai lunas',async()=>{
  await pay(800000,0);assert.equal((await bill()).due,400000);assert.equal((await bill()).status,'SEBAGIAN');
  await pay(0,400000,'Transfer',1);assert.equal((await bill()).due,0);
});
test('TC-06 · Manual terhitung sekali, meski dua metode',async()=>{
  const x=await k('transactions',{...manual,payments:[{method:'QRIS',amount:250000},{method:'Tunai',amount:100000}]});
  const r=await m('report?type=MANUAL');
  assert.equal(r.rows.filter(t=>t.id===x.id).length,1);assert.equal(r.totals.cash,500000);
});
test('TC-07 · Pengiriman berulang dengan kunci sama tidak menggandakan transaksi',async()=>{
  const key=randomUUID();
  const ids=await Promise.all(Array.from({length:4},()=>k('transactions',dp(),key)));
  assert.equal(new Set(ids.map(x=>x.id)).size,1);
  assert.equal((await k('patients/2')).patient.balance,1500000);
  await k('transactions',dp(2,1),key,409);
});
test('TC-08 · Deposit terpakai tidak menambah kas',async()=>{
  const first=await a('report');await pay(500000,0);const second=await a('report');
  assert.equal(first.totals.cash,1800000);assert.equal(second.totals.cash,first.totals.cash);assert.equal(second.totals.used,500000);
});
test('TC-09 · Cari nama pasien, nomor, RM, dan hasil kosong',async()=>{
  for(const [q,n] of [['budi',2],['MAN-',1],['zzz',0],['000123',2]])assert.equal((await a('transactions?q='+q)).count,n);
});
test('TC-10 · Server menolak akses lintas peran dan sesi kosong',async()=>{
  await k('report',null,undefined,403);await k('audit',null,undefined,403);await m('transactions',dp(),undefined,403);
  await m('patients',null,undefined,403);await a('transactions',manual,undefined,403);
  await as('anon','users',null,undefined,401);await as('anon','login',{username:'admin',password:'salah123'},undefined,401);
});
test('TC-11 · Pembatalan memerlukan alasan, saldo kembali dan audit tersimpan',async()=>{
  await pay(500000,0);const path='transactions/'+invoice+'/cancel';
  await a(path,{reason:' ',revision:1},undefined,422);assert.equal(await balance(),300000);
  await a(path,{reason:'Salah pasien',revision:1});assert.equal(await balance(),800000);
  assert.equal((await bill()).status,'BATAL');assert.ok((await a('audit')).some(row=>row.detail.includes('Salah pasien')));
  assert.ok(!(await m('report?basis=transaction')).rows.some(r=>r.id===invoice));
  await a(path,{reason:'Ulang',revision:2},undefined,409);
});
test('TC-12 · Kembalian tidak masuk kas',async()=>{
  invoice=(await k('transactions?q=andi&pending=1')).rows[0].id;
  await pay(0,750000,'Tunai');const t=await bill();
  assert.equal(t.cash,700000);assert.equal(t.payments[0].tendered-t.cash,50000);
});
test('Pembayaran gagal di tengah proses mengembalikan saldo, audit, dan kas',async()=>{
  const audit=(await a('audit')).length;
  await pay(400000,900000,'QRIS',0,422);
  assert.equal(await balance(),800000);assert.equal((await a('audit')).length,audit);
  assert.equal((await bill()).used,0);
});
test('Dua setoran FIFO, perlindungan saldo terpakai dan konflik revisi',async()=>{
  const extra=await k('transactions',dp(budi,200000));await pay(900000,0);
  assert.equal((await bill()).uses.length,2);assert.equal(await balance(),100000);
  await a('transactions/'+extra.id+'/cancel',{reason:'Salah',revision:1},undefined,422);
  await pay(0,300000,'Tunai',0,409);await a('transactions/'+invoice+'/cancel',{reason:'Koreksi',revision:1});
  assert.equal(await balance(),1000000);await a('transactions/'+extra.id+'/cancel',{reason:'Salah',revision:1});
  assert.equal(await balance(),800000);assert.equal((await m('report')).totals.cash,1800000);
});
test('Periode transaksi dan pembayaran berbeda, diskon serta biaya admin',async()=>{
  const x=await k('transactions',{type:'PERAWATAN',patient:2,date:day,items:[{label:'X',qty:2,price:100000,discount:20000}],discount:10000,fee:5000});
  await k('transactions/'+x.id+'/pay',{date,revision:0,payments:[{method:'Tunai',amount:175000}]});
  const r1=await m('report?from='+date+'&type=PERAWATAN'),r2=await m('report?from='+date+'&type=PERAWATAN&basis=transaction');
  assert.equal(r1.totals.cash,175000);assert.equal(r2.totals.cash,0);
});
test('Akun baru, pencabutan sesi, identitas klinik, pasien baru',async()=>{
  const u={name:'Staff',role:'kasir',username:'operator',password:'demoUser99'};
  const x=await a('users',u);await as('operator','login',u);await a('users/'+x.id,{...u,active:false});
  await as('operator','dashboard',null,undefined,401);await a('users/2',{...u,username:'admin'},undefined,422);
  await a('clinic',{name:'Uji',branch:'Unit 1'});assert.equal((await k('session')).clinic.name,'Uji');
  const p=await k('patients',{name:'Pasien Uji'});assert.equal((await a('patients/'+p.id)).patient.rm,p.rm);
});
test('Penyimpanan SQLite bertahan setelah koneksi dibuka ulang',()=>{
  const dir=mkdtempSync(join(tmpdir(),'artemia-test-')),path=join(dir,'test.sqlite');
  let db=new Clinic(path);
  try{
    db.atomic(()=>db.newInvoice({id:1,role:'kasir'},dp()));db.conn.close();db=new Clinic(path);
    assert.equal(db.person(2).balance,1500000);
    assert.throws(()=>db.run("DELETE FROM audit"),/Audit tetap/);
  }finally{db.conn.close();rmSync(dir,{recursive:true,force:true})}
});
