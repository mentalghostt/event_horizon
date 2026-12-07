import {DatabaseSync,backup} from 'node:sqlite';
import {mkdir,link,unlink,access} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

/** Consistent SQLite online backup, including committed WAL; never overwrite destination. */
export async function createVerifiedBackup(sourcePath,destinationPath) {
  const source=resolve(sourcePath), destination=resolve(destinationPath);
  if(source===destination) throw new Error('Source and destination must differ.');
  await access(source);
  await mkdir(dirname(destination),{recursive:true});
  const temporary=`${destination}.${randomUUID()}.tmp`;
  const db=new DatabaseSync(source,{readOnly:true});
  try {
    await backup(db,temporary);
    const check=new DatabaseSync(temporary,{readOnly:true});
    try {
      const result=check.prepare('PRAGMA quick_check').all();
      if(result.length!==1 || Object.values(result[0])[0]!=='ok') throw new Error('Backup failed SQLite quick_check.');
    } finally {check.close();}
    // Atomic publication without clobbering any existing backup.
    await link(temporary,destination);
    return destination;
  } finally {db.close();await unlink(temporary).catch(()=>undefined);}
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [source,destination]=process.argv.slice(2);
  if(!source||!destination) {process.stderr.write('Usage: node ops/backup.mjs SOURCE.db NEW_BACKUP.db\n');process.exitCode=2;}
  else createVerifiedBackup(source,destination).then(path=>process.stdout.write(`Verified backup: ${path}\n`)).catch(error=>{process.stderr.write(`${error.message}\n`);process.exitCode=1;});
}
