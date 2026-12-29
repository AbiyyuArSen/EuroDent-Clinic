// Exercise the actual screen templates with the API on an ephemeral database.
// The minimal mount records markup. Browser layout is outside the scope of this test.
import test from 'node:test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {buildServer} from '../server.mjs';
import {receipt,checkout,preview,paymentPayload} from '../public/cashier.js';

test('Halaman semua peran merender data API, dengan aset yang dapat dimuat',async()=>{
  const server=buildServer();
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const request=globalThis.fetch;
  let cookie='';
  const mount={innerHTML:''},main={innerHTML:''},dialog={close(){}};
  const target={'#app':mount,'#main':main,'#dialog':dialog};
  globalThis.document={querySelector:k=>target[k],addEventListener(){}};
  globalThis.window={addEventListener(){},scrollTo(){}};
  globalThis.location={hash:''};
  globalThis.fetch=async(path,opts={})=>{
    const r=await request(base+path,{...opts,headers:{Cookie:cookie,...opts.headers}});
    cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return r;
  };
  try{
    for(const file of ['/','/style.css','/app.js','/ui.js','/cashier.js','/tooth.svg','/cover.png','/icons.js']){
      const res=await fetch(file);
      assert.equal(res.status,200);assert.ok((await res.arrayBuffer()).byteLength>150);
    }
    for(const file of ['/server.mjs','/data/eurodent.sqlite','/backend/schema.sql'])assert.equal((await fetch(file)).status,404);
    const {render}=await import('../public/app.js');
    await render();assert.match(mount.innerHTML,/Selamat datang/);
    for(const [name,expect] of Object.entries({
      kasir:{dashboard:'Rp1.800.000',kasir:'Budi Santoso',deposit:'Tujuan deposit',manual:'Invoice manual',baru:'Tindakan','bayar?id=8':'Cabut gigi sederhana',pasien:'Sari Dewi','transaksi?q=Budi':'Budi Santoso'},
      admin:{dashboard:'Admin Demo',laporan:'Rp1.800.000',pengguna:'Manajemen Demo',audit:'Transaksi dibuat',klinik:'Epiwalk',transaksi:'Belum dibayar',pasien:'Saldo deposit'},
      manajemen:{dashboard:'Manajemen Demo',laporan:'Unduh CSV'}
    })){
      const res=await fetch('/api/login',{method:'POST',headers:{'X-EuroDent':'1','Content-Type':'application/json'},body:JSON.stringify({username:name,password:'Artemia5!'})});
      const s=await res.json();assert.equal(s.user.role,name);
      for(const [page,word] of Object.entries(expect)){
        location.hash='#'+page;main.innerHTML='';
        await render();
        assert.ok(main.innerHTML.includes(word),page+' '+main.innerHTML.slice(0,150));
        assert.doesNotMatch(main.innerHTML,/undefined|NaN|<svg[^>]*><\/svg>|Halaman belum dapat/);
      }
      if(name==='kasir'){
        const t=await (await fetch('/api/transactions/8')).json();
        const markup=receipt(t,s);assert.match(markup,/Rp1.200.000/);assert.match(markup,/Cetak/);
        assert.match(checkout(s,[],'PERAWATAN',t),/Nilai deposit/);
        const controls=[['used','500.000'],['payments.0.amount','700.000']].map(([name,value])=>({name,value}));
        const line={querySelectorAll:()=>[...controls.slice(1),{name:'payments.0.method'}],querySelector:()=>({value:'QRIS',classList:{toggle(){}}})};
        target['#checkout']={querySelectorAll:q=>q==='.payment-line'?[line]:q==='.item-line'?[]:controls};
        target['#preview']={innerHTML:''};
        const original=globalThis.FormData;
        globalThis.FormData=class { [Symbol.iterator](){return [['payments.0.method','QRIS'],['date',s.today]][Symbol.iterator]()} };
        document.querySelectorAll=q=>q==='.payment-line'?[line]:[];
        try{
          preview();
          assert.match(target['#preview'].innerHTML,/Rp300.000/);assert.match(target['#preview'].innerHTML,/Lunas/);
          const [p,d]=paymentPayload();assert.equal(p,'transactions/8/pay');assert.equal(d.used,500000);assert.equal(d.payments[0].amount,700000);
        }finally{globalThis.FormData=original;delete target['#checkout']}
      }
    }
  }finally{
    globalThis.fetch=request;delete globalThis.document;delete globalThis.location;delete globalThis.window;
    await new Promise(resolve=>server.close(resolve));
  }
});
