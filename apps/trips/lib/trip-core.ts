export type Person = { id: string; name: string };
export type Expense = { id: string; payerId: string; amount: number; description: string; date: string; createdAt: string };
export type Payment = { id: string; fromId: string; toId: string; amount: number; createdAt: string };
export type Trip = { title: string; currency: 'EUR' | 'RUB' | 'USD'; participants: Person[]; expenses: Expense[]; payments: Payment[] };
export type Snapshot = { id: string; version: number; updatedAt: string; trip: Trip };
export type Action =
  | { type: 'expense.add'; payerId: string; amount: number; description: string; date: string }
  | { type: 'expense.edit'; id: string; payerId: string; amount: number; description: string; date: string }
  | { type: 'expense.remove'; id: string }
  | { type: 'person.add'; name: string }
  | { type: 'person.rename'; id: string; name: string }
  | { type: 'person.remove'; id: string }
  | { type: 'payment.add'; fromId: string; toId: string; amount: number }
  | { type: 'payment.remove'; id: string }
  | { type: 'title'; title: string };
export class InputError extends Error {}
export const MAX_AMOUNT = 1_000_000_000;
export function parseAmount(value: string): number | null {
  const s = value.trim().replace(/[\s\u00a0\u202f]/gu, '').replace(',', '.');
  if (!/^\d+(?:\.\d{0,2})?$/.test(s)) return null;
  const [whole, decimals = ''] = s.split('.');
  const amount = Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}
function clean(value: unknown, max: number, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new InputError(`${label}: от 1 до ${max} символов.`);
  return value.trim();
}
function validAmount(amount: unknown) {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) throw new InputError('Укажите сумму от 0,01 до 10 000 000.');
  return amount;
}
export function createTrip(title: unknown, currency: unknown, names: unknown): Trip {
  if (!['EUR', 'RUB', 'USD'].includes(currency as string)) throw new InputError('Выберите валюту счёта.');
  if (!Array.isArray(names) || names.length < 2 || names.length > 30) throw new InputError('Добавьте от 2 до 30 участников.');
  const normalized = names.map(name => clean(name, 40, 'Имя'));
  if (new Set(normalized.map(name => name.toLocaleLowerCase('ru'))).size !== normalized.length) throw new InputError('Имена участников должны различаться. Можно добавить фамилию.');
  return { title: clean(title, 80, 'Название'), currency: currency as Trip['currency'], participants: normalized.map(name => ({ id: crypto.randomUUID(), name })), expenses: [], payments: [] };
}
export function settle(trip: Trip) {
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const base = Math.floor(total / trip.participants.length), remainder = total % trip.participants.length;
  const balances = trip.participants.map((person, index) => {
    const paid = trip.expenses.filter(e => e.payerId === person.id).reduce((sum,e) => sum+e.amount,0);
    const sent = trip.payments.filter(p => p.fromId === person.id).reduce((sum,p) => sum+p.amount,0);
    const received = trip.payments.filter(p => p.toId === person.id).reduce((sum,p) => sum+p.amount,0);
    const share = base + (index < remainder ? 1 : 0);
    return { ...person, paid, share, sent, received, balance: paid - share + sent - received };
  });
  const creditors = balances.filter(p=>p.balance>0).map(p=>({...p,rest:p.balance})).sort((a,b)=>b.rest-a.rest);
  const debtors = balances.filter(p=>p.balance<0).map(p=>({...p,rest:-p.balance})).sort((a,b)=>b.rest-a.rest);
  const transfers: {fromId:string;toId:string;amount:number}[] = [];
  let i=0,j=0;
  while(i<debtors.length && j<creditors.length) {
    const amount=Math.min(debtors[i].rest,creditors[j].rest);
    transfers.push({fromId:debtors[i].id,toId:creditors[j].id,amount});
    debtors[i].rest-=amount; creditors[j].rest-=amount;
    if(!debtors[i].rest)i++; if(!creditors[j].rest)j++;
  }
  return {total,baseShare:base,remainder,balances,transfers};
}
export function applyAction(current: Trip, action: Action): Trip {
  if(!action || typeof action!=='object')throw new InputError('Неизвестное действие.');
  const trip=structuredClone(current);
  const person=(id:string)=>{const p=trip.participants.find(p=>p.id===id);if(!p)throw new InputError('Участник не найден. Обновите счёт.');return p;};
  const uniqueName=(value:string,except?:string)=>{const name=clean(value,40,'Имя');if(trip.participants.some(p=>p.id!==except && p.name.toLocaleLowerCase('ru')===name.toLocaleLowerCase('ru')))throw new InputError('Такое имя уже есть в счёте.');return name;};
  switch(action.type){
    case 'expense.add': case 'expense.edit': {
      person(action.payerId);validAmount(action.amount);
      const description=clean(action.description,120,'Описание');
      if(typeof action.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(action.date)||!Number.isFinite(Date.parse(action.date))||new Date(action.date).toISOString().slice(0,10)!==action.date)throw new InputError('Укажите корректную дату.');
      if(action.type==='expense.add'){
        if(trip.expenses.length>=500)throw new InputError('В одном счёте можно хранить до 500 расходов.');
        trip.expenses.push({id:crypto.randomUUID(),payerId:action.payerId,amount:action.amount,description,date:action.date,createdAt:new Date().toISOString()});
      } else {
        const index=trip.expenses.findIndex(e=>e.id===action.id);if(index<0)throw new InputError('Расход уже удалён.');
        trip.expenses[index]={...trip.expenses[index],payerId:action.payerId,amount:action.amount,description,date:action.date};
      }break;
    }
    case 'expense.remove':
      if(!trip.expenses.some(e=>e.id===action.id))throw new InputError('Расход уже удалён.');
      trip.expenses=trip.expenses.filter(e=>e.id!==action.id);break;
    case 'person.add':
      if(trip.participants.length>=30)throw new InputError('В одном счёте может быть до 30 участников.');
      trip.participants.push({id:crypto.randomUUID(),name:uniqueName(action.name)});break;
    case 'person.rename':person(action.id).name=uniqueName(action.name,action.id);break;
    case 'person.remove':
      person(action.id);
      if(trip.participants.length<=2)throw new InputError('В счёте должны остаться хотя бы два участника.');
      if(trip.expenses.some(e=>e.payerId===action.id)||trip.payments.some(p=>p.fromId===action.id||p.toId===action.id))throw new InputError('У этого участника есть расходы или переводы. Сначала исправьте эти записи.');
      trip.participants=trip.participants.filter(p=>p.id!==action.id);break;
    case 'payment.add':{
      person(action.fromId);person(action.toId);validAmount(action.amount);
      if(action.fromId===action.toId)throw new InputError('Нельзя перевести деньги самому себе.');
      if(trip.payments.length>=500)throw new InputError('Достигнут лимит переводов в этом счёте.');
      const suggested=settle(trip).transfers.find(t=>t.fromId===action.fromId&&t.toId===action.toId);
      if(!suggested||suggested.amount!==action.amount)throw new InputError('Расчёт изменился. Обновите счёт и проверьте сумму перевода.');
      trip.payments.push({id:crypto.randomUUID(),fromId:action.fromId,toId:action.toId,amount:action.amount,createdAt:new Date().toISOString()});break;
    }
    case 'payment.remove':
      if(!trip.payments.some(p=>p.id===action.id))throw new InputError('Перевод уже отменён.');
      trip.payments=trip.payments.filter(p=>p.id!==action.id);break;
    case 'title':trip.title=clean(action.title,80,'Название');break;
    default:throw new InputError('Неизвестное действие.');
  }return trip;
}
