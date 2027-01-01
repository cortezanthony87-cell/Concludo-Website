from harness import *
import json,re
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
 for i in [0,1]:
  ctx,p,errors=setup(b,i,1370)
  p.on('dialog',lambda d:d.accept())
  p.set_default_timeout(6000)
  p.set_viewport_size(dict(width=1370,height=1380))
  try:
   p.evaluate("""(draft)=>{
    const {root,React,detail}=api
    const planned=draft.items.map((item,j)=>({...item,id:'r'+j,project:'p',state:j<3?'completed':'in_progress',phase:'ph'+item.phase,assignee:j<2?'test':'b',mineCalendar:true,mineHub:false,teamHub:true}))
    const phases=draft.phases.map((ph,j)=>({...ph,project:'p',id:'ph'+j}))
    const project={...draft,id:'p',team:'Marketing',tid:'M',tasks:[]},d={me:'test',today:'2027-01-13',people:{test:'Maya Chen',b:'Sam Lee'},org:'Demo studio',log:[],folders:[],phases,planned,styles:{},faces:{},files:[],roster:['test','b'].map(id=>({id,team:'M',role:'owner'})),delivery:{history:[]}}
    const approvals={'phase:ph0':{actor:'test',at:'2027-01-08'},'task:r0':{actor:'test',at:'2027-01-07'}}
    window.calls=[]
    const run=async(op,x)=>{
     calls.push([op,x])
     if(op==='phaseReview'){
      if(x.scope)approvals[x.scope+':'+x.ref]={actor:'test',at:'2027-01-14'}
      return {approvals:{...approvals},ready:{'task:r0':1,'task:r1':1,'task:r2':1,'task:r3':1,'phase:ph0':1,'phase:ph1':1,'project:all':approvals['phase:ph1']?'ok':null},canSign:true}
     }
     const row=planned.find(r=>r.id===x.id)
     if(op==='planItem'&&x.state)row.state=x.state
     if(op==='teamPick')Object.assign(row,{teamHub:x.hub,teamCalendar:x.calendar})
     if(op==='pick')Object.assign(row,{mineHub:x.hub,mineCalendar:x.calendar})
     return {}
    }
    window.redraw=()=>root.render(React.createElement(detail,{id:'p',p:project,b:{...draft,can:'Edit'},d:{...d,planned:planned.map(r=>({...r}))},back:()=>{},say:()=>{},perform:cb=>cb(),run,read:()=>redraw(),start:'Dates',files:{}}))
    redraw()
   }""",json.load(open('draft0.json')))
   p.wait_for_timeout(480)
   print(i,errors,p.locator('body').inner_text()[:400])
   p.locator('.cdStage summary').first.click()
   p.wait_for_timeout(280)
   if not i:
    p.locator('.cdProgress').screenshot(path="signed.png")
    p.locator('.cdPlan').locator('..').screenshot(path="team.png")
   p.locator('.cdStage summary').nth(1).click()
   p.get_by_label('Status: Confirm brand guidelines').first.select_option('completed')
   click(p,'Sign off phase')
   click(p,'Sign off project')
   assert p.locator('.cdProgress').get_by_text(re.compile('2 of 2 phases')).count()==1
   p.get_by_label('Action Hub for Design the launch artwork').select_option('Mine')
   p.wait_for_timeout(200)
   print('ops',p.evaluate('calls.map(c=>c[0])'))
   assert p.evaluate('calls.some(x=>x[0]==="pick"&&x[1].hub)&&calls.some(x=>x[0]==="teamPick"&&!x[1].hub)')
   p.set_viewport_size(dict(width=390,height=840))
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('document.documentElement.scrollWidth')
   assert not errors,errors
   print('PASS detail',i)
  except:
   print(errors,p.locator('body').inner_text()[:200]);raise
  ctx.close()
