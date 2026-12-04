import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalStore, exportText, importText, validateTrip, encodeCopy, decodeCopy, MAX_FILE_BYTES} from '../src/local-store.ts';
import {settle} from '../../trips/lib/trip-core.ts';

class MemoryStorage {
  data = new Map();
  get length(){return this.data.size;}
  key(index){return [...this.data.keys()][index]??null;}
  getItem(key){return this.data.get(key)??null;}
  setItem(key,value){this.data.set(key,value);}
  removeItem(key){this.data.delete(key);}
}
function example(){
  const memory=new MemoryStorage(),store=new LocalStore(memory);
  let saved=store.create('Наша поездка 🌄','RUB',['Аня','Борис','Вика']);
  for(const [index,amount] of [300000,200000,100000].entries()){
    saved=store.save(saved.id,saved.version,{type:'expense.add',payerId:saved.trip.participants[index].id,amount,description:'Жильё и дорога',date:'2026-12-03'});
  }
  return {memory,store,saved};
}

test('expenses survive reopening storage and transfers settle the exact balance',()=>{
  const {memory,saved}=example();
  const reopened=new LocalStore(memory);
  const current=reopened.load(saved.id);
  const summary=settle(current.trip);
  assert.equal(summary.total,600000);
  assert.equal(summary.transfers.length,1);
  assert.equal(summary.transfers[0].amount,100000);
  const paid=reopened.save(current.id,current.version,{type:'payment.add',...summary.transfers[0]});
  assert.equal(settle(paid.trip).transfers.length,0);
  assert.deepEqual(reopened.load(current.id),paid);
});

test('file imports and friend copies preserve amounts but have independent local records',()=>{
  const {store,saved}=example();
  const imported=importText(exportText(saved.trip));
  assert.deepEqual(imported,saved.trip);
  const duplicate=store.copy(imported);
  assert.notEqual(duplicate.id,saved.id);
  store.save(duplicate.id,duplicate.version,{type:'title',title:'Копия друга'});
  assert.equal(store.load(saved.id).trip.title,'Наша поездка 🌄');
  assert.equal(store.load(duplicate.id).trip.title,'Копия друга');
  store.remove(duplicate.id);
  assert.equal(store.list().trips.length,1);
  assert.deepEqual(store.load(saved.id),saved);
});

test('stale tab cannot overwrite a newer calculation',()=>{
  const {store,saved}=example();
  store.save(saved.id,saved.version,{type:'title',title:'Обновлено'});
  assert.throws(()=>store.save(saved.id,saved.version,{type:'title',title:'Старая вкладка'}),e=>e.status===409);
  assert.equal(store.load(saved.id).trip.title,'Обновлено');
});

test('quota failures are reported without claiming a successful save',()=>{
  const {memory,store,saved}=example();
  memory.setItem=()=>{throw new Error('quota');};
  assert.throws(()=>store.save(saved.id,saved.version,{type:'title',title:'Не сохранено'}),/не смог сохранить/);
  assert.equal(store.load(saved.id).trip.title,saved.trip.title);
});

test('compressed links round-trip Cyrillic, emoji, expenses and marked transfers',async()=>{
  const {store,saved}=example();
  const paid=store.save(saved.id,saved.version,{type:'payment.add',...settle(saved.trip).transfers[0]});
  assert.deepEqual(await decodeCopy(await encodeCopy(paid.trip)),paid.trip);
});

test('corrupt data, invalid references, unsupported formats and oversized input are rejected',async()=>{
  const {saved}=example();
  for(const mutate of [
    t=>t.expenses[0].amount=-1,
    t=>t.expenses[0].payerId=crypto.randomUUID(),
    t=>t.expenses[0].date='2026-02-30',
    t=>t.participants[1].id=t.participants[0].id,
    t=>t.expenses.push({...t.expenses[0]}),
    t=>t.participants[1].name=t.participants[0].name,
  ]){
    const invalid=structuredClone(saved.trip);mutate(invalid);
    assert.throws(()=>validateTrip(invalid));
  }
  assert.throws(()=>importText(JSON.stringify({format:'other',version:1,trip:saved.trip})));
  assert.throws(()=>importText(' '.repeat(MAX_FILE_BYTES+1)),/слишком большой/);
  await assert.rejects(decodeCopy('z.invalid_data'));
  const compressed=new Uint8Array(await new Response(new Blob(['x'.repeat(MAX_FILE_BYTES+1)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  await assert.rejects(decodeCopy('z.'+Buffer.from(compressed).toString('base64url')),/слишком большой/);
});

test('an unreadable record is preserved and does not hide healthy records',()=>{
  const {memory,store}=example();
  const key='porovnu_app:trip:v1:'+crypto.randomUUID();
  memory.setItem(key,'broken');
  const listed=store.list();
  assert.equal(listed.trips.length,1);
  assert.equal(listed.unreadable,1);
  assert.equal(memory.getItem(key),'broken');
});
