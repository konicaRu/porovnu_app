import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import {Copy, Download, FolderOpen, Trash2, Upload, ArrowLeft, Users} from 'lucide-react';
import {settle, type Snapshot, type Trip} from '../../trips/lib/trip-core.ts';
import {decodeCopy, downloadCopy, encodeCopy, getStore, importText, MAX_FILE_BYTES, MAX_SHARE_LENGTH} from './local-store';
import {HOME, ROOT, openTrip} from './routes';

const message = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить действие.';

export function SavedTrips() {
  const [trips, setTrips] = useState<Snapshot[]>([]), [error, setError] = useState('');
  const [unreadable, setUnreadable] = useState(0), [deleting, setDeleting] = useState<Snapshot|null>(null);
  const input = useRef<HTMLInputElement>(null);
  function refresh() { try { const list = getStore().list(); setTrips(list.trips); setUnreadable(list.unreadable); } catch (e) { setError(message(e)); } }
  useEffect(() => { refresh(); window.addEventListener('storage', refresh); return () => window.removeEventListener('storage', refresh); }, []);
  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Файл слишком большой. Максимум — 500 КБ.');
      const saved = getStore().copy(importText(await file.text()));
      openTrip(saved.id);
    } catch (e) { setError(message(e)); }
  }
  function remove() { if (!deleting) return; try { getStore().remove(deleting.id); setDeleting(null); refresh(); } catch (e) { setError(message(e)); } }
  return <section className="saved-trips panel" aria-label="Сохранённые расчёты">
    <div className="saved-heading"><div><h2><FolderOpen size={20}/> Мои расчёты</h2><p>Сохранены в этом браузере. Для резервной копии скачайте файл расчёта.</p></div><button className="button secondary" onClick={() => input.current?.click()}><Upload size={17}/> Открыть файл</button><input ref={input} type="file" accept=".json,application/json" onChange={event => void loadFile(event)} hidden aria-label="Загрузить файл расчёта"/></div>
    {error && <p className="error" role="alert">{error}</p>}
    {unreadable > 0 && <p className="error" role="alert">Не удалось прочитать некоторые сохранённые расчёты. Их данные не удалены.</p>}
    {trips.length > 0 && <ul className="saved-list">{trips.map(snapshot => <li key={snapshot.id}><a href={'#trip=' + snapshot.id}><strong>{snapshot.trip.title}</strong><span>{snapshot.trip.participants.length} участников · {new Date(snapshot.updatedAt).toLocaleDateString('ru-RU')}</span></a><button className="icon-button" onClick={() => downloadCopy(snapshot.trip)} aria-label={'Скачать копию «' + snapshot.trip.title + '»'}><Download size={18}/></button><button className="icon-button danger" onClick={() => setDeleting(snapshot)} aria-label={'Удалить расчёт «' + snapshot.trip.title + '»'}><Trash2 size={18}/></button></li>)}</ul>}
    {deleting && <div className="delete-confirm" role="alert"><p>Удалить «{deleting.trip.title}» с этого устройства? Для восстановления понадобится сохранённая копия.</p><button className="button secondary" onClick={() => setDeleting(null)}>Отмена</button><button className="button secondary danger" onClick={remove}>Удалить расчёт</button></div>}
  </section>;
}

export function CopyShare({trip, onCopied}: {trip: Trip; onCopied: () => void}) {
  const [url, setUrl] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void encodeCopy(trip).then(encoded => {
      if (!active) return;
      const next = new URL(ROOT, location.origin).href + '#copy=' + encoded;
      if (next.length > MAX_SHARE_LENGTH) { setError('Расчёт слишком большой для ссылки. Скачайте копию и отправьте файл.'); return; }
      setUrl(next);
    }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [trip]);
  async function copy() {
    try { await navigator.clipboard.writeText(url); onCopied(); }
    catch { setError('Выделите ссылку в поле и скопируйте её вручную.'); }
  }
  return <>
    <p className="modal-description">В копию входят участники, расходы и отмеченные переводы. Друг сможет сохранить её у себя. Изменения в копиях не передаются друг другу автоматически.</p>
    {url && <><label htmlFor="copy-url">Ссылка на текущую копию</label><textarea id="copy-url" className="share-url" rows={3} value={url} readOnly onFocus={e => e.target.select()}/><button className="button primary wide" onClick={() => void copy()}><Copy size={17}/> Скопировать ссылку</button></>}
    {!url && !error && <p role="status">Готовим ссылку…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button secondary wide" onClick={() => downloadCopy(trip)}><Download size={17}/> Скачать копию (.json)</button>
    <p className="input-note">Файл можно переслать в мессенджере. Для открытия выберите «Мои расчёты → Открыть файл». Ссылку и файл отправляйте тем, кому хотите показать расходы.</p>
  </>;
}

export function ImportCopy({encoded}: {encoded: string}) {
  const [trip, setTrip] = useState<Trip|null>(null), [error, setError] = useState('');
  const importing = useRef(false);
  useEffect(() => {
    let active = true;
    void decodeCopy(encoded).then(value => { if (active) setTrip(value); }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [encoded]);
  function accept() {
    if (!trip || importing.current) return;
    importing.current = true;
    try {
      const snapshot = getStore().copy(trip);
      history.replaceState(null, '', HOME + '#trip=' + snapshot.id);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) { importing.current = false; setError(message(e)); }
  }
  return <main className="wrap import-page"><a className="back-link" href={HOME}><ArrowLeft size={17}/> Мои расчёты</a><section className="panel import-panel"><span className="soft-icon"><Users size={24}/></span><h1>Копия расчёта</h1>{trip ? <><h2>{trip.title}</h2><p>{trip.participants.map(p => p.name).join(', ')}</p><p>{trip.expenses.length} расходов · {(settle(trip).total / 100).toLocaleString('ru-RU')} {trip.currency}</p><p>Сохраните отдельную копию на этом устройстве. Ваши изменения будут видны только в ней.</p><button className="button primary wide" onClick={accept}>Сохранить копию и открыть</button></> : !error && <p role="status">Открываем расчёт…</p>}{error && <p className="error" role="alert">{error}</p>}</section></main>;
}
