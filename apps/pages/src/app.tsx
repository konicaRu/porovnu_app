'use client';

import {useState,useEffect,useRef,type FormEvent,type ReactNode} from 'react';
import {ArrowUpRight,ArrowRight,Plus,Copy,Check,Users,ReceiptText,Mountain,Link2,ArrowLeft,Pencil,Trash2,X,RefreshCw,CheckCheck,Wallet,Equal,Globe,CalendarDays} from 'lucide-react';
import {settle,parseAmount,type Trip,type Snapshot,type Action,type Expense} from '../../trips/lib/trip-core.ts';

import {getStore, saveLocal, STORAGE_PREFIX} from './local-store';
import {ROOT, HOME, PERSONAL, openTrip} from './routes';
import {SavedTrips, CopyShare, ImportCopy} from './extras';

const symbols={EUR:'€',RUB:'₽',USD:'$'};
const formatted=(amount:number,currency:Trip['currency'])=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2,minimumFractionDigits:amount%100?2:0}).format(amount/100)+' '+symbols[currency];
const day=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const dateLabel=(date:string)=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'}).format(new Date(date+'T12:00:00'));
type ModalState={kind:'expense';expense?:Expense}|{kind:'person';id?:string}|{kind:'title'}|{kind:'share'}|{kind:'summary'}|{kind:'confirm';title:string;text:string;action:Action};

function Brand(){return <a className="brand" href={HOME}><span className="brand-icon"><Equal size={24}/></span>поровну<span>.</span><span className="brand-tag">в поездке</span></a>;}
function Landscape(){return <svg viewBox="0 0 640 220" fill="none" aria-hidden="true" className="landscape"><circle cx="485" cy="58" r="34" fill="#ddebb6"/><path d="M0 218 161 36l105 110L381 20l259 198H0Z" fill="#d8e1cd"/><path d="m161 36 57 60-38-12-19 21-18-25-30 10 48-54ZM381 20l75 57-38-5-12 20-25-22-24 12-31-7 55-55Z" fill="#f5f7ef"/><path d="M0 220 76 129l85 57 90-105 140 139H0Z" fill="#a8bea0"/><path d="m270 220 133-103 111 41 62-36 64 45v53H270Z" fill="#6d936e"/><path d="m0 207 95-25 90 30 134-46 87 54H0Z" fill="#476f57"/><path d="M545 177c-122 2-52 39-143 43" stroke="#d9e9b7" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 6"/><path d="M92 124v32m-12-10 12-22 12 22H80Z" stroke="#567458" strokeWidth="3" strokeLinejoin="round"/></svg>;}
function Modal({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
  return <dialog ref={ref} className="modal" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===ref.current)onClose();}} aria-labelledby="modal-title"><div className="modal-inner"><div className="modal-head"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Закрыть"><X size={20}/></button></div>{children}<button type="button" className="text-button modal-back" onClick={onClose}><ArrowLeft size={14}/>Назад к счёту</button></div></dialog>;
}
const DEFAULT_PARTICIPANTS=['Дима','Саня','Корчаг','Родин','Чек'];
const EMPTY_PARTICIPANTS=['',''];

function Welcome({blankParticipants=false}:{blankParticipants?:boolean}){
  const initialParticipants=blankParticipants?EMPTY_PARTICIPANTS:DEFAULT_PARTICIPANTS;
  const [title,setTitle]=useState('');
  const [currency,setCurrency]=useState<Trip['currency']>('EUR');
  const [participants,setParticipants]=useState(()=>initialParticipants.map((name,id)=>({id,name})));
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const submitting=useRef(false),nextParticipantId=useRef(initialParticipants.length);
  function addParticipant(){
    if(participants.length>=30)return;
    const id=nextParticipantId.current++;
    setParticipants(people=>[...people,{id,name:''}]);
  }
  async function create(e:FormEvent){
    e.preventDefault();if(submitting.current)return;
    submitting.current=true;setBusy(true);setError('');
    try{
      const data=getStore().create(title,currency,participants.map(person=>person.name.trim()));
      openTrip(data.id);
    }catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить расчёт на устройстве.');submitting.current=false;setBusy(false);}
  }
  return <>
    <header className="site-header wrap"><Brand/><a className="quiet-link" href={ROOT+'bill/'}>Разделить один счёт <ArrowUpRight size={14}/></a></header>
    <main className="wrap welcome">
      <section className="welcome-intro">
        <p className="eyebrow">ОБЩИЕ ВПЕЧАТЛЕНИЯ. ОБЩИЕ РАСХОДЫ.</p>
        <h1>Большое путешествие.<br/><span>Один общий счёт.</span></h1>
        <p>Кто-то оплатил жильё, кто-то — ужин и дорогу.<br/>Добавьте расходы, а мы посчитаем, кто кому сколько должен.</p>
      </section>
      <p className="local-note"><Check size={18}/> Расчёт сохраняется на этом устройстве. Друзьям можно отправить копию.</p><SavedTrips/><div className="welcome-grid">
        <section className="panel create-panel">
          <div className="section-heading"><span className="soft-icon"><Mountain size={21}/></span><div><h2>Начнём с вашей компании</h2><p>{PERSONAL?'Ваша компания уже в списке':'Впишите имена своих друзей'}</p></div></div>
          <form onSubmit={create}>
            <label htmlFor="trip-title">Название поездки</label>
            <input id="trip-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} required placeholder="Введите название поездки" disabled={busy}/>
            <label htmlFor="trip-currency">Валюта общего счёта</label>
            <select id="trip-currency" value={currency} onChange={e=>setCurrency(e.target.value as Trip['currency'])} disabled={busy}><option value="EUR">€ · Евро</option><option value="RUB">₽ · Рубли</option><option value="USD">$ · Доллары</option></select>
            <p className="input-note">Все расходы в одной валюте, без пересчёта курсов.</p>
            <fieldset className="default-participants" disabled={busy}>
              <legend>Кто едет с вами? <span>{participants.length}</span></legend>
              <div className="default-participant-list">
                {participants.map((person,index)=><div className="default-participant-row" key={person.id}>
                  <span className={`avatar tone-${index%4}`} aria-hidden="true">{index+1}</span>
                  <input aria-label={`Имя участника ${index+1}`} value={person.name} maxLength={40} required placeholder="Имя участника" autoFocus={person.id>=initialParticipants.length} onChange={e=>setParticipants(people=>people.map(p=>p.id===person.id?{...p,name:e.target.value}:p))}/>
                  <button type="button" className="icon-button remove-person" aria-label={`Удалить ${person.name||'участника'}`} title={participants.length<=2?'Должно остаться хотя бы два участника':'Удалить участника'} disabled={participants.length<=2} onClick={()=>setParticipants(people=>people.filter(p=>p.id!==person.id))}><Trash2 size={16}/></button>
                </div>)}
              </div>
              <button type="button" className="button secondary add-person-button" disabled={participants.length>=30} onClick={addParticipant}><Plus size={16}/>Добавить участника</button>
              <p className="input-note">Имена можно менять. Уберите лишних или добавьте новых — от 2 до 30 человек.</p>
            </fieldset>
            {error&&<p role="alert" className="error">{error}</p>}
            <button className="button primary wide" disabled={busy} type="submit">{busy?'Создаём общий счёт…':'Создать общий счёт'}<ArrowRight size={18}/></button>
            <p className="form-footnote"><Globe size={13}/> Без регистрации · сохранение на устройстве</p>
          </form>
        </section>
        <aside className="welcome-aside">
          <div className="landscape-card"><span className="landscape-caption">Делим расходы.<br/>Сохраняем дружбу.</span><Landscape/></div>
          <div className="how-it-works"><p className="eyebrow">ТРИ ПРОСТЫХ ШАГА</p>
            <div><span>01</span><p><strong>Соберите компанию</strong>Укажите имена участников поездки.</p></div>
            <div><span>02</span><p><strong>Добавляйте, кто сколько потратил</strong>Запишите, кто заплатил и за что.</p></div>
            <div><span>03</span><p><strong>Отправьте копию друзьям</strong>Поделитесь расчётом по ссылке или файлом.</p></div>
          </div>
          <div className="example-note"><Equal size={21}/><p>Например: трое потратили 180, 90 и 30 €.<br/><strong>Доля каждого — 100 €. Второй вернёт первому 10 €, третий — 70 €.</strong></p></div>
        </aside>
      </div><Footer/>
    </main>
  </>;
}
function Footer(){return <footer className="footer"><span>Меньше подсчётов. Больше приключений.</span><span>поровну · для хорошей компании <span>✳</span></span></footer>;}

export default function TripApp(){
  const[hash,setHash]=useState(location.hash);
  useEffect(()=>{const update=()=>setHash(location.hash);window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update);},[]);
  const params=new URLSearchParams(hash.slice(1));
  if(params.has('copy'))return <ImportCopy key={hash} encoded={params.get('copy')||''}/>;
  const tripId=params.get('trip');
  return tripId?<SharedTrip key={tripId} tripId={tripId}/>:<Welcome blankParticipants={!PERSONAL}/>;
}

function SharedTrip({tripId}:{tripId:string}){
  const[snapshot,setSnapshot]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[online,setOnline]=useState(true),[lastSync,setLastSync]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[tab,setTab]=useState<'expenses'|'people'|'payments'>('expenses'),[modal,setModal]=useState<ModalState|null>(null),[busy,setBusy]=useState(false);
  const current=useRef<Snapshot|null>(null),inFlight=useRef(false);
  function accept(next:Snapshot){if(!current.current||next.version>=current.current.version){current.current=next;setSnapshot(next);}setOnline(true);setLastSync(new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}));}
  async function reload(showError=false){try{accept(getStore().load(tripId));if(showError)setError('');}catch(e){setOnline(false);if(showError||!current.current)setError(e instanceof Error?e.message:'Не удалось открыть сохранённый расчёт.');}finally{setLoading(false);}}
  useEffect(()=>{
    void reload(true);
    const changed=(event:StorageEvent)=>{if(event.key===STORAGE_PREFIX+tripId||event.key===null)void reload(true);};
    window.addEventListener('storage',changed);
    return()=>window.removeEventListener('storage',changed);
  },[tripId]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(timer);},[notice]);
  async function save(action:Action){if(inFlight.current||!current.current)return false;inFlight.current=true;setBusy(true);setError('');try{const next=await saveLocal(tripId,current.current.version,action);accept(next);setNotice(action.type==='payment.add'?'Перевод учтён. Долги пересчитаны.':'Изменения сохранены на этом устройстве');setModal(null);return true;}catch(e){if((e as {status?:number}).status===409)await reload();setError(e instanceof Error?e.message:'Не удалось сохранить изменения — попробуйте ещё раз.');return false;}finally{inFlight.current=false;setBusy(false);}}
  function open(next:ModalState){setError('');setModal(next);}
  async function copy(text:string){try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);else{const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;left:-9999px';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(!ok)throw new Error();}setNotice('Скопировано — можно отправить друзьям');}catch{setError('Не удалось скопировать автоматически. Выделите текст в поле и скопируйте вручную.');}}
  if(!snapshot)return <><header className="site-header wrap"><Brand/><a href={HOME} className="quiet-link">Новый счёт <Plus size={14}/></a></header><main className="wrap loading-state"><span className="soft-icon"><Mountain size={28}/></span><h1>{loading?'Открываем ваш общий счёт…':'Не удалось открыть счёт'}</h1>{error&&<p role="alert" className="error">{error}</p>}{!loading&&<button className="button secondary" onClick={()=>void reload(true)}><RefreshCw size={16}/>Попробовать снова</button>}</main></>;
  const{trip}=snapshot,summary=settle(trip),money=(v:number)=>formatted(v,trip.currency),name=(id:string)=>trip.participants.find(p=>p.id===id)?.name||'Участник';

  const summaryText=[trip.title,`Общие расходы: ${money(summary.total)}`,`Участников: ${trip.participants.length}`,`Доля каждого: ${money(summary.baseShare)}${summary.remainder?'–'+money(summary.baseShare+1):''}`,'',...summary.balances.map(p=>`${p.name}: оплачено ${money(p.paid)}, доля ${money(p.share)}`),'','Осталось перевести:',...(summary.transfers.length?summary.transfers.map(t=>`${name(t.fromId)} → ${name(t.toId)}: ${money(t.amount)}`):['Все рассчитались.'])].join('\n');
  return <><header className="site-header wrap"><Brand/><div className="header-actions"><a href={HOME} className="quiet-link"><Plus size={15}/>Новый счёт</a><button className="button secondary compact" onClick={()=>open({kind:'share'})}><Link2 size={16}/><span>Поделиться</span></button></div></header><main className="wrap dashboard"><section className="trip-banner"><div className="banner-text"><a className="back-link" href={HOME}><ArrowLeft size={14}/>Назад к созданию счёта</a><div className="trip-title-line"><h1>{trip.title}</h1><button className="icon-button" onClick={()=>open({kind:'title'})} aria-label="Изменить название поездки"><Pencil size={16}/></button></div><p><span className="outline-pill"><Equal size={13}/>Делим поровну</span><span className="banner-detail">Вместе — до последней копейки</span></p></div><Landscape/></section><div className="status-row"><span className={online?'sync-state':'sync-state offline'}><span/>{online?`Сохранено на устройстве · ${lastSync}`:'Не удалось открыть сохранённые данные'}</span><button className="text-button" onClick={()=>void reload(true)} aria-label="Обновить данные"><RefreshCw size={13}/><span>Обновить</span></button></div>{error&&!modal&&<p role="alert" className="error page-error">{error}</p>}<section className="stats-strip" aria-label="Сводка счёта"><div><span><Wallet size={15}/>Общие расходы</span><strong>{money(summary.total)}</strong></div><div><span><Equal size={16}/>Доля каждого{summary.remainder>0?' · от':''}</span><strong>{money(summary.baseShare)}</strong></div><div><span><Users size={15}/>В компании</span><strong>{trip.participants.length}<small>чел.</small></strong></div></section><div className="dashboard-grid"><section className="panel main-panel"><div className="tabs" role="tablist" aria-label="Разделы счёта"><button role="tab" id="tab-expenses" aria-controls="tabpanel" aria-selected={tab==='expenses'} className={tab==='expenses'?'active':''} onClick={()=>setTab('expenses')}><ReceiptText size={16}/>Расходы <span>{trip.expenses.length}</span></button><button role="tab" id="tab-people" aria-controls="tabpanel" aria-selected={tab==='people'} className={tab==='people'?'active':''} onClick={()=>setTab('people')}><Users size={16}/>Участники</button><button role="tab" id="tab-payments" aria-controls="tabpanel" aria-selected={tab==='payments'} className={tab==='payments'?'active':''} onClick={()=>setTab('payments')}><CheckCheck size={16}/>Переводы</button></div><div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
    {tab==='expenses'&&<><div className="panel-toolbar"><div><h2>Кто за что платил</h2><p>Записывайте расходы своей компании</p></div><button className="button primary compact" onClick={()=>open({kind:'expense'})}><Plus size={16}/>Добавить</button></div>{trip.expenses.length===0?<div className="empty-state"><span><ReceiptText size={31}/></span><h3>Всё начинается с первого расхода</h3><p>Отель, билеты, продукты или общий взнос —<br/>укажите сумму и того, кто заплатил.</p><button className="text-button" onClick={()=>open({kind:'expense'})}>Добавить первый расход <ArrowRight size={15}/></button></div>:<ul className="expense-list">{[...trip.expenses].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)).map(e=><li key={e.id}><span className="expense-icon"><ReceiptText size={19}/></span><div className="expense-info"><strong>{e.description}</strong><span>{name(e.payerId)} оплатил(а) · {dateLabel(e.date)}</span></div><strong className="expense-amount">{money(e.amount)}</strong><button className="icon-button edit-expense" onClick={()=>open({kind:'expense',expense:e})} aria-label={`Изменить расход «${e.description}»`}><Pencil size={15}/></button></li>)}</ul>}<div className="panel-bottom"><Users size={13}/>Каждый расход делится на всех {trip.participants.length} участников.</div></>}
    {tab==='people'&&<><div className="panel-toolbar"><div><h2>Вся компания</h2><p>Расходы и остаток с учётом переводов</p></div><button className="button secondary compact" onClick={()=>open({kind:'person'})}><Plus size={16}/>Участник</button></div><div className="people-table"><div className="people-table-head"><span>Участник / оплатил(а)</span><span>Осталось</span></div>{summary.balances.map((p,i)=><div className="person-row" key={p.id}><span className={`avatar tone-${i%4}`}>{p.name.slice(0,1).toUpperCase()}</span><div className="person-info"><strong>{p.name}</strong><span>Оплачено {money(p.paid)} · доля {money(p.share)}</span></div><div className={`person-balance ${p.balance>0?'positive':p.balance<0?'negative':'zero'}`}><strong>{money(Math.abs(p.balance))}</strong><span>{p.balance>0?'получить':p.balance<0?'перевести':'в расчёте'}</span></div><button className="icon-button" aria-label={`Изменить участника ${p.name}`} onClick={()=>open({kind:'person',id:p.id})}><Pencil size={14}/></button><button className="icon-button remove-person" aria-label={`Убрать участника ${p.name}`} title="Убрать участника" disabled={busy||trip.participants.length<=2} onClick={()=>open({kind:'confirm',title:'Убрать участника?',text:`${p.name} будет исключён из компании. Все расходы пересчитаются на оставшихся. Если у него есть расходы или переводы, сначала исправьте эти записи.`,action:{type:'person.remove',id:p.id}})}><Trash2 size={14}/></button></div>)}</div><div className="panel-bottom"><Equal size={13}/>Изменение состава пересчитывает доли во всей поездке.</div></>}
    {tab==='payments'&&<><div className="panel-toolbar"><div><h2>Уже рассчитались</h2><p>Переводы, которые участники отметили как сделанные</p></div></div>{!trip.payments.length?<div className="empty-state"><span><CheckCheck size={31}/></span><h3>Пока без переводов</h3><p>Когда переведёте деньги, отметьте это<br/>в блоке «Кто кому переводит».</p></div>:<ul className="expense-list payments-list">{[...trip.payments].reverse().map(p=><li key={p.id}><span className="expense-icon done"><Check size={18}/></span><div className="expense-info"><strong>{name(p.fromId)} → {name(p.toId)}</strong><span>Отмечено {dateLabel(p.createdAt.slice(0,10))}</span></div><strong className="expense-amount">{money(p.amount)}</strong><button className="icon-button" aria-label="Отменить отметку о переводе" onClick={()=>open({kind:'confirm',title:'Отменить отметку?',text:'Этот перевод перестанет учитываться, а остатки участников пересчитаются.',action:{type:'payment.remove',id:p.id}})}><X size={15}/></button></li>)}</ul>}</>}
  </div></section><aside className="settlements"><section className="settlement-card"><div className="settlement-heading"><span className="soft-icon"><ArrowUpRight size={22}/></span><div><p className="eyebrow">ФИНИШНАЯ ПРЯМАЯ</p><h2>Кто кому переводит</h2></div></div>{summary.transfers.length>0?<><p className="settlement-description">Чтобы у всех получилась равная доля, осталось сделать эти переводы.</p><div className="transfer-list">{summary.transfers.map((t,i)=><div className="transfer" key={`${t.fromId}-${t.toId}`}><div className="transfer-route"><span className="transfer-number">{String(i+1).padStart(2,'0')}</span><strong>{name(t.fromId)}</strong><ArrowRight size={15}/><strong>{name(t.toId)}</strong></div><div className="transfer-footer"><strong>{money(t.amount)}</strong><button disabled={busy} className="text-button" onClick={()=>open({kind:'confirm',title:'Перевод уже сделан?',text:`${name(t.fromId)} → ${name(t.toId)}: ${money(t.amount)}. Подтвердите, если деньги уже переведены. Эта отметка сама деньги не отправляет.`,action:{type:'payment.add',...t}})}><Check size={14}/>Переведено</button></div></div>)}</div><button className="button copy-summary" onClick={()=>open({kind:'summary'})}><Copy size={16}/>Скопировать расчёт</button></>:<div className="settled-state"><span><CheckCheck size={33}/></span><h3>{trip.expenses.length?'Все в расчёте!':'Долгов пока нет'}</h3><p>{trip.expenses.length?'Общие расходы поделены. Никто никому не должен.':'Добавьте расходы — здесь появится понятный план переводов.'}</p></div>}{summary.remainder>0&&<p className="rounding-info">Разница в 0,01 распределена между участниками. Точные доли — во вкладке «Участники».</p>}</section><div className="sharing-note"><Link2 size={17}/><div><strong>Поделитесь копией расчёта</strong><p>Друзья получат отдельную копию. Дальнейшие изменения у вас и у них не синхронизируются.</p><button className="text-button" onClick={()=>open({kind:'share'})}>Отправить копию <ArrowUpRight size={13}/></button></div></div></aside></div><Footer/></main>{notice&&<div className="toast" role="status"><Check size={17}/>{notice}</div>}
  {modal&&<Modal title={modal.kind==='expense'?(modal.expense?'Изменить расход':'Добавить общий расход'):modal.kind==='person'?(modal.id?'Участник поездки':'Новый участник'):modal.kind==='title'?'Название поездки':modal.kind==='share'?'Копия для друзей':modal.kind==='summary'?'Расчёт для друзей':modal.title} onClose={()=>setModal(null)}>
    {modal.kind==='expense'&&<ExpenseForm trip={trip} expense={modal.expense} busy={busy} error={error} onSave={save} onDelete={id=>open({kind:'confirm',title:'Удалить расход?',text:'Расход будет удалён из этого расчёта. Общая сумма и долги будут пересчитаны.',action:{type:'expense.remove',id}})}/>}
    {modal.kind==='person'&&<PersonForm trip={trip} id={modal.id} busy={busy} error={error} onSave={save} onDelete={id=>open({kind:'confirm',title:'Убрать участника?',text:'Все расходы будут поделены между оставшимися участниками. Удаление возможно, если у человека нет записанных расходов и переводов.',action:{type:'person.remove',id}})}/>}
    {modal.kind==='title'&&<TextForm initial={trip.title} label="Название" maxLength={80} error={error} busy={busy} onSubmit={title=>save({type:'title',title})}/>}
    {modal.kind==='share'&&<CopyShare trip={trip} onCopied={()=>setNotice('Ссылка на копию скопирована')}/>}
    {modal.kind==='summary'&&<><textarea className="summary-text" rows={12} readOnly value={summaryText} onFocus={e=>e.target.select()} aria-label="Текст расчёта"/>{error&&<p className="error" role="alert">{error}</p>}<button className="button primary wide" onClick={()=>void copy(summaryText)}><Copy size={16}/>Скопировать расчёт</button></>}
    {modal.kind==='confirm'&&<><p className="modal-description">{modal.text}</p>{error&&<p className="error" role="alert">{error}</p>}<div className="confirm-buttons"><button className="button secondary" disabled={busy} onClick={()=>setModal(null)}>Отмена</button><button className="button primary" disabled={busy} onClick={()=>void save(modal.action)}>{busy?'Сохраняем…':'Подтвердить'}</button></div></>}
  </Modal>}</>;
}

function ExpenseForm({trip,expense,busy,error,onSave,onDelete}:{trip:Trip;expense?:Expense;busy:boolean;error:string;onSave:(action:Action)=>Promise<boolean>;onDelete:(id:string)=>void}){
  const[description,setDescription]=useState(expense?.description||''),[amount,setAmount]=useState(expense?String(expense.amount/100).replace('.',','):''),[payerId,setPayer]=useState(expense?.payerId||trip.participants[0].id),[date,setDate]=useState(expense?.date||day()),[localError,setError]=useState('');
  async function submit(e:FormEvent){e.preventDefault();const cents=parseAmount(amount);if(cents===null){setError('Введите сумму от 0,01 до 10 000 000, до двух знаков после запятой.');return;}setError('');await onSave(expense?{type:'expense.edit',id:expense.id,payerId,amount:cents,description,date}:{type:'expense.add',payerId,amount:cents,description,date});}
  return <form onSubmit={submit}><label htmlFor="expense-desc">За что заплатили?</label><input id="expense-desc" autoFocus value={description} onChange={e=>setDescription(e.target.value)} required maxLength={120} placeholder="Например, жильё или общий взнос"/><div className="form-columns"><div><label htmlFor="expense-amount">Сумма, {symbols[trip.currency]}</label><input id="expense-amount" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} required placeholder="0,00" maxLength={16}/></div><div><label htmlFor="expense-date">Дата</label><input id="expense-date" type="date" value={date} onChange={e=>setDate(e.target.value)} required/></div></div><label htmlFor="expense-payer">Кто заплатил?</label><select id="expense-payer" value={payerId} onChange={e=>setPayer(e.target.value)}>{trip.participants.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select><div className="form-info"><Equal size={16}/>Делим поровну на всех {trip.participants.length} участников</div>{(localError||error)&&<p className="error" role="alert">{localError||error}</p>}<button className="button primary wide" type="submit" disabled={busy}>{busy?'Сохраняем…':expense?'Сохранить изменения':'Добавить расход'}<Check size={17}/></button>{expense&&<button className="text-button danger delete-button" type="button" disabled={busy} onClick={()=>onDelete(expense.id)}><Trash2 size={14}/>Удалить расход</button>}</form>;
}
function PersonForm({trip,id,busy,error,onSave,onDelete}:{trip:Trip;id?:string;busy:boolean;error:string;onSave:(action:Action)=>Promise<boolean>;onDelete:(id:string)=>void}){const[name,setName]=useState(trip.participants.find(p=>p.id===id)?.name||'');return <form onSubmit={e=>{e.preventDefault();void onSave(id?{type:'person.rename',id,name}:{type:'person.add',name});}}><label htmlFor="person-name">Имя участника</label><input id="person-name" value={name} onChange={e=>setName(e.target.value)} autoFocus maxLength={40} required placeholder="Как зовут участника?"/>{!id&&<p className="modal-description">После добавления все расходы поездки будут разделены поровну на новый состав компании.</p>}{error&&<p role="alert" className="error">{error}</p>}<button type="submit" className="button primary wide" disabled={busy}>{busy?'Сохраняем…':id?'Сохранить имя':'Добавить участника'}</button>{id&&<button type="button" className="text-button danger delete-button" disabled={busy} onClick={()=>onDelete(id)}><Trash2 size={14}/>Убрать из поездки</button>}</form>;}
function TextForm({initial,label,maxLength,error,busy,onSubmit}:{initial:string;label:string;maxLength:number;error:string;busy:boolean;onSubmit:(value:string)=>Promise<boolean>}){const[value,setValue]=useState(initial);return <form onSubmit={e=>{e.preventDefault();void onSubmit(value);}}><label htmlFor="text-edit">{label}</label><input id="text-edit" value={value} onChange={e=>setValue(e.target.value)} autoFocus required maxLength={maxLength}/>{error&&<p role="alert" className="error">{error}</p>}<button className="button primary wide" type="submit" disabled={busy}>{busy?'Сохраняем…':'Сохранить'}</button></form>;}
