import { DatabaseSync } from 'node:sqlite';
import { existsSync,mkdirSync } from 'node:fs';
import { dirname,join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
const source=resolve(process.env.ED_DB||join(here,'data','eurodent.sqlite'));
const directory=join(dirname(source),'backups');
if(!existsSync(source)){
  console.error('Belum ada database. Jalankan aplikasi dalam mode tersimpan dahulu.');
  process.exitCode=1;
}else{
  mkdirSync(directory,{recursive:true});
  const file=join(directory,'eurodent-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite');
  const db=new DatabaseSync(source,{readOnly:true});
  try{db.prepare('VACUUM INTO ?').run(file)}finally{db.close()}
  const copy=new DatabaseSync(file);
  try{
    copy.exec('DELETE FROM sessions;');
    if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Cadangan gagal diperiksa.');
    console.log('Cadangan siap disimpan di '+file);
  }finally{copy.close()}
}
