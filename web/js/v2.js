/* ================= KARJÄÄRIOTSIJA 2.0 – lisafunktsioonid =================
   1 mahtude järgi jaotus (min-cost flow)   2 veograafik            3 CO₂ jalajälg
   4 tundlikkuse analüüs                   5 taaskasutatud materjalid  6 andmete kvaliteet
   7 hinnapäringud                         8 tarnitud hinna kaart  9 projektide salvestamine ja jagamine
   Laaditakse pärast app.js-i; app.js kutsub siinseid funktsioone, kui need olemas on. */
const n1=v=>v==null||!isFinite(v)?"–":(Math.round(v*10)/10).toLocaleString("et-EE");
const nf=v=>String(v).replace(".",",");

/* ---------- seaded (CO₂ tegurid ja veograafik) ---------- */
const S2D={ef:0.0755,eff:0.377,H:10,T0:25,N:1,fw:30};
let S2=Object.assign({},S2D);
try{const o=JSON.parse(localStorage.getItem("k2set")||"null");if(o)Object.keys(S2D).forEach(k=>{if(isFinite(o[k]))S2[k]=+o[k]})}catch(e){}
function s2Save(){try{localStorage.setItem("k2set",JSON.stringify(S2))}catch(e){}}
function s2Panel(){
 const f=(k,l,h)=>`<label class="f"><span class="lbl">${l}</span><input type="text" inputmode="decimal" data-s2="${k}" value="${nf(S2[k])}">${h?`<span class="hint">${h}</span>`:""}</label>`;
 return`<summary>Lisaseaded: CO₂ ja veograafik</summary><div class="form s2f">
  <div class="two">${f("ef","Veoki heide, kg CO₂e/t·km","DESNZ 2024: poolhaagisega diiselveok, keskmine koormus 0,0755")}${f("eff","Praami heide, kg CO₂e/t·km","DESNZ 2024: suur RoPax-praam 0,377")}</div>
  <div class="two">${f("H","Tööpäev, h")}${f("T0","Laadimine + mahalaadimine, min")}</div>
  <div class="two">${f("N","Veokeid")}${f("fw","Praami ootus ühes suunas, min")}</div>
  <div class="row"><button type="button" class="linkbtn" id="s2Reset">Taasta vaikeväärtused</button></div></div>`}
let s2T=null;
function s2Bind(){const b=$("s2box");if(!b)return;b.innerHTML=s2Panel();
 b.addEventListener("input",e=>{const k=e.target.dataset.s2;if(!k)return;const v=parseFloat(e.target.value.replace(",","."));if(!(v>=0))return;S2[k]=k==="N"?Math.max(1,Math.round(v)):v;s2Save();
  clearTimeout(s2T);s2T=setTimeout(()=>{if(MODE==="proj"){if(PRES)pjRender()}else render()},200)});
 b.addEventListener("click",e=>{if(e.target.id!=="s2Reset")return;S2=Object.assign({},S2D);s2Save();s2Bind();if(MODE==="proj"){if(PRES)pjRender()}else render()})}

/* ---------- 3 CO₂ ja 2 veograafik ---------- */
function zDrive(z){const rt=z.rt;if(z.g)return Math.max(0,(z.road||0)-(rt.fkm||0));return rt.drive!=null?rt.drive:Math.max(0,(rt.road||0)-(rt.fkm||0))}
function zCo2(z){return zDrive(z)*S2.ef+(z.rt.fkm||0)*S2.eff}             /* kg CO₂e tonni kohta */
function cCo2(c){return (c.rt.drive!=null?c.rt.drive:c.rt.road||0)*S2.ef+(c.rt.fkm||0)*S2.eff}
function oneWayMin(rt,z){if(z&&z.g&&z.min)return z.min;if(rt.min!=null&&isFinite(rt.min))return rt.min;return (rt.drive||rt.road||0)/55*60+(rt.fmin||0)}
/* ring = sõit sinna ja tagasi + laadimine; praamiga lisandub ootus mõlemas suunas */
function sched(t,min1,nfer,load){const cyc=2*min1+S2.T0+2*nfer*S2.fw,trips=Math.floor(S2.H*60/cyc),loads=Math.ceil(t/load);return{cyc,trips,loads,vd:trips>0?loads/trips:Infinity}}
const fmtDays=d=>!isFinite(d)?"–":d<1?"alla 1 tööpäeva":`${n1(d)} tööpäeva`;
function v2Best(r,qty){
 const load=Math.max(1,num("load",25)),c=zCo2(r);
 let lo=null;(RESALL||[]).forEach(z=>{if(z.total==null)return;if(!lo||zCo2(z)<zCo2(lo))lo=z});
 let h=`<div class="v2rows"><div class="v2row"><span class="v2k">CO₂</span><span><b>${n1(c)} kg/t</b>${qty?` · ${n1(c*qty/1000)} t CO₂e kogusele`:""}${lo&&lo!==r&&r.total!=null&&zCo2(lo)<c*.85?`<br><span class="tag2">Väikseim heide: ${esc(lo.q.nimi)} ${n1(zCo2(lo))} kg/t (${lo.total>=r.total?"+":""}${eur(lo.total-r.total)} €/t)</span>`:""}</span></div>`;
 if(qty>0){const s=sched(qty,oneWayMin(r.rt,r),r.rt.fer.length,load);
  h+=`<div class="v2row"><span class="v2k">Vedu</span><span>${s.trips?`<b>${big(s.loads)} koormat</b> · ring ~${Math.round(s.cyc)} min, ${s.trips} reisi veoki kohta päevas · ${S2.N} veokiga <b>${fmtDays(s.vd/S2.N)}</b>`:`üks ring (~${n1(s.cyc/60)} h) ei mahu ${n1(S2.H)}-tunnisesse tööpäeva`}</span></div>`}
 return h+`</div>`}

/* ---------- 4 tundlikkuse analüüs: kogukulu = hind + praamipilet + veokulu × tee km ---------- */
let SENS=null;
const SCOL=["var(--accent)","var(--ferry)","#2f8f4e","#8a5cc2","#b08a1e","#6b7570"];
function sensHTML(){
 const C=(RESALL||[]).filter(z=>z.total!=null).slice(0,40);if(C.length<2)return"";
 const rate=num("rate",.2),r0=.05,r1=.6,N=221;
 const L=C.map(z=>({z,a:z.price+(z.rt.fee||0),b:zDrive(z)}));
 const xs=[...Array(N)].map((_,i)=>r0+(r1-r0)*i/(N-1));
 const winAt=x=>{let bi=0,bv=1e9;L.forEach((l,i)=>{const t=l.a+l.b*x;if(t<bv-1e-9){bv=t;bi=i}});return bi};
 const win=xs.map(winAt),sw=[];
 for(let i=1;i<N;i++)if(win[i]!==win[i-1]){const A=L[win[i-1]],B=L[win[i]],x=(B.a-A.a)/(A.b-B.b);sw.push({x:isFinite(x)?x:xs[i],a:win[i-1],b:win[i]})}
 const order=L.map((l,i)=>i).sort((i,j)=>(L[i].a+L[i].b*rate)-(L[j].a+L[j].b*rate));
 const show=[...new Set([...new Set(win),...order.slice(0,3)])].slice(0,6);
 SENS={L,show,r0,r1,winAt};
 const W=360,H=190,pl=40,pr=10,pt=10,pb=30;
 let ymin=1e9,ymax=-1e9;show.forEach(i=>[r0,r1].forEach(x=>{const y=L[i].a+L[i].b*x;ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)}));
 const env=x=>L[winAt(x)].a+L[winAt(x)].b*x;ymax=Math.min(ymax,env(r1)*1.5+2);ymin=Math.max(0,Math.floor(ymin-1));if(ymax-ymin<2)ymax=ymin+2;
 const X=x=>pl+(x-r0)/(r1-r0)*(W-pl-pr),Y=y=>pt+(1-(y-ymin)/(ymax-ymin))*(H-pt-pb);
 const step=(ymax-ymin)>40?10:(ymax-ymin)>16?5:(ymax-ymin)>6?2:1;let yt="";
 for(let y=Math.ceil(ymin/step)*step;y<=ymax;y+=step)yt+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(y)}" y2="${Y(y)}" class="sgrid"/><text x="${pl-5}" y="${Y(y)+3.5}" class="stick" text-anchor="end">${y}</text>`;
 let xt="";for(let x=.1;x<=.601;x+=.1)xt+=`<text x="${X(x)}" y="${H-pt-pb+24}" class="stick" text-anchor="middle">${nf(x.toFixed(1))}</text>`;
 const lines=show.map((i,k)=>`<line x1="${X(r0)}" y1="${Y(L[i].a+L[i].b*r0)}" x2="${X(r1)}" y2="${Y(L[i].a+L[i].b*r1)}" stroke="${SCOL[k]}" stroke-width="2" clip-path="url(#sclip)"/>`).join("");
 const envPts=xs.map(x=>`${X(x).toFixed(1)},${Y(env(x)).toFixed(1)}`).join(" ");
 const cur=winAt(rate),up=sw.find(s=>s.x>rate),dn=[...sw].reverse().find(s=>s.x<rate);
 const second=order[1]!=null?L[order[1]]:null,gap=second?(second.a+second.b*rate)-(L[cur].a+L[cur].b*rate):null;
 let txt=`Praeguse veokulu (${nf(rate.toFixed(2))} €/t·km) juures on odavaim <b>${esc(L[cur].z.q.nimi)}</b>.`;
 if(up)txt+=` Kui veokulu tõuseb üle <b>${nf(up.x.toFixed(2))}</b> €/t·km, muutub odavaimaks ${esc(L[up.b].z.q.nimi)}.`;
 if(dn)txt+=` Kui veokulu langeb alla <b>${nf(dn.x.toFixed(2))}</b> €/t·km, on odavaim ${esc(L[dn.a].z.q.nimi)}.`;
 if(!up&&!dn)txt+=` Vahemikus 0,05–0,60 €/t·km jääb see odavaimaks.`;
 if(gap!=null)txt+=` Eelis järgmise (${esc(second.z.q.nimi)}) ees on ${eur(gap)} €/t – kui hind tõuseb sellest rohkem, muutub järjestus.`;
 return`<details class="v2det" id="sensBox"><summary>Tundlikkus: kuidas veokulu muudab odavaimat karjääri</summary>
 <p class="hint">${txt}</p>
 <svg viewBox="0 0 ${W} ${H}" class="schart" role="img" aria-label="Kogukulu €/t sõltuvalt veokulust"><defs><clipPath id="sclip"><rect x="${pl}" y="${pt}" width="${W-pl-pr}" height="${H-pt-pb}"/></clipPath></defs>
  ${yt}${xt}<text x="${(pl+W-pr)/2}" y="${H-2}" class="stick" text-anchor="middle">veokulu €/t·km</text><text x="10" y="${(H-pb)/2}" class="stick" text-anchor="middle" transform="rotate(-90 10 ${(H-pb)/2})">kokku €/t</text>
  <polyline points="${envPts}" fill="none" stroke="var(--ink)" stroke-opacity=".18" stroke-width="7" clip-path="url(#sclip)"/>${lines}
  <line id="sensV" x1="${X(rate)}" x2="${X(rate)}" y1="${pt}" y2="${H-pb}" stroke="var(--ink)" stroke-dasharray="3 3"/></svg>
 <div class="slegend">${show.map((i,k)=>`<span><i style="background:${SCOL[k]}"></i>${esc(L[i].z.q.nimi)}</span>`).join("")}</div>
 <label class="f srange"><span class="lbl">Proovi veokulu: <b id="sensVal">${nf(rate.toFixed(2))}</b> €/t·km</span><input type="range" id="sensR" min="0.05" max="0.6" step="0.01" value="${Math.min(.6,Math.max(.05,rate))}"><span class="hint" id="sensOut"></span></label>
 </details>`}
function sensBind(o){const r=o.querySelector("#sensR");if(!r||!SENS)return;const W=360,pl=40,pr=10;
 const upd=()=>{const x=+r.value,i=SENS.winAt(x),l=SENS.L[i];o.querySelector("#sensVal").textContent=nf(x.toFixed(2));
  const xx=pl+(x-SENS.r0)/(SENS.r1-SENS.r0)*(W-pl-pr),v=o.querySelector("#sensV");v.setAttribute("x1",xx);v.setAttribute("x2",xx);
  o.querySelector("#sensOut").innerHTML=`Odavaim: <b>${esc(l.z.q.nimi)}</b>, ${eur(l.a+l.b*x)} €/t (materjal ${eur(l.z.price)} + vedu ${eur(l.b*x+(l.z.rt.fee||0))})`};
 r.addEventListener("input",upd);upd();
 const d=o.querySelector("#sensBox");try{if(localStorage.getItem("k2sens")==="1")d.open=true}catch(e){}
 d.addEventListener("toggle",()=>{try{localStorage.setItem("k2sens",d.open?"1":"0")}catch(e){}})}

/* ---------- 5 taaskasutatud ja kõrvalsaadusena toodetud materjalid ---------- */
const REC_G=new Set([10,11,12]),REC_FOR=new Set([0,2,3,4,5,6,7]);
const isRec=(p,gi)=>REC_G.has(p.g)||(p.g!==gi&&/kõrvalsaadus|taaskasut/i.test(p.n||""));
function recHTML(gi){
 if(!REC_FOR.has(gi)||!RUNCTX||!target)return"";
 const {NR,TP,tz,rate,load}=RUNCTX,valid=$("valid").checked,fr=$("fr").value,best=res.find(z=>z.total!=null),out=[];
 Q.forEach(q=>{if(valid&&q.kuni&&q.kuni<TODAY)return;const ps=q.P.filter(p=>isRec(p,gi));if(!ps.length)return;
  const pr=ps.filter(p=>p.p!=null),same=pr.filter(p=>fr&&p.nf===fr),pool=same.length?same:pr.filter(p=>!/90\/300|0\/300/.test(p.nf||""));
  const b=pool.length?pool.reduce((a,c)=>c.p<a.p?c:a):pr.length?pr[0]:ps[0];
  const rt=netRoute(NR,q,TP,tz,ROADF,rate,load);out.push({q,b,rt,total:b.p!=null?b.p+rt.haul:null})});
 if(!out.length)return"";
 out.sort((a,b)=>(a.total??1e9)-(b.total??1e9)||a.rt.road-b.rt.road);
 return`<h3 class="sub">Taaskasutatud ja kõrvalsaadusena toodetud alternatiivid</h3>
 <div class="tbl"><table><thead><tr><th>Materjal ja koht</th><th class="km">tee km</th><th class="km">Kokku €/t</th><th class="km">CO₂ kg/t</th></tr></thead><tbody>
 ${out.slice(0,6).map(x=>`<tr class="np rec" data-q="${x.q.id}"><td>${esc(x.b.t)} <span class="pill rec">${REC_G.has(x.b.g)?"taaskasutatud":"kõrvalsaadus"}</span><br><span class="tag2">${esc(x.q.nimi)} · ${esc(x.b.o)}${x.b.d?" · "+fmtDate(x.b.d):""}</span>${oldMark(x.b)}</td><td class="km">${x.rt.net?"":"~"}${fmtKm(x.rt.road)}</td><td class="km">${x.total!=null?eur(x.total):"päringul"}${x.total!=null&&best?`<br><span class="tag2">${x.total>=best.total?"+":""}${eur(x.total-best.total)} vs parim</span>`:""}</td><td class="km">${n1(cCo2(x))}</td></tr>`).join("")}
 </tbody></table></div>
 <p class="hint">Purustatud betoon, asfaldipuru ja põlevkivi aheraine vähendavad uue kivimi kaevandamist. Kas materjal sobib konkreetsesse kihti (nt täide, aluse alumine kiht, katteta tee), otsustab projekteerija; küsi tarnijalt toimivusdeklaratsiooni.</p>`}

/* ühe punkti lisaplokid ja sündmused */
function v2After(){const v=$("grp").value;if(!target||!v.startsWith("g"))return"";return sensHTML()+recHTML(+v.slice(1))}
function v2Bind(o){sensBind(o);o.querySelectorAll("tr.rec[data-q]").forEach(tr=>tr.onclick=()=>{const q=Q.find(x=>x.id===+tr.dataset.q);if(q)openQInfo(q)})}

/* ---------- 8 tarnitud hinna kaart ---------- */
let PMON=false,PMLAY=null,PMG=null;
map.createPane("pmP").style.zIndex=356;map.getPane("pmP").style.pointerEvents="none";
const PMRAMP=[[255,247,188],[254,217,118],[253,174,73],[240,110,48],[204,56,30],[128,20,16]];
function pmCol(t){t=Math.max(0,Math.min(1,t))*(PMRAMP.length-1);const i=Math.min(PMRAMP.length-2,Math.floor(t)),f=t-i,a=PMRAMP[i],b=PMRAMP[i+1];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}
/* mitme lähtepunktiga Dijkstra: lähtekaal = materjali hind (meetrites veokulu järgi); praamil pilet */
function netMulti(src,rate,load){const D=NETD,N=D.N,dist=new Float64Array(N).fill(Infinity),r=Math.max(rate,.01),feeT=f=>f.pilet/1.24*2/load;
 const hk=[],hv=[];const push=(k,v)=>{let i=hk.length;hk.push(k);hv.push(v);while(i>0){const p=(i-1)>>1;if(hk[p]<=k)break;hk[i]=hk[p];hv[i]=hv[p];i=p}hk[i]=k;hv[i]=v};
 const pop=()=>{const v=hv[0],lk=hk.pop(),lv=hv.pop();if(hk.length){let i=0;const n=hk.length;while(true){let l=2*i+1;if(l>=n)break;if(l+1<n&&hk[l+1]<hk[l])l++;if(hk[l]>=lk)break;hk[i]=hk[l];hv[i]=hv[l];i=l}hk[i]=lk;hv[i]=lv}return v};
 src.forEach(s=>{if(s.w<dist[s.n]){dist[s.n]=s.w;push(s.w,s.n)}});
 while(hk.length){const d0=hk[0],u=pop();if(d0>dist[u])continue;
  for(let p=D.off[u];p<D.off[u+1];p++){const v=D.an[p],e=D.ae[p],fj=D.ferOf[e],w=fj>=0?feeT(D.fer[fj].f)/r*1000:D.el[e],nd=d0+w;if(nd<dist[v]){dist[v]=nd;push(nd,v)}}}
 return dist}
function pmClear(){if(PMLAY){map.removeLayer(PMLAY);PMLAY=null}PMG=null}
function pmLegend(html){const l=$("pmLeg");if(l){l.hidden=!PMON;l.innerHTML=html}}
function pmUpdate(){
 if(!PMON||MODE!=="one"){pmClear();pmLegend("");return}
 const v=$("grp").value;if(!v.startsWith("g")){pmClear();pmLegend("Hinnakaart vajab hinnaga toodet.");return}
 if(!NETD){pmLegend("Hinnakaart: teedevõrk laadib…");return}
 const rate=num("rate",.2),load=Math.max(1,num("load",25)),valid=$("valid").checked,lv=$("lv").checked,src=[];
 Q.forEach(q=>{if(valid&&q.kuni&&q.kuni<TODAY)return;if(!lv&&q.riik==="LV")return;if(q.nn<0)return;const m=matching(q).filter(p=>p.p!=null);if(!m.length)return;
  const p=Math.min(...m.map(x=>x.p));src.push({n:q.nn,w:p/Math.max(rate,.01)*1000+q.nd*ROADF*1000})});
 if(!src.length){pmClear();pmLegend("Selle toote kohta hinnaga karjääre pole.");return}
 const dist=netMulti(src,rate,load);
 const lat0=57.45,lat1=59.85,lon0=21.6,lon1=28.3,NC=168,NRW=132,my=la=>Math.log(Math.tan(Math.PI/4+la*Math.PI/360)),iy=y=>(2*Math.atan(Math.exp(y))-Math.PI/2)*180/Math.PI;
 const y0=my(lat0),y1=my(lat1),V=new Float32Array(NC*NRW).fill(NaN),vals=[];
 for(let r=0;r<NRW;r++){const la=iy(y1-(r+.5)/NRW*(y1-y0));for(let c=0;c<NC;c++){const lo=lon0+(c+.5)/NC*(lon1-lon0),nn=NETD.near(la,lo,2);
  if(!nn||nn.km>3||!isFinite(dist[nn.n]))continue;const val=dist[nn.n]/1000*Math.max(rate,.01)+nn.km*ROADF*rate;V[r*NC+c]=val;vals.push(val)}}
 if(!vals.length){pmClear();return}
 vals.sort((a,b)=>a-b);const lo=vals[Math.floor(vals.length*.02)],hi=vals[Math.floor(vals.length*.98)];
 const cv=document.createElement("canvas");cv.width=NC;cv.height=NRW;const cx=cv.getContext("2d"),im=cx.createImageData(NC,NRW);
 for(let i=0;i<V.length;i++){if(!isFinite(V[i]))continue;const c=pmCol((V[i]-lo)/Math.max(.01,hi-lo));im.data[4*i]=c[0];im.data[4*i+1]=c[1];im.data[4*i+2]=c[2];im.data[4*i+3]=255}
 cx.putImageData(im,0,0);
 pmClear();PMLAY=L.imageOverlay(cv.toDataURL("image/png"),[[lat0,lon0],[lat1,lon1]],{pane:"pmP",opacity:.72,interactive:false,className:"pmimg"}).addTo(map);
 PMG={V,NC,NRW,lat0,lat1,lon0,lon1,y0,y1,my};
 const g=G[+v.slice(1)]+($("fr").value?" "+$("fr").value:"");
 pmLegend(`<span class="pmt">Tarnitud hind: ${esc(g)} (veokulu ${nf(rate)} €/t·km)</span><span class="pmbar"><span>${eur(lo)}</span><i></i><span>${eur(hi)} €/t</span></span><span class="pmv" id="pmVal">Liigu kursoriga kaardil</span>`)}
function pmInit(){
 const fit=$("fitRes");if(!fit)return;const b=document.createElement("button");b.type="button";b.className="ghostbtn";b.id="pmBtn";b.setAttribute("aria-pressed","false");
 b.title="Iga koha odavaim kohalejõudmise hind (materjal + vedu mööda teid) valitud tootele";b.textContent="Hinnakaart";fit.parentNode.insertBefore(b,fit);
 const lg=document.createElement("div");lg.className="pmleg";lg.id="pmLeg";lg.hidden=true;$("mnote").after(lg);
 b.onclick=()=>{PMON=!PMON;b.setAttribute("aria-pressed",PMON);try{localStorage.setItem("k2pm",PMON?"1":"0")}catch(e){}pmUpdate()};
 map.on("mousemove",e=>{if(!PMG)return;const el=$("pmVal");if(!el)return;const {V,NC,NRW,lat0,lat1,lon0,lon1,y0,y1,my}=PMG,la=e.latlng.lat,lo=e.latlng.lng;
  if(la<lat0||la>lat1||lo<lon0||lo>lon1){el.textContent="";return}const r=Math.floor((y1-my(la))/(y1-y0)*NRW),c=Math.floor((lo-lon0)/(lon1-lon0)*NC),x=V[r*NC+c];
  el.innerHTML=isFinite(x)?`Kursori kohal ~<b>${eur(x)} €/t</b>`:"Selle koha lähedal teed pole"});
 try{if(localStorage.getItem("k2pm")==="1"){PMON=true;b.setAttribute("aria-pressed","true")}}catch(e){}}
function pmMode(m){const b=$("pmBtn");if(b)b.disabled=m==="proj";if(m==="proj"){pmClear();const l=$("pmLeg");if(l)l.hidden=true}}

/* ---------- 1 mahtude järgi jaotus: minimaalse kuluga voog ---------- */
function mcf(){const G=[];const ens=i=>{while(G.length<=i)G.push([])};
 return{G,add(u,v,cap,cost){ens(u);ens(v);const e={v,cap,cost,f:0,r:G[v].length},b={v:u,cap:0,cost:-cost,f:0,r:G[u].length};G[u].push(e);G[v].push(b);return e},
  run(s,t,maxF){let flow=0,cost=0;const N=G.length;
   while(flow<maxF-1e-7){const d=new Float64Array(N).fill(Infinity),inq=new Uint8Array(N),pv=new Int32Array(N).fill(-1),pe=new Int32Array(N).fill(-1);d[s]=0;const qq=[s];let h=0;inq[s]=1;
    while(h<qq.length){const u=qq[h++];inq[u]=0;const A=G[u];for(let i=0;i<A.length;i++){const e=A[i];if(e.cap-e.f>1e-9&&d[u]+e.cost<d[e.v]-1e-9){d[e.v]=d[u]+e.cost;pv[e.v]=u;pe[e.v]=i;if(!inq[e.v]){inq[e.v]=1;qq.push(e.v)}}}}
    if(d[t]===Infinity)break;let p=maxF-flow;for(let v=t;v!==s;v=pv[v]){const e=G[pv[v]][pe[v]];p=Math.min(p,e.cap-e.f)}
    for(let v=t;v!==s;v=pv[v]){const e=G[pv[v]][pe[v]];e.f+=p;G[v][e.r].f-=p}flow+=p;cost+=p*d[t]}
   return{flow,cost}}}}
let V2CAP=[];
function v2Alloc(rows,warn){
 const yrs=Math.max(.1,pf(PJ.dur,12)/12),INF=1e15,F=mcf(),SRC=0,SNK=1,DUM=2,keys=new Map(),info=new Map(),redges=[];let nid=3;
 const node=k=>{if(!keys.has(k))keys.set(k,nid++);return keys.get(k)};
 F.add(DUM,SNK,INF,0);
 const live=rows.filter(r=>r.sorted&&r.sorted.length);let dem=0;
 live.forEach(r=>{const ri=nid++;dem+=r.t;F.add(SRC,ri,r.t,0);F.add(ri,DUM,INF,1e5);
  r.sorted.slice(0,25).forEach(c=>{const q=c.q,cls=GCLS[c.best.g]||[],V=VARU[q.id];
   const link=(k,mk)=>{const e=F.add(ri,node(k),INF,c.total);redges.push({r,c,e,k})};
   if(!V||!cls.length){const k=q.id+"|*";if(!info.has(k)){info.set(k,{q,cl:"",cap:null,used:0});F.add(node(k),SNK,INF,0)}link(k);return}
   cls.forEach(cl=>{const Ec=V.filter(e=>VCLS(e[0])===cl);if(!Ec.length)return;const k=q.id+"|"+cl;
    if(!info.has(k)){let kj=0,fr=0,lim=true,me=false;Ec.forEach(e=>{kj+=vT(e,vAv(e));if(e[10])me=true;else{const cp=vCap(e);if(cp>0)fr+=vT(e,Math.max(0,cp-e[4]))*yrs;else lim=false}});
     const cap=!me&&lim?Math.min(kj,fr):kj;info.set(k,{q,cl,cap,kj,used:0});
     if(me){const mk=q.id+"|ME";if(!info.has(mk)){const m=V.find(e=>e[10]&&vCap(e)>0),all=V.reduce((S,e)=>S+(e[10]?e[4]:0),0),mc=m?vT(m,Math.max(0,vCap(m)-all))*yrs:null;
       info.set(mk,{q,cl:"mäeeraldis kokku",cap:mc,used:0,me:1});F.add(node(mk),SNK,mc==null?INF:mc,0)}F.add(node(k),node(mk),cap,0)}
     else F.add(node(k),SNK,cap,0)}
    link(k)})})});
 if(!live.length){V2CAP=[];return}
 F.run(SRC,SNK,dem);
 const A=new Map();redges.forEach(x=>{if(x.e.f>1e-6){const m=A.get(x.r)||new Map();const o=m.get(x.c)||{c:x.c,t:0};o.t+=x.e.f;m.set(x.c,o);A.set(x.r,m);const i=info.get(x.k);i.used+=x.e.f;if(info.has(x.c.q.id+"|ME")&&x.k.indexOf("|*")<0)info.get(x.c.q.id+"|ME").used+=x.e.f}});
 live.forEach(r=>{const al=[...(A.get(r)||new Map()).values()].sort((a,b)=>b.t-a.t),got=al.reduce((S,a)=>S+a.t,0);r.alloc=al;r.manual=false;
  if(!al.length){r.pick=null;warn.push(`${esc(r.s.nimi)}, ${r.li+1}. kiht (${esc(matName(r.L))}): registri mahtudest ei jätku – ühelgi sobival karjääril pole vaba mahtu.`);return}
  if(r.t-got>.5)warn.push(`${esc(r.s.nimi)}, ${r.li+1}. kiht (${esc(matName(r.L))}): puudu ${big(r.t-got)} t – sobivate karjääride registri mahud said otsa.`);
  if(al.length===1)r.pick=al[0].c;
  else{const m=al[0].c,sum=k=>al.reduce((S,a)=>S+a.c[k]*a.t,0)/got;r.pick={q:m.q,best:m.best,rt:m.rt,price:sum("price"),haul:sum("haul"),total:sum("total"),split:true}}});
 const cheap=live.filter(r=>r.sorted[0]&&r.pick&&r.pick.q!==r.sorted[0].q).length;
 if(cheap)warn.push(`Mahtude järgi jaotus: ${cheap} kihil ei saa odavaimat karjääri täies mahus kasutada (registri kaevandatav varu või aastamäär ${n1(yrs*12)} kuu kohta).`);
 V2CAP=[...info.values()].filter(i=>i.used>.5).sort((a,b)=>b.used-a.used)}
function v2SplitTag(r){if(!r.alloc||r.alloc.length<2)return"";return`<br><span class="tag2 split">jagatud: ${r.alloc.map(a=>`${esc(a.c.q.nimi)} ${big(a.t)} t`).join(" + ")}</span>`}

/* ---------- projekti kokkuvõte: CO₂ ja veograafik ---------- */
const ALC=r=>r.alloc&&r.alloc.length?r.alloc:r.pick?[{c:r.pick,t:r.t}]:[];
function projStats(){
 const load=PRES.load,Q2=new Map();let co2=0,vd=0,loads=0,tt=0,noFit=0;
 PRES.rows.forEach(r=>ALC(r).forEach(a=>{const c=a.c,k=cCo2(c)*a.t,s=sched(a.t,oneWayMin(c.rt),c.rt.fer.length,load);co2+=k;tt+=a.t;loads+=s.loads;if(isFinite(s.vd))vd+=s.vd;else noFit++;
  const o=Q2.get(c.q.id)||{q:c.q,t:0,loads:0,vd:0,co2:0,cyc:s.cyc,trips:s.trips,km:c.rt.road};o.t+=a.t;o.loads+=s.loads;o.vd+=isFinite(s.vd)?s.vd:0;o.co2+=k;Q2.set(c.q.id,o)}));
 return{co2,vd,loads,tt,noFit,byQ:[...Q2.values()].sort((a,b)=>b.t-a.t)}}
function v2ProjSummary(){if(!PRES||!PRES.rows.some(r=>r.pick))return"";
 const S=projStats(),N=Math.max(1,Math.round(pf(PJ.trucks,S2.N))),D=pf(PJ.days,null);
 return`<div class="v2rows"><div class="v2row"><span class="v2k">CO₂</span><span><b>${n1(S.co2/1000)} t CO₂e</b> veost (${n1(S.co2/Math.max(1,S.tt))} kg/t)</span></div>
 <div class="v2row"><span class="v2k">Vedu</span><span>${big(S.loads)} koormat · ${n1(S.vd)} veokipäeva · ${N} veokiga ~<b>${fmtDays(S.vd/N)}</b>${D>0?` · ${n1(D)} tööpäevaga valmimiseks on vaja <b>${Math.ceil(S.vd/D)} veokit</b>`:""}${S.noFit?` <span class="pill warn">${S.noFit} veol ei mahu ring tööpäeva</span>`:""}</span></div></div>`}
function v2ProjExtra(){if(!PRES||!PRES.rows.some(r=>r.pick))return"";const S=projStats();let h="";
 if(PJ.opt==="cap"&&V2CAP.length)h+=`<details class="v2det" open><summary>Mahtude kasutus (registri kaevandatav varu ja ${n1(pf(PJ.dur,12))} kuu aastamäär)</summary><div class="tbl"><table><thead><tr><th>Karjäär</th><th>Materjal</th><th class="km">Projektis t</th><th class="km">Võimalik t</th><th class="km">Kasutus</th></tr></thead><tbody>
  ${V2CAP.map(i=>`<tr><td>${esc(i.q.nimi)}</td><td>${esc(i.cl||"andmed puuduvad")}</td><td class="km">${big(i.used)}</td><td class="km">${i.cap==null?"teadmata":big(i.cap)}</td><td class="km">${i.cap?Math.round(i.used/i.cap*100)+"%":"–"}</td></tr>`).join("")}</tbody></table></div>
  <p class="hint">Karjäärid, mille kohta registris andmeid pole (Läti, taaskasutuspunktid), saavad piiramatu mahu. Mahud on maa sees oleva varu järgi, mitte laoseis.</p></details>`;
 h+=`<details class="v2det"><summary>Veograafik ja CO₂ karjääride kaupa</summary><div class="tbl"><table><thead><tr><th>Karjäär</th><th class="km">t</th><th class="km">tee km</th><th class="km">koormaid</th><th class="km">ring min</th><th class="km">reise / veok / päev</th><th class="km">veokipäevi</th><th class="km">t CO₂e</th></tr></thead><tbody>
  ${S.byQ.map(o=>`<tr><td>${esc(o.q.nimi)}</td><td class="km">${big(o.t)}</td><td class="km">${fmtKm(o.km)}</td><td class="km">${big(o.loads)}</td><td class="km">${Math.round(o.cyc)}</td><td class="km">${o.trips||"–"}</td><td class="km">${n1(o.vd)}</td><td class="km">${n1(o.co2/1000)}</td></tr>`).join("")}</tbody></table></div>
  <p class="hint">Ring = sõit karjääri ja tagasi + laadimine ja mahalaadimine (${n1(S2.T0)} min)${PRES.rows.some(r=>ALC(r).some(a=>a.c.rt.fer.length))?` + praami ootus ${n1(S2.fw)} min suunas`:""}; tööpäev ${n1(S2.H)} h. CO₂: veok ${nf(S2.ef)} ja praam ${nf(S2.eff)} kg CO₂e/t·km (muuda „Lisaseadetes“).</p></details>`;
 return h}
function v2PanelFields(){return`<div class="two"><label class="f"><span class="lbl">Tarneperiood, kuud</span><input type="text" inputmode="decimal" data-pj="dur" value="${esc(PJ.dur??12)}"><span class="hint">mahtude jaotuses: aastamäär × periood</span></label>
 <label class="f"><span class="lbl">Veokeid / tähtaeg tööpäevades</span><span class="pg2"><input type="text" inputmode="decimal" data-pj="trucks" value="${esc(PJ.trucks??"")}" placeholder="${S2.N}"><input type="text" inputmode="decimal" data-pj="days" value="${esc(PJ.days??"")}" placeholder="tähtaeg"></span></label></div>`}

/* ---------- 7 hinnapäringud ---------- */
function reqData(){
 const rows=PRES.rows.filter(r=>r.sorted&&r.sorted.length),M=new Map();
 rows.forEach(r=>{const o=M.get(r.key)||{name:matName(r.L),L:r.L,t:0,qs:new Map()};o.t+=r.t;r.sorted.slice(0,12).forEach(c=>{const x=o.qs.get(c.q.id)||{c,s:0,n:0};x.s+=c.total;x.n++;o.qs.set(c.q.id,x)});M.set(r.key,o)});
 const SEL=new Map();
 M.forEach(o=>{const top=[...o.qs.values()].sort((a,b)=>a.s/a.n-b.s/b.n).slice(0,3);
  top.forEach(x=>{const k=x.c.best.o||x.c.q.nimi,s=SEL.get(k)||{o:k,items:[],src:new Set()};s.items.push({name:o.name,t:o.t,q:x.c.q,b:x.c.best,est:x.s/x.n});if(x.c.best.s)s.src.add(String(x.c.best.s).split(" ")[0]);SEL.set(k,s)})});
 return[...SEL.values()]}
function reqText(s){
 const segs=PJ.segs.map(x=>{const L=segLen(x);return L.a&&!L.a.err?`- ${x.nimi}: ${L.a.lat.toFixed(5)}, ${L.a.lon.toFixed(5)}${L.Lm?` (${big(L.Lm)} m)`:""}`:null}).filter(Boolean);
 const per=pf(PJ.dur,12);
 return`Tere!\n\nPalun hinnapakkumist ehitusmaterjalidele${PJ.nimi?` projektile „${PJ.nimi}“`:""}.\n\n${s.items.map((it,i)=>`${i+1}) ${it.name} – umbes ${big(it.t)} t (${it.q.nimi})`).join("\n")}\n\nTarnekoht:\n${segs.join("\n")||"- täpsustan"}\nTarneperiood: umbes ${n1(per)} kuud.\n\nPalun märkige pakkumises:\n- hind €/t ilma KM-ta karjääris laaditult ja võimalusel koos transpordiga objektile;\n- pakkumise kehtivus ja saadavus nimetatud koguses;\n- toimivusdeklaratsioon (LA-klass, fraktsioon).\n\nLugupidamisega\n`}
function reqHTML(){const S=reqData();if(!S.length)return`<p class="hint">Projektis pole hinnaga materjale.</p>`;
 return`<div class="reqh"><p class="hint">Iga materjali kohta on valitud 3 odavamat karjääri (hind + vedu). Päringud on rühmitatud müüja järgi – kopeeri tekst või ava see e-posti programmis. Müüja e-posti aadressi leiad hinnakirja lehelt.</p>
 <div class="row"><button type="button" class="btn" id="reqXlsx">Laadi alla päringuvormid (Excel)</button><span class="hint" id="reqMsg"></span></div>
 ${S.map((s,i)=>{const subj=`Hinnapäring${PJ.nimi?": "+PJ.nimi:""} – ${s.items.map(x=>x.name).join(", ")}`.slice(0,140);const body=reqText(s);
  return`<div class="reqc"><div class="reqhd"><b>${esc(s.o)}</b><span class="tag2">${s.items.length} materjali</span></div>
  <ul class="plist">${s.items.map(x=>`<li><span>${esc(x.name)} · ${esc(x.q.nimi)}<br><span class="tag2">${esc(x.b.t)}, meie hinnang ${eur(x.est)} €/t koos veoga</span></span><b>${big(x.t)} t</b></li>`).join("")}</ul>
  <textarea rows="7" readonly data-req="${i}">${esc(body)}</textarea>
  <div class="row"><button type="button" class="ghostbtn" data-reqcp="${i}">Kopeeri tekst</button><a class="ghostbtn" href="mailto:?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}">Ava e-kirjas</a>${[...s.src].slice(0,2).map(u=>`<a class="flink" href="${esc(u)}" target="_blank" rel="noopener">Hinnakiri ↗</a>`).join("")}</div></div>`}).join("")}</div>`}
async function reqXlsx(){const m=$("reqMsg");m.textContent="Koostan faili…";
 let X;try{X=await loadExcel()}catch(e){m.textContent="Exceli teeki ei saanud laadida.";return}
 const wb=new X.Workbook(),used=new Set();wb.creator="Karjääriotsija 2.0";
 reqData().forEach(s=>{let nm=s.o.replace(/[\[\]:*?\/\\]/g," ").slice(0,28).trim()||"Müüja",k=nm,i=2;while(used.has(k))k=nm.slice(0,25)+" "+i++;used.add(k);
  const ws=wb.addWorksheet(k);ws.columns=[{width:34},{width:30},{width:12},{width:16},{width:18},{width:30}];
  ws.getCell("A1").value=`Hinnapäring – ${s.o}`;ws.getCell("A1").font={bold:true,size:14};
  ws.getCell("A2").value=(PJ.nimi?`Projekt: ${PJ.nimi} · `:"")+`koostatud ${new Date().toLocaleDateString("et-EE")} · tarneperiood ~${n1(pf(PJ.dur,12))} kuud`;
  const hr=ws.getRow(4);["Materjal","Karjäär","Kogus t","Hind €/t karjääris (KM-ta)","Transport objektile €/t","Märkused (saadavus, LA-klass, kehtivus)"].forEach((h,i)=>{const c=hr.getCell(i+1);c.value=h;c.font={bold:true,color:{argb:"FFFFFFFF"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF1E2A26"}};c.alignment={wrapText:true,vertical:"middle"}});hr.height=32;
  s.items.forEach((x,i)=>{const r=ws.getRow(5+i);[x.name,x.q.nimi,Math.round(x.t)].forEach((v,j)=>r.getCell(j+1).value=v);r.getCell(3).numFmt="#,##0";[4,5,6].forEach(j=>r.getCell(j).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFDF3E7"}})});
  const tr=5+s.items.length+1;ws.getCell(`A${tr}`).value="Tarnekoht:";ws.getCell(`A${tr}`).font={bold:true};
  PJ.segs.forEach((x,i)=>{const L=segLen(x);if(L.a&&!L.a.err)ws.getCell(`A${tr+1+i}`).value=`${x.nimi}: ${L.a.lat.toFixed(5)}, ${L.a.lon.toFixed(5)}${L.Lm?` (${Math.round(L.Lm)} m)`:""}`})});
 const buf=await wb.xlsx.writeBuffer();
 await pjSaveFile(pjFile("xlsx").replace("_karjaarid","_hinnaparingud"),new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");m.textContent=$("pMsg")?$("pMsg").textContent:""}
let REQOPEN=false;
function v2ProjBind(){const b=$("pReq"),box=$("pReqBox");if(!b||!box)return;
 const show=()=>{box.hidden=!REQOPEN;b.setAttribute("aria-expanded",REQOPEN);if(!REQOPEN)return;box.innerHTML=reqHTML();
  const x=$("reqXlsx");if(x)x.onclick=reqXlsx;
  box.querySelectorAll("[data-reqcp]").forEach(k=>k.onclick=async()=>{const ta=box.querySelector(`[data-req="${k.dataset.reqcp}"]`);try{await navigator.clipboard.writeText(ta.value);k.textContent="Kopeeritud"}catch(e){ta.select();try{document.execCommand("copy");k.textContent="Kopeeritud"}catch(_){}}})};
 b.onclick=()=>{REQOPEN=!REQOPEN;show()};show()}

/* ---------- Exceli lisalehed ---------- */
function v2Xlsx(wb,head,F){
 const ws=wb.addWorksheet("Jaotus ja vedu",{views:[{state:"frozen",ySplit:1}]});
 ws.columns=[{header:"Lõik",width:20},{header:"Kiht",width:6},{header:"Materjal",width:30},{header:"Karjäär",width:30},{header:"Müüja",width:24},{header:"Kogus t",width:10},{header:"Kokku €/t",width:11},{header:"Summa €",width:12},{header:"Tee km",width:9},{header:"Koormaid",width:10},{header:"Ring min",width:9},{header:"Veokipäevi",width:11},{header:"CO₂ kg",width:10}];
 head(ws.getRow(1));let i=0;
 PRES.rows.forEach(r=>ALC(r).forEach(a=>{const c=a.c,s=sched(a.t,oneWayMin(c.rt),c.rt.fer.length,PRES.load);
  const row=ws.addRow([r.s.nimi,r.li+1,matName(r.L),c.q.nimi,c.best.o,a.t,c.total,c.total*a.t,c.rt.road,s.loads,Math.round(s.cyc),isFinite(s.vd)?s.vd:null,cCo2(c)*a.t]);
  [[6,F.INT],[7,F.EUR],[8,F.EUR0],[9,"0.0"],[10,F.INT],[12,"0.0"],[13,F.INT]].forEach(([j,f])=>row.getCell(j).numFmt=f);if(i++%2)row.eachCell({includeEmpty:true},x=>x.fill={type:"pattern",pattern:"solid",fgColor:{argb:F.ZEBRA}})}));
 const S=projStats(),N=Math.max(1,Math.round(pf(PJ.trucks,S2.N))),t=ws.rowCount+2;
 [["CO₂ veost kokku, t CO₂e",S.co2/1000,"0.0"],["Veokipäevi kokku",S.vd,"0.0"],[`Tööpäevi ${N} veokiga`,S.vd/N,"0.0"],["Heitetegurid kg CO₂e/t·km (veok / praam)",`${S2.ef} / ${S2.eff} (DESNZ 2024)`,null],["Tööpäev h / laadimine min",`${S2.H} / ${S2.T0}`,null]]
  .forEach(([k,v,f],j)=>{const r=ws.getRow(t+j);r.getCell(1).value=k;r.getCell(1).font={bold:true};r.getCell(4).value=v;if(f)r.getCell(4).numFmt=f})}

/* ---------- 9 projektide salvestamine ja jagamine ---------- */
function savedList(){try{return JSON.parse(localStorage.getItem("kprojs")||"{}")||{}}catch(e){return{}}}
function v2SaveBar(){const L=savedList(),ks=Object.keys(L).sort((a,b)=>(L[b].t||"").localeCompare(L[a].t||""));
 return`<div class="v2save"><span class="lbl">Salvestamine ja jagamine</span><div class="row">
 <button type="button" class="ghostbtn" data-v2="share">Kopeeri jagamislink</button><button type="button" class="ghostbtn" data-v2="save">Salvesta</button>
 <select data-v2s="open" aria-label="Salvestatud projektid"><option value="">Ava salvestatud… (${ks.length})</option>${ks.map(k=>`<option value="${esc(k)}">${esc(k)} · ${fmtDate((L[k].t||"").slice(0,10))}</option>`).join("")}</select>
 ${ks.length?`<button type="button" class="xbtn" data-v2="del" title="Kustuta valitud salvestus">Kustuta</button>`:""}
 <button type="button" class="ghostbtn" data-v2="exp">Ekspordi fail</button><label class="ghostbtn fileb">Impordi fail<input type="file" accept=".json,application/json" data-v2f="imp"></label></div>
 <span class="hint" id="v2Msg"></span><input type="text" id="v2Link" readonly hidden></div>`}
const b64u={enc:u=>{let s="";for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")},
 dec:t=>{const s=atob(t.replace(/-/g,"+").replace(/_/g,"/"));const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}};
async function pjEncode(o){const raw=new TextEncoder().encode(JSON.stringify(o));
 try{const z=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());return"z"+b64u.enc(z)}catch(e){return"j"+b64u.enc(raw)}}
async function pjDecode(t){const u=b64u.dec(t.slice(1));const raw=t[0]==="z"?new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()):u;return JSON.parse(new TextDecoder().decode(raw))}
function pjValid(o){return o&&Array.isArray(o.segs)&&o.segs.length&&o.segs.every(s=>s&&Array.isArray(s.layers))}
function pjUse(o,msg){PJ=Object.assign({opt:"seg",rate:"0.20",load:"25",valid:true,lv:true},o);PJ.segs.forEach(s=>{s.id=s.id||uid();s.layers.forEach(L=>L.id=L.id||uid())});PRES=null;pjSave();pjPanel();if(MODE!=="proj")setMode("proj");else pjRun();const m=$("v2Msg");if(m&&msg)m.textContent=msg}
const v2msg=t=>{const m=$("v2Msg");if(m)m.textContent=t};
function v2SaveBind(){const P=$("proj");
 P.addEventListener("click",async e=>{const b=e.target.closest("[data-v2]");if(!b)return;const a=b.dataset.v2;
  if(a==="share"){const code=await pjEncode(PJ),url=location.href.split("#")[0]+"#p="+code,inp=$("v2Link");inp.value=url;inp.hidden=false;
   try{await navigator.clipboard.writeText(url);v2msg(`Link kopeeritud (${Math.round(url.length/1024*10)/10} kB). Saaja näeb projekti, kui avab lingi.`)}catch(_){inp.select();v2msg("Kopeeri link väljalt.")}
   if(!window.LOCAL)v2msg("Link töötab avalikul veebilehel; Claude'i lehe aadress ei pruugi seda edasi anda.")}
  else if(a==="save"){const L=savedList(),k=(PJ.nimi||"Projekt").trim()||"Projekt";L[k]={t:new Date().toISOString(),pj:PJ};try{localStorage.setItem("kprojs",JSON.stringify(L));pjPanel();v2msg(`Salvestatud: „${k}“ (selles brauseris).`)}catch(_){v2msg("Salvestamine ei õnnestunud (brauseri mälu).")}}
  else if(a==="del"){const s=P.querySelector('[data-v2s="open"]');if(!s.value){v2msg("Vali enne salvestus, mida kustutada.");return}const L=savedList();delete L[s.value];try{localStorage.setItem("kprojs",JSON.stringify(L))}catch(_){}pjPanel();v2msg("Kustutatud.")}
  else if(a==="exp"){await pjSaveFile(pjFile("json").replace("_karjaarid","_projekt"),new Blob([JSON.stringify(Object.assign({karjaariotsija:"2.0"},PJ),null,1)],{type:"application/json"}),"application/json")}});
 P.addEventListener("change",async e=>{const t=e.target;
  if(t.dataset.v2s==="open"&&t.value){const o=savedList()[t.value];if(o&&pjValid(o.pj))pjUse(JSON.parse(JSON.stringify(o.pj)),`Avatud: „${t.value}“.`)}
  if(t.dataset.v2f==="imp"&&t.files&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());if(!pjValid(o))throw 0;delete o.karjaariotsija;pjUse(o,`Imporditud: ${t.files[0].name}`)}catch(_){v2msg("See fail ei ole Karjääriotsija projekt.")}}})}
async function loadShared(){const h=location.hash;if(!h.startsWith("#p="))return;
 try{const o=await pjDecode(h.slice(3));if(!pjValid(o))throw 0;pjUse(o,"Projekt avati jagatud lingist.");history.replaceState(null,"",location.href.split("#")[0])}catch(e){console.warn("jagatud projekt",e)}}

/* ---------- 6 andmete kvaliteet ---------- */
const KVT={materjal:"Toode ei sobi registri maavaraga",varu:"Registri järgi kaevandatav varu 0",luba:"Luba on lõppenud",vana:"Hinnakiri üle 12 kuu vana",hind:"Ebatavaline hind",fraktsioon:"Fraktsioon puudub",asukoht:"Asukoht",topelt:"Sama nimega karjäärid"};
const KV=typeof KVAL!=="undefined"?KVAL:null;
function kvBar(){const b=$("kvbar");if(!b||!KV)return;const n=KV.probleemid.length,imp=KV.probleemid.filter(p=>p.raskus!=="info").length;
 b.innerHTML=`<span>Andmete kontroll ${fmtDate(KV.seis)}: <b>${imp}</b> hoiatust, ${n-imp} märkust</span><button type="button" class="linkbtn" id="kvOpen">Vaata</button><div id="kvList" hidden></div>`;
 $("kvOpen").onclick=()=>{const l=$("kvList");l.hidden=!l.hidden;if(l.hidden)return;
  const types=Object.keys(KV.kokku).sort((a,b)=>KV.kokku[b]-KV.kokku[a]);
  l.innerHTML=`<label class="f"><span class="lbl">Tüüp</span><select id="kvType">${types.map(t=>`<option value="${t}">${esc(KVT[t]||t)} (${KV.kokku[t]})</option>`).join("")}</select></label><div id="kvItems"></div><p class="hint">Kontroll käib automaatselt iga andmete muudatuse järel (Python, build/kvaliteet.py). Vajuta karjääri nimel, et see kaardil avada.</p>`;
  const show=()=>{const t=$("kvType").value,it=KV.probleemid.filter(p=>p.tyyp===t);$("kvItems").innerHTML=`<table><tbody>${it.slice(0,150).map(p=>`<tr><td><button type="button" class="linkbtn" data-kvq="${p.karjaar_id}">${esc(p.nimi)}</button><br><span class="tag2">${esc(p.tekst)}</span></td><td class="km">${p.raskus==="info"?"":`<span class="pill warn">${esc(p.raskus)}</span>`}</td></tr>`).join("")}</tbody></table>${it.length>150?`<p class="hint">Näidatud 150 / ${it.length}.</p>`:""}`;
   $("kvItems").querySelectorAll("[data-kvq]").forEach(x=>x.onclick=()=>{const q=Q.find(z=>z.id===+x.dataset.kvq);if(q)openQInfo(q)})};
  $("kvType").onchange=show;show()}}
/* infokaardile karjääri andmemärkused ja taaskasutuspunkti selgitus */
if(typeof qInfo==="function"){const qInfo0=qInfo;qInfo=function(q){let h=qInfo0(q);
 if(q.liik==="Taaskasutuspunkt")h=h.replace(/<div class="qsec tag2">Maavaravaru andmed registris puuduvad[^<]*<\/div>/,`<div class="qsec tag2">Taaskasutuspunkt: materjal on toodetud ehitus- või teejäätmetest, maavarade register siia ei kohaldu.</div>`);
 const ks=KV?KV.probleemid.filter(p=>p.karjaar_id===q.id):[];
 if(ks.length){const i=h.lastIndexOf('<div class="qlinks">');const sec=`<div class="qsec"><div class="qlab">Andmete märkused (${ks.length})</div>${ks.slice(0,6).map(p=>`<div class="tag2">• ${esc(p.tekst)}</div>`).join("")}</div>`;if(i>0)h=h.slice(0,i)+sec+h.slice(i)}
 return h}}

/* ---------- käivitus ---------- */
(function v2Init(){
 s2Bind();kvBar();pmInit();v2SaveBind();
 pjPanel();
 if(location.hash.startsWith("#p="))loadShared();
 if(MODE==="proj")pjRun();else run();
})();
