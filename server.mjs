import {createServer} from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,extname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Clinic,ensure,allow,today} from './backend/clinic.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain'};
export function buildServer(path=':memory:'){
  if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
  const db=new Clinic(path);
  const attempts=new Map();
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
    const json=(value,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
    try{
      const host=req.headers.host;
      ensure(/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host||''),'Host tidak diizinkan.','',403);
      const url=new URL(req.url,'http://'+host),p=url.pathname,q=Object.fromEntries(url.searchParams);
      const post=req.method==='POST';
      ensure(post||req.method==='GET','Metode tidak didukung.','',405);
      if(!post&&!p.startsWith('/api/')){
        const f=p==='/'?'index.html':p.slice(1);
        const mime=types[extname(f)];
        ensure(/^[a-z0-9_.-]+$/i.test(f)&&mime,'Tidak ditemukan.','',404);
        const buf=readFileSync(join(root,'public',f));
        res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});return res.end(buf);
      }
      let body={};
      if(post){
        ensure(!req.headers.origin||req.headers.origin==='http://'+host,'Asal permintaan tidak sesuai.','',403);
        ensure(req.headers['content-type']?.split(';')[0]==='application/json'&&req.headers['x-eurodent']==='1','Gunakan klien EuroDent.','',403);
        let size=0;const chunks=[];
        for await(const chunk of req){size+=chunk.length;ensure(size<=100000,'Permintaan terlalu besar.','',413);chunks.push(chunk)}
        try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{ensure(false,'JSON tidak valid.','',400)}
        ensure(body && typeof body==='object'&&!Array.isArray(body),'Periksa format data.');
      }
      const sessionKey='ed_session_'+req.socket.localPort;
      const token=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(sessionKey+'='))?.slice(sessionKey.length+1)||'';
      const u=db.session(token);
      const session=user=>({user:user||null,today:today(),clinic:db.clinic()});
      const cookie=(value,age)=>res.setHeader('Set-Cookie',`${sessionKey}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}`);
      if(!post&&p==='/api/session')return json(session(u));
      if(post&&p==='/api/login'){
        const ip=req.socket.remoteAddress;
        const recent=(attempts.get(ip)||[]).filter(t=>t>Date.now()-60000);
        ensure(recent.length<15,'Terlalu banyak percobaan. Coba lagi dalam satu menit.','',429);
        attempts.set(ip,[...recent,Date.now()]);
        const login=db.login(body);attempts.delete(ip);
        db.logout(token);cookie(login.token,28800);return json(session(login.user));
      }
      if(post&&p==='/api/logout'){db.logout(token);cookie('',0);return json({ok:true})}
      allow(u);
      const route=p.match(/^\/api\/([a-z]+)(?:\/([1-9]\d{0,9}))?(?:\/([a-z]+))?$/);
      ensure(route,'Tidak ditemukan.','',404);
      const id=Number(route[2]||0),key=route[1]+(id?'/:id':'')+(route[3]?'/'+route[3]:'');
      const reads={
        dashboard:()=>db.dashboard(u),patients:()=>db.people(u),'patients/:id':()=>db.history(u,id),
        transactions:()=>db.search(u,q),'transactions/:id':()=>db.detail(u,id),
        report:()=>db.report(u,q),users:()=>db.users(u),audit:()=>db.logs(u,q)
      };
      const writes={
        patients:()=>db.addPerson(u,body),transactions:()=>db.newInvoice(u,body),
        'transactions/:id/pay':()=>db.pay(u,id,body),'transactions/:id/cancel':()=>db.cancel(u,id,body),
        users:()=>db.saveUser(u,body),'users/:id':()=>db.saveUser(u,body,id),clinic:()=>db.editClinic(u,body)
      };
      const handlers=post?writes:reads;
      ensure(Object.hasOwn(handlers,key),'Tidak ditemukan.','',404);
      return json(post?db.once(u.id,req.headers['idempotency-key'],p,body,handlers[key]):handlers[key]());
    }catch(err){
      if(err.code==='ENOENT')return json({error:'Tidak ditemukan.'},404);
      if(!err.public)console.error(err);
      json({error:err.public?err.message:'Permintaan gagal. Silakan coba kembali.',field:err.field},err.public?err.code:500);
    }
  });
  server.once('close',()=>db.conn.close());
  return server;
}
if(typeof process!=='undefined' && process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4178);
  const server=buildServer(resolve(process.env.ED_DB||join(root,'data','eurodent.sqlite')));
  server.listen(port,'127.0.0.1',()=>console.log('Euro Dent Clinic  •  http://127.0.0.1:'+server.address().port));
}
