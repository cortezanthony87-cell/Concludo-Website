from test import *
def scenarios(p):
 return p.evaluate("""()=>{
 const {plans,requests,range,eligible,make}=api;let count=0;
 for(const template of [...plans,requests]) for(const cycles of [1,template.cycles||2])for(const weekends of [true,false])for(const holidays of [true,false])for(const [starts,fitUntil] of [['2027-01-04','2027-02-02'],['2027-02-04','2027-02-04'],['2027-01-04','2027-01-10'],['2027-03-25','2027-06-13'],['2027-10-01','2028-02-29']]){
 const state={starts,fitUntil,weekends,holidays},model=make(template,starts,state,cycles),before=JSON.stringify(model),actual=range.schedule(model,state,eligible)
 if(actual.problem ||actual.target!==fitUntil||before!==JSON.stringify(model)||model.items.length!==actual.items.length||actual.phases.length!==model.phases.length)throw Error(template.id+' count or target')
 for(const it of [...actual.items,...actual.phases]){
 let end=it.due||it.ends;
 if(it.starts<starts||it.starts>end||end>fitUntil||!eligible(end,state)||!eligible(it.starts,state))throw Error(template.id+' invalid range '+JSON.stringify(it))
 }
 for(const [i,it] of actual.items.entries())if(it.key!==model.items[i].key||it.waitingOn!==model.items[i].waitingOn)throw Error(template.id+' links')
 count++
 }
 return count}""")
def validate(d,goal='2027-02-02'):
 assert d['target']==goal and d['starts']=='2027-01-04' and len(d['phases'])==5 and len(d['items'])==23
 assert all(a['ends']<b['starts'] for a,b in zip(d['phases'],d['phases'][1:]))
 for x in d['items']:
  ph=d['phases'][x['phase']]
  assert ph['starts']<=x['starts']<=x['due']<=ph['ends']<=goal
  assert '2027-01-26' not in (x['starts'],x['due'])
def full(b,i,w):
 ctx,p,errors=setup(b,i,w)
 try:
  print('running',i,w,flush=True)
  if w>500: print('schedule matrix',scenarios(p),flush=True)
  campaign(p,errors)
  end=p.get_by_label('Finish date',exact=True).first
  start=p.get_by_label('Start date',exact=True).first
  nxt=p.get_by_role('button',name='Next: Review',exact=True)
  assert end.input_value()=='2027-02-02'
  assert p.evaluate("document.querySelector('.cdRange').getBoundingClientRect().right<=innerWidth")
  click(p,'Use template length')
  assert end.input_value()=='2027-03-08'
  end.fill('2027-01-03')
  assert nxt.is_disabled() and p.locator('#cdRangeHint').get_attribute('role')=='alert'
  end.fill('2027-01-10');start.fill('2027-01-09');assert nxt.is_disabled()
  p.get_by_label('Skip weekends').first.uncheck();assert nxt.is_enabled()
  start.fill('2027-01-04');p.get_by_label('Skip weekends').first.check()
  end.fill('2027-06-18');assert end.input_value()=='2027-06-18'
  end.fill('2027-02-02')
  if i==0:
   p.wait_for_function("drafts.at(-1)?.content.form.fitUntil==='2027-02-02' && drafts.at(-1)?.content.form.starts==='2027-01-04'")
   p.evaluate("launch(drafts.at(-1),[],'resume')")
   p.wait_for_timeout(150);assert end.input_value()=='2027-02-02'
  click(p,'Next: Review');assert '30 calendar days' in p.locator('.plSummary').inner_text()
  click(p,'Back');assert end.input_value()=='2027-02-02'
  click(p,'Next: Review');click(p,'Create project')
  p.wait_for_function('created.length===1')
  d=p.evaluate("created[0]");validate(d)
  print('pass',i,w,[(x['title'],x['starts'],x['ends']) for x in d['phases']],flush=True)
  assert not errors,errors
 except:
  print(errors,p.locator('body').inner_text()[:400],p.evaluate('window.fail'),flush=True);raise
 finally: ctx.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
  for i in [0,1]:
   for w in [1366,390]: full(b,i,w)
