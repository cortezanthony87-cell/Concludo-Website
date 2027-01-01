const groups={
 'Essentials':['Task','Meeting','Milestone','Deliverable','Approval','Sign-off','Decision','Review','Follow-up','Reminder','Deadline','Handover'],
 'Planning & governance':['Brief','Discovery','Research','Requirements','Scope','Estimate','Planning','Scheduling','Resource allocation','Budgeting','Forecast','Risk assessment','Issue resolution','Change request','Compliance','Audit','Contract','Legal review','Quality assurance','Inspection','Safety check'],
 'Team & clients':['Call','Email','Client update','Presentation','Workshop','Interview','Training','Onboarding','Feedback','Internal update','Stakeholder consultation','Negotiation','Support','Site visit','Appointment','Event','Retrospective'],
 'Production & delivery':['Analysis','Design','Prototype','Content creation','Copywriting','Photography','Video production','Development','Integration','Data migration','Testing','Bug fix','Procurement','Purchase order','Installation','Maintenance','Documentation','Deployment','Launch','Campaign','Social post','Publication','Distribution','Invoicing','Payment','Reporting','Evaluation','Archiving','Project closure']
}
const choices=Object.values(groups).flat(),primary=['Task','Meeting','Milestone']
const tag=/^Task type: ([^\r\n]+)(?:\r?\n|$)/
const type=r=>r.kind==='Task'?tag.exec(r.instructions||'')?.[1]||r.kind:r.kind
const body=r=>(r.instructions||'').replace(tag,'')
function Kind({row,update}){
 const selected=type(row),isCustom=!choices.includes(selected)
 function pick(value){
  const kind=primary.includes(value)?value:'Task'
  update({kind,instructions:(primary.includes(value)?'':'Task type: '+value+'\n')+body(row)})
 }
 return <><select aria-label="Type" value={isCustom?'Other…':selected} onChange={e=>pick(e.target.value)}>{Object.entries(groups).map(([g,list])=><optgroup key={g} label={g}>{list.map(x=><option key={x}>{x}</option>)}</optgroup>)}<option>Other…</option></select>{isCustom&&<input aria-label="Custom task type" required pattern=".*\S.*" placeholder="Name the type" value={selected==='Other…'?'':selected} maxLength={55} onChange={e=>update({instructions:'Task type: '+(e.target.value||'Other…')+'\n'+body(row)})}/>}</>
}
function Text({row,update}){
 const prefix=(row.instructions||'').match(tag)?.[0]||''
 return <textarea rows={3} maxLength={4000-prefix.length} value={body(row)} onChange={e=>update({instructions:prefix+e.target.value})}/>
}
const when=x=>x?new Date(x+'T12:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'}):''
function Dest({name,row,personal,canTeam,pick,live}){
 const key='mine'+name,shared='team'+name,label=name==='Hub'?'Action Hub':'Calendar'
 const v=row[shared]?row[key]?'Both':'Team':row[key]?'Mine':'Off'
 const set=next=>{
  let flags={[key]:next==='Mine'||next==='Both'}
  if(!personal&&canTeam)flags[shared]=next==='Team'||next==='Both'
  pick([row.id??row.key],flags)
 }
 return <label className="cdDest"><small>{label}</small><select className={v==='Off'?'':'picked'} aria-label={label+' for '+row.title} value={v} onChange={e=>set(e.target.value)}>
 {['Off','Mine','Team','Both'].filter(x=>personal?['Off','Mine'].includes(x):canTeam||!!row[shared]===['Team','Both'].includes(x)).map(x=><option key={x} value={x}>{x==='Mine'?'Only me':x==='Both'?'Team + me':x}</option>)}</select></label>
}
function Progress({rows,phases,id,run,people,restricted=false,closed=false,editable,me,lead,quick=false,onStatus}){
 const [data,set]=React.useState(null),[error,warn]=React.useState(''),[busy,lock]=React.useState(false),[refresh,reload]=React.useState(0)
 const signature=JSON.stringify([id,phases,rows])
 React.useEffect(()=>{
  let valid=true
  set(null);warn('')
  Promise.resolve().then(()=>run('phaseReview',{id,restricted})).then(result=>{if(valid)set(result)}).catch(()=>valid&&warn('Could not load sign-offs. Reopen the project or retry.'))
  return ()=>{valid=false}
 },[signature,refresh])
 const finished=rows.filter(r=>r.state==='completed').length
 function action(scope,ref,done,caption){
  const k=scope+':'+ref,s=data?.approvals?.[k],ready=data?.ready?.[k]
  if(!done)return <span className="cdWait">Work open</span>
  if(s)return <span className="cdSigned">Signed off · {people[s.actor]||'Project lead'} · {new Date(s.at).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}</span>
  if(!data)return <span className="cdWait">{error?'Unavailable':'Checking…'}</span>
  if(!ready)return <span className="cdWait">{scope==='project'?'Awaiting phase sign-off':'Check progress'}</span>
  if(closed||!editable||!data.canSign)return <span className="cdWait">Awaiting sign-off</span>
  return <button type="button" className="btn cdSign" disabled={busy} onClick={async()=>{
   if(!confirm('Sign off '+caption+'? Your name and the date will be recorded.'))return
   lock(true)
   try{await run('phaseReview',{id,restricted,scope,ref:String(ref),expected:ready});reload(x=>x+1)}catch{warn('Sign-off was not saved. Refresh the project and check the latest work.')}finally{lock(false)}
  }}>Sign off {scope}</button>
 }
 const blocks=phases.map((p,i)=>({p,key:p.id??i,work:rows.filter(r=>r.phase===(p.id??i))}))
 const loose=rows.filter(r=>!blocks.some(b=>b.key===r.phase))
 if(loose.length)blocks.push({key:'none',work:loose})
 return <section className="cdProgress">
 <div className="cdTop"><div><small className="cdOver">Project progress</small><h2>Completion &amp; sign-off</h2></div>{action('project','all',finished>0&&finished===rows.length,'this project')}</div>
 <div className="cdTrack"><i style={{width:(rows.length?100*finished/rows.length:0)+'%'}}/></div>
 <div className="cdTop cdNumbers"><b>{finished} of {rows.length} items complete</b><span>{phases.filter((p,i)=>data?.approvals?.['phase:'+(p.id??i)]).length} of {phases.length} phases signed off</span></div>
 {error&&<p role="alert">{error} <button type="button" className="btn" onClick={()=>reload(x=>x+1)}>Retry</button></p>}
 {blocks.map(({p,key,work})=>{
  const count=work.filter(r=>r.state==='completed').length,all=count>0&&count===work.length
  return <div key={key} className="cdStage"><div className="cdTop"><b>{p?[p.tag,p.title].filter(Boolean).join(' · '):'No phase'}</b><span className="cdDone">{count} / {work.length} complete</span>{p&&action('phase',key,all,p.title)}</div>
  <details><summary>View {work.length===1?'item':'items'} and individual sign-offs</summary>{work.map(r=><div className="cdTop cdItem" key={r.id??r.key}><span>{r.title}<small>{type(r)} · {people[r.assignee]||'Unassigned'} · {when(r.due)}</small></span>{onStatus&&<span>{onStatus(r)}</span>}{action('task',r.id??rows.indexOf(r),r.state==='completed',r.title)}</div>)}</details></div>
 })}
 <p className="cdHelp">Individual sign-offs are optional. Complete every item to sign off a phase. Sign off all phases to approve the project.</p>
 </section>
}
function Grid(props){
 const {rows,phases,canEdit,canTeam,people,personal,me,editPhases,add,live,restricted,firstDay,ongoing,pick,remove,extra,remind,setRemind,target,commit,rule,blank}=props
 const [filter,setFilter]=React.useState('All'),[adding,open]=React.useState(null)
 const manager=useEditor({rows,target,commit,shift:(day,n)=>{let d=plus(day,n);while(rule&&!eligible(d,rule))d=plus(d,1);return d}})
 const options={members:props.members,phases,people,ongoing,Dialog,blank,firstDay}
 const filterRows={'All':rows,Tasks:rows.filter(x=>x.kind==='Task'),Meetings:rows.filter(x=>x.kind==='Meeting'),Milestones:rows.filter(x=>x.kind==='Milestone'),'My tasks':rows.filter(x=>x.kind==='Task'&&x.assignee===me)}
 const chosen=filterRows[filter]||rows
 const list=phases.map((p,i)=>({p,i,work:chosen.filter(r=>r.phase===(p.id??i))}))
 const loose=chosen.filter(r=>!list.some(b=>b.work.includes(r)))
 if(loose.length||(!phases.length&&!blank))list.push({i:-1,work:loose})
 const start=(p,i)=>{
  const due=[firstDay,p?.starts].filter(Boolean).sort().at(-1)||target
  open({key:'new-'+crypto.randomUUID(),fresh:true,title:'',kind:'Task',phase:p?.id??(i<0?null:i),assignee:personal?me:null,starts:due,due,waitingOn:[],finish:'',role:'',instructions:'',checklist:[],state:'not_started'})
 }
 const bulk=(rs,field,label)=>rs.length>0&&<button className="cdChip" type="button" aria-pressed={rs.every(r=>r[field])} onClick={()=>pick(rs.map(r=>r.id??r.key),{[field]:!rs.every(r=>r[field])})}>{rs.every(r=>r[field])?'✓ ':'+ '}{label}</button>
 const newPhase=canEdit&&editPhases&&<Phase phases={phases} save={editPhases} Dialog={Dialog}/>
 const empty=!phases.length&&!rows.length
 return <div className={'cdPlan'+(personal?' cdSolo':'')+(restricted?' cdPrivate':'')}>
 {manager.dialogs(options)}
 {adding&&<Editor {...options} row={adding} rows={rows} close={()=>open(null)} save={(_,draft)=>{
  if(!draft.title?.trim()||!draft.due||!draft.starts||draft.starts>draft.due)throw Error('Check the task name and dates.')
  if(firstDay&&draft.starts<firstDay)throw Error('This task starts before the project.')
  if(blank&&draft.phase==null)throw Error('Choose a phase first.')
  if(rows.some(r=>r.kind===draft.kind&&r.due===draft.due&&r.title.trim().toLowerCase()===draft.title.trim().toLowerCase()))throw Error('That item is already in the plan on this date.')
  if(target&&draft.due>target&&!confirm('Move the project finish to '+when(draft.due)+'?'))return
  add({...adding,...draft,fresh:undefined},()=>{open(null);setFilter('All')})
 }}/>}
 {empty&&blank?<div className="cdEmpty"><small className="cdOver">Build your plan</small><h2>Add your first phase</h2><p>Give this stage a name, then add the tasks, meetings and milestones that belong to it.</p>{newPhase}</div>:<>
 <div className="cdTop"><h2>Phases &amp; tasks</h2>{extra}{newPhase}</div>
 <div className="cdTop cdFilters"><div className="switch">{Object.entries(filterRows).filter(([key,v])=>v.length||key==='All'||filter===key).map(([key,v])=><button type="button" key={key} className={filter===key?'selected':''} onClick={()=>setFilter(key)}>{key} {v.length}</button>)}</div>
 {!restricted&&!!rows.length&&<label>Remind me <select value={remind||''} disabled={!rows.some(r=>r.mineCalendar)} onChange={e=>setRemind(e.target.value)}>{[['','No reminder'],['0','On the day'],['1','1 day before'],['3','3 days before'],['7','1 week before']].map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>}</div>
 {!restricted&&!!rows.length&&<div className="cdPicks"><b>Quick picks</b>{bulk(rows,'mineCalendar','My calendar')}{bulk(filterRows.Tasks,'mineHub','My Action Hub')}{!personal&&canTeam&&bulk(rows,'teamCalendar','Team calendar')}{!personal&&canTeam&&bulk(filterRows.Tasks,'teamHub','Team Action Hub')}</div>}
 {list.map(({p,i,work})=>!work.length&&filter!=='All'?null:<section className="cdGroup" key={p?.id??i}>
 <div className="cdTop cdBand"><span className="cdNo">{i<0?'—':String(i+1).padStart(2,'0')}</span><strong>{p?[p.tag,p.title].filter(Boolean).join(' · '):'No phase'}</strong>
 {p&&<small>{when(p.starts)}{p.ends!==p.starts?' – '+when(p.ends):''}</small>}
 {live&&<small>{work.filter(x=>x.state==='completed').length} of {work.length} complete</small>}
 {p&&canEdit&&editPhases&&<Phase phase={p} index={i} phases={phases} save={editPhases} Dialog={Dialog}/>}
 {canEdit&&add&&<button type="button" className="btn cdAdd" onClick={()=>start(p,i)}>+ Add task</button>}</div>
 {work.length>0&&<div className="cdLine cdHeader"><span>Work</span>{!personal&&<span>Owner</span>}<span>Due date</span>{!restricted&&<><span>Action Hub</span><span>Calendar</span></>}<span/></div>}
 {work.map(row=>{
 const id=row.id??row.key
 return <div className="cdLine" key={id}>
 <div className="cdName"><small>{type(row)}{live?' · '+(row.state==='completed'?'Complete':row.state.replace('_',' ')):''}</small><b>{row.title}</b>{row.finish&&<span>Done when {row.finish}</span>}{!!row.waitingOn?.length&&<span>Waiting on {row.waitingOn.map(id=>rows.find(r=>(r.id??r.key)===id)?.title).filter(Boolean).join(', ')}</span>}{!!row.checklist?.length&&<span>{row.checklist.filter(x=>x.done).length} of {row.checklist.length} checklist points</span>}{row.first&&row.first!==row.due&&<span>Originally {when(row.first)}</span>}</div>
 {!personal&&(canEdit?<select aria-label={'Who: '+row.title} value={row.assignee||''} onChange={e=>manager.change(id,{assignee:e.target.value||null})}><option value="">Choose later</option>{props.members.map(x=><option value={x} key={x}>{people[x]}{x===me?' (me)':''}</option>)}</select>:<span>{people[row.assignee]||'Unassigned'}</span>)}
 <div className="cdDue">{canEdit?<input type="date" aria-label={'Date: '+row.title} value={row.due} onChange={e=>e.target.value&&manager.change(id,{due:e.target.value})}/>:when(row.due)}{canEdit&&<small>{when(row.due)} {row.due.slice(0,4)}</small>}{live&&row.state!=='completed'&&row.due<today()&&<small className="cdLate">Overdue</small>}</div>
 {!restricted&&['Hub','Calendar'].map(name=><Dest {...{row,name,pick,personal,canTeam,live}} key={name}/>)}
 <div className="cdLinks">{canEdit&&<button type="button" aria-label={'Edit '+row.title} onClick={()=>manager.edit(row)}>Edit</button>}{remove&&(!live||!row.linked&&row.state!=='completed')&&<button type="button" title="Leave out" aria-label={'Leave out '+row.title} onClick={()=>remove(id)}>×</button>}</div>
 </div>
 })}
 {!work.length&&<p className="cdHelp">No tasks yet. Add the first task to this phase.</p>}</section>)}
 {!restricted&&!!rows.length&&<p className="cdHelp">{rows.filter(r=>r.mineHub).length} in my Action Hub · {rows.filter(r=>r.mineCalendar).length} on my calendar{!personal&&' · '+rows.filter(r=>r.teamHub).length+' in team Action Hub · '+rows.filter(r=>r.teamCalendar).length+' on team calendar'}</p>}
 {rows.some(r=>r.teamHub&&r.kind==='Task'&&!r.assignee)&&<p className="cdHelp">Unassigned team actions will go to the project lead.</p>}
 </>}
 </div>
}
return {Grid,Progress,Kind,Text,type,choices,when}
