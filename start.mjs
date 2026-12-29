import {spawn} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildServer} from './server.mjs';

const preview=process.argv.includes('--latihan');
const data=join(dirname(fileURLToPath(import.meta.url)),'data','eurodent.sqlite');
const server=buildServer(preview?':memory:':data);
const port=preview?4179:4178;
const url='http://127.0.0.1:'+port+'/';
function open(){
  console.log('\nEuro Dent Clinic - ARTEMIA\n'+url);
  if(process.platform==='win32'&&!process.argv.includes('--no-browser')){
    const p=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'});
    p.on('error',()=>console.log('Buka alamat di atas melalui browser.'));
    p.unref();
  }
}
server.once('error',async err=>{
  if(err.code==='EADDRINUSE'){
    try {
      const r=await fetch(url+'api/session',{signal:AbortSignal.timeout(2000),redirect:'error'});
      const x=await r.json();
      if(x.clinic&&x.today){console.log('Aplikasi sudah berjalan.');open();server.close();return}
    }catch{}
    console.error('Port sedang dipakai aplikasi lain. Gunakan PORT lain seperti pada README.');
  }else console.error(err.message);
  process.exitCode=1;server.close();
});
server.listen(port,'127.0.0.1',()=>{
  open();
  console.log(preview?'Mode latihan. Data hilang saat server ini ditutup.':'Database lokal di '+data);
  console.log('Biarkan jendela ini terbuka. Tekan Ctrl+C untuk berhenti.');
});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>server.close());
