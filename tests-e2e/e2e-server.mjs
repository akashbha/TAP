import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';

const port=Number(process.env.E2E_PORT||4179);
const dir=mkdtempSync(join(tmpdir(),'learnspace-e2e-'));
const db=connectDatabase(join(dir,'e2e.db'));
await seedDemo(db);

const server=createHttpServer(createApi(db,{demoMode:true}));
server.listen(port,'127.0.0.1',()=>{
 console.log(`E2E server listening at http://127.0.0.1:${port}`);
});

const cleanup=()=>{
 server.close(()=>{
  db.close();
  rmSync(dir,{recursive:true,force:true});
  process.exit(0);
 });
 server.closeAllConnections();
};
process.once('SIGINT',cleanup);
process.once('SIGTERM',cleanup);
