import {applyAction, createTrip, MAX_AMOUNT, type Action, type Snapshot, type Trip} from '../../trips/lib/trip-core.ts';

export const STORAGE_PREFIX = 'porovnu_app:trip:v1:';
export const MAX_FILE_BYTES = 512_000;
export const MAX_SHARE_LENGTH = 12_000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const fail = (): never => { throw new Error('В файле или ссылке нет корректного расчёта «Поровну».'); };
const record = (v: unknown): Record<string, unknown> => !v || typeof v !== 'object' || Array.isArray(v) ? fail() : v as Record<string, unknown>;
const id = (v: unknown): string => typeof v === 'string' && UUID.test(v) ? v : fail();
const amount = (v: unknown): number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_AMOUNT ? v : fail();
const text = (v: unknown, max: number): string => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max ? v.trim() : fail();
const timestamp = (v: unknown): string => typeof v === 'string' && v.length <= 30 && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : fail();

export function validateTrip(value: unknown): Trip {
  const raw = record(value);
  if (!Array.isArray(raw.participants) || !Array.isArray(raw.expenses) || !Array.isArray(raw.payments)) return fail();
  if (raw.expenses.length > 500 || raw.payments.length > 500) return fail();
  const trip = createTrip(raw.title, raw.currency, raw.participants.map(p => record(p).name));
  trip.participants = raw.participants.map((p, i) => ({id: id(record(p).id), name: trip.participants[i].name}));
  const people = new Set(trip.participants.map(p => p.id));
  if (people.size !== trip.participants.length) return fail();
  const ids = new Set<string>();
  function uniqueId(value: unknown) {
    const result = id(value);
    if (ids.has(result)) return fail();
    ids.add(result);
    return result;
  }
  trip.expenses = raw.expenses.map(value => {
    const e = record(value), payerId = id(e.payerId);
    if (!people.has(payerId) || typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !Number.isFinite(Date.parse(e.date)) || new Date(e.date).toISOString().slice(0, 10) !== e.date) return fail();
    return {id: uniqueId(e.id), payerId, amount: amount(e.amount), description: text(e.description, 120), date: e.date, createdAt: timestamp(e.createdAt)};
  });
  trip.payments = raw.payments.map(value => {
    const p = record(value), fromId = id(p.fromId), toId = id(p.toId);
    if (fromId === toId || !people.has(fromId) || !people.has(toId)) return fail();
    return {id: uniqueId(p.id), fromId, toId, amount: amount(p.amount), createdAt: timestamp(p.createdAt)};
  });
  return trip;
}

export function exportText(trip: Trip): string {
  return JSON.stringify({format: 'porovnu', version: 1, exportedAt: new Date().toISOString(), trip: validateTrip(trip)});
}

export function importText(source: string): Trip {
  if (new TextEncoder().encode(source).length > MAX_FILE_BYTES) throw new Error('Файл слишком большой. Максимум — 500 КБ.');
  let value: Record<string, unknown>;
  try { value = record(JSON.parse(source)); } catch { return fail(); }
  if (value.format !== 'porovnu' || value.version !== 1) return fail();
  return validateTrip(value.trip);
}

export class LocalStore {
  private storage: StorageLike;
  constructor(storage: StorageLike) { this.storage = storage; }
  load(tripId: string): Snapshot {
    const source = this.storage.getItem(STORAGE_PREFIX + id(tripId));
    if (!source) throw new Error('Расчёт не найден на этом устройстве. Откройте копию по ссылке или загрузите сохранённый файл.');
    const value = record(JSON.parse(source));
    if (value.id !== tripId || !Number.isSafeInteger(value.version) || Number(value.version) < 1) return fail();
    return {id: tripId, version: Number(value.version), updatedAt: timestamp(value.updatedAt), trip: validateTrip(value.trip)};
  }
  private write(snapshot: Snapshot) {
    try { this.storage.setItem(STORAGE_PREFIX + snapshot.id, JSON.stringify(snapshot)); }
    catch { throw new Error('Браузер не смог сохранить расчёт. Проверьте свободное место и разрешение хранить данные сайта.'); }
    return snapshot;
  }
  create(title: unknown, currency: unknown, names: unknown) {
    return this.copy(createTrip(title, currency, names));
  }
  copy(trip: Trip) {
    return this.write({id: crypto.randomUUID(), version: 1, updatedAt: new Date().toISOString(), trip: validateTrip(trip)});
  }
  save(tripId: string, version: number, action: Action) {
    const current = this.load(tripId);
    if (current.version !== version) throw Object.assign(new Error('Расчёт изменён в другой вкладке. Данные обновлены — проверьте их и повторите действие.'), {status: 409});
    return this.write({...current, version: current.version + 1, updatedAt: new Date().toISOString(), trip: applyAction(current.trip, action)});
  }
  remove(tripId: string) { this.storage.removeItem(STORAGE_PREFIX + id(tripId)); }
  list() {
    const trips: Snapshot[] = [];
    let unreadable = 0;
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(STORAGE_PREFIX)) continue;
      try { trips.push(this.load(key.slice(STORAGE_PREFIX.length))); } catch { unreadable++; }
    }
    return {trips: trips.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), unreadable};
  }
}

export function getStore() {
  try { return new LocalStore(window.localStorage); }
  catch { throw new Error('Хранение данных в браузере недоступно. Разрешите его для этого сайта и откройте страницу заново.'); }
}

export async function saveLocal(tripId: string, version: number, action: Action) {
  const save = () => getStore().save(tripId, version, action);
  return navigator.locks ? navigator.locks.request(STORAGE_PREFIX + tripId, save) : save();
}

function base64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function boundedRead(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_FILE_BYTES) { await reader.cancel(); throw new Error('Расчёт в ссылке слишком большой.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function encodeCopy(trip: Trip) {
  const bytes = new TextEncoder().encode(exportText(trip));
  if (typeof CompressionStream === 'undefined') return 'j.' + base64(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return 'z.' + base64(await boundedRead(stream));
}

export async function decodeCopy(encoded: string) {
  if (encoded.length > MAX_SHARE_LENGTH || !/^[jz]\.[A-Za-z0-9_-]+$/.test(encoded)) return fail();
  try {
    const data = atob(encoded.slice(2).replaceAll('-', '+').replaceAll('_', '/'));
    let bytes: Uint8Array<ArrayBuffer> = Uint8Array.from(data, c => c.charCodeAt(0));
    if (encoded.startsWith('z.')) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Обновите браузер или попросите отправить расчёт файлом.');
      bytes = await boundedRead(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
    }
    return importText(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
  } catch (error) {
    if (error instanceof Error && /Обновите браузер|слишком большой/.test(error.message)) throw error;
    return fail();
  }
}

export function downloadCopy(trip: Trip) {
  const url = URL.createObjectURL(new Blob([exportText(trip)], {type: 'application/json;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'porovnu-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
