const fs=require('fs'),es=require('esbuild'),read=f=>fs.readFileSync(f,'utf8')
fs.mkdirSync('assets',{recursive:true})
const code=es.transformSync('function makePhaseUI(React,Dialog,Editor,Phase,useEditor,plus,eligible,today){'+read("ui.jsx")+'}',{loader:'jsx',target:'es2020',minifyWhitespace:true,legalComments:'none'}).code
for(const i of [0,1]){
const [react,jsx,lj,wiz,live,grid,editor,phase,dialog,hook,plus,eligible,today,state,set,base,items,phases,lead,personal,fields,update,access,submit,stat,leadid,first,rows,remind]=i?
'Tt st pt i9t u9t Jwt XRt R5e Qg ZRt tr nge kM w C Z H Ee p q l m _ je tt Y A Te le'.split(' '):
'Dt rt ft r7t m7t Dxt G6t ZSe kh H6t $s Fge KM S F be fe Me M Ae d y te Qe Ze z a Fe re'.split(' ')
const file='assets/'+(i?'index-6eff008be461d.js':'index-BYns9sm0.js')
let src=read('../import/'+file),test=read('../import/run'+i+'.mjs'),patches=[]
function sub(a,b){
 if(src.split(a).length!==2||test.split(a).length!==2)throw Error('Mismatch '+a.slice(0,130)+' '+(src.split(a).length-1))
 src=src.replace(a,()=>b);test=test.replace(a,()=>b);patches.push([a,b])}
function range(start,end,at=0){
 const a=src.indexOf(start,at),b=src.indexOf(end,a+start.length)
 if(a<0||b<0||b-a>32000)throw Error('Missing '+start+' '+end)
 return src.slice(a,b)}
const rpc='if(e==="phaseReview"){const reply=await n.rpc("cw_phase_review_v1",{payload:t});if(reply.error)throw Error(reply.error.message);return reply.data}'
const fun=i?'async function zx(n,e,t={}){':'async function ISe(n,e,t){'
sub(fun,fun+rpc)
if(!i){
 sub('function o6t(n,e){return async(t,a={})=>{','function o6t(n,e){return async(t,a={})=>{if(t==="phaseReview")return sv(n,t,a);')
 sub('r&&i.jsx("p",{role:"alert",children:r}),c.items.map((l,d)=>','r&&i.jsx("p",{role:"alert",children:r}),i.jsx(CDPlan().Progress,{id:A.id,restricted:true,phases:c.phases,rows:c.items,people:n.people,run:e,editable:n.boss||c.lead===n.me}),c.items.map((l,d)=>')
}
const original=range('function '+grid+'(','function '+(i?'Vwt':'Nxt')+'(')
let newbody=code+`
var cdPhaseUI;
function CDPlan(){
 if(!cdPhaseUI){
 const style=document.createElement('style');style.textContent=${JSON.stringify(read('ui.css'))};document.head.appendChild(style);
 cdPhaseUI=makePhaseUI(${react},${dialog},${editor},${phase},${hook},${plus},${eligible},${today})
 }return cdPhaseUI
}
function ${grid}(props){return ${react}.createElement(CDPlan().Grid,props)}
`
sub(original,newbody)
const ex=i?'y':'x',id=i?'Rc':'Hc'
sub('title:"Edit this "+n.kind.toLowerCase(),c:"dateDialog"','title:n.fresh?"Add task":"Edit this "+n.kind.toLowerCase(),c:"dateDialog"')
sub(range('i.jsx("select",{...'+ex+'("kind"),children:["Task","Milestone","Meeting"]',']}),i.jsxs("label",{children:["Phase"'), 'i.jsx(CDPlan().Kind,{row:'+fields+',update:'+update+'})')
sub('i.jsx("textarea",{rows:"3",...'+ex+'("instructions"),maxLength:4e3})','i.jsx(CDPlan().Text,{row:'+fields+',update:'+update+'})')
sub('try{o('+id+'(n),'+(i?'M':'C')+')}', 'try{if(CDPlan().type('+fields+').trim()==="Other…"||!CDPlan().type('+fields+').trim())throw Error("Name the custom type.");if('+fields+'.instructions?.length>4000)throw Error("Shorten the instructions.");o('+id+'(n),'+(i?'M':'C')+')}')
if(!i){
 sub('s&&i.jsx(G6t,{...m,row:s,rows:n,close:u,save:p})','s&&!s.fresh&&i.jsx(G6t,{...m,row:s,rows:n,close:u,save:p})')
 sub(',[adding,open]=React.useState(null);',';const cdDraft=React.useContext(kIe),[adding,setAdding]=React.useState(()=>cdDraft?.editor?.row?.fresh?cdDraft.editor.row:null),open=(v)=>{if(!v)cdDraft?.edit(null);setAdding(v)};')
}
const W=state,act=i?'se':'ye'
sub('An empty project','Build your own plan')
sub('You will name it, choose the team and set an end date. Add tasks, meetings and milestones in the Dates step or later.','Give your project a title and description, then add a phase and the tasks that belong to it.')
sub('Start with a name and an end date','Create your own phases and tasks')
sub('Check the dates and pick where they go','Plan your phases and tasks')
sub('Every date is on the project timeline. Pick the ones you also want on a list or a calendar. Nothing is added unless you pick it.','Add phases, edit tasks and choose what appears in the Action Hub and Calendar. Changes take effect when you create the project.')
sub('"What does finished look like?",(0,'+jsx+'.jsx)("textarea",{rows:2,maxLength:300,value:'+W+'.outcome',W+'.mode==="blank"?"Project description":"What does finished look like?",(0,'+jsx+'.jsx)("textarea",{rows:3,maxLength:300,value:'+W+'.outcome')
sub('children:["Project name",(0,'+jsx+'.jsx)("input",','children:['+W+'.mode==="blank"?"Project title":"Project name",(0,'+jsx+'.jsx)("input",')
const hint=i?'Te':'Mt'
sub(i?'children:Te})]})}),[ue,me,lt,dt]':':Mt})]})}),[Ee,Fe,Ce,it]',(i?'children:':':')+W+'.step===2&&'+W+'.mode==="blank"?"Start with a phase, then add tasks. New tasks go to your Action Hub and Calendar unless you change the selections.":'+hint+'})]})}),'+(i?'[ue,me,lt,dt]':'[Ee,Fe,Ce,it]'))
const firstAdd='rows:'+items+',';sub('('+grid+',{'+firstAdd,'('+grid+',{'+firstAdd+`firstDay:${W}.starts,blank:${W}.mode==="blank",add:(row,close)=>{${set}(old=>({extra:[...old.extra,{...row,phase:${phases}[row.phase]?.original??row.phase}],picks:{...old.picks,[row.key]:old.selected?{}:{mineCalendar:true,mineHub:row.kind==="Task"}}}));close()},`)
let problem='cdIssue=cdTemplate?CDRange.problem('+[W,base,items,phases].join(',')+'): ""'
sub(problem,problem.slice(0,-2)+W+'.mode==="blank"&&(!'+phases+'.length||'+items+'.some(row=>row.phase==null||row.phase<0||row.starts<'+W+'.starts))?"Add a phase and check task dates and phases.":""')
const foot=i?'k':'P'
function removeForm(kind,expr){
 let begin=src.indexOf('function '+kind+'(')
 let a=src.indexOf(expr+'("form",{className:"plAdd"',begin)
 let b=src.indexOf('"Add"]})]})',a)
 if(a<0||b-a>2400||b<0)throw Error('form')
 sub(src.slice(a,b+'"Add"]})]})'.length),'null')
}
removeForm(wiz,'(0,'+jsx+'.jsxs)')
removeForm(live,access+'&&(0,'+lj+'.jsxs)')
const lk='('+grid+',{rows:W,phases:L,'
sub(lk,lk+`firstDay:${first}.starts,blank:${first}.template==="blank",add:(row,close)=>${submit}("planItem",{...row,project:e,phase:L.findIndex(ph=>ph.id===row.phase),mineCalendar:true,mineHub:row.kind==="Task",moveTarget:true},"Task added",close),`)
const pick=range(i?'Oe=(Te,rt)=>o(async()=>{let[Zt,bt]':'Le=(Fe,At)=>o(async()=>{let[_t,Ct]',i?',He=Te=>':',Ve=Fe=>',src.indexOf('function '+live+'('))
sub(pick,(i?'Oe':'Le')+`=(ids,flags)=>o(async()=>{try{for(const id of ids){const row=W.find(x=>x.id===id),next={...row,...flags};
 if(${access}&&!P&&(!!row.teamHub!==!!next.teamHub||!!row.teamCalendar!==!!next.teamCalendar))await s("teamPick",{id,hub:!!next.teamHub,calendar:!!next.teamCalendar});
 if(!!row.mineHub!==!!next.mineHub||!!row.mineCalendar!==!!next.mineCalendar)await s("pick",{id,hub:!!next.mineHub,calendar:!!next.mineCalendar,remind:next.mineCalendar?next.remind??${remind}??null:null})}
 l("Destinations updated")}finally{await r()}})`)
let k='className:"plBody",children:{Overview:'+(i?'Bt':'vt')+',Dates:Ye'
sub(k,`className:"plBody",children:[(m==="Overview"||m==="Dates")&&(0,${lj}.jsx)(CDPlan().Progress,{id:e,rows:W,phases:L,people:n.people,closed:!!t.closed,editable:${access},me:${leadid},run:s,onStatus:row=>(0,${lj}.jsx)(${stat},{i:row})}),{Overview:${i?'Bt':'vt'},Dates:Ye`)
sub('}[m]}),'+(i?'v':'x')+'==="export"','}[m]]}),'+(i?'v':'x')+'==="export"')
sub('function '+editor+'({row:n,rows:e,phases:t,','function '+editor+'({blank:cdBlank,firstDay:cdStart,row:n,rows:e,phases:t,')
sub('try{if(CDPlan().type('+fields+').trim()', 'try{if(cdBlank&&'+fields+'.phase==null)throw Error("Choose a phase for this task.");if(cdBlank&&cdStart&&'+fields+'.starts<cdStart)throw Error("Check the project start date.");if(CDPlan().type('+fields+').trim()')
for(const key of ['starts','due']){const token='i.jsx("input",{type:"date",...'+ex+'("'+key+'"),required:!0})';sub(token,token+',i.jsx("small",{children:CDPlan().when('+fields+'.'+key+')})')}
sub('value:s,maxLength:100,onChange:c=>r(c.target.value)','value:s,maxLength:80,onChange:c=>r(c.target.value)')
const indicator= i?'kr(Math.max(1,Math.round((Wc(w.starts,be)+1)/7)),"week")," from the start"':'Er(Math.max(1,Math.round((nl(S.starts,Le)+1)/7)),"week")," from the start"'
sub(indicator,i?'kr(Wc(w.starts,be)+1,"calendar day")':'Er(nl(S.starts,Le)+1,"calendar day")')
const ftag=i?'role:k?"alert":void 0,children:k?(0,st.jsxs)("em"':'role:P?"alert":void 0,children:P?(0,rt.jsxs)("em"'
sub(ftag,ftag.replace('children:', 'children:'+W+'.step===2&&'+W+'.mode==="blank"&&'+phases+'.length>0&&cdIssue?cdIssue:'))

fs.writeFileSync(file,src)
fs.writeFileSync('run'+i+'.mjs',test.replace('window.api={React:', (i?'g9t();':'y7t();')+'window.api={phase:CDPlan,detail:'+live+',grid:'+grid+',React:'))
fs.writeFileSync('patch'+i+'.json',JSON.stringify(patches))
}
