from harness import *
import re,json
def basic(p,errs,i):
 p.set_default_timeout(11000)
 p.set_viewport_size(dict(width=1400,height=1070))
 p.get_by_role('radio',name=re.compile('Blank project')).click()
 click(p,'Next: Team and access')
 p.get_by_label('Project title',exact=True).first.fill('Concludo pre-launch')
 p.get_by_label('Project description',exact=True).first.fill('Plan, approve and publish the first campaign across five channels.')
 click(p,'Next: Dates')
 p.wait_for_timeout(350)
 print('wizard',p.locator('body').inner_text()[-620:],errs)
 assert p.get_by_role("button",name="Next: Review").is_disabled()
 p.get_by_label('Start date',exact=True).first.fill('2027-01-04')
 p.get_by_label('End date',exact=True).first.fill('2027-02-02')
 p.wait_for_timeout(290)
 if not i:
  p.evaluate('document.activeElement.blur()');p.locator('.cHub').screenshot(path='empty.png')
 def phase(name):
  click(p,"Add phase")
  p.get_by_label("Phase name").fill(name)
  click(p,'Save')
 def task(title,kind,due,idx=0):
  p.locator('.cdAdd').nth(idx).click()
  p.wait_for_timeout(120)
  form=p.locator('#hub-date-edit')
  form.get_by_label('Name',exact=True).fill(title)
  form.get_by_label('Type',exact=True).select_option(kind)
  if kind=='Other…':form.get_by_label('Custom task type').fill('Brand check')
  form.get_by_label(re.compile('^Due')).fill('2027-01-'+due)
  form.get_by_label('Done when',exact=True).fill({'Design':'The creative lead has approved the artwork.','Review':'The brief includes feedback from the team.','Video production':'The first cut is ready for review.','Other…':'All five channels use the approved logo.'}[kind])
  if not i and kind=='Design':
   form.get_by_label('How to do it').fill('Use the approved logo and check the layout on a phone.')
   p.evaluate('document.activeElement.blur()');p.wait_for_timeout(350);p.screenshot(path='editor.png')
  click(p,'Save')
  p.wait_for_timeout(150)
  print('after task',p.locator('body').inner_text()[-125:],errs)
 phase('Campaign planning')
 task('Design the launch artwork','Design','07')
 task('Review the campaign brief','Review','08')
 phase('Content production')
 task('Film the walkthrough','Video production','12',1)
 task('Confirm brand guidelines','Other…','14',1)
 assert p.locator('.cdGroup').count()==2
 assert p.locator('.cdDest').count()==8
 p.get_by_label('Edit Design the launch artwork').click()
 assert p.locator('#hub-date-edit').get_by_label('Type',exact=True).input_value()=='Design'
 p.get_by_role('button',name='Cancel',exact=True).last.click()
 p.locator('.cdPlan').scroll_into_view_if_needed()
 p.wait_for_timeout(300)
 if not i:
   p.set_viewport_size(dict(width=1400,height=1660));p.locator('.cdPlan').locator('..').screenshot(path='plan.png')
 click(p,'Next: Review');click(p,'Create project');p.wait_for_function("created.length===1")
 d=p.evaluate("created[0]");print('created',len(d['items']),len(d['phases']),errs)
 assert len(d['items'])==4 and all(x['mineHub'] and x['mineCalendar'] and not x['teamHub'] for x in d['items'])
 assert d['items'][3]['instructions'].startswith('Task type: Brand check')
 json.dump(d,open('draft'+str(i)+'.json','w'))
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--lang=en-AU'])
  for i in [0,1]:
   ctx,p,errors=setup(b,i,1400)
   try:basic(p,errors,i)
   except:print(errors,p.locator('body').inner_text()[-520:]);raise
   ctx.close()
