const fs=require('fs'),es=require('esbuild')
const read=p=>fs.readFileSync(p,'utf8')
const code=es.transformSync(read('range.jsx'),{loader:'jsx',jsxFactory:'React.createElement',jsxFragment:'React.Fragment',target:'es2020',minifyWhitespace:true}).code
for(const i of [0,1]){
 const [fn,jsx,React,state,set,tmpl,base,items,phases,target,diff,valid,old,hook,more,calc,saved,after,next,num,original,add,group,ct,format]=i?
 ['i9t','st','Tt','w','C','_','Z','H','Ee','be','Wc','nge','zt','ll','G','mzt(_,w.starts,V,ne)','qRt(G,w.starts)','le','Bt','kr','se','tr','A9t','w3','qwt']:
 ['r7t','rt','Dt','S','F','oe','be','fe','Me','Le','nl','Fge','ze','Eo','X','xLt(oe,S.starts,we,_)','O6t(X,S.starts)','ct','_e','Er','ye','$s','o7t','O3','Txt']
 const orig=read('orig'+i+'.mjs'),start=orig.indexOf('function '+fn+'('),end=orig.indexOf('async function ',orig.indexOf("Check the dates",start))
 const before=orig.slice(start,end)
 let s=before
 function edit(a,b,count=1){if(s.split(a).length!==count+1)throw Error(a);s=s.replaceAll(a,()=>b)}
 const st=state, mode=st+'.mode==="template"',is='cdTemplate', err="cdIssue"
 edit('let '+more+'=(n.savedTemplates','let '+is+'='+mode+','+more+'=(n.savedTemplates')
 for (let f of [calc,saved]) edit(f,'('+is+'?CDRange.schedule('+f+','+st+','+valid+'):'+f+')')
 edit('['+st+'.template,'+st+'.starts,','['+st+'.mode,'+st+'.fitUntil,'+st+'.template,'+st+'.starts,')
 edit('target:'+old+'<'+st+'.starts?', 'target:'+is+'&&'+st+'.fitUntil&&!'+base+'.problem?'+st+'.fitUntil:'+old+'<'+st+'.starts?')
 edit(']),'+after+'='+original+'=>'+items+'.filter',']),cdIssue='+is+'?CDRange.problem('+st+','+base+','+items+','+phases+'): "",'+after+'='+original+'=>'+items+'.filter')
 edit('revisions:null,customPhases:null','fitUntil:null,target:"",revisions:null,customPhases:null')
 const head='className:"box plPad plWhenBox",children:['
 edit(head,head+is+'?(0,'+jsx+'.jsx)(CDRange.Controls,{state:'+st+',update:'+set+',base:'+base+',finish:'+target+',error:cdIssue,showCycles:'+tmpl+'?.kind==="repeats"}):')
 const rule='onClick:'+next+',children:["Next: "'
 edit(rule,'disabled:'+st+'.step===2&&!!cdIssue,'+rule)
 edit('disabled:'+(i?'a':'A')+',onClick:'+(i?'at':'K')+',children:', 'disabled:!!cdIssue||'+(i?'a':'A')+',onClick:'+(i?'at':'K')+',children:')
 let a='(0,'+jsx+'.jsxs)("p",{className:"plEndsOn"'
 let pos=s.indexOf(a),small=s.indexOf('children:["Finishes "',pos)
 const origin=s.slice(small,s.indexOf(']})]})]})',small)+3)
 const dur=diff+'('+st+'.starts,'+target+')+1'
 if(origin.length>280)throw Error('bad finish')
 edit(origin,'children:'+is+'?[(0,'+jsx+'.jsx)("b",{children:'+base+'.problem?"Check dates":'+num+'('+dur+',"calendar day")}),(0,'+jsx+'.jsx)("small",{children:'+base+'.problem?"See the date fields":'+format+'('+st+'.starts,'+target+')})]:'+origin.slice(9))
 edit('"Dates",'+format+'('+st+'.starts,'+target+')','"Dates",'+format+'('+st+'.starts,'+target+')+('+is+'?" · "+'+num+'('+dur+',"calendar day"):"")')
 edit(add+'('+st+'.starts,84):null','('+is+'&&'+st+'.fitUntil&&!'+base+'.problem?'+target+':'+add+'('+st+'.starts,84)):null',2)
 edit('weeks`,'+(i?'n2t':'Oxt')+'=', 'weeks · Editable`,'+(i?'n2t':'Oxt')+'=')
 const replacement='const CDRange=(()=>{const React='+React+';'+code+';return {Controls,schedule,problem}})();'+s
 const built=orig.slice(0,start)+replacement+orig.slice(end)
 fs.writeFileSync('edits'+i+'.json',JSON.stringify([before,replacement]))
 fs.writeFileSync('new'+i+'.mjs',built)
 const stamp=i?'cNt':'OFt'
 const tag=stamp+'.createRoot(document.getElementById("root")).render('
 if(built.split(tag).length!==2) throw Error('no root')
 const boot=group+'();window.api={React:'+React+',root:'+stamp+'.createRoot(document.getElementById("root")),wizard:'+fn+',plans:'+ct+',requests:'+(i?'xyt':'i2t')+',make:'+(i?'mzt':'xLt')+',eligible:'+valid+',range:CDRange,ops:'+(i?'[]':'UI')+'};'
 fs.writeFileSync('test'+i+'.mjs',built.slice(0,built.indexOf(tag))+boot)
}
