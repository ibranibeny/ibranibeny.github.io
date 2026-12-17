
(function(){
const $=id=>document.getElementById(id);
/* ---------- pipeline player ---------- */
(function(){
 const D=JSON.parse($('pipeData').textContent), ST=D.steps;
 const WHO={agent:['Agent','#8b80ff'],human:['Manusia','#f0883e'],signal:['Sinyal','#f0883e']};
 let idx=0,timer=null,playing=true,cur=[ST[0][0]].concat([]),raf=null;
 const tok=$('ptok'); let tp=D.pts[ST[0][0]].slice();
 function place(p){tok.setAttribute('transform','translate('+p[0]+','+p[1]+')');}
 function move(from,to,path){
   const pts=[from].concat(path||[]).concat([to]);
   if(typeof requestAnimationFrame!=='function'){tp=to.slice();place(tp);return;}
   let L=[],tot=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);L.push(d);tot+=d;}
   const dur=Math.min(1400,400+tot*0.9), t0=performance.now(); if(raf)cancelAnimationFrame(raf);
   function f(now){let t=Math.min(1,(now-t0)/dur);t=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;let dist=t*tot,i=0;
     while(i<L.length-1&&dist>L[i]){dist-=L[i];i++;} const r=L[i]?dist/L[i]:1;
     tp=[pts[i][0]+(pts[i+1][0]-pts[i][0])*r,pts[i][1]+(pts[i+1][1]-pts[i][1])*r];place(tp);
     if(t<1)raf=requestAnimationFrame(f);}
   raf=requestAnimationFrame(f);
 }
 function detail(id){const rows=D.det[id]||[];const tb=$('dTbl');tb.innerHTML='';
   rows.forEach(r=>{const tr=document.createElement('tr');const a=document.createElement('td');a.textContent=r[0];const b=document.createElement('td');b.textContent=r[1];tr.appendChild(a);tr.appendChild(b);tb.appendChild(tr);});
   const s=ST.find(x=>x[0]===id); $('dTitle').textContent=s?s[2]:id;}
 function render(prev){
   const s=ST[idx];
   ST.forEach((x,i)=>{const el=$('p-'+x[0]); if(!el)return; el.classList.remove('active'); if(i<idx)el.classList.add('done'); else el.classList.remove('done');});
   $('p-'+s[0]).classList.remove('done'); $('p-'+s[0]).classList.add('active');
   $('loopln').classList.toggle('active', s[0]==='s_loop');
   const w=WHO[s[4]]; $('pWho').textContent=w[0]; $('pWho').style.background=w[1]+'33'; $('pWho').style.color=w[1];
   $('pNum').textContent='Langkah '+(idx+1)+' / '+ST.length; $('pTitle').textContent=s[2]; $('pBody').textContent=s[3];
   $('pProg').style.width=((idx+1)/ST.length*100)+'%';
   const to=D.pts[s[0]]; const key=(prev||'')+'>'+s[0]; move(tp,to,D.via[key]);
   detail(s[0]);
 }
 function go(i){const prev=ST[idx][0]; idx=(i+ST.length)%ST.length; render(prev);}
 function sp(){return +$('pSpeed').value;}
 function play(){playing=true;$('pPlay').textContent='❚❚ Pause';$('pPlay').classList.add('on');clearInterval(timer);timer=setInterval(()=>go(idx+1),sp());}
 function stop(){playing=false;$('pPlay').textContent='▶ Play';$('pPlay').classList.remove('on');clearInterval(timer);}
 $('pPlay').addEventListener('click',()=>playing?stop():play());
 $('pNext').addEventListener('click',()=>{stop();go(idx+1);});
 $('pPrev').addEventListener('click',()=>{stop();go(idx-1);});
 $('pReset').addEventListener('click',()=>{idx=0;tp=D.pts[ST[0][0]].slice();render();play();});
 $('pSpeed').addEventListener('change',()=>{if(playing)play();});
 ST.forEach((s,i)=>{const el=$('p-'+s[0]); if(el)el.addEventListener('click',()=>{stop();const prev=ST[idx][0];idx=i;render(prev);});});
 place(tp); render(); play();
})();
/* ---------- generic players ---------- */
function Player(px){
 const D=JSON.parse($(px+'-data').textContent); let sc=0, idx=0, timer=null, playing=false;
 const tok=$(px+'-tok'), trails=$(px+'-trails');
 function steps(){return D.scen[sc];}
 function node(id){return $(D.prefix+id);}
 function render(){
   const S=steps(); trails.innerHTML='';
   Object.keys(D.pos).forEach(k=>{const n=node(k); if(n)n.classList.remove('active','err','ok','done');});
   for(let i=0;i<=idx;i++){const s=S[i]; if(i<idx)node(s.n).classList.add('done');
     if(i>0){const a=D.pos[S[i-1].n], b=D.pos[s.n]; if(a[0]!==b[0]||a[1]!==b[1]){
       const mx=(a[0]+b[0])/2+(a[1]===b[1]?0:18), my=(a[1]+b[1])/2-(a[1]===b[1]?34:0);
       const p=document.createElementNS('http://www.w3.org/2000/svg','path');
       p.setAttribute('d','M'+a[0]+' '+a[1]+' Q'+mx+' '+my+' '+b[0]+' '+b[1]);
       p.setAttribute('class','trail'+(s.k==='err'?' e':'')+(i<idx-2?' old':'')); trails.appendChild(p);}}}
   const s=S[idx], n=node(s.n); n.classList.remove('done'); n.classList.add(s.k==='err'?'err':(s.k==='ok'?'ok':'active'));
   const p=D.pos[s.n]; tok.style.transform='translate('+p[0]+'px,'+(p[1]-30)+'px)';
   tok.setAttribute('class','tok2'+(s.k==='err'?' e':(s.k==='ok'?' k':'')));
   const src=D.src[s.src]||['',"#8b949e"]; const b=$(px+'-src'); b.textContent=src[0]; b.style.background=src[1]+'33'; b.style.color=src[1];
   $(px+'-num').textContent='Langkah '+(idx+1)+' / '+S.length; $(px+'-title').textContent=s.t; $(px+'-body').textContent=s.b||'';
   $(px+'-cap').className='cap2'+(s.k==='err'?' e':(s.k==='ok'?' k':''));
   $(px+'-prog').style.width=((idx+1)/S.length*100)+'%';
   const lg=$(px+'-log'); lg.innerHTML='';
   for(let i=0;i<=idx;i++){S[i].log.forEach(l=>{const d=document.createElement('div'); d.textContent=l; d.className=(i===idx?'cur':'')+(i===idx&&S[i].k==='err'?' e':'')+(i===idx&&S[i].k==='ok'?' k':''); lg.appendChild(d);});}
   lg.scrollTop=lg.scrollHeight;
 }
 function go(i){const S=steps(); if(i>=S.length){ if(playing){idx=0;} else return;} else idx=Math.max(0,i); render();}
 function sp(){return +$(px+'-speed').value;}
 function play(){playing=true;$(px+'-play').textContent='❚❚ Pause';$(px+'-play').classList.add('on');clearInterval(timer);timer=setInterval(()=>{if(idx>=steps().length-1){stop();return;}go(idx+1);},sp());}
 function stop(){playing=false;$(px+'-play').textContent='▶ Play';$(px+'-play').classList.remove('on');clearInterval(timer);}
 $(px+'-play').addEventListener('click',()=>{if(playing)stop();else{if(idx>=steps().length-1){idx=0;render();}play();}});
 $(px+'-next').addEventListener('click',()=>{stop();go(Math.min(idx+1,steps().length-1));});
 $(px+'-prev').addEventListener('click',()=>{stop();go(idx-1);});
 $(px+'-reset').addEventListener('click',()=>{idx=0;render();play();});
 $(px+'-speed').addEventListener('change',()=>{if(playing)play();});
 document.querySelectorAll('[data-scn-for="'+px+'"]').forEach(b=>b.addEventListener('click',()=>{
   document.querySelectorAll('[data-scn-for="'+px+'"]').forEach(x=>x.classList.toggle('cur',x===b)); sc=+b.dataset.i; idx=0; render(); play();}));
 render();
 const root=$(px+'-root');
 if('IntersectionObserver' in window){let started=false;const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting&&!started){started=true;play();}});},{threshold:.25});io.observe(root);} else play();
 return {render,go,play,stop,get idx(){return idx},get sc(){return sc}};
}
window.__players={map:Player('map'),err:Player('err')};
/* tabs, copy, runbook */
function tabify(sel,attr){document.querySelectorAll(sel).forEach(b=>b.addEventListener('click',()=>{
  const id=b.getAttribute(attr); b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('cur',x===b));
  const pane=document.getElementById(id); pane.parentNode.querySelectorAll(':scope > .pane').forEach(p=>p.classList.toggle('cur',p===pane));}));}
tabify('#pbtabs button','data-pane'); tabify('.tree button','data-file');
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>{
  const t=document.getElementById(b.dataset.copy).textContent;
  const done=()=>{b.textContent='Copied ✓';setTimeout(()=>b.textContent='Copy',1500);};
  if(navigator.clipboard){navigator.clipboard.writeText(t).then(done,()=>{fb(t);done();});}else{fb(t);done();}}));
function fb(t){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');}catch(e){}a.remove();}
document.querySelectorAll('#rb input').forEach(c=>c.addEventListener('change',()=>c.closest('li').classList.toggle('done',c.checked)));
})();

(function(){const cs=[...document.querySelectorAll('.ep2')];if(!cs.length)return;
function go(){cs.forEach((c,i)=>setTimeout(()=>c.classList.add('in'),200+i*350));}
if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){go();io.disconnect();}});},{threshold:.15});io.observe(cs[0].parentNode);}else go();})();

(function(){
 var tabs=[].slice.call(document.querySelectorAll('.archtabs button'));
 tabs.forEach(function(b){b.addEventListener('click',function(){tabs.forEach(function(x){x.classList.toggle('cur',x===b);});
   document.querySelectorAll('.archpane').forEach(function(p){p.classList.toggle('on',p.id===b.dataset.p);});});});
 document.querySelectorAll('.archwrap').forEach(function(w){
  var p=w.dataset.p, D=JSON.parse(document.getElementById('archData-'+p).textContent), S=D.steps, i=-1, tm=null, playing=false;
  var svg=w.querySelector('svg.arch'), q=function(s){return w.querySelector(s);};
  var dots=[].slice.call(w.querySelectorAll('.dots button'));
  function setMk(e,on){var m='url(#'+p+(on?'-arOn)':'-ar)');e.setAttribute('marker-end',m);if(e.dataset.both==='1')e.setAttribute('marker-start',m);}
  function show(k){i=k;var s=S[k];svg.classList.add('playing');
   [].slice.call(svg.querySelectorAll('.an')).forEach(function(n){var on=s.n.indexOf(n.id.slice(p.length+3))>=0;n.classList.toggle('active',on);n.classList.toggle('dim',!on);});
   [].slice.call(svg.querySelectorAll('.ae')).forEach(function(e){var on=s.e.indexOf(e.id.slice(p.length+3))>=0;e.classList.toggle('on',on);setMk(e,on);});
   q('.no').textContent=k+1; q('.ttl').textContent=s.t; q('.txt').innerHTML=s.x;
   var tg=q('.tg'); tg.textContent=D.tags[s.g]; tg.className='tag tg '+D.cls[s.g];
   q('.cnt').textContent=D.step+' '+(k+1)+' / '+S.length;
   dots.forEach(function(d,j){d.classList.toggle('cur',j===k);});
   var box=w.querySelector('.svgbox'), a=svg.querySelector('.an.active');
   if(a&&box.scrollWidth>box.clientWidth+4){var b=box.getBoundingClientRect(),r=a.getBoundingClientRect();
     if(r.left<b.left+20||r.right>b.right-20)box.scrollTo({left:Math.max(0,box.scrollLeft+(r.left+r.width/2)-(b.left+b.width/2)),behavior:'smooth'});}}
  function stop(){playing=false;clearInterval(tm);q('.play').textContent=D.play;}
  function play(){playing=true;q('.play').textContent=D.pause;if(i<0||i>=S.length-1)show(0);else show(i+1);
   tm=setInterval(function(){if(i>=S.length-1){stop();return;}show(i+1);},5200);}
  q('.play').addEventListener('click',function(){playing?stop():play();});
  q('.next').addEventListener('click',function(){stop();show(Math.min(S.length-1,i+1));});
  q('.prev').addEventListener('click',function(){stop();show(Math.max(0,i-1));});
  dots.forEach(function(d,j){d.addEventListener('click',function(){stop();show(j);});});
  var cap=q('.archcap'),x0=null;
  cap.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;},{passive:true});
  cap.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>50){stop();show(dx<0?Math.min(S.length-1,i+1):Math.max(0,i-1));}x0=null;},{passive:true});
  show(0);
 });
})();

(function(){
 var D=JSON.parse(document.getElementById('wkData').textContent), S=D.steps, idx=0, playing=false, tmr=null, tok=0;
 var $=function(i){return document.getElementById(i);};
 var chips=[].slice.call(document.querySelectorAll('#wkChips button'));
 var chaps=[].slice.call(document.querySelectorAll('#wkChap button'));
 function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
 function cls(l){if(/^#/.test(l))return 'cm'; if(/^(✓|✔)/.test(l)||/ ✓/.test(l)&&!/✕/.test(l))return 'ok'; if(/^(✕|⏳)/.test(l)||/✕/.test(l))return 'er'; return '';}
 function render(){
  var s=S[idx], my=++tok;
  chips.forEach(function(c,i){c.classList.toggle('cur',i===idx);c.classList.toggle('done',i<idx);});
  if(chips[idx]&&chips[idx].scrollIntoView&&window.innerWidth<900)chips[idx].parentNode.scrollLeft=chips[idx].offsetLeft-20;
  $('wkKind').textContent=s.kind; $('wkKind').style.background=s.kc+'33'; $('wkKind').style.color=s.kc;
  $('wkNum').textContent=(idx+1)+' / '+S.length; $('wkTitle').textContent=s.title;
  var ci=D.chaps.map(function(c){return c.id;}).indexOf(s.ch);
  chaps.forEach(function(c,i){c.classList.toggle('cur',i===ci);c.classList.toggle('done',i<ci);});
  if(chaps[ci]&&window.innerWidth<900)chaps[ci].parentNode.scrollLeft=chaps[ci].offsetLeft-20;
  $('wkPartA').classList.toggle('cur',idx<D.nA); $('wkPartB').classList.toggle('cur',idx>=D.nA);
  var av=$('stAv'), im=$('stImg'); av.classList.remove('noimg'); im.onerror=function(){av.classList.add('noimg');};
  im.src=D.cbase+'assets/chars/'+s.img+'.webp'; im.alt=s.who; $('stIni').textContent=s.who.charAt(0);
  $('stWho').textContent=s.who; var bb=$('stBub'); bb.textContent=s.line; bb.style.animation='none'; void bb.offsetWidth; bb.style.animation='';
  $('stNar').textContent=s.nar;
  $('wkDur').textContent=s.dur; $('wkCard').textContent=s.card;
  $('wkBuild').innerHTML=s.build.map(function(b){return '<li>'+b+'</li>';}).join('');
  $('wkSay').textContent=s.say; $('wkProof').textContent=s.proof; $('wkPlanb').textContent=s.planb;
  $('csTab').textContent=s.file; $('csEd').textContent=s.code;
  [].slice.call(document.querySelectorAll('#csExp .f')).forEach(function(f){f.classList.toggle('hot',s.hot.indexOf(f.dataset.p)>=0);});
  $('csUrl').textContent='github.com/contoso/contoso-books'; $('csGhH').textContent=s.gh.h;
  var ul=$('csGh'); ul.innerHTML='';
  s.gh.items.forEach(function(it){var li=document.createElement('li');li.className=it[0];
    li.innerHTML='<b>'+({ok:'✓',err:'✕',info:'i',human:'👤',sig:'⚡'}[it[0]]||'')+'</b><span>'+esc(it[1])+'</span>';ul.appendChild(li);});
  var bd=$('csTerm'); bd.innerHTML='';
  var lines=s.term.slice(), li=0;
  function nextLine(){
   if(my!==tok)return;
   if(li>=lines.length){revealGh(0);return;}
   var l=lines[li++], d=document.createElement('div'); bd.appendChild(d);
   if(l.indexOf('$ ')===0){
     var txt=l.slice(2), k=0; d.className='c cur'; d.innerHTML='<b>$</b> ';
     var span=document.createElement('span'); d.appendChild(span);
     (function type(){ if(my!==tok)return; span.textContent=txt.slice(0,k); k+=Math.max(1,Math.round(txt.length/45));
       bd.scrollTop=bd.scrollHeight;
       if(k<=txt.length+1){setTimeout(type,22);} else {d.classList.remove('cur');setTimeout(nextLine,280);} })();
   } else { d.className=cls(l); d.textContent=l; bd.scrollTop=bd.scrollHeight; setTimeout(nextLine,240); }
  }
  function revealGh(i){ if(my!==tok)return; var items=ul.children; if(i<items.length){items[i].classList.add('in');setTimeout(function(){revealGh(i+1);},380);} else if(playing){tmr=setTimeout(function(){go(idx+1);},4200);} }
  nextLine();
 }
 function go(i){clearTimeout(tmr); if(i>=S.length){stop();return;} idx=Math.max(0,i); render();}
 function play(){playing=true;$('wkPlay').textContent=D.pause;$('wkPlay').classList.add('on'); if(idx>=S.length-1)idx=-1; go(idx+1);}
 function stop(){playing=false;clearTimeout(tmr);$('wkPlay').textContent=D.play;$('wkPlay').classList.remove('on');}
 $('wkPlay').addEventListener('click',function(){playing?stop():play();});
 $('wkNext').addEventListener('click',function(){stop();go(Math.min(idx+1,S.length-1));});
 $('wkPrev').addEventListener('click',function(){stop();go(idx-1);});
 chips.forEach(function(c,i){c.addEventListener('click',function(){stop();go(i);});});
 chaps.forEach(function(c,i){c.addEventListener('click',function(){stop();go(D.chaps[i].first);});});
 var root=$('demo'), x0=null;
 $('wkCs').addEventListener('touchstart',function(e){x0=e.touches[0].clientX;},{passive:true});
 $('wkCs').addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>60){stop();go(dx<0?Math.min(idx+1,S.length-1):idx-1);}x0=null;},{passive:true});
 render();
})();

(function(){
 /* keep the active node of every horizontally scrollable diagram in view (phones) */
 document.querySelectorAll('.svgbox').forEach(function(box){
   var pending=false;
   function follow(){pending=false;
     if(box.scrollWidth<=box.clientWidth+4)return;
     var el=box.querySelector('.pc.active,.sig.active,.gnode.active,.gnode.err,.gnode.ok,.node.active,.node.err');
     if(!el)return;
     var b=box.getBoundingClientRect(), r=el.getBoundingClientRect();
     var target=box.scrollLeft+(r.left+r.width/2)-(b.left+b.width/2);
     if(r.left<b.left+20||r.right>b.right-20) box.scrollTo({left:Math.max(0,target),behavior:'smooth'});
   }
   if('MutationObserver' in window){
     new MutationObserver(function(){if(!pending){pending=true;setTimeout(follow,60);}})
       .observe(box,{subtree:true,attributes:true,attributeFilter:['class']});
   }
 });
 /* swipe left/right on a caption panel = next/previous step */
 function swipe(el,next,prev){if(!el)return;var x0=null,y0=null;
   el.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY;},{passive:true});
   el.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;
     if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){var b=document.getElementById(dx<0?next:prev);if(b)b.click();}x0=null;},{passive:true});}
 swipe(document.getElementById('pCap'),'pNext','pPrev');
 swipe(document.getElementById('err-cap'),'err-next','err-prev');
 swipe(document.getElementById('map-cap'),'map-next','map-prev');
})();

(function(){var ps=document.querySelectorAll('pre[data-src]');if(!ps.length||!window.fetch)return;fetch('assets/blueprint.json?v=4').then(function(r){return r.json();}).then(function(m){ps.forEach(function(p){p.textContent=m[p.dataset.src]||'';});}).catch(function(){ps.forEach(function(p){p.textContent='(could not load the file content)';});});})();
