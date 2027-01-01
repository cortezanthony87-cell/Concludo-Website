from harness import *
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
 ctx,p,errors=setup(b,0,1350)
 print(p.evaluate("""async ops=>{
 const {React,root,grid,make,plans,requests}=api
 let results=[]
 const choices=api.phase().choices
 if(choices.length!==new Set(choices).size)throw Error("duplicate kind")
 for(let t of [...plans,...ops,requests]){
  const model=make(t,'2027-01-04',{weekends:true,holidays:true},t.cycles||1)
  const rows=model.items.map(it=>({...it,assignee:'test',state:'not_started'}))
  if(!model.phases.length)throw Error('missing phases '+t.id)
  root.render(React.createElement(grid,{key:t.id,rows,phases:model.phases,people:{test:'Maya Chen'},members:['test'],me:'test',canEdit:true,canTeam:true,add:()=>{},pick:()=>{},editPhases:()=>{}}))
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  let lines=[...document.querySelectorAll('.cdLine:not(.cdHeader)')]
  if(lines.length!==rows.length||document.querySelectorAll('.cdAdd').length<model.phases.length||lines.some(el=>el.querySelectorAll('.cdDest').length!==2||el.querySelectorAll('select[aria-label^="Action Hub for"]').length!==1||el.querySelectorAll('select[aria-label^="Calendar for"]').length!==1))throw Error(t.id+' count '+lines.length+' vs '+rows.length)
  results.push([t.id,rows.length])
 }
 return [choices.length,results,results.reduce((n,r)=>n+r[1],0)]}""",json.load(open('ops.json'))))
 assert not errors,errors
