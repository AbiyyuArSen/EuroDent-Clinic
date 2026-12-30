import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const today = (offset=0) => new Date(Date.now() + 7*3600000 + offset*86400000).toISOString().slice(0,10);
const now=()=>new Date().toISOString();
const roles=['admin','kasir','manajemen'];
const methods=['Tunai','QRIS','Transfer','Debit','Kredit'];
const prefixes={DEPOSIT:'DP',PERAWATAN:'INV',MANUAL:'MAN'};
const hash=s=>createHash('sha256').update(s).digest('hex');
export function ensure(ok,message,field='',code=422) {
  if (!ok) throw Object.assign(new Error(message),{code,field,public:true});
}
export function allow(user,...list) {
  ensure(user,'Silakan masuk kembali.','',401);
  ensure(!list.length || list.includes(user.role),'Peran Anda tidak memiliki akses untuk tindakan ini.','',403);
}
const str=(v,f,max=120,required=true)=>{
  const s=typeof v==='string'?v.trim():'';
  ensure(!required||s.length,'Kolom ini wajib diisi.',f);
  ensure(s.length<=max,'Maksimal '+max+' karakter.',f);
  return s;
};
const num=(n,f,min=0,max=999999999999)=>{
  ensure(Number.isSafeInteger(n)&&n>=min&&n<=max,'Masukkan bilangan bulat antara '+min+' dan '+max+'.',f);
  return n;
};
const validDate=(v,field='date',future=false)=>{
  ensure(typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Tanggal tidak valid.',field);
  if(!future)ensure(v<=today(),'Tanggal tidak boleh melebihi hari ini.',field);
  return v;
};
const pwd=(v,salt=randomBytes(16).toString('hex'))=>{
  ensure(typeof v==='string' && v.length>=8 && v.length<=128,'Gunakan 8–128 karakter.','password');
  return salt+':'+scryptSync(v,salt,64).toString('hex');
};
const verify=(pass,saved)=>{
  if(typeof pass!=='string'||pass.length<8||pass.length>128)return false;
  return timingSafeEqual(Buffer.from(pwd(pass,saved.split(':')[0])),Buffer.from(saved));
};
const money=n=>'Rp'+n.toLocaleString('id-ID');
const fields='id,name,username,role,active';

const getRange=(q,optional=false)=>{
  const from=q.from|| (optional?'2000-01-01':today(-6)),to=q.to|| (optional?'2099-12-31':today());
  validDate(from,'from',true);validDate(to,'to',true);
  ensure(from<=to,'Tanggal awal harus sebelum atau sama dengan tanggal akhir.','from');
  return [from,to];
};

export class Clinic {
  constructor(url, authToken){
    this.conn = createClient({ url, authToken: authToken||'' });
    this._ready = this._init();
  }

  async _init(){
    const schema = readFileSync(new URL('schema.sql', import.meta.url), 'utf8');
    // Split on semicolons that are NOT inside a BEGIN...END block
    const statements = [];
    let current = '';
    let depth = 0;
    for (const line of schema.split('\n')) {
      const upper = line.trim().toUpperCase();
      if (upper === 'BEGIN') depth++;
      if (upper === 'END;' || upper === 'END') depth--;
      current += line + '\n';
      if (line.trim().endsWith(';') && depth === 0) {
        const stmt = current.trim().slice(0, -1).trim(); // remove trailing semicolon
        if (stmt.length > 0 && !stmt.startsWith('PRAGMA')) {
          statements.push(stmt);
        }
        current = '';
      }
    }
    for (const sql of statements) {
      await this.conn.execute(sql);
    }
    const existing = await this.one('SELECT id FROM clinic');
    if (!existing) await this.seed();
  }

  async ready(){ return this._ready }

  async run(sql, ...args){
    return this.conn.execute({ sql, args });
  }
  async all(sql, ...args){
    const r = await this.conn.execute({ sql, args });
    return r.rows;
  }
  async one(sql, ...args){
    const r = await this.conn.execute({ sql, args });
    return r.rows[0] || null;
  }
  async atomic(fn){
    await this.conn.execute('BEGIN');
    try {
      const res = await fn();
      await this.conn.execute('COMMIT');
      return res;
    } catch(err) {
      await this.conn.execute('ROLLBACK');
      throw err;
    }
  }

  async once(actor, key, url, data, fn){
    ensure(typeof key==='string' && /^[\w-]{12,100}$/.test(key),'ID permintaan tidak valid.');
    const fp = hash(url + JSON.stringify(data));
    return this.atomic(async () => {
      const prev = await this.one('SELECT * FROM requests WHERE actor=? AND key=?', actor, key);
      if(prev){
        ensure(prev.fingerprint===fp,'Formulir ini sudah disimpan. Buka ulang untuk membuat transaksi lain.','',409);
        return JSON.parse(prev.result);
      }
      const res = await fn();
      await this.run('INSERT INTO requests VALUES(?,?,?,?)', actor, key, fp, JSON.stringify(res));
      return res;
    });
  }

  async audit(actor, action, ref, detail){
    await this.run('INSERT INTO audit(at,actor,action,ref,detail) VALUES(?,?,?,?,?)', now(), actor, action, ref, detail);
  }

  async pick(id){ return this.one('SELECT '+fields+' FROM users WHERE id=?', id) }

  async login(data){
    const u = await this.one('SELECT * FROM users WHERE username=?', str(data.username,'username',50));
    ensure(u && u.active && verify(data.password, u.password),'Nama pengguna atau kata sandi salah, atau akun tidak aktif.','password',401);
    const token = randomBytes(32).toString('hex');
    await this.run('DELETE FROM sessions WHERE expires<=?', Date.now());
    await this.run('INSERT INTO sessions VALUES(?,?,?)', hash(token), u.id, Date.now()+28800000);
    return { token, user: await this.pick(u.id) };
  }
  async session(token){
    return this.one('SELECT '+fields+' FROM users WHERE active=1 AND id=(SELECT uid FROM sessions WHERE token=? AND expires>?)', hash(token), Date.now());
  }
  async logout(token){ await this.run('DELETE FROM sessions WHERE token=?', hash(token)) }
  async clinic(){ return this.one('SELECT * FROM clinic') }
  async editClinic(u, d){
    allow(u,'admin');
    const name=str(d.name,'name',70), branch=str(d.branch,'branch',60);
    await this.run('UPDATE clinic SET name=?,branch=?,address=?,phone=? WHERE id=1', name, branch, str(d.address,'address',240,false), str(d.phone,'phone',32,false));
    await this.audit(u.id,'Identitas klinik','Klinik', name+' · '+branch);
    return {id:1};
  }
  async users(u){ allow(u,'admin'); return this.all('SELECT '+fields+' FROM users ORDER BY id') }
  async saveUser(u, d, id){
    allow(u,'admin');
    const old = id ? await this.one('SELECT * FROM users WHERE id=?', id) : null;
    ensure(!id||old,'Akun tidak ditemukan.');
    const name=str(d.name,'name',80), username=str(d.username,'username',40).toLowerCase();
    ensure(/^[\w.-]{3,40}$/.test(username),'Gunakan minimal tiga huruf, angka, titik, - atau _.','username');
    ensure(roles.includes(d.role),'Pilih peran.','role');
    ensure(!await this.one('SELECT id FROM users WHERE username=? AND id<>?', username, id||0),'Nama pengguna sudah dipakai.','username');
    const active = d.active===false ? 0 : 1;
    ensure(id!==u.id||(active&&d.role==='admin'),'Tidak dapat menonaktifkan atau mengubah peran akun sendiri.');
    const p = old&&!d.password ? old.password : pwd(d.password);
    if(old){
      await this.run('UPDATE users SET name=?,username=?,password=?,role=?,active=? WHERE id=?', name, username, p, d.role, active, id);
      if(d.password||!active||d.role!==old.role) await this.run('DELETE FROM sessions WHERE uid=?', id);
    } else {
      const r = await this.run('INSERT INTO users(name,username,password,role,active) VALUES(?,?,?,?,?)', name, username, p, d.role, active);
      id = Number(r.lastInsertRowid);
    }
    await this.audit(u.id, old?'Ubah pengguna':'Tambah pengguna', username, (old?old.role+' → ':'')+d.role+' · '+(active?'Aktif':'Nonaktif')+(d.password&&old?' · Sandi diubah':''));
    return {id};
  }
  async people(u){
    allow(u,'kasir','admin');
    return this.all('SELECT * FROM balances ORDER BY name');
  }
  async person(id){
    const p = await this.one('SELECT * FROM balances WHERE id=?', id);
    ensure(p,'Pilih pasien dari daftar.','patient');
    return p;
  }
  async addPerson(u, d){
    allow(u,'kasir','admin');
    const row = await this.one('SELECT MAX(CAST(rm AS INTEGER)) AS n FROM patients');
    const max = row?.n || 0;
    const rm = String(max+1).padStart(6,'0');
    const name = str(d.name,'name',100);
    const r = await this.run('INSERT INTO patients(rm,name,phone,address) VALUES(?,?,?,?)', rm, name, str(d.phone,'phone',25,false), str(d.address,'address',200,false));
    const insertId = Number(r.lastInsertRowid);
    await this.audit(u.id,'Tambah pasien', rm, name);
    return {id: insertId, rm};
  }
  async history(u, id){
    allow(u,'admin','kasir');
    const patient = await this.person(id);
    const deposits = await this.all('SELECT d.*,i.date,i.number,i.category,i.status FROM deposits d JOIN invoices i ON i.id=d.source WHERE d.patient=? ORDER BY d.id DESC', id);
    return {patient, deposits, transactions: await this.all('SELECT * FROM records WHERE patient=? ORDER BY date DESC,id DESC', id)};
  }
  async get(id){
    const t = await this.one('SELECT * FROM records WHERE id=?', id);
    ensure(t,'Transaksi tidak ditemukan.','',404);
    return t;
  }
  async detail(u, id){
    allow(u,'admin','kasir');
    const t = await this.get(id);
    const items = await this.all('SELECT * FROM items WHERE invoice=? ORDER BY id', id);
    const payments = await this.all('SELECT p.*,u.name AS staff FROM payments p JOIN users u ON u.id=p.cashier WHERE p.invoice=? ORDER BY p.id', id);
    const uses = await this.all('SELECT x.*,i.number AS source FROM uses x JOIN deposits d ON x.deposit=d.id JOIN invoices i ON d.source=i.id WHERE x.invoice=?', id);
    const history = u.role==='admin' ? await this.logs(u,{ref:t.number}) : [];
    const bal = t.patient ? await this.person(t.patient) : {balance:0};
    return {...t, items, payments, uses, history, balance: bal.balance};
  }
  async newInvoice(u, d){
    allow(u,'kasir');
    const {type} = d;
    ensure(['MANUAL','DEPOSIT','PERAWATAN'].includes(type),'Jenis transaksi tidak valid.');
    const isDP = type==='DEPOSIT';
    ensure(type==='MANUAL'||Number.isSafeInteger(d.patient)&&d.patient>0,'Pilih pasien dari daftar.','patient');
    const patientRow = d.patient==null&&type==='MANUAL' ? null : await this.person(num(d.patient,'patient',1));
    const patient = patientRow?.id ?? null;
    const date = validDate(d.date);
    const category = type==='PERAWATAN' ? 'Perawatan gigi' : str(d.category,'category',140);
    const rows = isDP ? [{label:category,qty:1,price:num(d.amount,'amount',1)}] : d.items;
    ensure(Array.isArray(rows)&&rows.length>0&&rows.length<=50,'Masukkan 1–50 rincian.','items');
    let subtotal=0;
    const items = rows.map((item,k)=>{
      const base='items.'+k+'.';
      const label=str(item?.label,base+'label',120), qty=num(item.qty,base+'qty',1,999), price=num(item.price,base+'price',1);
      const discount=num(item.discount??0,base+'discount',0,qty*price);
      subtotal=num(subtotal+qty*price-discount,'items');
      return [label, str(item.tooth,base+'tooth',12,false), qty, price, discount];
    });
    const discount = isDP ? 0 : num(d.discount??0,'discount',0,subtotal);
    const fee = isDP ? 0 : num(d.fee??0,'fee');
    const total = num(subtotal-discount+fee,'discount',1);
    const pre = prefixes[type]+'-'+date.slice(0,4)+'-';
    const countRow = await this.one('SELECT count(*)+1 n FROM invoices WHERE number LIKE ?', pre+'%');
    const next = countRow.n;
    const number = pre+String(next).padStart(5,'0');
    const r = await this.run(
      `INSERT INTO invoices(number,date,created,patient,cashier,category,type,subtotal,discount,fee,total,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'BELUM')`,
      number, date, now(), patient, u.id, category, type, subtotal, discount, fee, total
    );
    const id = Number(r.lastInsertRowid);
    for(const row of items) await this.run('INSERT INTO items(invoice,label,tooth,qty,price,discount) VALUES(?,?,?,?,?,?)', id, ...row);
    await this.audit(u.id,'Transaksi dibuat', number, category+' · '+money(total));
    if(isDP){
      ensure(methods.includes(d.method),'Pilih metode pembayaran.','method');
      await this.run('INSERT INTO deposits(source,patient,amount,balance) VALUES(?,?,?,?)', id, patient, total, total);
      await this.pay(u, id, {date, revision:0, payments:[{method:d.method, amount:total, reference:d.reference}]}, true);
    } else if(d.used||d.payments?.length){
      await this.pay(u, id, {...d, revision:0}, true);
    } else ensure(type==='PERAWATAN','Tambahkan pembayaran untuk invoice manual.','payments');
    return {id, number};
  }
  async pay(u, id, d, opening=false){
    allow(u,'kasir');
    const t = await this.get(id);
    const date = validDate(d.date);
    ensure(t.status==='BELUM'||t.status==='SEBAGIAN','Transaksi sudah lunas atau batal.','',409);
    ensure(t.revision===d.revision,'Tagihan berubah. Buka ulang tagihan sebelum membayar.','',409);
    ensure(date>=t.date,'Tanggal bayar mendahului transaksi.','date');
    const used = num(d.used??0,'used',0,t.due);
    if(used){
      ensure(t.type==='PERAWATAN','Deposit hanya untuk perawatan.','used');
      const lots = await this.all(
        `SELECT d.*,i.number FROM deposits d JOIN invoices i ON d.source=i.id WHERE d.patient=? AND i.date<=? AND i.status='LUNAS' AND d.balance>0 ORDER BY i.date,d.id`,
        t.patient, date
      );
      const available = lots.reduce((s,b)=>s+Number(b.balance),0);
      ensure(used<=available,'Melebihi saldo pada tanggal ini. Maksimal '+money(available)+'.','used');
      let left=used;
      for(const lot of lots){
        if(!left) break;
        const portion = Math.min(left, Number(lot.balance));
        await this.run('UPDATE deposits SET balance=balance-? WHERE id=?', portion, lot.id);
        await this.run('INSERT INTO uses(deposit,invoice,amount,date,cashier) VALUES(?,?,?,?,?)', lot.id, id, portion, date, u.id);
        left -= portion;
        await this.audit(u.id,'Deposit terpakai', t.number, money(portion)+' dari '+lot.number);
      }
    }
    const payRows = d.payments??[];
    ensure(Array.isArray(payRows)&&payRows.length<=10,'Maksimal 10 pembayaran.','payments');
    const payments = payRows.map((p,k)=>{
      const f='payments.'+k+'.';
      ensure(methods.includes(p?.method),'Metode tidak valid.',f+'method');
      return {method:p.method, amount:num(p.amount,f+'amount',1), reference:str(p.reference,f+'reference',80,false), key:f+'amount'};
    });
    ensure(payments.length||used>0,'Masukkan nilai pembayaran atau deposit.','payments');
    const noncash = payments.filter(p=>p.method!=='Tunai');
    const cash = payments.filter(p=>p.method==='Tunai');
    ensure(cash.length<=1,'Gunakan satu baris untuk pembayaran tunai.','payments');
    let due = Number(t.due) - used;
    for(const p of [...noncash,...cash]){
      ensure(due>0,'Tagihan sudah tertutup. Hapus pembayaran berlebih.',p.key);
      ensure(p.amount<=due||p.method==='Tunai','Pembayaran nontunai melebihi sisa tagihan.',p.key);
      const applied = Math.min(due, p.amount);
      await this.run('INSERT INTO payments(invoice,date,cashier,method,amount,tendered,reference) VALUES(?,?,?,?,?,?,?)', id, date, u.id, p.method, applied, p.amount, p.reference);
      await this.audit(u.id,'Pembayaran', t.number, p.method+' · '+money(applied)+(p.amount>applied?' · Kembali '+money(p.amount-applied):''));
      due -= applied;
    }
    ensure(!opening||t.type!=='MANUAL'||!due,'Invoice manual harus dibayar penuh.','payments');
    const status = due ? 'SEBAGIAN' : 'LUNAS';
    await this.run('UPDATE invoices SET status=?,revision=revision+1 WHERE id=?', status, id);
    await this.audit(u.id,'Status pembayaran', t.number, t.status+' → '+status+' · Sisa '+money(due));
    return {id, number:t.number};
  }
  async cancel(u, id, d){
    allow(u,'admin');
    const t = await this.get(id);
    ensure(t.status!=='BATAL','Transaksi sudah batal.','',409);
    ensure(t.revision===d.revision,'Transaksi berubah. Buka kembali rincian terbaru.','',409);
    const reason = str(d.reason,'reason',300);
    if(t.type==='DEPOSIT'){
      const lot = await this.one('SELECT * FROM deposits WHERE source=?', id);
      ensure(Number(lot.amount)===Number(lot.balance),'Deposit sudah dipakai. Batalkan transaksi pemakaiannya terlebih dahulu.','reason');
      await this.run('UPDATE deposits SET balance=0 WHERE source=?', id);
    }
    for(const row of await this.all('SELECT * FROM uses WHERE invoice=?', id)){
      await this.run('UPDATE deposits SET balance=balance+? WHERE id=?', row.amount, row.deposit);
    }
    await this.run("UPDATE invoices SET status='BATAL',reason=?,revision=revision+1 WHERE id=?", reason, id);
    await this.audit(u.id,'Transaksi dibatalkan', t.number, t.status+' → BATAL · '+reason+(t.used?' · Deposit kembali '+money(t.used):''));
    return {id};
  }
  async search(u, q){
    allow(u,'kasir','admin');
    const [from,to] = getRange(q,true);
    const w=['date BETWEEN ? AND ?'], params=[from,to];
    for(const field of ['type','status']) if(q[field]){w.push(field+'=?');params.push(q[field])}
    if(q.pending==='1') w.push("status IN ('BELUM','SEBAGIAN')");
    if(q.q?.trim()){w.push("instr(lower(number||' '||COALESCE(patientName,'')||' '||COALESCE(rm,'')||' '||category), lower(?))>0");params.push(q.q.trim())}
    const page = num(Number(q.page||1),'page',1,1000000), size=20;
    const where = w.join(' AND ');
    const countRow = await this.one('SELECT COUNT(*) n FROM records WHERE '+where, ...params);
    const count = Number(countRow.n);
    const recs = await this.all('SELECT * FROM records WHERE '+where+' ORDER BY date DESC,id DESC LIMIT ? OFFSET ?', ...params, size, (page-1)*size);
    return {page, count, size, rows: recs};
  }
  async logs(u, q){
    allow(u,'admin');
    const term = (q.q||'').trim();
    return this.all(
      `SELECT a.*,u.name FROM audit a JOIN users u ON a.actor=u.id WHERE (?='' OR ref=?) AND instr(lower(ref||' '||action||' '||detail||' '||u.name),lower(?))>0 ORDER BY a.id DESC LIMIT 200`,
      q.ref||'', q.ref||'', term
    );
  }
  async report(u, q){
    allow(u,'admin','manajemen');
    const [from,to] = getRange(q);
    const byPayment = q.basis!=='transaction', type = q.type||'';
    const filter = byPayment ? ' AND date BETWEEN ? AND ?' : '';
    const args = byPayment ? [from,to,from,to,type,type] : [type,type,from,to];
    const rows = await this.all(
      `WITH p AS (SELECT invoice,SUM(amount) AS cash FROM payments WHERE 1=1${filter} GROUP BY invoice),
      d AS (SELECT invoice,SUM(amount) AS used FROM uses WHERE 1=1${filter} GROUP BY invoice)
      SELECT r.id,r.number,r.type,r.date,r.rm,r.patientName,r.total,r.status,r.due,
      COALESCE(p.cash,0) cash,COALESCE(d.used,0) used
      FROM records r LEFT JOIN p ON r.id=p.invoice LEFT JOIN d ON r.id=d.invoice
      WHERE r.status<>'BATAL' AND (?='' OR r.type=?) AND ${byPayment?'(p.invoice IS NOT NULL OR d.invoice IS NOT NULL)':'r.date BETWEEN ? AND ?'}
      ORDER BY r.date DESC,r.id DESC`, ...args
    );
    const breakdown = await this.all(
      `SELECT p.method,sum(p.amount) total FROM payments p JOIN invoices i ON i.id=p.invoice WHERE i.status<>'BATAL' AND (?='' OR i.type=?) AND ${byPayment?'p':'i'}.date BETWEEN ? AND ? GROUP BY p.method ORDER BY total DESC`,
      type, type, from, to
    );
    const totals = Object.fromEntries(['cash','used','due','total'].map(k=>[k, rows.reduce((s,r)=>s+Number(r[k]),0)]));
    return {rows, breakdown, totals, from, to, byPayment};
  }
  async dashboard(u){
    allow(u);
    const series = await this.all(
      `SELECT p.date,SUM(p.amount) cash FROM payments p JOIN invoices i ON p.invoice=i.id WHERE i.status<>'BATAL' AND p.date BETWEEN ? AND ? GROUP BY p.date`,
      today(-6), today()
    );
    const stats = await this.one(`SELECT COUNT(*) count,COALESCE(SUM(due),0) due FROM records WHERE status IN ('BELUM','SEBAGIAN')`);
    const balRow = await this.one('SELECT COALESCE(SUM(balance),0) b FROM deposits');
    const balance = Number(balRow.b);
    const recent = await this.all(
      "SELECT id,number,date,patientName,type,total,status FROM records WHERE (?<>'manajemen' OR status<>'BATAL') ORDER BY date DESC,id DESC LIMIT 6",
      u.role
    );
    return {series, stats, balance, recent};
  }
  async seed(){
    await this.run("INSERT INTO clinic VALUES(1,'Euro Dent Clinic','Epiwalk','','')");
    for(const [role,name] of [['kasir','Kasir Demo'],['admin','Admin Demo'],['manajemen','Manajemen Demo']]){
      await this.run('INSERT INTO users(name,username,password,role) VALUES(?,?,?,?)', name, role, pwd('Artemia5!'), role);
    }
    for(const [i,name] of ['Budi Santoso','Sari Dewi','Andi Pratama','Rina Melati','Dewi Lestari','Hendra Wijaya','Nadia Putri','Raka Aditya'].entries()){
      await this.run("INSERT INTO patients(rm,name,phone,address) VALUES(?,?,'','')", String(123+i).padStart(6,'0'), name);
    }
    const k = await this.pick(1);
    const inv = async (patient,offset,label,price,paid=false,method='QRIS',type='PERAWATAN') => this.newInvoice(k,{
      patient, type, date:today(offset), category:label, items:[{label,price,qty:1}], payments:paid?[{method,amount:price}]:[]
    });
    await inv(7,-6,'Pembersihan karang gigi',350000,true,'Debit');
    await this.newInvoice(k,{type:'DEPOSIT',patient:1,date:today(-5),category:'Deposit perawatan gigi',amount:800000,method:'Transfer'});
    await inv(3,-3,'Tambal gigi',700000);
    await inv(4,-3,'Kontrol ortodonti',450000,true);
    await inv(5,-2,'Perawatan saluran akar',1500000);
    await inv(8,-1,'Konsultasi dokter',50000,true,'Tunai');
    await inv(6,0,'Surat keterangan gigi',150000,true,'Tunai','MANUAL');
    await this.newInvoice(k,{type:'PERAWATAN',patient:1,date:today(),items:[{label:'Cabut gigi sederhana',tooth:'48',qty:1,price:700000},{label:'Scaling',qty:1,price:500000}]});
    await inv(2,0,'Pemeriksaan gigi',250000);
  }
}
