from harness import *
import re,json,docx,openpyxl
from reportlab.pdfgen import canvas
from PIL import Image,ImageFont,ImageDraw
from zipfile import ZipFile
lines=['Project: Client website','Goal: Launch the new site','Meeting: Client briefing 11 January 2027 at 09:30','Agreed: Keep existing logo','Maya Chen will send artwork by 14/01/2027','Action: Prepare proposal','Milestone: Approval 22 January 2027']
c=canvas.Canvas('fixture.pdf')
for j,l in enumerate(lines):c.drawString(65,745-j*30,l)
c.save()
im=Image.new('RGB',(1480,565),'white');d=ImageDraw.Draw(im)
font=ImageFont.truetype('DejaVuSans.ttf',39)
for j,l in enumerate(lines):d.text((25,20+j*74),l,font=font,fill='black')
im.save('fixture.png');im.save('scanned.pdf')
doc=docx.Document()
for l in lines:doc.add_paragraph(l)
doc.save('fixture.docx')
wb=openpyxl.Workbook()
for row in [['Task','Due','Time','Owner'],['Design check','04/02/2027','14:30','Test User']]:wb.active.append(row)
wb.save('fixture.xlsx')
for ext in ['txt','md','log','rtf','html','xml','csv','tsv','ics','json']:
 content='\n'.join(lines)
 if ext in ['csv','tsv']:content='Task,Due,Time,Owner\nDesign check,04/02/2027,14:30,Test User'.replace(',','\t' if ext=='tsv' else ',')
 if ext=='ics':content='BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Design check\nDTSTART;TZID=Australia/Melbourne:20270204T143000\nDTEND;TZID=Australia/Melbourne:20270204T150000\nEND:VEVENT\nEND:VCALENDAR'
 if ext=='json':content=json.dumps(dict(name='Sample',tasks=[dict(task='Design check',dueDate='2027-02-04',time='14:30')]))
 if ext=='rtf':content='{\\rtf1 '+content.replace('\n','\\par ')+'}'
 if ext in ['html','xml']:content='<p>'+'</p><p>'.join(lines)+'</p>'
 open('fixture.'+ext,'w').write(content)
for ext in ['odt','odp','pptx','ods']:
 with ZipFile('fixture.'+ext,'w') as z:
  content=''.join('<p><t>'+s+'</t></p>' for s in lines)
  if ext=='ods':content='<table>'+''.join('<table-row>'+''.join('<table-cell>'+v+'</table-cell>' for v in row)+'</table-row>' for row in [['Task','Due','Time'],['Design check','04/02/2027','14:30']])+'</table>'
  z.writestr('ppt/slides/slide1.xml' if ext=='pptx' else 'content.xml','<root>'+content+'</root>')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
 for i in [0,1]:
  ctx,p,errs=setup(b,i,1366)
  p.on('console',lambda e: print(e.type,e.text[:160]) if e.type in ['warning','error'] else None)
  p.get_by_role('radio',name=re.compile('Import a file')).click()
  def use(path):
   p.locator('input[type=file]').first.set_input_files(path)
   p.wait_for_function("()=>!document.body.innerText.includes('Reading the file')",timeout=65000)
   p.wait_for_timeout(80)
   if path not in p.locator('.plSplit').last.inner_text() and path not in p.locator('body').inner_text(): raise AssertionError((path,errs))
   expected=1 if path.split('.')[-1] in ['xlsx','csv','tsv','ics','json','ods'] else 5
   assert not errs and p.locator('.plSort').count()==expected and p.locator('.plSort input:checked').count()==min(expected,4)
   s=p.locator('.plSorted').inner_text()
   print(i,path,p.locator('.plSort').count(),p.locator('.plSort input:checked').count(),s[:125].replace('\n',' '),errs[:1])
  for ext in ('pdf png docx xlsx csv tsv ics md txt log rtf html xml json pptx odt odp ods'.split()+['scan']):
   use('fixture.'+ext if ext!='scan' else 'scanned.pdf')
  ctx.close()

