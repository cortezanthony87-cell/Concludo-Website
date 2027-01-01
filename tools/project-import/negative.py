from harness import *
from reportlab.pdfgen import canvas
import re
c=canvas.Canvas('locked.pdf',encrypt='sample')
c.drawString(65,720,'Agreed: Example');c.save()
c=canvas.Canvas('table.pdf')
for j,row in enumerate([['Task','Owner','Due','Time'],['Send proposal','Test User','12/04/2027','13:05']]):
 for x,l in zip([35,220,330,455],row):c.drawString(x,745-j*28,l)
c.save()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
 ctx,p,errs=setup(b,0,1366)
 p.get_by_role('radio',name=re.compile('Import a file')).click()
 def use(path):
  p.locator('input[type=file]').first.set_input_files(path)
  p.wait_for_timeout(100)
  p.wait_for_function("()=>!document.body.innerText.includes('Reading the file')",timeout=16000)
  p.wait_for_timeout(260)
 for path in ['locked.pdf',{'name':'junk.xyz','mimeType':'application/octet-stream','buffer':b'\xff\xd8\x00\x00'},{'name':'bad.pdf','mimeType':'application/pdf','buffer':b'Not a PDF'}]:
  use(path)
  print(p.locator('body').inner_text()[-195:],errs[:1]);assert not p.locator('.plSort').count()
 use('table.pdf')
 assert p.locator('.plSort input[type=date]').first.input_value()=='2027-04-12'
 assert '13:05' in p.locator('.plSort').inner_text()
 assert p.locator('.plSort select').last.input_value()=='test'
 print("table OK")
 use('fixture.pdf')
 print(p.locator('.plSorted').inner_text()[:370])
 assert p.locator('.plSort').count()==5
 p.wait_for_function("drafts.at(-1)?.content.form.file?.name==='fixture.pdf'")
 assert p.evaluate("!JSON.stringify(drafts).includes('\"bytes\"')")
 p.evaluate("launch(drafts.at(-1),[],'resume')")
 p.wait_for_timeout(220)
 assert p.locator('.plSort input:checked').count()==4
 click(p,'Next: Team and access');click(p,'Next: Dates');click(p,'Next: Review');click(p,'Create project')
 p.wait_for_function("created.length===1")
 d=p.evaluate('created[0]');print(d['name'],d['outcome'],d['log'],[(r['title'],r['assignee']) for r in d['items']],errs)
 assert d['outcome']=='Launch the new site' and d['name']=='Client website'
 assert d['items'][1]['assignee']==None and len(d['items'])==3 and d['log'][0]['state']=='Closed'
 assert not errs
 print('PASS')
