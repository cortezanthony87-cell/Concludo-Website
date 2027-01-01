// The date range is inclusive. Use day ordinals in UTC so Melbourne DST cannot change spans.
const day = 86400000
const at = d => Date.parse(d+"T00:00:00Z") / day
const iso = n => new Date(n*day).toISOString().slice(0,10)
const valid = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(at(d)) && iso(at(d))===d
function schedule(plan,state,eligible) {
  const end = state.fitUntil
  if (end == null) return plan
  const invalid = problem => ({...plan, problem})
  if (!valid(end)) return invalid("Choose a finish date.")
  const start=at(state.starts), stop=at(end)
  if (stop<start) return invalid("Finish date must be on or after the start date.")
  const dates = [...plan.phases.flatMap(p=>[p.starts,p.ends]),...plan.items.flatMap(t=>[t.starts,t.due])].filter(valid)
  if (!dates.length) return {...plan,target:end}
  const first=Math.min(...dates.map(at)), last=Math.max(...dates.map(at))
  const days=(a,b)=>{const list=[];for(let n=a;n<=b;n++){const d=iso(n);if(eligible(d,state)) list.push(d)}return list}
  const available=days(start,stop)
  if(!available.length) return invalid("No working days in this range. Change the dates or the skip options.")
  const source = days(first,last)
  const ranks = new Map(source.map((d,i)=>[d,i]))
  // Divide contiguous phases at boundaries so adjacent phases do not overlap
  // merely because their first and last dates rounded to the same workday.
  const blocks=plan.phases.map(p=>[ranks.get(p.starts),ranks.get(p.ends)])
  const aligned=blocks.length && blocks.length<=available.length &&
    blocks.at(-1)[1]===source.length-1 &&
    blocks.every(([a,b],i)=>a===(i?blocks[i-1][1]+1:0)&&b>=a)
  const slots=new Map(), starts=[]
  if(aligned){
    let lo=0
    blocks.forEach(([a,b],i)=>{
      starts.push(available[lo])
      const next=Math.max(lo+1,Math.min(available.length-blocks.length+i+1,
        Math.round((b+1)*available.length/source.length)))
      for(let j=a;j<=b;j++)slots.set(source[j],available[a===b?next-1:lo+Math.round((j-a)*(next-lo-1)/(b-a))])
      lo=next
    })
  }
  function map(d) {
    if(!valid(d))return d
    if(slots.has(d))return slots.get(d)
    let proportion=source.length>1 && ranks.has(d)
      ? ranks.get(d)/(source.length-1)
      : (at(d)-first)/Math.max(1,last-first)
    if(!ranks.has(d)&&source.length>1){
      const next=source.findIndex(x=>x>=d)
      proportion=(next<0?source.length-1:next)/(source.length-1)
    }
    return available[Math.round(proportion*(available.length-1))]
  }
  return {...plan, target:end, lastWork:available.at(-1), count:available.length,
    phases:plan.phases.map((p,i)=>({...p, starts:starts[i]??map(p.starts),ends:map(p.ends)})),
    items:plan.items.map(t=>({...t,starts:map(t.starts),due:map(t.due)}))}
}
function problem(state,base,items,phases) {
  if(base.problem)return base.problem
  if(state.fitUntil==null)return ""
  const outside=d=>d&&(d<state.starts||d>state.fitUntil)
  const conflict=items.find(t=>outside(t.starts)||outside(t.due))||phases.find(p=>outside(p.starts)||outside(p.ends))
  return conflict?"“"+conflict.title+"” is outside the project dates. Edit its dates or widen the range.":""
}
function Controls({state,update,base,finish,error,showCycles}) {
 const until=state.fitUntil??finish, custom=state.fitUntil!=null
 const change=patch=>update(patch)
 return <>
  <style>{`
  .cHub .plWhenBox .cdRange{flex:1 0 100%;min-width:0;display:flex;align-items:flex-end;gap:12px 16px;flex-wrap:wrap}
  .cHub .plWhenBox .cdRange label{flex:0 1 180px;min-width:0;font-weight:700;margin:0}
  .cHub .plWhenBox .cdRange input[type=date]{width:100%;min-width:0;display:block;margin:6px 0 0;height:42px;box-sizing:border-box}
  .cHub .cdRange button{padding:9px 13px;min-height:42px;font-size:14px;font-weight:600;line-height:1.3;border:1px solid #c6ceda;color:#172942;background:white;border-radius:8px;cursor:pointer}
  .cHub .cdRange button:hover{background:#f1f5fa;border-color:#687990}
  .cHub .plWhenBox .cdRange .cdInfo{font-size:14px;line-height:1.45;margin:0;flex:1 0 100%;color:#455872}
  .cHub .plWhenBox .cdRange .cdInfo[role=alert]{font-weight:600;color:#a12a20}
  @media(max-width:650px){.cHub .plWhenBox .cdRange label{flex:1 1 132px}.cHub .plWhenBox .cdRange{gap:10px}.cHub .cdRange button{font-size:13px;padding:8px 10px}}
  `}</style>
  <div className="cdRange">
   <label>Start date<input type="date" value={state.starts} required max="9998-12-31" onChange={e=>{const starts=e.target.value;if(valid(starts)&&starts<="9998-12-31") change({starts})}}/></label>
   <label>Finish date<input type="date" min={state.starts} max="9999-12-31" value={until} required aria-invalid={!!error} aria-describedby="cdRangeHint" onChange={e=>change({fitUntil:e.target.value})}/></label>
   <button type="button" onClick={()=>change({fitUntil:iso(at(state.starts)+29)})}>30 days</button>
   {custom&&<button type="button" onClick={()=>change({fitUntil:null,target:""})}>Use template length</button>}
   <p className="cdInfo" id="cdRangeHint" role={error?"alert":"status"}>{error || (custom?
    "Both dates count. We fit the schedule to the available days and keep dates you set manually."+
     (base.lastWork&&base.lastWork<until?" The last scheduled workday is "+base.lastWork.split("-").reverse().join("/")+".":"")+
     (base.count<base.phases.length?" Some phases share a day.":"")+
     (showCycles?" Each cycle scales to fit.":"") :
    "This is the suggested schedule. Choose a finish date to fit the phases, tasks, meetings and milestones to your timeframe.")}</p>
  </div>
 </>
}
