// Concludo Project Hub. Document content is data only. All extraction stays on device.
const cols=['Type','Title','Start','Due','Owner','Phase','Instructions','Detail','Status']
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const pattern=/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?\s+\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\b/ig
const times=/\b(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:\s?[ap]\.?m\.?)?|(?:1[0-2]|0?[1-9])\s?[ap]\.?m\.?)\b(?:\s+(?:AEDT|AEST|AWST|ACDT|ACST|UTC|GMT))?/ig
const clean=s=>String(s??'').replace(/\s+/g,' ').trim()
function date(s){
 const match=String(s).match(pattern)?.[0]
 if(!match)return ''
 const a=match.replace(/(\d)(st|nd|rd|th)\b/i,'$1').split(/[, ./-]+/)
 if(/^\d{4}$/.test(a[0]))a.reverse()
 if(/^[a-z]/i.test(a[0]))[a[0],a[1]]=[a[1],a[0]]
 if(isNaN(+a[1]))a[1]=months.indexOf(a[1].toLowerCase().slice(0,3))+1
 const [d,m,y]=a.map(Number),dt=new Date(Date.UTC(y,m-1,d))
 return y>=1900&&y<2200&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?dt.toISOString().slice(0,10):''
}
const fail=msg=>{throw Error(msg)}
function sheet(rows,meta={}){
 if(!rows.length)fail('No actions, decisions or dates could be read. Try an unlocked PDF, a clearer scan or a table with Task and Due headings.')
 const dates=rows.flatMap(r=>[r[2],r[3]]).filter(Boolean).sort()
 return [{name:'Plan',rows:[cols,...rows],project:{start:dates[0],end:dates.at(-1),...meta}}]
}
// Calendars with a date rail and separate channel/time entries. Ignore caption appendices.
function schedule(pages){
 const plans=pages.filter(p=>p.words.some(s=>/suggested post times/i.test(s)))
 if(!plans.length)return
 const cover=pages[0].words,rows=[],holds=[],all=cover.join(' ')
 const hold=all.match(/\bHold ([\w.-]+) until [^.]+/i)
 const goal=cover.findIndex(s=>/^what counts as success/i.test(s))
 const meta={name:cover.slice(0,2).join(' '),outcome:goal>=0?cover.slice(goal+1,goal+4).join(' '):'',holds}
 let posts=0
 for(const p of plans){
  const a=p.words,month=a.find(s=>/^[A-Za-z]{3,9} 20\d\d$/.test(s)&&date('1 '+s))
  if(!month)return
  const tz=a.join(' ').match(/\b(?:A[CEW][SD]T|UTC)\b/)?.[0]||''
  const idx=a.flatMap((s,i)=>/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(s)&&/^\d\d?$/.test(a[i+1])?[i]:[])
  if(!idx.length)return
  const phase=a.find(s=>/^\d+[–-]\d+ [A-Za-z]+$/.test(s))||''
  for(const [k,i] of idx.entries()){
   const due=date(a[i+1]+' '+month),title=a[i+2],rest=a.slice(i+3,idx[k+1]??a.length)
   if(!due||!title)fail('Check the date headings in the posting plan.')
   const stop=rest.findIndex(s=>/^Numbers in brackets|^DRAFT$/i.test(s))
   if(stop>=0)rest.splice(stop)
   const details=rest.filter(s=>s!=='•'&&!/^\S+\s+\d\d:\d\d\b/.test(s)).join(' ')+ ' (p. '+p.num+')'
   rows.push(['Task',title,due,due,'',phase,details,'',''])
   for(const s of rest){
    const m=s.match(/^(\S+)\s+([0-2]\d:[0-5]\d)\b(.*)$/)
    if(!m)continue
    const held=hold&&hold[1].toLowerCase()===m[1].toLowerCase()
    if(held)holds.push(rows.length)
    const time=clean(m[2]+' '+tz)
    rows.push(['Task',(held?'On hold · ':'')+m[1]+' '+time+' · '+title,due,due,'',phase,
     (held?hold[0]+'. ':'')+'Suggested post: '+s+' '+tz+'. '+details,'',held?'Waiting':''])
    posts++
   }
  }
 }
 const expected=all.match(/(\d+) organic posts/i)
 if(expected&&+expected[1]!==posts)fail('The number of posts read differs from the cover. Check the source or export the schedule as CSV.')
 meta.note=(rows.length-posts)+' daily tasks and '+posts+' suggested posts. '+(holds.length?holds.length+' left unticked. '+hold[0]+'. ':'')+'Check media and captions in the original file.'
 return sheet(rows,meta)
}
function notes(lines){
 let meta={},rows=[],section='',phase='',page='',pending=''
 for(let str of lines){
  if(typeof str==='object'){page=str.page;section='';pending='';continue}
  let raw=clean(str),s=raw.replace(/^(?:[-#*•–]+\s*|\d+[.)]\s+|\[[ xX]\]\s*)+/,'').trim()
  if(s.length>12000)fail("Choose shorter lines of text.")
  if(!s||/^(?:page )?\d+(?:\s*(?:\/|of)\s*\d+)?$/i.test(s))continue
  let m=s.match(/^(project(?: name| title)?|campaign|title|objective|goal|outcome|purpose|phase|stage|project start|start date|project end|finish date|end date)\s*[:–-]\s*(.+)$/i)
  if(m){
   if(/^(phase|stage)/i.test(m[1]))phase=m[2]
   else if(/^(project start|start date)/i.test(m[1]))meta.start=date(m[2])
   else if(/^(project end|end date|finish date)/i.test(m[1]))meta.end=date(m[2])
   else if(/^(project|campaign|title)/i.test(m[1]))meta.name??=m[2]
   else meta.outcome??=m[2]
   continue
  }
  let head=s.match(/^(action(?: item)?s?|next steps?|tasks?|meetings?|milestones?|decisions?|agreements?|risks?|lessons?|agreed actions?)\s*:?$/i)
  if(head){section=head[1];continue}
  if(/^(?:date|day)\s+(?:task|time|action|description|owner)|^(?:task|action|item|meeting|title)\s+(?:owner|who|due|date|start)\b/i.test(s))continue
  if(/^[a-z]+\s+20\d\d$/i.test(s)&&date('1 '+s))continue
  if(/^.{1,55}:$/.test(s)){section='';continue}
  const link=s.match(/^(owner|who|assigned to|due(?: date)?|deadline|time|date)\s*:\s*(.*)$/i)
  if(link&&rows.length){
   let r=rows.at(-1)
   if(/owner|who|assigned/i.test(link[1]))r[4]=link[2]
   else if(date(s))r[3]=date(s)
   if(s.match(times))r[1]+=' · '+s.match(times).join(' ')
   r[6]+=' '+s;continue
  }
  const ds=s.match(pattern)||[],ts=s.match(times)||[]
  const label=s.match(/^(action(?: item)?|agreed action|task|meeting|milestone|decision|agreed|agreement|risk|lesson|resolution|deadline)\s*[:–-]\s*/i)
  const owner=s.match(/\b(?:owner|assigned to|responsible|who)\s*[:=]\s*([^,;|•]+?)(?=\s+(?:by|due|on|at|deadline)\b|[;,|•]|$)/i)?.[1]||s.match(/^(?:Action:\s*)?([A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+){0,2}) (?:will|to|agreed to) \w/)?.[1]||''
  const agreed=/^(?:(?:we|the team|it was|they)\s+)?(?:agreed|decided|approved|resolved)\b/i.test(s)
  const actionable=label||owner||agreed||section||/^[-•*] |^\d+[.)] /.test(raw)||/^(?:send|share|prepare|book|draft|publish|confirm|review|deliver|check|finalise|follow up|schedule|submit|assign|update|complete|organise|call|approve|launch|create)\b/i.test(s)||/\b(?:will|shall|must|due by|agreed to)\b/i.test(s)
  if(!actionable&&!ds.length&&!ts.length){
   if(!rows.length&&!meta.name&&s.length<85&&!/[.!?]$/.test(s))meta.name=s
   else if(rows.length&&rows.at(-1)[6].length<1600)rows.at(-1)[6]+=' '+s
   continue
  }
  if(ds.length===1&&s.replace(pattern,'').replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*/i,'').replace(/[, :–-]/g,'')===''){pending=date(s);continue}
  const key=label?.[1]||(agreed?'decision':section||s)
  const kind=/^(?:decision|agreed(?! action)|agreement|resolution)/i.test(key)?'Decision':/^risk/i.test(key)?'Risk':/^lesson/i.test(key)?'Lesson':/^milestone/i.test(key)?'Milestone':/^meeting|^call\b|\b(?:meeting|workshop|kick.off|check.in)\b/i.test(key)?'Meeting':'Task'
  const due=ds.length?date(ds.at(-1)):/\b(?:tbc|tbd|tomorrow|next|yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(s)?'':pending
  const title=s.slice(label?.[0].length||0)||s
  const info=(page?'Page '+page+' · ':'')+raw
  rows.push([kind,title,ds.length===2?date(ds[0]):'',ds.length>2?'':due,owner,phase,info,['Task','Meeting','Milestone'].includes(kind)?'':info,agreed?'Closed':''])
 }
 if(!meta.start)delete meta.start
 if(!meta.end)delete meta.end
 return sheet(rows,meta)
}

async function timed(p,ms,message){
 let t
 try{return await Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(message)),ms)})])}
 finally{clearTimeout(t)}
}
async function images(process){
 let worker,count=0
 async function scan(canvas){
  if(++count>10)fail('For scanned documents, import up to 10 pages at a time.')
  const base=location.origin+'/assets/project-ocr-v1'
  if(!worker){
   const {default:T}=await import('/assets/project-ocr-v1/tesseract.esm.min.js')
   worker=await timed(T.createWorker('eng',1,{workerBlobURL:false,workerPath:base+'/worker.min.js',corePath:base+'/tesseract-core-lstm.wasm.js',langPath:base,cacheMethod:'none',errorHandler:()=>{}}),45000,'Image reader unavailable. Try a searchable PDF.')
  }
  const {data}=await timed(worker.recognize(canvas),40000,'This scan took too long. Try a clearer image.')
  return data.text.split(/\r?\n/).map(clean).filter(Boolean)
 }
 try{
  const result=await process(scan)
  if(count)result[0].project={...result[0].project,ocr:true}
  return result
 }finally{await worker?.terminate()}
}
async function pdf(bytes,tools){
 tools.worker.workerSrc=tools.workerURL
 const task=tools.pdf({data:bytes.slice(),isEvalSupported:false,useWorkerFetch:false,maxImageSize:20000000,enableXfa:false})
 let locked
 const protectedFile=new Promise((_,reject)=>{locked=()=>reject(Error('Password protected'))})
 task.onPassword=locked
 try{
  const doc=await timed(Promise.race([task.promise,protectedFile]),18000,'Could not read PDF. Check password protection.')
  if(doc.numPages>100)fail('Choose a PDF with up to 100 pages.')
  return await images(async scan=>{
   const pages=[],lines=[]
   let size=0
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),content=await page.getTextContent()
    const items=content.items.filter(x=>x.str?.trim())
    const words=items.map(x=>clean(x.str))
    size+=words.reduce((s,x)=>s+x.length,0)
    if(size>650000)fail('Please import a shorter document.')
    const bands=[]
    for(const item of items.sort((a,b)=>b.transform[5]-a.transform[5])){
     let y=item.transform[5]
     if(!bands.length||Math.abs(y-bands.at(-1).y)>2.5)bands.push({y,items:[]})
     bands.at(-1).items.push(item)
    }
    lines.push({page:i})
    if(!words.length||words.join('').length<8){
     const v=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(3,2400/Math.max(v.width,v.height))})
     const canvas=document.createElement('canvas')
     canvas.width=viewport.width;canvas.height=viewport.height
     await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
     lines.push(...await scan(canvas))
    }else{
     let header=null
     for(const band of bands){
      const parts=band.items.sort((a,b)=>a.transform[4]-b.transform[4])
      const line=parts.map(x=>clean(x.str)).join(' ')
      const keys=parts.map(x=>clean(x.str).toLowerCase())
      if(keys.some(x=>/^(action|task|item|title|activity|description)$/.test(x))&&keys.some(x=>/^(due|date|deadline|due date)$/.test(x))){
       header=parts.map((x,j)=>({x:x.transform[4],k:keys[j]}))
       continue
      }
      if(header){
       const map={}
       for(const item of parts){
        const col=header.filter(c=>c.x<=item.transform[4]+6).at(-1)||header[0]
        map[col.k]=clean([map[col.k],item.str].join(' '))
       }
       const title=map.task||map.action||map.title||map.item||map.activity||map.description
       const due=map.date||map.due||map.deadline||map['due date']
       if(title&&due){
        const who=map.owner||map.who||map.assignee
        lines.push((map.type||'Task')+': '+title+(who?' | Owner: '+who:'')+' | Due: '+due+' '+(map.time||''))
        continue
       }
      }
      lines.push(line)
     }
    }
    pages.push({words,num:i});page.cleanup()
   }
   return schedule(pages)||notes(lines)
  })
 }finally{await task.destroy().catch(()=>{})}
}
function calendar(text){
 const rows=[]
 for(const m of text.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:(VEVENT|VTODO)\r?\n([\s\S]*?)END:\1/gi)){
  const field=k=>m[2].match(new RegExp('^'+k+'(?:;[^:\\r\\n]*)?:(.*)$','im'))?.[1]?.trim()||''
  if(field('STATUS')==='CANCELLED'||!field('SUMMARY'))continue
  const start=field('DTSTART'),end=field('DUE')||field('DTEND')
  const day=x=>date(x.slice(0,8).replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3'))
  const clock=x=>x.replace(/^\d{8}T(\d\d)(\d\d)\d\d(Z?)$/,(_,h,min,z)=>h+':'+min+(z?' UTC':''))
  const zone=m[2].match(/TZID=([^:;\r\n]+)/i)?.[1]||''
  let due=day(end)||day(start)
  if(field('DTEND')&&end.length===8&&due&&due>day(start))due=new Date(Date.parse(due)-86400000).toISOString().slice(0,10)
  const hours=[start,end].filter(x=>x.includes('T')).map(clock).join('–')
  rows.push([m[1]==='VTODO'?'Task':'Meeting',clean([field('SUMMARY'),hours,zone].join(' ')),day(start),due,'','',clean([field('DESCRIPTION'),field('LOCATION'),hours,zone,field('RRULE')?'Repeats in source. Only the first date is imported.':''].join(' ')),'',''])
 }
 return sheet(rows,{note:'Check time zones and repeats. Only the first occurrence of a recurring event is included.'})
}
const xmlNodes=(d,n)=>Array.from(d.getElementsByTagNameNS('*',n))
async function office(name,bytes,ext,tools){
 const archive=await tools.zip.loadAsync(bytes)
 const files=Object.values(archive.files)
 if(files.length>2000||files.reduce((t,f)=>t+(f._data?.uncompressedSize||0),0)>50000000)fail('This document is too large when unpacked.')
 const xml=async path=>{
  const input=await archive.file(path)?.async('string')
  if(!input||input.length>10000000||/<!DOCTYPE|<!ENTITY/i.test(input))fail('Could not safely read this document. Export it to PDF first.')
  const doc=new DOMParser().parseFromString(input,'application/xml')
  if(xmlNodes(doc,'parsererror').length)fail('Invalid office document.')
  return doc
 }
 if(ext==='xlsx')return tools.legacy(name,bytes)
 if(ext==='docx'){
  const doc=await xml('word/document.xml')
  const tables=await tools.legacy(name,bytes)
  if(xmlNodes(doc,'tbl').length&&tables.some(t=>t.rows.some(r=>r.length>1)))return tables
  const lines=xmlNodes(doc,'p').map(p=>xmlNodes(p,'t').map(t=>t.textContent).join('')).filter(Boolean)
  try{return notes(lines)}catch{if(tables.length)return tables;throw Error('No actions found in the Word document.')}
 }
 if(ext==='pptx'){
  const slides=Object.keys(archive.files).filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  const lines=[]
  for(const slide of slides.slice(0,100))lines.push(...xmlNodes(await xml(slide),'p').map(p=>xmlNodes(p,'t').map(t=>t.textContent).join('')))
  if(slides.length>100)fail('Choose a presentation with up to 100 slides.')
  return notes(lines)
 }
 const doc=await xml('content.xml')
 if(ext==='ods')return xmlNodes(doc,'table').map(t=>({name:t.getAttribute('table:name')||'',rows:xmlNodes(t,'table-row').map(r=>{
  const cells=[]
  for(const c of xmlNodes(r,'table-cell')){
   const v=c.getAttribute('office:date-value')||c.textContent
   for(let i=0;i<Math.min(101,+(c.getAttribute('table:number-columns-repeated')||1))&&cells.length<101;i++)cells.push(clean(v))
  }
  return cells
 })}))
 return notes(xmlNodes(doc,'p').map(p=>p.textContent))
}
function normalise(sheets,name){
 const meta=sheets[0]?.project||{},dates=[]
 let count=0
 for(const t of sheets){
  count+=t.rows.length
  if(count>2000)fail('Please split this import into fewer than 2,000 rows.')
  if(t.project)continue
  const h=t.rows.findIndex(r=>r.some(v=>/^(tasks?|action|title|name|item|meeting|milestone|decision|description|activity|deliverable|task name|action item)$/i.test(clean(v))))
  if(h<0)continue
  const header=t.rows[h].map(v=>clean(v).toLowerCase()),idx=rx=>header.findIndex(x=>rx.test(x))
  const due=idx(/^(due( date)?|when|date|end( date)?|finish|deadline|target date)$/),start=idx(/^(start( date)?|starts|from)$/)
  const time=idx(/^(time|start time|due time|post time)$/),title=idx(/^(tasks?|action|title|name|item|meeting|milestone|decision|description|activity|deliverable|task name|action item)$/)
  for(const row of t.rows.slice(h+1)){
   if(!row[title])continue
   for(const i of [start,due])if(i>=0&&date(row[i]))dates.push(date(row[i]))
   let clock=clean(row[time])||[row[start],row[due]].flatMap(x=>String(x||'').match(times)||[]).join('–')
   if(time>=0&&clock&&Number(clock)>=0&&Number(clock)<1)clock=new Date(Math.round(+clock*1440)*60000).toISOString().slice(11,16)
   if(clock&&!row[title].includes(clock))row[title]=clean(clock+' · '+row[title])
   if(date(row[due]))row[due]=date(row[due])
   if(date(row[start]))row[start]=date(row[start])
  }
 }
 if(!count||!sheets.length)fail('This file is empty.')
 if(JSON.stringify(sheets).length>1200000)fail('Please import a smaller section of this file.')
 dates.sort()
 meta.start||=dates[0];meta.end||=dates.at(-1)
 if(meta.start>meta.end)fail('The finish is before the start. Check your document dates.')
 meta.name=clean(meta.name||name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ')).slice(0,100)
 meta.outcome=clean(meta.outcome).slice(0,500)
 meta.note=clean((meta.ocr?'Text read from images. Verify every name, date and time. ':'')+(meta.note||'Check extracted actions and decisions before continuing.'))
 sheets[0].project=meta
 return sheets
}
async function extract(name,bytes,tools){
 const ext=name.toLowerCase().split('.').pop()
 if(!bytes.length)fail('This file is empty.')
 if(bytes.length>20*1024*1024)fail('Choose a file up to 20 MB.')
 if(ext==='pdf'||new TextDecoder().decode(bytes.slice(0,5))==='%PDF-')return pdf(bytes,tools)
 if(['jpeg','jpg','png','webp','bmp','gif'].includes(ext)){
  const b=await createImageBitmap(new Blob([bytes]))
  try{
   if(b.width*b.height>22000000)fail('Please choose a smaller image.')
   const c=document.createElement('canvas')
   c.width=b.width;c.height=b.height
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(b,0,0)
   return await images(async scan=>notes(await scan(c)))
  }finally{b.close()}
 }
 if(['xlsx','docx','pptx','ods','odt','odp'].includes(ext))return office(name,bytes,ext,tools)
 if(['csv','tsv'].includes(ext)){
  if(bytes.length>5000000||bytes.includes(0))fail('Please export a smaller UTF-8 CSV or TSV document.')
  return tools.legacy(name,bytes)
 }
 if(bytes.length>2000000)fail('For larger files, export to PDF or Excel.')
 let text
 try{text=new TextDecoder(bytes[0]===255&&bytes[1]===254?'utf-16le':'utf-8',{fatal:true}).decode(bytes)}
 catch{fail('Unsupported file. Export as PDF, DOCX, XLSX, CSV or plain text.')}
 if(/[\x00-\x08\x0e-\x1f]/.test(text))fail('Cannot read this binary file. Export as PDF or CSV.')
 if(ext==='ics'||/^BEGIN:VCALENDAR/m.test(text))return calendar(text)
 if(ext==='json'){
  const obj=JSON.parse(text),list=Array.isArray(obj)?obj:obj?.tasks||obj?.actions||obj?.items
  if(!Array.isArray(list)||!list.length||list.length>1999)fail('Choose JSON containing a list of tasks.')
  const keys=[...new Set(list.flatMap(row=>Object.keys(row)))]
  if(keys.length>100)fail('Too many fields in this JSON.')
  const rows=[keys.map(x=>x.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ')),...list.map(row=>keys.map(k=>clean(row[k])))]
  const sheets=normalise([{name:'',rows}],name)
  Object.assign(sheets[0].project,{name:obj.name||obj.project||sheets[0].project.name,outcome:obj.goal||obj.outcome||''})
  return sheets
 }
 if(ext==='rtf')text=text.replace(/\\par[d]?\b/g,'\n').replace(/\\[a-z]+-?\d* ?|[{}]/gi,'')
 if(['htm','html','xml'].includes(ext))text=text.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<\/(?:p|div|li|h\d|tr|task|action)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&amp;/gi,'&').replace(/&nbsp;/gi,' ')
 if(ext==='md'&&/^[|]?\s*(?:Task|Action|Title|Meeting)\s*\|/im.test(text)){
  const table=text.split(/\r?\n/).filter(l=>l.includes('|')&&!/^[| :\-]+$/.test(l)).map(l=>l.trim().replace(/^\||\|$/g,'').split('|').map(clean))
  return [{name:'',rows:table}]
 }
 const lines=text.split(/\r?\n/)
 if(lines.some(x=>x.length>12000))fail('Use a document with shorter lines.')
 try{return notes(lines)}catch(e){if(['txt','md'].includes(ext))return tools.legacy(name,bytes);throw e}
}
export async function readProject(name,bytes,tools){
 try{return normalise(await extract(name,bytes,tools),name)}
 catch(e){
  if(/password|destroyed|worker was destroyed|transport destroyed/i.test(e.message))fail('This file may be password protected. Choose an unlocked copy.')
  if(/^(choose|check |this |the |no |please |unsupported|cannot |could |image reader|for |use |invalid office|too many)/i.test(e.message))throw e
  fail('Could not read this file. Try an unlocked PDF, a clear image or an exported spreadsheet.')
 }
}

