import React, {useRef, useState} from 'react';
import type {CalendarItem} from '../lib/calendar/calendarTypes';
import type {SupabaseClient} from '@supabase/supabase-js';

type Props = {client:SupabaseClient, userId:string, rows:CalendarItem[], search:string, onRemoved:(ids:Set<string>)=>void};
export function CalendarBulk({client,userId,rows,search,onRemoved}:Props) {
 const dialog=useRef<HTMLDialogElement>(null);
 const lock=useRef(false);
 const [query,q]=useState(''), [kind,k]=useState(''), [from,f]=useState(''), [to,t]=useState('');
 const [snapshot,snap]=useState<CalendarItem[]>([]);
 const [chosen,pick]=useState(new Set<string>());
 const [review,confirm]=useState(false), [busy,saving]=useState(false), [error,fail]=useState('');
 const match=(r:CalendarItem)=>[r.title,r.source_title,r.owner_name,r.reference,r.source_reference].some(x=>x?.toLowerCase().includes(query.trim().toLowerCase()));
 const filtered=snapshot.filter(r=>match(r)&&(!kind||kind===r.type)&&(!from||!!r.due_date&&r.due_date>=from)&&(!to||!!r.due_date&&r.due_date<=to));
 const selected=filtered.filter(r=>chosen.has(r.id));
 const clear=()=>{pick(new Set());fail('');confirm(false)};
 function open(){
  clear();q(search);k('');f('');t('');
  snap(rows.filter(r=>r.creator_id===userId&&r.visibility==='private'&&!r.deleted_at&&!r.calendar_id&&!r.organization_id&&(!r.owner_id||r.owner_id===userId)&&r.updated_at&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(r.id)));
  dialog.current?.showModal();
 }
 async function remove(){
  if(lock.current||!review||!selected.length||!userId)return;
  lock.current=true;saving(true);fail('');
  try{
   const {data,error:problem}=await client.rpc('calendar_bulk_remove_v1',{items:selected.map(({id,updated_at})=>({id,updated_at}))});
   if(problem||data!==selected.length){fail(problem?.code==='P0001'?'An item changed. Close this window and refresh before selecting again.':'Could not confirm the deletion. Refresh Calendar before trying again.');return}
   onRemoved(new Set(selected.map(r=>r.id)));
   dialog.current?.close();
   snap([]);clear();
  }catch{fail('Connection interrupted. Refresh Calendar to check which items remain.')}
  finally{lock.current=false;saving(false)}
 }
 const ua=selected.length;
 return <>
 <style>{`
 .calendar-topbar-actions:has(.cb-start){flex-wrap:wrap;gap:8px}
 .calendar-topbar-actions:has(.cb-start) .calendar-search-box{min-width:120px;flex:1 1 145px}
 .cb-start,.cb-win button{color:#16263f;background:white;padding:8px 12px;border:1px solid #ccd6e6;border-radius:6px;font-size:13px;font-weight:600;line-height:1.3;cursor:pointer;white-space:nowrap}
 .cb-start{font-size:12px;font-weight:700}
 .cb-win{color:#16263f;background:white;padding:0;width:min(680px,94vw);max-width:94vw;max-height:94dvh;border:0;border-radius:14px;margin:auto;white-space:normal;text-align:left;box-shadow:0 16px 70px #07132760}
 .cb-win::backdrop{background:#06182ca3}
 .cb-win[open]{display:flex;flex-direction:column;overflow:hidden}
 .cb-win *{box-sizing:border-box;font-family:inherit}
 .cb-win header,.cb-win footer,.cb-win .cb-tools,.cb-win .cb-controls{padding:14px 20px;display:flex;align-items:center;gap:9px;flex-wrap:wrap;width:100%;position:static;height:auto;background:white;color:#16263f}
 .cb-win header{display:block;background:#16263f;color:white}
 .cb-win h2{font-size:20px;color:white;margin:0 0 6px;line-height:1.2}
 .cb-win p{font-size:13px;line-height:1.4;margin:0;color:inherit}
 .cb-win .cb-controls{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding-bottom:2px}
 .cb-win label{font-size:13px;color:#364a64;min-width:0}
 .cb-win select,.cb-win input:not([type=checkbox]){border:1px solid #c7d2e2;border-radius:6px;color:#102439;min-width:0;background:white;width:100%;font:inherit;padding:8px;height:38px;display:block;margin-top:3px}
 .cb-win footer,.cb-win .cb-tools{justify-content:space-between;font-size:14px;border-top:1px solid #dce2ec}
 .cb-win .cb-tools{border:0;padding-block:10px}
 .cb-win .cb-list{flex:1 1 auto;overflow:auto;min-height:65px;border-top:1px solid #e0e7f1}
 .cb-win .cb-row{padding:12px 20px;display:flex;align-items:center;gap:12px;border-bottom:1px solid #dde4ec;font-size:14px;cursor:pointer;overflow-wrap:anywhere;line-height:1.4}
 .cb-win .cb-row:has(:checked){background:#f0f6fd}
 .cb-win input[type=checkbox]{accent-color:#21395c;height:19px;width:19px;flex-shrink:0}
 .cb-win small{display:block;color:#536781;font-size:12px;margin-top:4px}
 .cb-win button{font:inherit;font-weight:600}
 .cb-win button:disabled{opacity:.48;cursor:default}
 .cb-win .cb-primary{background:#e8b938;border-color:#d9a92c}
 .cb-win .cb-danger{background:#a3272c;color:white;border-color:#a3272c}
 .cb-win .cb-error{padding:10px 20px;background:#fff1ee;color:#862228}
 @media(max-width:520px){.cb-win .cb-controls,.cb-win .cb-row,.cb-win header,.cb-win footer,.cb-win .cb-tools{padding:10px 12px}.cb-win button{padding:8px;font-size:13px}.cb-win .cb-list{min-height:42px}}
 @media(max-height:490px){.cb-win[open]{overflow:auto;display:block}.cb-win .cb-list{max-height:230px}.cb-win footer{position:sticky;bottom:0}}
 `}</style>
 <button className="cb-start" type="button" onClick={open}>Select items</button>
 <dialog className="cb-win" ref={dialog} aria-labelledby="cb-title" onCancel={e=>{if(lock.current)e.preventDefault()}}>
 <header><h2 id="cb-title">{review?'Review deletion':'Select calendar items'}</h2>
 <p>{review?'Only the entries below will be removed from Calendar. The original actions and projects will stay in place.':'Your private Calendar entries across all dates. Shared entries and reminders managed in Project Hub are excluded.'}</p></header>
 {!review&&<>
 <div className="cb-controls">
 <label>Search<input type="search" value={query} placeholder="Title, owner or source file" onChange={e=>{clear();q(e.target.value)}}/></label>
 <label>Type<select value={kind} onChange={e=>{clear();k(e.target.value)}}><option value="">All types</option>{Array.from(new Set(snapshot.map(r=>r.type))).sort().map(x=><option key={x} value={x}>{x.replaceAll('_',' ')}</option>)}</select></label>
 <label>From<input type="date" value={from} onChange={e=>{clear();f(e.target.value)}}/></label>
 <label>To<input type="date" value={to} onChange={e=>{clear();t(e.target.value)}}/></label>
 </div>
 <div className="cb-tools"><strong aria-live="polite">{ua} of {filtered.length} selected</strong>
 <button type="button" disabled={!filtered.length} onClick={()=>pick(ua===filtered.length?new Set():new Set(filtered.map(r=>r.id)))}>{ua===filtered.length&&ua?'Clear selection':'Select all ('+filtered.length+')'}</button></div></>}
 <div className="cb-list" key={review?'review':'choose'}>
 {!filtered.length&&<p style={{padding:20}}>{from&&to&&from>to?'Choose an end date on or after the start date.':'No matching private Calendar items.'}</p>}
 {(review?selected:filtered).map(r=><label className="cb-row" key={r.id}>{!review&&<input type="checkbox" checked={chosen.has(r.id)} onChange={()=>{const next=new Set(chosen);if(!next.delete(r.id))next.add(r.id);pick(next)}}/>}
 <span><b>{r.title}</b><small>{[r.due_date?.split('-').reverse().join('/')||'No date',r.due_time?.slice(0,5),r.type.replaceAll('_',' '),r.status.replaceAll('_',' '),r.source_title].filter(Boolean).join(' · ')}</small></span></label>)}
 </div>
 {!!error&&<p className="cb-error" role="alert">{error}</p>}
 {ua>1000&&<p className="cb-error">Narrow the selection to 1,000 or fewer entries.</p>}
 <footer><button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
 {review&&<button type="button" disabled={busy} onClick={()=>{confirm(false);fail('')}}>Back</button>}
 {review?<button key="confirm" type="button" className="cb-danger" disabled={busy||!!error} onClick={remove}>{busy?'Deleting…':'Delete '+ua+(ua===1?' item':' items')}</button>:
 <button key="review" type="button" className="cb-primary" disabled={!ua||ua>1000} onClick={()=>confirm(true)}>Review selected ({ua})</button>}</footer>
 </dialog></>
}
