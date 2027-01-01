from playwright.sync_api import sync_playwright
import sys,os
def setup(b,i,width):
 ctx=b.new_context(viewport=dict(width=width,height=820),locale='en-AU',timezone_id='Australia/Melbourne')
 page=ctx.new_page()
 page.set_default_timeout(15000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)[:300]+' '+e.stack[:430]))
 def serve(r):
  path=r.request.url.split('/')[-1]
  if path=='case':return r.fulfill(body='<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style"><div class="cHub"><div id="root"></div></div><script type="module" src="/app.js"></script>',content_type='text/html')
  if path=='style':return r.fulfill(path=f'style{i}.css',content_type='text/css')
  if path=='app.js':return r.fulfill(path=f'test{i}.mjs',content_type='text/javascript')
  return r.fulfill(body='[]',content_type='application/json')
 ctx.route('**/*',serve)
 page.goto('https://fixture.invalid/case')
 try:
  assert page.evaluate('!!window.api'),errors
  page.evaluate("""() => {
   const {wizard,root,React}=api;
   window.drafts=[];window.created=[];window.launch=(resume=null,savedTemplates=[],key='new')=>{
   const props={key,personal:true,d:{me:'test',delivery:{teams:[]},roster:[],people:{test:'Test User'},styles:{},faces:{},savedTemplates},run:async(op,x)=>{if(op==='projectFromTemplate')created.push(x);return {id:'sample'}},read:()=>{},perform:async cb=>{try{await cb()}catch(e){window.fail=e.message}},busy:false,done:()=>{},cancel:()=>{},say:()=>{},files:{},work:async(op,x)=>{if(op==='save')drafts.push(x);if(op==='finish')created.push(x.plan);return {id:'sample',rev:1}},index:{createTeams:[]},resume}
   root.render(React.createElement(wizard,props))};launch()
  }""")
  page.wait_for_timeout(260)
  assert page.locator('.plCard').count(),errors
  return ctx,page,errors
 except:
  print(errors,page.locator('body').inner_text()[:150]);raise
def click(p,name):p.get_by_role('button',name=name,exact=True).first.click()
def campaign(p,errors):
 try:
  p.locator('.plCard').filter(has_text='Launch or campaign').first.click()
  click(p,'Use this template')
  p.get_by_label('Project name',exact=True).first.fill('30-day pre-launch')
  click(p,'Next: Dates')
  p.locator('.cdRange input').first.fill('2027-01-04')
  print(p.locator('.plWhenBox').inner_text(),flush=True)
  click(p,'30 days')
  p.wait_for_timeout(100)
  print(p.locator('.plWhenBox').inner_text(),flush=True)
 except:
  print(errors,p.locator('body').inner_text()[:480]);raise
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
  for i in [0,1]:
   ctx,p,errs=setup(b,i,1366)
   campaign(p,errs)
   p.screenshot(path=f'view{i}.png')
   print(p.evaluate('api.plans.map(p=>p.id)'),errs)
   click(p,'Next: Review');click(p,'Create project');p.wait_for_timeout(400)
   print(p.evaluate('([window.fail,created.length,created[0]?.target,created[0]?.items.length])'),errs)
   ctx.close()
