const ICONS={"Layers":"<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"/><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"/><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"/>","ChartNoAxesCombined":"<path d=\"M12 16v5\"/><path d=\"M16 14v7\"/><path d=\"M20 10v11\"/><path d=\"m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15\"/><path d=\"M4 18v3\"/><path d=\"M8 14v7\"/>","ListChecks":"<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><path d=\"m3 7 2 2 4-4\"/>","Clock3":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>","CircleAlert":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\"/><line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\"/>","Ban":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M4.929 4.929 19.07 19.071\"/>","Wallet":"<path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"/><path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\"/>","Info":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4\"/><path d=\"M12 8h.01\"/>","Check":"<path d=\"M20 6 9 17l-5-5\"/>","Target":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>","CircleCheck":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>","Circle":"<circle cx=\"12\" cy=\"12\" r=\"10\"/>","CalendarDays":"<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/><path d=\"M8 14h.01\"/><path d=\"M12 14h.01\"/><path d=\"M16 14h.01\"/><path d=\"M8 18h.01\"/><path d=\"M12 18h.01\"/><path d=\"M16 18h.01\"/>","Video":"<path d=\"m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5\"/><rect x=\"2\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\"/>","SquareCheckBig":"<path d=\"M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344\"/><path d=\"m9 11 3 3L22 4\"/>","ListTodo":"<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><rect x=\"3\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/>","Mail":"<path d=\"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7\"/><rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\"/>","ChevronDown":"<path d=\"m6 9 6 6 6-6\"/>","X":"<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>","LayoutDashboard":"<rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/>","UserRoundCheck":"<path d=\"M2 21a8 8 0 0 1 13.292-6\"/><circle cx=\"10\" cy=\"8\" r=\"5\"/><path d=\"m16 19 2 2 4-4\"/>","FlaskConical":"<path d=\"M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2\"/><path d=\"M6.453 15h11.094\"/><path d=\"M8.5 2h7\"/>","Menu":"<path d=\"M4 5h16\"/><path d=\"M4 12h16\"/><path d=\"M4 19h16\"/>","ChevronRight":"<path d=\"m9 18 6-6-6-6\"/>","UsersRound":"<path d=\"M18 21a8 8 0 0 0-16 0\"/><circle cx=\"10\" cy=\"8\" r=\"5\"/><path d=\"M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3\"/>","ChevronsUpDown":"<path d=\"m7 15 5 5 5-5\"/><path d=\"m7 9 5-5 5 5\"/>","ChevronLeft":"<path d=\"m15 18-6-6 6-6\"/>","UserRound":"<circle cx=\"12\" cy=\"8\" r=\"5\"/><path d=\"M20 21a8 8 0 0 0-16 0\"/>","Building2":"<path d=\"M10 12h4\"/><path d=\"M10 8h4\"/><path d=\"M14 21v-3a2 2 0 0 0-4 0v3\"/><path d=\"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2\"/><path d=\"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16\"/>","PanelsTopLeft":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/><path d=\"M9 21V9\"/>","Megaphone":"<path d=\"M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z\"/><path d=\"M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14\"/><path d=\"M8 6v8\"/>"};
const CSS_TEXT=":host{display:block;container:board / inline-size;color:#142945;--navy:#112641;--accent:#ffca44;--teal:#087c76;--mute:#586d85;--line:#e1e7ef;--paper:#f5f7fb;font:14px/1.45 Inter,Arial,sans-serif;text-align:left}\n*{box-sizing:border-box}h1,h2,b,strong,p{margin:0}h1,h2,.big,.ring strong{font-family:Poppins,Inter,sans-serif;letter-spacing:-.035em;font-weight:600}h1{font-size:30px;line-height:1.3}h2{font-size:17px;display:flex;gap:9px;align-items:center;letter-spacing:-.025em}h2 svg{color:#395676}h2 small,h2 .text{margin-left:auto}small,time,.sub,footer{font:500 13px/1.55 Inter,Arial,sans-serif;color:var(--mute);letter-spacing:0}b{font-weight:600}button,select{font:inherit;color:inherit;cursor:pointer;border:0;background:none;display:inline-flex;align-items:center;gap:9px;justify-content:center;padding:0;text-align:left;font-weight:550;border-radius:7px}button:focus-visible,select:focus-visible{outline:3px solid #4b91eb;outline-offset:2px}button:hover{background:#eff4f9}svg{flex-shrink:0}i{display:block}button.text{color:#225a8d;letter-spacing:0;font:600 13px Inter,Arial,sans-serif;gap:5px}.text:hover{text-decoration:underline;background:transparent}\n.frame{background:var(--paper);min-height:100vh;padding-left:230px}.frame.embed{padding:0;min-height:auto}.embed main{padding:20px 8px}aside{background:linear-gradient(160deg,#162e4e,#0c1b30 85%);width:230px;position:fixed;inset:0 auto 0 0;overflow:auto;padding:0 14px 18px;display:flex;flex-direction:column;color:#eff5fc;z-index:8}.logo{height:76px;display:flex;align-items:center;padding-left:10px;border-bottom:1px solid #ffffff1c}.logo img{width:149px;display:block}.section{margin:29px 13px 11px;color:#acbfd5;text-transform:uppercase;letter-spacing:.14em;font-size:12px;font-weight:600;display:flex;justify-content:space-between}.nav{color:#dde7f2;width:100%;justify-content:flex-start;padding:12px 13px;margin:1px 0;gap:13px;font-weight:500}.nav svg{color:#adc3d9}.nav:hover,.nav.chosen{background:#ffffff13}.nav.current{background:#ffffff15;box-shadow:inset 3px 0 var(--accent);color:white}.nav.current svg{color:var(--accent)}.mini{font-size:13px;padding:11px 9px 11px 14px;gap:11px}.mini i{width:9px;height:9px;flex:none;border-radius:3px;filter:brightness(1.45)}.foot{display:flex;align-items:center;gap:10px;color:#bbccde;font-size:13px;margin-top:auto;border-top:1px solid #ffffff20;padding:20px 12px 2px}.top,.right,.crumb,.title,.between,.filters,.dates,.tabs,.finance,.legend,.legend span,.day header,.line{display:flex;align-items:center;gap:10px}.top,.between,.title,.line{justify-content:space-between}.top{height:76px;padding:0 3%;background:white;border-bottom:1px solid var(--line)}.crumb{color:var(--mute)}.crumb b{color:var(--navy)}.right{margin-left:auto}.role{border-right:1px solid var(--line);border-radius:0;padding:6px 19px 6px 5px;margin-right:7px}.avatar,.num,.pic{width:35px;height:35px;border-radius:50%;display:inline-grid;place-items:center;background:#e7eff8;font-weight:600;color:#365e87;flex-shrink:0;font-size:13px}.who{background:#183456;color:#fff}.mobile{display:none}main{max-width:1580px;padding:27px 3% 12px;margin:auto}.title .sub{margin-top:4px;font-size:14px}.pick{position:relative}.picker,.dates,.options{background:white;border:1px solid #d9e1eb;box-shadow:0 2px 3px #112a4505;border-radius:9px}.picker,.dates{min-height:43px}.picker{min-width:192px;justify-content:flex-start;padding:6px 13px}.picker svg:last-child,.option svg:last-child:not(:first-child){margin-left:auto}.dates{gap:0;padding:2px}.dates button{padding:9px}.dates button:nth-child(2){border-inline:1px solid var(--line);border-radius:0}.options{position:absolute;z-index:6;min-width:275px;top:calc(100% + 6px);right:0;box-shadow:0 12px 30px #132d4820;padding:6px;max-height:355px;overflow:auto}.option{display:flex;justify-content:flex-start;padding:10px;width:100%}.pic{background:color-mix(in srgb,var(--c) 10%,white);color:var(--c);border-radius:9px}.picker .pic,.option .pic{width:24px;height:24px}.tabs{margin:16px 0 20px;border-bottom:1px solid #dce3ed;gap:24px}.tabs button:not(.text){border-bottom:3px solid transparent;border-radius:0;color:var(--mute);padding:10px 2px 12px}.tabs button.active:not(.text){color:var(--navy);border-color:#efb31e}.tabs .text{margin-left:auto}.trio,.pair{display:grid;grid-template-columns:1fr .88fr 1.1fr;gap:18px;margin-bottom:18px}.pair{grid-template-columns:1.45fr 1fr}.card{padding:20px 22px;background:white;min-width:0;border:1px solid var(--line);border-radius:15px;box-shadow:0 2px 5px #18315204;scroll-margin-top:10px}.big{font-size:33px;font-weight:600;line-height:1.3;display:block;margin-top:13px;letter-spacing:-.04em}.card>.between{align-items:baseline}.tag{display:inline-flex;align-items:center;font:600 12px/1.5 Inter,Arial,sans-serif;padding:4px 9px;border-radius:6px;white-space:nowrap}.green{background:#dcf6ed;color:#066454}.gold{background:#fff2d2;color:#845108}.red{background:#ffebe9;color:#a63127}.grey{background:#edf1f6;color:#435777}.blue{color:#124e92;background:#e3efff}\n.graph{display:flex;justify-content:space-around;align-items:flex-end;margin:16px 0 8px;text-align:center}.graph>div{flex:1}.column{background:#dfe6f0;width:65%;margin:0 auto 3px;max-width:52px;display:flex;align-items:flex-end;border-radius:5px 5px 1px 1px;overflow:hidden}.column i{width:100%;background:#168c86;border-radius:4px 4px 0 0}.legend{font-size:13px;color:var(--mute);gap:15px}.legend span{gap:6px}.legend i{width:9px;height:9px;border-radius:3px;background:#168c86}.legend span:nth-child(2) i{background:#dfe6f0}.legend .text{margin-left:auto}.counts{margin-top:12px}.counts>div{height:36px;display:flex;align-items:center;gap:9px}.counts b{margin-left:auto;font-size:16px}.counts span{display:grid;place-items:center;width:25px;height:25px;border-radius:7px}.amber{color:#97610a;background:#fff5d9}.rose{color:#c24a3c;background:#ffebe9}.purple{color:#6657b4;background:#eeeafe}\n.budget{color:white;background:radial-gradient(ellipse at top right,#27496c,transparent 75%),#122945;border:0}.budget h2 svg{color:#ffd065}.budget h2 button svg{color:#ccdaeb}.budget .sub,.budget small,.amt{color:#c9d9eb}.finance{gap:8%;margin-top:14px}.ring{width:102px;height:102px;background:conic-gradient(#52d6c0 0 var(--spent),#ffcf5b var(--spent) var(--used),#436384 var(--used));border-radius:50%;padding:9px;flex:none}.ring>div{background:#142e4b;border-radius:50%;height:100%;display:grid;place-content:center;text-align:center}.ring strong{font-size:21px;line-height:1.15}.amt{flex-direction:column;align-items:stretch;gap:11px;flex:1}.amt i{border-radius:50%;background:#52d6c0}.amt span:nth-child(2) i{background:#ffcf5b}.amt span:nth-child(3) i{background:#7596bb}.amt b{margin-left:auto;color:white;font-size:14px}\n.tHead,.prow{display:grid;width:100%;grid-template-columns:36px minmax(0,1fr) 90px minmax(99px,24%);gap:10px;align-items:center;justify-items:start}.tHead{margin-top:16px;padding:9px 5px;background:#f6f8fb;color:#52687f;font-weight:500;font-size:13px;border-radius:6px}.tHead span:first-child{grid-column:span 2;padding-left:6px}.prow,.goal,.item{padding:14px 4px;border-bottom:1px solid #e9edf3;border-radius:0;overflow-wrap:anywhere}.prow:last-child,.goal:last-child,.item:last-child{border:0}.pname small,.goal small,.item small{display:block;margin-top:2px}.num{background:#f0f4f9}.track{width:100%;display:flex;align-items:center;gap:9px;font-size:13px}.track div{height:7px;background:#e8edf4;flex:1;border-radius:9px}.track i{height:100%;border-radius:9px}.goal,.item{width:100%;justify-content:flex-start;gap:12px}.goal time,.item time,.item .tag{margin-left:auto;white-space:nowrap}.goals h2{margin-bottom:8px}.goal{padding:19px 0}.goal>span:first-child{display:grid;place-items:center;border-radius:50%}.dim{color:#8b9eb4}.ok{color:var(--teal)}.calendar{margin-bottom:18px}.days{display:grid;grid-template-columns:repeat(var(--days),minmax(0,1fr));margin-top:16px;border:1px solid var(--line);border-radius:10px;overflow:hidden}.day{padding:0 9px 9px;border-right:1px solid var(--line)}.day:last-child{border:0}.today{background:#f0f6fe}.day header{color:var(--mute);height:44px;padding:0 5px;gap:6px}.day b{color:var(--navy)}.day .tag{margin-left:auto}.event{width:100%;margin-bottom:5px;display:block;border-radius:6px;border-left:3px solid var(--c);padding:8px;background:color-mix(in srgb,var(--c) 8%,white);font-size:13px;overflow-wrap:anywhere}.event:hover{background:color-mix(in srgb,var(--c) 16%,white)}.event small{display:flex;align-items:center;gap:6px;color:var(--c);margin-bottom:2px;font-size:12px}.item .avatar{width:32px;height:32px}footer{text-align:center;margin:22px}.empty{margin:18px 0;color:var(--mute);font-size:14px}.budget .empty{color:white}dialog{background:white;padding:25px;color:var(--navy);width:min(440px,92vw);border:0;border-radius:16px;box-shadow:0 15px 50px #0f233430}dialog::backdrop{background:#0b1e3866}dialog p,dialog label{display:block;margin:18px 0}dialog select{width:100%;padding:10px;border:1px solid var(--line);margin-top:8px}.line{padding:12px 0;border-bottom:1px solid var(--line)}.primary{background:var(--accent);padding:11px 16px;margin-top:15px}.primary:hover{background:#ffda7e}\n@container board (max-width:1300px){.frame{padding-left:201px}aside{width:201px;padding-inline:8px}.card{padding:17px 15px}main{padding-inline:2%}.pair,.trio{gap:12px;margin-bottom:12px}.finance{gap:4%}.ring{height:87px;width:87px}.tHead,.prow{grid-template-columns:34px minmax(0,1fr) 81px 95px;gap:6px}.event small{font-size:12px}.mini{font-size:13px}.calendar{margin-bottom:12px}}\n@container board (max-width:1160px){aside{display:none}aside.shown{display:flex;width:230px;box-shadow:0 0 0 100vw #12244155}.frame{padding:0}.mobile{display:inline-flex}.top{height:60px}.trio{grid-template-columns:1fr .85fr 1.12fr}.role{font-size:13px}}\n@container board (max-width:930px){.trio{grid-template-columns:1fr 1fr}.budget{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;align-items:center}.budget .finance{grid-column:2;grid-row:1/4;padding-left:12px}.pair{grid-template-columns:1fr}.title{flex-wrap:wrap}.days{grid-template-columns:1fr 1fr}.day{border:1px solid var(--line)}.crumb,.right>b{display:none}.goals .goal{padding:12px 0}}\n@container board (max-width:620px){.trio,.budget,.days{display:block}.trio .card+.card{margin-top:12px}.top{padding:0 16px}.budget .finance{padding:0;gap:7%}.filters{flex-direction:column;align-items:stretch;width:100%}.dates{justify-content:space-between}.options{width:100%;min-width:0}.picker{width:100%}h1{font-size:25px}.title{gap:16px}main{padding:20px 12px}.tabs{gap:14px;flex-wrap:wrap;margin:12px 0}.tabs button{font-size:13px}.tHead{display:none}.prow{grid-template-columns:36px 1fr auto}.track{grid-column:2/-1}.calendar h2,.goals h2,.stage h2,#mail h2{flex-wrap:wrap}h2{font-size:16px}.day{border-width:1px 0 0}.day:first-child{border:0}.goal time{font-size:12px}.event{font-size:14px}.frame.embed .tabs .text{margin:0}.role{padding-right:6px;margin:0}.right{gap:7px}.who{width:30px;height:30px}.card{padding:16px}.legend{gap:9px}}\n\n.frame:not(.embed){background:linear-gradient(90deg,#0c1b30 230px,var(--paper) 230px)}\n@container board (max-width:1300px){.frame:not(.embed){background:linear-gradient(90deg,#0c1b30 201px,var(--paper) 201px)}}\n@container board (max-width:1160px){.frame:not(.embed){background:var(--paper)}}\n.goal{padding:14px 0}.title h1{overflow-wrap:anywhere}.picker{overflow-wrap:anywhere}.filters{max-width:100%}.tHead{margin-bottom:4px}.title{flex-wrap:wrap}\n.many .goal{padding:6px 0}.many h2{margin-bottom:5px}\n@container board (max-width:620px){.many .goal{padding:10px 0}.title>div{min-width:0}.tabs .text{margin:0}.finance{flex-wrap:wrap}.amt{min-width:157px}.role{gap:5px}.budget .ring{height:79px;width:79px}.title .sub{font-size:13px}.legend{flex-wrap:wrap}.options{left:0}.tags{flex-wrap:wrap}.filters{display:flex}.picker{word-break:break-word}}\n\n:host{min-width:0;max-width:100%;color-scheme:light}\n.commands{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:22px}\n.commands b{display:flex;align-items:center;gap:8px;font:600 19px Poppins,Inter,Arial,sans-serif;margin-right:auto}\n.commands .new,.commands .manage{border:1px solid var(--line);padding:10px 15px;background:white}\n.commands .new{background:#ffc84b;border-color:#efb932}.commands .new:hover{background:#ffda7e}\n.commands .manage:hover{background:#edf3fb}.commands .text{padding:8px}\nmain{border-radius:13px}.embed main{padding:18px 4px}.event small{overflow-wrap:anywhere}.goal,.item,.event,.prow,.option,.picker,h1,.line,dialog{overflow-wrap:anywhere}\n.day,.goal div,.item div,.pname,.title>div,.finance,.legend,.pick,.amt,.amt b{min-width:0}\n.amt span{flex-wrap:wrap}.budget .big{font-size:clamp(22px,3cqw,33px);overflow-wrap:anywhere}\n.embed .frame{padding:0}a{color:#18578a}.tabs{flex-wrap:wrap}.filters{flex-wrap:wrap}.pick,.options{max-width:100%}\n.picker{max-width:100%}.option{overflow-wrap:anywhere}\n@container board (max-width:700px){.tabs{gap:10px}.filters{flex-direction:column;align-items:stretch}.commands .new,.commands .manage{padding:8px 10px}.budget .finance{flex-wrap:wrap}.options{max-width:none;left:0}.tHead{display:none}.title{display:block}.filters{margin-top:14px}.card{padding:12px}.legend,.line,.between,h2{flex-wrap:wrap}.dates{justify-content:space-between}.dates button{padding:6px}.frame .tabs .text{margin-left:0}.amt{min-width:145px}.role{min-width:0}.item{flex-wrap:wrap}.item div{max-width:80%}}\n";
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const fmt=(d,opt={day:'numeric',month:'short'})=>new Date(d+'T12:00:00Z').toLocaleDateString('en-AU',{...opt,timeZone:'UTC'})
const shift=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+86400000*n).toISOString().slice(0,10)
const pct=(a,b)=>b?Math.round(100*a/b):0
const money=v=>'A$'+(v/100).toLocaleString('en-AU',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2})
const initials=name=>esc(name.split(' ').slice(0,2).map(x=>x[0]).join(''))
const icon=(n,w=18)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||ICONS.Layers}</svg>`
const sum=(a,key)=>a.reduce((v,t)=>v+Number(t[key]||0),0)
const colors=['#097e7a','#6156c4','#c15d27','#296eab']
const tag=(x,c='green')=>`<span class="tag ${c}">${esc(x)}</span>`
function mount(el,data,options={}){
 const {projects,admin,me,today}=data
 const byId=id=>projects.find(p=>p.id===id)
 const state={id:byId(options.project)?.id||'',mine:!!options.mine,offset:options.offset||0,menu:false,expanded:false,drawer:false}
 const active=el.shadowRoot||el.attachShadow({mode:'open'})
 const projectIcon=p=>`<span class="pic" style="--c:${colors[(p.index??projects.indexOf(p))%4]}">${icon(p.icon,19)}</span>`
 const tone=p=>colors[(p.index??projects.indexOf(p))%4]
 const muted=s=>`<small>${esc(s)}</small>`
 const empty=s=>`<div class="empty">${esc(s)}</div>`
 const button=(what,id,content,cl='',label='')=>`<button type="button" data-act="${what}" data-id="${esc(id)}" class="${cl}" ${label?'aria-label="'+esc(label)+'"':''}>${content}</button>`
 const projectButton=(p,cl='')=>button('project',p?.id||'',(p?projectIcon(p):icon('Layers'))+esc(p?.name||'All projects')+(state.id===(p?.id||'')?icon('Check',16):''),'option '+cl)
 const taskStatus=t=>t.done?tag('Done'):t.blocked?tag('Blocked','red'):t.due<today?tag('Overdue','red'):t.due===today?tag('Due today','gold'):tag('Upcoming','grey')
 const inScope=t=>!state.mine||t.personal
 const nameFor=id=>byId(id)?.name||'Unlinked'
 function render(){
  Object.assign(options.view||{}, {project:state.id,mine:state.mine,offset:state.offset});const selected=byId(state.id)
  const list=selected?[selected]:projects.filter(p=>!state.mine||p.member)
  const monday=shift(today,-((new Date(today+'T12:00:00Z').getUTCDay()+6)%7)+7*state.offset)
  const days=Array.from({length:7},(_,i)=>shift(monday,i))
  const inWeek=t=>days.includes(t.due)
  const period=fmt(monday)+' – '+fmt(days[6],{day:'numeric',month:'short',year:'numeric'})
  const allTasks=list.flatMap(p=>p.tasks).filter(inScope)
  const tasks=allTasks.filter(inWeek).sort((a,b)=>a.due.localeCompare(b.due))
  const meetings=list.flatMap(p=>p.meetings).filter(t=>inScope(t)&&inWeek(t))
  const emails=data.mail.filter(m=>inWeek(m)&&inScope(m)&&(selected?m.project===selected.id:!m.project||list.some(p=>p.id===m.project)))
  const open=tasks.filter(t=>!t.done),done=tasks.length-open.length,blocked=open.filter(t=>t.blocked),late=open.filter(t=>t.due<today),due=open.filter(t=>t.due===today)
  const funds=list.map(p=>p.money).filter(Boolean)
  const [cap,spent,reserved]=[0,1,2].map(i=>sum(funds,i)),left=cap-spent-reserved
  const progress=pct(done,tasks.length)
  const todayText=fmt(today,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  const projected=tasks.filter(t=>t.done||(!t.blocked&&t.due>=today)).length
  const daysShown=days.slice(0,tasks.concat(meetings).some(t=>days.slice(5).includes(t.due))?7:5)
  const nice=(n,s)=>n+' '+s+(n===1?'':'s')
  const daily=daysShown.map(date=>tasks.filter(t=>t.due===date))
  const max=Math.max(...daily.map(a=>a.length),1)
  const progressBox=`<section class="card forecast" id="forecast">
    <h2>${icon('ChartNoAxesCombined')} Week forecast</h2>
    <div class="between"><b class="big">${tasks.length?progress+'%':'—'}</b>${tag(!tasks.length?'No tasks':blocked.length||late.length?'Needs attention':open.length?'On track':'Complete',!tasks.length?'grey':blocked.length||late.length?'gold':'green')}</div>
    <div class="sub">${done} of ${tasks.length} tasks completed</div>
    <div class="graph">${daily.map((rows,i)=>`<div title="${rows.filter(t=>t.done).length} of ${rows.length} completed"><div class="column" style="height:${Math.max(3,rows.length*52/max)}px"><i style="height:${pct(rows.filter(t=>t.done).length,rows.length)}%"></i></div><small>${fmt(days[i],{weekday:'short'})}</small></div>`).join('')}</div>
    <div class="legend"><span><i></i>Done</span><span><i></i>Open</span>${button('explain','', 'Forecast '+(tasks.length?pct(projected,tasks.length)+'%':'—')+icon('Info',14),'text')}</div></section>`
  const actionsBox=`<section class="card"><h2>${icon('ListChecks')} Open actions</h2>
    <div class="between"><b class="big">${open.length}</b>${button('jump','actions','View actions','text')}</div>
    <div class="sub">${state.mine?'Assigned to you':'Across '+nice(list.length,'project')} this week</div>
    <div class="counts">${[['Clock3','Due today',due.length,'amber'],['CircleAlert','Overdue',late.length,'rose'],['Ban','Blocked',blocked.length,'purple']].map(([ic,k,v,c])=>`<div><span class="${c}">${icon(ic,15)}</span>${k}<b>${v}</b></div>`).join('')}</div></section>`
  const budgetBox=`<section class="card budget" id="budget"><h2>${icon('Wallet')} ${admin?selected?'Project budget':'Budget oversight':'My allocation'} ${button('explain','budget',icon('Info',17),'text','About this budget')}</h2>
  ${funds.length?`<b class="big">${money(cap)}</b><div class="sub">${admin?'Approved project funds':'Approved for your use'} · Current period</div>
   <div class="finance"><div class="ring" style="--spent:${pct(spent,cap)}%;--used:${pct(spent+reserved,cap)}%"><div><strong>${pct(spent+reserved,cap)}%</strong><small>In use</small></div></div>
   <div class="legend amt">${[['Spent',spent],['Committed',reserved],[left<0?'Over budget':'Available',Math.abs(left)]].map(([k,v])=>`<span><i></i>${k}<b>${money(v)}</b></span>`).join('')}</div></div>`:empty('No allocation visible for this selection.')}</section>`
  const phaseInfo=(name,rows,index,p)=>{
   const n=rows.filter(t=>t.done).length
   const b=rows.some(t=>t.blocked&&!t.done),l=rows.some(t=>t.due<today&&!t.done)
   const full=rows.length&&n===rows.length
   const status=full?tag('Complete'):!rows.length?tag('No tasks','grey'):b||l?tag('At risk','gold'):rows.every(t=>t.due>today&&!t.done)?tag('Upcoming','grey'):tag('On track')
   const phase=p.phases[rows.find(t=>!t.done)?.phase]||'Complete'
   const percent=pct(n,rows.length)
   const title=`${selected?'<span class="num">'+(full?icon('Check',16):String(index+1).padStart(2,'0'))+'</span>':projectIcon(p)}<span class="pname"><b>${esc(name)}</b>${muted(selected?nice(n,'task')+' of '+rows.length+' done':p.team+' · '+(rows.length?phase:'No tasks'))}</span>${status}<div class="track"><div><i style="width:${percent}%;background:${tone(p)}"></i></div>${rows.length?percent+'%':'—'}</div>`
   return button(selected?'phase':'project',selected?index:p.id,title,'prow')
  }
  const stages=`<section class="card stage" id="stages"><h2>${icon('Layers')}${state.mine?(selected?'My tasks by stage':'My project progress'):selected?'Project stages':'Project evolution & stages'}<small>All dates</small></h2>
   <div class="tHead"><span>${selected?'Phase':'Project'}</span><span>Status</span><span>Progress</span></div>
   ${selected?selected.phases.map((s,i)=>phaseInfo(s,allTasks.filter(t=>t.phase===i),i,selected)).join(''):list.map(p=>phaseInfo(p.name,p.tasks.filter(inScope),0,p)).join('')}
   ${!list.length?empty(projects.length?'No assigned projects. Choose All projects to see shared work.':'Choose New project to create your first plan.'):''}
  </section>`
  const goals=list.flatMap(p=>{
    const rows=tasks.filter(t=>t.project===p.id)
    if(!rows.length)return []
    return selected?rows.map(t=>[t,p]):[[rows.find(t=>t.blocked&&!t.done)||rows.find(t=>!t.done)||rows.at(-1),p]]
  })
  const goalsCard=`<section class="card goals ${goals.length>4?'many':''}"><h2>${icon('Target')} ${state.mine?'My weekly goals':'Weekly goals'}<small>${selected?'By due date':'One per project'}</small></h2>
   ${goals.length?goals.map(([t,p])=>button('task',t.id,`<span class="${t.done?'ok':t.blocked?'rose':'dim'}">${icon(t.done?'CircleCheck':t.blocked?'CircleAlert':'Circle',18)}</span><div><b>${esc(t.name)}</b>${muted(selected?t.owner:p.name)}</div><time>${fmt(t.due)}</time>`,'goal')).join(''):empty('No tasks due this week.')}</section>`
  const calendar=`<section id="calendar" class="card calendar"><h2>${icon('CalendarDays')}Week overview<small>${period}</small></h2><div class="days" style="--days:${daysShown.length}">${daysShown.map(day=>`<div class="day ${day===today?'today':''}"><header>${fmt(day,{weekday:'short'})} <b>${+day.slice(8)}</b>${day===today?tag('Today','blue'):''}</header>
   ${[...meetings.filter(m=>m.due===day),...tasks.filter(t=>t.due===day)].map(t=>`<button class="event" data-act="${t.time?'meeting':'task'}" data-id="${esc(t.id??meetings.indexOf(t))}" style="--c:${tone(byId(t.project))}"><small>${icon(t.time?'Video':t.done?'CircleCheck':'SquareCheckBig',14)} ${t.time?esc(t.time):t.done?'Completed':'Task'} · ${esc(byId(t.project).name)}</small>${esc(t.name)}</button>`).join('')||empty('No events')}</div>`).join('')}</div></section>`
  const work=`<section class="card" id="actions"><h2>${icon('ListTodo')}${state.mine?'My actions':'Action list'}${button('expand','',state.expanded?'Open only':'Show completed','text')}</h2>
   ${(state.expanded?tasks:open).map(t=>button('task',t.id,`<span class="avatar">${initials(t.owner)}</span><div><b>${esc(t.name)}</b>${muted(t.owner+' · '+fmt(t.due)+' · '+nameFor(t.project))}</div>${taskStatus(t)}`,'item')).join('')||empty('No actions in this view.')}</section>`
  const mail=`<section class="card" id="mail"><h2>${icon('Mail')}Email Command Center<small>${nice(emails.length,'thread')}</small></h2>
   <small>Recent threads · <a href="/email">Open email</a></small>${emails.map(m=>button('email',m.id,`<span class="avatar">${initials(m.sender)}</span><div><b>${esc(m.subject)}</b>${muted(m.sender+' · '+nameFor(m.project))}</div><time>${esc(m.time)}</time>`,'item')).join('')||empty(data.mailConnected===false?'No recent mailbox data available.':'No matching recent threads this week.')}</section>`

  const menu=state.menu?`<div class="options">${projectButton(null)}${projects.map(p=>projectButton(p)).join('')}</div>`:''
  const pick=`<div class="pick">${button('menu','',(selected?projectIcon(selected):icon('Layers',21))+esc(selected?.name||'All projects')+icon('ChevronDown'),'picker','Select project')}${menu}</div>`
  const title=`<div class="title"><div><h1>${selected?esc(selected.name):state.mine?'My work':'Project overview'}</h1><div class="sub">${todayText} · ${selected?esc(selected.team)+' · '+esc(selected.lead):nice(list.length,'project')+' in view'}</div></div>
    <div class="filters">${pick}<div class="dates">${button('week','-1',icon('ChevronLeft',16),'','Previous week')}${button('week','0',icon('CalendarDays',16)+(state.offset?fmt(monday)+' – '+fmt(days[6]):'This week'),'','Return to this week')}${button('week','1',icon('ChevronRight',16),'','Next week')}</div></div></div>`
  const panel=`<div class="tabs">${button('mine','0',icon('Layers',16)+(selected?'Project overview':'All projects'),!state.mine?'active':'')}${button('mine','1',icon('UserRound',16)+'My work',state.mine?'active':'')}${selected?button('project','','Show all projects','text'):''}${selected?button('openPlan',selected.id,'Open project','text'):''}</div>`
  active.innerHTML=`<style>${CSS_TEXT}</style><div class="frame embed">
   <main><div class="commands"><b>${icon('Layers',19)}Project Hub</b>${button('refresh','', 'Refresh','text')}${button('close','','Manage projects','manage')}${button('create','', '+ New project','new')}</div>${title}${panel}<div class="trio">${progressBox}${actionsBox}${budgetBox}</div>
   <div class="pair">${stages}${goalsCard}</div>${calendar}<div class="pair">${work}${mail}</div>
   <footer>${'Project Hub · Weekly tasks and meetings from visible plans'} · AUD</footer>
   </main><dialog></dialog></div>`
  function dialog(title,body){
   const box=active.querySelector('dialog')
   box.innerHTML=`<div class="between"><h2>${esc(title)}</h2>${button('dismiss','',icon('X'),'','Close')}</div>${body}`
   box.showModal()
  }
  active.querySelector(".frame").onclick=e=>{
    const btn=e.target.closest('button')
    const a=btn?.dataset.act,id=btn?.dataset.id
    if(!a){if(state.menu){state.menu=false;render()}return}
    const jump=k=>{state.drawer=false;state.menu=false;render();active.getElementById(k)?.scrollIntoView({block:'start'})}
    if(a==='dismiss')return active.querySelector('dialog').close()
    if(a==='close')return options.close()
    if(a==='refresh')return options.refresh()
    if(a==='create')return options.create()
    if(a==='jump')return jump(id)
    if(a==='nav'){
      if(!['home','mine'].includes(id))return jump(id)
      state.id='';state.mine=id==='mine'
    }
    if(a==='menu'){state.menu=!state.menu;render();active.querySelector(".picker").focus({preventScroll:true});return}
    if(a==='project'){state.id=id;if(!id)state.mine=false}
    if(a==='mine')state.mine=id==='1'
    if(a==='week')state.offset=id==='0'?0:state.offset+Number(id)
    if(a==='expand')state.expanded=!state.expanded
    if(a==='explain')return id==='budget'?dialog(admin?'Approved project funds':'My allocation',`<p>${admin?'Totals include visible project allocations only.':'Only your approved allocations are counted.'} These figures cover the entire budget period. Changing the week does not change approved funds.</p>${list.map(p=>`<div class="line">${esc(p.name)}<b>${p.money?money(p.money[0]):'Unallocated'}</b></div>`).join('')}`):dialog('Week forecast',`<p>Each bar counts tasks due that day. The filled portion shows completed tasks.</p><p>${done} complete · ${open.length} open. The forecast assumes outstanding tasks due today or later finish on schedule unless blocked. It excludes overdue work until completed.</p><b>${projected} of ${tasks.length} projected complete</b>`)
    if(a==='phase')return dialog(selected.phases[+id],(allTasks.filter(t=>t.phase===+id).map(t=>`<div class="line">${esc(t.name)}${taskStatus(t)}</div>`).join('')||empty('No tasks in this view.'))+button('openPlan',selected.id,'Open project','primary'))
    if(a==='meeting'){const m=meetings[+id];return dialog(m.name,`<p>${esc(nameFor(m.project))}</p><b>${fmt(m.due)} · ${esc(m.time)}</b>`)}
    if(a==='task'){
     const t=tasks.find(t=>t.id===id)
     return dialog(t.name,`<p>${esc(nameFor(t.project))} · ${esc(byId(t.project).phases[t.phase])}</p><div class="line">${esc(t.owner)} · ${fmt(t.due)}${taskStatus(t)}</div>${button('openPlan',t.project,'Open project','primary')}`)
    }
    if(a==='openPlan')return options.open(id)
    if(a==='email'){
     const m=emails.find(m=>m.id===id)
     return dialog(m.subject,`<p>${esc(m.sender)} · ${fmt(m.due)}</p><p>${esc(m.body)}</p>${data.mailConnected?`<label>Linked project<select>${[{id:'',name:'Unlinked'},...projects].map(p=>`<option value="${esc(p.id)}" ${p.id===m.project?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>${button('link',m.id,'Save link','primary')}`:esc(nameFor(m.project))}`)
    }
    if(a==='link'&&data.mailConnected){
      const to=active.querySelector('dialog select').value
      if(!to||byId(to)){
       const item=emails.find(m=>m.id===id)
       try{if(to)localStorage.setItem(item.linkKey,to);else localStorage.removeItem(item.linkKey)}
       catch{active.querySelector('dialog').append(' Storage unavailable. The link could not be saved.');return}
       item.project=to
      }
    }
    state.menu=false;state.drawer=false;render()
    if(['nav','project'].includes(a))active.querySelector('.frame').scrollIntoView({block:'start'})
  }
  active.querySelector(".frame").onkeydown=e=>{if(e.key==='Escape'&&(state.menu||state.drawer)){state.menu=false;state.drawer=false;render()}}
 }
 render()
 return ()=>{active.onclick=null;active.onkeydown=null;active.replaceChildren()}
}

export {mount};

// Consume only the current user's already authorised V82 Hub read model.
export function hubView(d,expectedUser){
 if(!d?.me || d.me!==expectedUser || !Array.isArray(d.planned)) throw Error('Workspace unavailable')
 const now=d.today||new Date().toLocaleDateString('sv-SE',{timeZone:'Australia/Melbourne'})
 const delivery=d.delivery || {}
 const period=delivery.periods?.find(p=>!p.closed&&(!p.starts||p.starts<=now)&&(!p.ends||p.ends>=now))
 const projects=d.projects.filter(p=>!p.closed).map(p=>{
  const phases=d.phases.filter(x=>x.project===p.id)
  const name=id=>d.people[id]||'Unassigned'
  const tasks=[],meetings=[]
  const labels=phases.map(ph=>ph.title)
  for (const x of d.planned.filter(row=>row.project===p.id)){
   let phase=phases.findIndex(y=>y.id===x.phase)
   if(phase<0){phase=phases.length;labels[phase]='Other'}
   const row={id:x.id,name:x.title,project:p.id,due:x.due||'',owner:name(x.assignee),
    done:x.state==='completed',blocked:x.state==='blocked',phase,personal:x.assignee===d.me}
   if(x.kind==='Meeting'||x.kind==='Milestone'){
    meetings.push({...row,personal:row.personal||!!x.mineCalendar,time:x.kind})
   }else if(x.kind==='Task') tasks.push(row)
  }
  const linked=new Set(d.planned.filter(x=>x.project===p.id).map(x=>x.task))
  for(const t of p.tasks||[]){
    if(t.project!==p.id||linked.has(t.id)||tasks.some(x=>x.id===t.id))continue
    let phase=labels.indexOf('Other actions')
    if(phase<0){phase=labels.length;labels.push('Other actions')}
    tasks.push({id:t.id,project:p.id,name:t.title||'Action',owner:name(t.assignee),due:t.due||'',phase,
     personal:t.assignee===d.me,done:t.status==='completed',blocked:t.status==='blocked'})
  }
  // Never spread a company or team amount across its projects.
  const allocations=(delivery.budgets||[]).filter(b=>period && b.period===period.id && b.project===p.id)
  const entries=(delivery.entries||[]).filter(e=>allocations.some(b=>e.budget===b.id))
  const total=(a,key)=>a.reduce((s,x)=>s+Number(x[key]),0)
  const spent=total(entries.filter(x=>['Spent','Reconciled'].includes(x.state)),'amount')
  const committed=total(entries.filter(x=>x.state==='Committed'),'amount')
  return {id:p.id,name:p.name,team:p.team,lead:name(p.lead),icon:'Layers',phases:labels,tasks,meetings,
   member:p.lead===d.me||tasks.concat(meetings).some(t=>t.personal),
   money:allocations.length?[total(allocations,'cap'),spent,committed]:null}
 })
 return {viewer:d.me,projects,admin:d.boss===true,me:d.people[d.me]||'Member',today:now,mail:[],mailConnected:false,demo:false}
}

// Mail classification is a category, not a project key. Only the viewer may link
// already visible summaries. Store only the association on the viewer's device.
export function withInbox(model,status){
 if(!status?.hasLiveAccounts||!status.accountId||!Array.isArray(status.recentThreads))return model
 const mail=status.recentThreads.filter(x=>x.id && Number.isFinite(Date.parse(x.lastMessageAt))).map(x=>{
  const d=new Date(x.lastMessageAt)
  const linkKey='cw-oversight-v1:'+JSON.stringify([model.viewer,status.accountId,x.id])
  let project=''
  try{const value=localStorage.getItem(linkKey);if(model.projects.some(p=>p.id===value))project=value}catch{}
  return {linkKey,id:String(x.id),personal:true,project,sender:x.senderName||'Unknown',subject:x.subject,
   time:d.toLocaleTimeString('en-AU',{timeZone:'Australia/Melbourne',hour:'2-digit',minute:'2-digit'}),
   due:d.toLocaleDateString('sv-SE',{timeZone:'Australia/Melbourne'}),
   body:'Project links are private to this account and browser. The original message stays in Email Command Center.'}
 })
 return {...model,mail,mailConnected:true}
}
