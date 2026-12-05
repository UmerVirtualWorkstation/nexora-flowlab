'use strict';
const $=id=>document.getElementById(id),NAMES=['Preparation','Assembly','Testing'];
let config=structuredClone(LineConfig.DEFAULTS),baseConfig=structuredClone(LineConfig.DEFAULTS),baseCustom=false;
try{const saved=JSON.parse(localStorage.getItem('flowlab-python-v1'));if(saved){config=LineConfig.normalize(saved.config);baseConfig=LineConfig.normalize(saved.base);baseCustom=!!saved.custom;}}catch(e){}
let requestVersion=0;
let result,baseline,replayIndex=0,playing=false,lastTick=0,replaySeconds=0,toastTimer,updateTimer;
const format=(v,d=1)=>Number(v).toFixed(d),timeText=s=>`${Math.floor(s/60).toString().padStart(2,'0')}:${Math.floor(s%60).toString().padStart(2,'0')}`;
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200);}
function persist(){try{localStorage.setItem('flowlab-python-v1',JSON.stringify({config,base:baseConfig,custom:baseCustom}));}catch(e){}}
function stopReplay(){playing=false;$('play').textContent='▶';$('play').setAttribute('aria-label','Replay production line');}
function constraintName(r){return r.constraints.map(i=>NAMES[i]).join(' + ');}
function delta(a,b,lower=false,unit='',digits=1){const diff=a-b,good=lower?diff<-.0001:diff>.0001,flat=Math.abs(diff)<.0001;return {text:flat?'No change':`${diff>0?'+':''}${format(diff,digits)}${unit}`,class:flat?'neutral':good?'good':'bad'};}
function deltaFoot(a,b,lower=false,unit='',digits=1){const d=delta(a,b,lower,unit,digits);return `<div class="kpi-foot ${d.class}">${d.text==='No change'?'— Same as baseline':`${d.text} vs baseline`}</div>`;}
function buildStationControls(){
 $('station-controls').innerHTML=NAMES.map((name,i)=>`<div class="station-control"><div class="field-heading"><label for="station-${i}"><i class="station-dot s${i}"></i>${name}</label><div><input type="number" min="10" max="180" step="1" id="station-number-${i}" aria-label="${name} processing seconds" value="${config.times[i]}"><span>sec</span></div></div><input id="station-${i}" type="range" min="10" max="180" value="${config.times[i]}"></div>`).join('');
 NAMES.forEach((_,i)=>bindPair(`station-${i}`,`station-number-${i}`,10,180,v=>config.times[i]=v));
}
function bindPair(range,number,min,max,save){
 const a=$(range),b=$(number);
 a.addEventListener('input',()=>{b.value=a.value;save(+a.value);schedule();});
 b.addEventListener('input',()=>{const v=Number(b.value);if(b.value!==''&&Number.isFinite(v)&&v>=min&&v<=max){a.value=v;save(v);schedule();}});
 b.addEventListener('change',()=>{let v=Number(b.value);if(!Number.isFinite(v)||b.value==='')v=+a.value;v=Math.max(min,Math.min(max,Math.round(v)));a.value=b.value=v;save(v);schedule();});
}
function syncControls(){config=LineConfig.normalize(config);config.times.forEach((v,i)=>{$(`station-${i}`).value=v;$(`station-number-${i}`).value=v;});['arrival','buffer'].forEach(k=>{$(k).value=$(`${k}-number`).value=config[k];});['fixture','parallel','pull','variation'].forEach(k=>$(k).checked=config[k]);$('duration').value=config.duration;$('limit').value=config.limit;$('limit-field').hidden=!config.pull;}
function schedule(){requestVersion++;stopReplay();clearTimeout(updateTimer);updateTimer=setTimeout(update,90);}
async function update(){
 clearTimeout(updateTimer);stopReplay();const version=++requestVersion;
 $('play').disabled=$('scrub').disabled=true;
 $('backend-status').textContent='Python is calculating…';
 try {
 const response=await fetch('/api/compare',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({config:structuredClone(config),baseline:structuredClone(baseConfig)})
 });
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Python calculation failed.');
 if(version!==requestVersion)return;
 result=data.experiment;baseline=data.baseline;config=result.config;
 $('backend-status').textContent='Python backend connected';
 $('play').disabled=$('scrub').disabled=false;
 persist();replayIndex=result.snapshots.length-1;replaySeconds=result.horizon;
 $('scrub').max=result.snapshots.length-1;$('scrub').value=replayIndex;$('arrival-hint').textContent=`One order every ${format(3600/config.arrival,0)} sec`;$('limit-field').hidden=!config.pull;$('run-label').textContent=`${config.duration}-minute run`;
 const r=result,b=baseline,flow=r.avgFlow/60;
 // releaseLimited is calculated by the Python backend.
 $('kpis').innerHTML=`<article class="kpi accent"><div class="kpi-title">THROUGHPUT <span class="kpi-symbol">↗</span></div><div class="kpi-value">${format(r.throughput)}<span>units / hr</span></div>${deltaFoot(r.throughput,b.throughput,false,' / hr')}</article><article class="kpi"><div class="kpi-title">AVERAGE WIP <span class="kpi-symbol">▥</span></div><div class="kpi-value">${format(r.avgWip)}<span>units</span></div>${deltaFoot(r.avgWip,b.avgWip,true,' units')}</article><article class="kpi"><div class="kpi-title">AVG. FLOW TIME <span class="kpi-symbol">◷</span></div><div class="kpi-value">${r.completed?format(flow):'—'}<span>min / unit</span></div>${r.completed?deltaFoot(flow,b.avgFlow/60,true,' min'):'<div class="kpi-foot">No completed units yet</div>'}</article><article class="kpi"><div class="kpi-title">LINE CONSTRAINT <span class="kpi-symbol">◎</span></div><div class="kpi-value" style="font-size:${r.constraints.length>1?'17':'24'}px;margin-top:12px">${r.releaseLimited?'WIP limit':constraintName(r)}</div><div class="kpi-foot">${r.releaseLimited?'Release limits station overlap':r.demandLimited?'Demand below line capacity':`${format(Math.min(...r.capacities))} units / hr theoretical`}</div></article>`;
 const insight=$('line-insight');insight.classList.toggle('balanced',r.demandLimited);
 let text=r.releaseLimited?`<b>The WIP release rule constrains output.</b> A limit of ${config.limit} reduces overlap between stations. ${constraintName(r)} still has the lowest station capacity. Try a higher WIP limit.`:r.demandLimited?`<b>Demand limited.</b> Arrivals are below every station’s capacity. ${constraintName(r)} is the lowest-capacity step; variability or a tight WIP limit can still reduce output.`:`<b>${constraintName(r)} ${r.constraints.length>1?'are the capacity constraints':'is the capacity constraint'}.</b> Arrivals: ${format(config.arrival,0)}/hr · slowest capacity: ${format(Math.min(...r.capacities))}/hr. A full buffer blocks the previous worker.`;
 if(config.pull&&config.limit<=2&&!r.releaseLimited)text+=` <b>Your WIP limit of ${config.limit} restricts release and may starve stations.</b>`;
 insight.innerHTML=text;
 $('utilization').innerHTML=NAMES.map((name,i)=>`<div class="util-row"><div class="util-label"><span>${name}${r.counts[i]>1?' × 2':''}</span><b>${format(r.utilization[i],0)}% processing</b></div><div class="util-track" role="img" aria-label="${name}: ${format(r.utilization[i])} percent processing, ${format(r.blockedPct[i])} blocked, ${format(r.idlePct[i])} idle"><span class="busy" style="width:${r.utilization[i]}%"></span><span class="blocked" style="width:${r.blockedPct[i]}%"></span></div></div>`).join('');
 drawChart('wip-chart');drawChart('compare-chart');renderFrame();renderCompare();
 document.querySelector('.chart-caption').textContent=`Average queue A: ${format(r.avgQueues[0])} units · B: ${format(r.avgQueues[1])} units. External orders are excluded from WIP.`;
 if(config.pull&&config.limit<=2){$('takeaway-title').textContent='Less WIP helps only when the line can keep working.';$('takeaway-body').textContent='A very tight release limit leaves stations waiting. Compare output and external backlog before deciding.';}
 else if(config.fixture||config.parallel){$('takeaway-title').textContent='You changed the constraint. Now check the whole line.';$('takeaway-body').textContent='Compare throughput and WIP together. Extra capacity can move the bottleneck to the next step.';}
 else if(!r.constraints.includes(1)){$('takeaway-title').textContent='Improve the lowest-capacity step first.';$('takeaway-body').textContent=`${constraintName(r)} has the lowest station capacity. Test that step before adding inventory or speeding up another station.`;}
 else{$('takeaway-title').textContent='A faster first station won’t fix a slower assembly step.';$('takeaway-body').textContent='Try improving assembly and controlling release. Then compare the result with the baseline.';}
 } catch(error) {
   if(version!==requestVersion)return;
   $('backend-status').textContent='Python disconnected — keep the terminal open';
   toast('Cannot reach Python. Run app.py, keep its window open, then refresh this page.');
   console.error(error);
 }
}
const ICONS=[`<svg viewBox="0 0 80 60" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 46h64M15 46V27h50v19M18 30h44M25 30v16M55 30v16M23 21h24v9M43 10h12v11H43zM49 21v9M11 51h58"/><path d="M31 36h13v7H31z" fill="currentColor" fill-opacity=".1"/><circle cx="61" cy="35" r="2"/></svg>`,`<svg viewBox="0 0 80 60" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M9 46h62M17 46V18h9v28M21 18l13-8 12 12-6 5-9-9-5 4M40 27l10 11M46 37l4 1 2-4M12 51h55M38 43h20v-5H38z"/><circle cx="34" cy="13" r="3"/><path d="M58 46v-8M12 18h19"/></svg>`,`<svg viewBox="0 0 80 60" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="16" y="10" width="48" height="33" rx="3"/><rect x="21" y="15" width="33" height="22" rx="1"/><path d="M27 26l5 5 14-12M34 43v6M46 43v6M25 49h30M10 53h60"/><circle cx="59" cy="20" r="1"/><circle cx="59" cy="27" r="1"/></svg>`];
function renderFrame(){if(!result)return;const s=result.snapshots[replayIndex];if(!s)return;
 $('frame-time').textContent=`FRAME ${timeText(s.t)}`;$('replay-time').textContent=`${timeText(s.t)} / ${timeText(result.horizon)}`;$('incoming-count').textContent=s.done+s.wip+s.pending;$('done-count').textContent=s.done;$('backlog').textContent=`${s.pending} orders awaiting release`;
 const stations=s.stations.map((servers,i)=>{
 const active=servers.filter(x=>x.mode==='busy'),blocked=servers.filter(x=>x.mode==='blocked'),state=active.length?'busy':blocked.length?'blocked':'idle';
 const caption=servers.length>1?`${active.length}/2 working`:state==='busy'?'Processing':state==='blocked'?'Blocked':'Idle';
 const work=active[0]||blocked[0],progress=work?(work.mode==='blocked'?100:Math.min(100,Math.max(0,(s.t-work.start)/(work.done-work.start)*100))):0;
 return `<article class="station ${result.constraints.includes(i)?'constraint':''}"><div class="station-top"><span class="station-index">0${i+1}</span><span class="station-state ${state}"><i></i>${caption}</span></div><div class="machine-graphic">${ICONS[i]}<span class="job-label">${work?'#'+String(work.id).padStart(3,'0'):'READY'}</span></div><h3>${NAMES[i]}</h3><div class="station-timing"><b>${format(result.times[i],result.times[i]%1?1:0)} sec</b><span>${result.counts[i]>1?'× 2 workers':'/ unit'}</span></div><div class="station-progress"><div style="width:${progress}%"></div></div><div class="station-capacity"><span>CAPACITY</span><strong>${format(result.capacities[i])} / hr</strong></div>${result.constraints.includes(i)?`<span class="constraint-tag">${result.demandLimited||result.releaseLimited?'LOWEST CAPACITY':'BOTTLENECK'}</span>`:''}</article>`;
 });
 const buffer=i=>`<div class="buffer" role="img" aria-label="Buffer ${i===0?'A':'B'}: ${s.queues[i]} of ${config.buffer} units. Average queue ${format(result.avgQueues[i])} units."><div class="buffer-arrow">→</div><div class="buffer-label">BUFFER ${i===0?'A':'B'}</div><div class="buffer-pips">${Array.from({length:Math.min(6,config.buffer)},(_,j)=>`<i class="${j<s.queues[i]?'filled':''}"></i>`).join('')||'<span style="font-size:8px">↔</span>'}</div><div class="buffer-count">${s.queues[i]} / ${config.buffer}</div></div>`;
 $('production-flow').innerHTML=stations[0]+buffer(0)+stations[1]+buffer(1)+stations[2];
}
function drawChart(id){const el=$(id),r=result,b=baseline;if(!r||!b)return;
 const w=500,h=180,left=27,right=12,top=13,bottom=27,maxT=Math.max(r.horizon,b.horizon),maxY=Math.max(4,Math.ceil(Math.max(r.peakWip,b.peakWip)/2)*2);
 const x=t=>left+t/maxT*(w-left-right),y=v=>h-bottom-v/maxY*(h-top-bottom);
 const pts=snaps=>snaps.map((s,i)=>`${i?'L':'M'}${x(s.t).toFixed(2)},${y(s.wip).toFixed(2)}`).join(' ');
 const current=pts(r.snapshots),area=`${current} L${x(r.horizon)},${h-bottom} L${left},${h-bottom} Z`;
 let grid='';for(let i=0;i<=4;i++){const value=maxY*i/4;grid+=`<path d="M${left} ${y(value)}H${w-right}" stroke="#e9eee5" stroke-dasharray="3 4"/><text x="${left-8}" y="${y(value)+3}" text-anchor="end" fill="#9aa895" font-size="9">${format(value,value%1?1:0)}</text>`;}
 for(let i=0;i<=4;i++){const v=maxT/60*i/4;grid+=`<text x="${x(v*60)}" y="${h-9}" text-anchor="middle" fill="#9aa895" font-size="9">${format(v,v%1?1:0)}${i===4?' min':''}</text>`;}
 el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="WIP over time. Experiment average ${format(r.avgWip)} units, baseline ${format(b.avgWip)} units."><defs><linearGradient id="fill-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d8b6c" stop-opacity=".18"/><stop offset="1" stop-color="#3d8b6c" stop-opacity=".01"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#fill-${id})"/><path d="${pts(b.snapshots)}" fill="none" stroke="#c7a580" stroke-width="1.5" stroke-dasharray="5 4"/><path d="${current}" fill="none" stroke="#3f8065" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
}
function describe(r){let changes=[];if(r.config.fixture)changes.push('fixture −30%');if(r.config.parallel)changes.push('2 assembly workers');if(r.config.pull)changes.push(`WIP limit ${r.config.limit}`);return `${r.config.times.join(' / ')} sec · ${r.config.arrival} arrivals/hr<br>${r.config.buffer} units per buffer · ${r.config.duration} minutes · ${r.config.variation?'variable':'fixed'} cycles<br>${changes.length?changes.join(' · '):'No improvement options selected'}`;}
function renderCompare(){const r=result,b=baseline;$('baseline-config').innerHTML=describe(b);$('experiment-config').innerHTML=describe(r);$('baseline-label').textContent=baseCustom?'Your saved line settings':'Original line settings';
 const warning=$('compare-warning');warning.hidden=r.horizon===b.horizon;warning.textContent='Run lengths differ. Compare hourly throughput and time averages carefully: empty-start effects change with the run length.';
 const rows=[['Completed output',b.completed,r.completed,' units',false,0],['Throughput',b.throughput,r.throughput,' / hr',false,1],['Average WIP',b.avgWip,r.avgWip,' units',true,1],['Peak WIP',b.peakWip,r.peakWip,' units',true,0],['Average flow time¹',b.avgFlow/60,r.avgFlow/60,' min',true,2],['Order-to-finish time¹',b.avgLead/60,r.avgLead/60,' min',true,2],['Average queue · Buffer A',b.avgQueues[0],r.avgQueues[0],' units',true,1],['Average queue · Buffer B',b.avgQueues[1],r.avgQueues[1],' units',true,1],['Orders awaiting release',b.pending,r.pending,' orders',true,0]];
 $('comparison-table').innerHTML=rows.map(([label,bv,rv,unit,lower,digits])=>{const d=delta(rv,bv,lower,unit,digits);return `<tr><td>${label}</td><td>${format(bv,digits)}${unit}</td><td>${format(rv,digits)}${unit}</td><td class="delta ${d.class}">${d.text}</td></tr>`;}).join('')+`<tr><td>Lowest-capacity station</td><td>${constraintName(b)}</td><td>${constraintName(r)}</td><td class="delta neutral">${constraintName(r)===constraintName(b)?'Unchanged':'Shifted'}</td></tr><tr><td colspan="4" style="font-family:Arial;font-size:10px;color:#8a998a;white-space:normal">¹ Completed units only; flow time begins at release, order-to-finish time includes the external wait. Utilization is shown in Experiment; a high percentage alone is not an improvement.</td></tr>`;
 const td=r.throughput-b.throughput,wd=r.avgWip-b.avgWip;
 $('verdict-title').textContent=td>.01&&wd<-.01?'More output. Less work waiting.':td<-.01&&wd<-.01?'Less inventory, but at a cost.':td>.01?'Output increased. Check the waiting.':Math.abs(td)<.01&&Math.abs(wd)<.01?'Your reference point is ready.':'Read the trade-off, not one number.';
 const tp=b.throughput?Math.abs(td)/b.throughput*100:0,wp=b.avgWip?Math.abs(wd)/b.avgWip*100:0;
 $('verdict-body').textContent=`The experiment completes ${r.completed} units in ${r.config.duration} minutes, compared with ${b.completed} in ${b.config.duration} minutes. Hourly throughput ${Math.abs(td)<.01?'is unchanged':`${td>0?'increases':'decreases'} by ${format(tp)}%`}; average WIP ${Math.abs(wd)<.01?'is unchanged':`${wd>0?'increases':'decreases'} by ${format(wp)}%`}. ${r.pending} orders remain outside the line, and ${r.endWip} units are unfinished inside. ${r.releaseLimited?'The WIP release rule is constraining output.':r.demandLimited?'Demand is below the modeled station capacities.':`${constraintName(r)} remains the lowest-capacity step.`}`;
}
function setView(name){document.querySelectorAll('.view').forEach(el=>{el.hidden=el.id!==`view-${name}`;el.classList.toggle('active',!el.hidden);});document.querySelectorAll('.nav').forEach(el=>{el.classList.toggle('active',el.dataset.view===name);el.setAttribute('aria-current',el.dataset.view===name?'page':'false');});stopReplay();}
buildStationControls();bindPair('arrival','arrival-number',10,180,v=>config.arrival=v);bindPair('buffer','buffer-number',0,20,v=>config.buffer=v);
['fixture','parallel','pull','variation'].forEach(k=>$(k).addEventListener('change',()=>{config[k]=$(k).checked;schedule();}));['duration','limit'].forEach(k=>$(k).addEventListener('change',()=>{config[k]=+$(k).value;schedule();}));
$('reset').addEventListener('click',()=>{config=structuredClone(LineConfig.DEFAULTS);baseConfig=structuredClone(LineConfig.DEFAULTS);baseCustom=false;syncControls();update();toast('Original settings and baseline restored.');});
$('baseline').addEventListener('click',()=>{baseConfig=structuredClone(config);baseCustom=true;update();toast('Current experiment saved as your baseline.');});
$('demo').addEventListener('click',()=>{config={...structuredClone(LineConfig.DEFAULTS),fixture:true,pull:true,limit:5};syncControls();update();toast('Assembly fixture + WIP limit of 5 applied. Open Compare to see the change.');});
$('scrub').addEventListener('input',()=>{if(!result)return;stopReplay();replayIndex=+$('scrub').value;replaySeconds=result.snapshots[replayIndex].t;renderFrame();});
$('play').addEventListener('click',()=>{if(!result)return;if(playing){stopReplay();return;}if(replayIndex>=result.snapshots.length-1){replayIndex=0;replaySeconds=0;renderFrame();}playing=true;lastTick=performance.now();$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Pause production replay');requestAnimationFrame(tick);});
function tick(now){if(!playing)return;replaySeconds+=(now-lastTick)/1000*(+$('speed').value);lastTick=now;replayIndex=Math.min(result.snapshots.length-1,Math.floor(replaySeconds/5));$('scrub').value=replayIndex;renderFrame();if(replaySeconds>=result.horizon){stopReplay();return;}requestAnimationFrame(tick);}
document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.view)));document.querySelectorAll('[data-goto]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.goto)));
$('present').addEventListener('click',()=>{document.body.classList.toggle('presentation');const active=document.body.classList.contains('presentation');$('present').setAttribute('aria-pressed',active);toast(active?'Presentation layout enabled. Use your browser’s full-screen shortcut for more space.':'Presentation layout disabled.');});
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();setView('lab');window.scrollTo({top:0,behavior:'smooth'});});syncControls();update();
