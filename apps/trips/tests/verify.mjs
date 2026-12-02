import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const runtime=await mkdtemp(join(tmpdir(),'porovnu-test-'));
try{
  for(const name of ['trip-core','trip-store']){
    const source=await readFile(`lib/${name}.ts`,'utf8');
    const output=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace("'./trip-core'","'./trip-core.mjs'");
    await writeFile(join(runtime,`${name}.mjs`),output);
  }
  const core=await import(pathToFileURL(join(runtime,'trip-core.mjs')));
  const store=await import(pathToFileURL(join(runtime,'trip-store.mjs')));
  const dbFile=join(runtime,'data.sqlite');
  let sqlite=new DatabaseSync(dbFile);
  sqlite.exec(await readFile('drizzle/0000_happy_infant_terrible.sql','utf8'));
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() { return sqlite.prepare(sql).get(...args) || null; },
            async run() { const result = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(result.changes) } }; }
          };
        }
      };
    }
  };
  assert.equal(core.parseAmount('1 234,56'),123456);
  for(const invalid of ['','-1','NaN','1,123','0','10000000,01'])assert.equal(core.parseAmount(invalid),null);
  let trip=core.createTrip('Пиренеи','EUR',['Анна','Борис','Вика']);
  const [a,b,c]=trip.participants.map(p=>p.id);
  for(const[payerId,amount]of[[a,18000],[b,9000],[c,3000]])trip=core.applyAction(trip,{type:'expense.add',payerId,amount,description:'Общий расход',date:'2026-10-08'});
  let summary=core.settle(trip);
  assert.equal(summary.total,30000);
  assert.deepEqual(summary.balances.map(p=>p.balance),[8000,-1000,-7000]);
  assert.deepEqual(summary.transfers,[{fromId:c,toId:a,amount:7000},{fromId:b,toId:a,amount:1000}]);
  while(core.settle(trip).transfers.length)trip=core.applyAction(trip,{type:'payment.add',...core.settle(trip).transfers[0]});
  assert.ok(core.settle(trip).balances.every(p=>p.balance===0));
  trip=core.applyAction(trip,{type:'payment.remove',id:trip.payments[0].id});
  assert.equal(core.settle(trip).transfers.length,1);
  assert.equal(core.settle(trip).transfers[0].amount,7000);
  assert.throws(()=>core.applyAction(trip,{type:'person.remove',id:a}),core.InputError);
  assert.throws(()=>core.applyAction(trip,{type:'expense.add',payerId:a,amount:100,description:'test',date:'2026-02-30'}),core.InputError);
  assert.throws(()=>core.applyAction(trip,{type:'person.add',name:'анна'}),core.InputError);
  for(let count=2;count<=30;count++){
    let t=core.createTrip('Exact allocation','RUB',Array.from({length:count},(_,i)=>`Person ${i}`));
    for(let i=0;i<count;i++)t=core.applyAction(t,{type:'expense.add',payerId:t.participants[i].id,amount:i*317+1,description:'Test',date:'2026-10-08'});
    const s=core.settle(t);
    assert.equal(s.balances.reduce((n,p)=>n+p.share,0),s.total);
    assert.equal(s.balances.reduce((n,p)=>n+p.balance,0),0);
    assert.ok(Math.max(...s.balances.map(p=>p.share))-Math.min(...s.balances.map(p=>p.share))<=1);
    let safety=0;
    while(core.settle(t).transfers.length){assert.ok(safety++<count);t=core.applyAction(t,{type:'payment.add',...core.settle(t).transfers[0]});}
    assert.ok(core.settle(t).balances.every(p=>p.balance===0));
  }
  console.log('PASS: exact settlement, rounding, payments and validation');
  const created=await store.newTrip(db,{title:'Shared storage test',currency:'EUR',names:['One','Two','Three']});
  assert.equal(created.key.length,64);
  const raw=sqlite.prepare('SELECT access_hash FROM trips WHERE id = ?').get(created.id);
  assert.notEqual(raw.access_hash,created.key);
  await assert.rejects(store.loadTrip(db,created.id,'0'.repeat(64)),e=>e.status===404);
  const action={type:'expense.add',payerId:created.trip.participants[0].id,amount:10001,description:'Hotel',date:'2026-10-08'};
  const competing=await Promise.allSettled([store.updateTrip(db,created.id,created.key,1,action),store.updateTrip(db,created.id,created.key,1,{...action,description:'Dinner'})]);
  assert.equal(competing.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(competing.find(r=>r.status==='rejected').reason.status,409);
  const after=await store.loadTrip(db,created.id,created.key);
  assert.equal(after.trip.expenses.length,1);
  assert.equal(after.version,2);
  await store.updateTrip(db,created.id,created.key,2,{...action,description:'Retry'});
  sqlite.close();sqlite=new DatabaseSync(dbFile);
  const persisted=await store.loadTrip(db,created.id,created.key);
  assert.equal(persisted.version,3);assert.equal(persisted.trip.expenses.length,2);
  const another=await store.newTrip(db,{title:'Other trip',currency:'RUB',names:['A','B']});
  await assert.rejects(store.loadTrip(db,another.id,created.key),e=>e.status===404);
  await assert.rejects(store.readBody(new Request('https://site.example/api/trips',{method:'POST',headers:{'content-type':'application/json',origin:'https://evil.example'},body:'{}'})),e=>e.status===403);
  sqlite.close();
  console.log('PASS: database persistence, share key isolation, concurrent edits, request validation');
}finally{await rm(runtime,{recursive:true,force:true});}
