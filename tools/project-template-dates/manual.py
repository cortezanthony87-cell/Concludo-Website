from test import *
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for i in [0,1]:
  ctx,p,errors=setup(b,i,1366)
  p.set_viewport_size({'width':1366,'height':1100})
  campaign(p,errors)
  p.locator('.cdRange button').first.evaluate('(e)=>e.blur()')
  p.mouse.move(0,0)
  p.evaluate("window.scrollTo(0,0)")
  p.wait_for_timeout(350)
  if not i:p.screenshot(path='dates.png')
  form=p.locator('.plAdd').first
  form.locator('[aria-label=Name]').fill('Manual milestone')
  form.locator('[aria-label=Date]').fill('2027-01-29')
  form.locator('button').last.click()
  end=p.get_by_label('Finish date',exact=True).first
  end.fill("2027-01-25")
  assert 'Manual milestone' in p.locator('#cdRangeHint').inner_text()
  assert p.get_by_role('button',name="Next: Review",exact=True).is_disabled()
  end.fill('2027-02-17')
  click(p,'Next: Review');click(p,'Create project')
  p.wait_for_function("created.length===1")
  d=p.evaluate("created[0]")
  assert any(x['title']=='Manual milestone' and x['due']=='2027-01-29' for x in d['items'])
  p.evaluate("""launch(null,[{id:"custom-template",cover:"website",name:"Saved design",roles:[],phases:[{title:"Design",tag:"",cycle:1,start:0,end:80}],items:[{key:'t0',kind:'Task',phase:0,title:'Send it',start:0,end:80,role:'',finish:''}]}],'saved')""")
  click(p,'Our template · Saved design')
  p.get_by_label('Project name',exact=True).first.fill('Saved instance')
  p.locator('textarea').first.fill('Ready for handover')
  click(p,'Next: Dates')
  p.get_by_label('Start date',exact=True).first.fill('2027-01-04')
  click(p,'30 days')
  click(p,'Next: Review');click(p,'Create project')
  p.wait_for_function("created.length===2")
  assert p.evaluate('created[1].items[0].due')=='2027-02-02'
  assert not errors,errors
  print('passed saved and manual',i,flush=True)
  ctx.close()
