import { InputError, createTrip, applyAction, type Action, type Snapshot } from './trip-core';
type Row={id:string;access_hash:string;data:string;version:number;updated_at:string};
export class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
export async function hashKey(key:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export function snapshot(row:Row):Snapshot{return{id:row.id,version:row.version,updatedAt:row.updated_at,trip:JSON.parse(row.data)};}
export async function loadTrip(db:D1Database,id:string,key:string){
  if(!/^[a-f0-9-]{36}$/.test(id)||!/^[a-f0-9]{64}$/.test(key))throw new HttpError(404,'Счёт не найден или ссылка неполная.');
  const row=await db.prepare('SELECT id, access_hash, data, version, updated_at FROM trips WHERE id = ?').bind(id).first<Row>();
  if(!row||row.access_hash!==await hashKey(key))throw new HttpError(404,'Счёт не найден или ссылка неполная.');
  return snapshot(row);
}
export async function newTrip(db:D1Database,input:{title?:unknown;currency?:unknown;names?:unknown}){
  const trip=createTrip(input.title,input.currency,input.names);
  const key=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const id=crypto.randomUUID(),now=new Date().toISOString();
  await db.prepare('INSERT INTO trips (id, access_hash, data, version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)').bind(id,await hashKey(key),JSON.stringify(trip),now,now).run();
  return{id,key,version:1,trip,updatedAt:now};
}
export async function updateTrip(db:D1Database,id:string,key:string,version:number,action:Action){
  const current=await loadTrip(db,id,key);
  if(!Number.isInteger(version)||version!==current.version)throw new HttpError(409,'Кто-то уже обновил счёт. Данные обновлены — проверьте их и повторите действие.');
  const trip=applyAction(current.trip,action),now=new Date().toISOString();
  const result=await db.prepare('UPDATE trips SET data = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?').bind(JSON.stringify(trip),now,id,version).run();
  if(result.meta.changes!==1)throw new HttpError(409,'Кто-то уже обновил счёт. Данные обновлены — проверьте их и повторите действие.');
  return{id,trip,version:version+1,updatedAt:now};
}
export async function readBody(request:Request){
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)throw new HttpError(403,'Запрос с другого сайта запрещён.');
  if(!request.headers.get('content-type')?.includes('application/json'))throw new HttpError(415,'Ожидается JSON.');
  if(Number(request.headers.get('content-length')||0)>16384)throw new HttpError(413,'Слишком большой запрос.');
  const text=await request.text();if(text.length>16384)throw new HttpError(413,'Слишком большой запрос.');
  try{const body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw new Error();return body;}catch{throw new HttpError(400,'Некорректные данные.');}
}
export function json(value:unknown,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});}
export function failure(error:unknown){
  if(error instanceof HttpError)return json({error:error.message},error.status);
  if(error instanceof InputError)return json({error:error.message},400);
  console.error('Trip storage request failed',error instanceof Error?error.name:'Unknown error');
  return json({error:'Не удалось сохранить данные. Попробуйте ещё раз.'},500);
}
