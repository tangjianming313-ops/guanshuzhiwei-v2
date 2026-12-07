/* 观数知微 | 十套自主位置排码与真实记录回测 | 共享筛选规则 */
(function(){
'use strict';
var ROOT='strategy789',KEY='gszw-strategy789-picks-v1',SET_KEY='gszw-strategy789-custom-sets-v1',historyFingerprint='';
var SETS=Array.from({length:10},function(_,i){return {id:String(i+1),name:'第'+(i+1)+'套',digits:['','','','']};});
var selectedSetIndices=SETS.map(function(_,i){return i;});
function loadCustomSets(){try{var x=JSON.parse(localStorage.getItem(SET_KEY)||'null');if(Array.isArray(x)&&x.length===10)x.forEach(function(v,i){if(v&&Array.isArray(v.digits)&&v.digits.length===4)SETS[i].digits=v.digits.map(function(s){return String(s||'').replace(/[^0-9]/g,'').split('').filter(function(c,j,a){return a.indexOf(c)===j}).join('')})})}catch(_){ }selectedSetIndices=SETS.map(function(s,i){return s.digits.every(function(v){return v.length>0})?i:-1}).filter(function(i){return i>=0})}
function refreshSetMasks(){for(var n=0;n<ALL;n++){var e=info[n];if(!e)continue;var mask=0;SETS.forEach(function(set,j){if(set.digits.every(function(ds,p){return ds.length>0&&ds.indexOf(e.s[p])>=0}))mask|=1<<j});e.tierMask=mask;}}
function renderSetInputs(){var root=get('s789SetInputs');if(!root)return;root.innerHTML=SETS.map(function(set,i){return '<section class="s789-custom-set"><div class="s789-custom-set-head"><strong>'+set.name+'</strong><span>每个位置独立输入</span></div><div class="s789-position-grid">'+['万位','千位','百位','十位'].map(function(label,p){return '<label>'+label+'<input class="s789-position-input" data-set="'+i+'" data-pos="'+p+'" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="0–9" value="'+escapeHTML(set.digits[p])+'"></label>'}).join('')+'</div><div class="s789-custom-set-result" id="s789SetResult'+i+'">等待计算</div><button type="button" class="s789-btn s789-one-download" data-set-download="'+i+'">下载本套TXT</button></section>'}).join('');root.querySelectorAll('.s789-position-input').forEach(function(el){el.addEventListener('input',function(){var i=Number(this.dataset.set),p=Number(this.dataset.pos),v=this.value.replace(/[^0-9]/g,'').split('').filter(function(c,j,a){return a.indexOf(c)===j}).join('');this.value=v;SETS[i].digits[p]=v;if(SETS[i].digits.every(function(x){return x.length>0})){if(selectedSetIndices.indexOf(i)<0)selectedSetIndices.push(i)}else{selectedSetIndices=selectedSetIndices.filter(function(x){return x!==i})}var chosenLabel=get('s789RandomSetResult');if(chosenLabel)chosenLabel.textContent='当前选中：'+selectedSetIndices.map(function(x){return '第'+(x+1)+'套'}).join('、')+'。复制、下载和回测按选中套数执行。';try{localStorage.setItem(SET_KEY,JSON.stringify(SETS.map(function(s){return {digits:s.digits}})))}catch(_){}refreshSetMasks();nowBaseKey='';nowPools=null;resetMetrics()});el.addEventListener('change',function(){if(historyRows.length&&validPairInputsPresent())preview()})});root.querySelectorAll('[data-set-download]').forEach(function(btn){btn.onclick=function(){var i=Number(this.dataset.setDownload);try{makeDownload('观数知微_第'+(i+1)+'套_'+currentIssue()+'.txt',buildSingleSetText(i),'text/plain;charset=utf-8')}catch(e){setStatus(e.message,'error')}}})}

var P=['05','16','27','38','49'], ALL=10000, STAKE=.1,PRIZE=932;
var get=function(id){return document.getElementById(id)},historyRows=[],metadata=null,info=[],recentRecords=[],nowPools=null,nowBase=null,nowBaseKey='',lastHistoryKey='',ready=false,busy=false,batchIndex=0;
var nfmt=function(n){return Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2})};
var money=function(n){return (n>=0?'+':'-')+'¥'+Math.abs(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})};
var strmoney=function(n){return '¥'+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})};
function escapeHTML(value){return String(value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function pad(n){return String(n).padStart(4,'0')}
function bits(s){var a=0;P.forEach(function(v,j){if(s.indexOf(v[0])!==-1&&s.indexOf(v[1])!==-1)a|=1<<j});return a}
var FILTER_KEY='gszw-s789-variable-filters-v2',DEFAULT_FILTERS={sumMin:8,sumMax:28,odd:['1111'],big:['1001'],recentN:750};
function readFilterSettings(){
 var min=Number(get('s789SumMin')&&get('s789SumMin').value),max=Number(get('s789SumMax')&&get('s789SumMax').value);
 if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max>36||min>max)throw Error('和值范围须为0–36，且最小值不能大于最大值。');
 var recent=Number(get('s789RecentN')&&get('s789RecentN').value);if(!Number.isInteger(recent)||recent<0||recent>10000)throw Error('最近排除期数须为0–10000，0代表关闭。');return {sumMin:min,sumMax:max,recentN:recent,odd:Array.from(document.querySelectorAll('#s789OddPatterns input:checked')).map(function(x){return x.value}),big:Array.from(document.querySelectorAll('#s789BigPatterns input:checked')).map(function(x){return x.value})};
}
function currentFilterSettings(){
 try{return readFilterSettings()}catch(_){return DEFAULT_FILTERS}
}
function filterEntry(e,cfg){
 return e.sum>=cfg.sumMin&&e.sum<=cfg.sumMax&&cfg.odd.indexOf(e.oddPattern)<0&&cfg.big.indexOf(e.bigPattern)<0;
}
function buildPatternControls(){
 var oddRoot=get('s789OddPatterns'),bigRoot=get('s789BigPatterns');
 if(!oddRoot||!bigRoot)return;
 var names=function(pattern,kind){return pattern.split('').map(function(bit){return kind==='odd'?(bit==='1'?'单':'双'):(bit==='1'?'大':'小')}).join(' ')};
 for(var i=0;i<16;i++){
  var pattern=i.toString(2).padStart(4,'0');
  oddRoot.insertAdjacentHTML('beforeend','<label class="s789-pattern-option"><input type="checkbox" value="'+pattern+'" id="s789Odd'+i+'"><span>'+names(pattern,'odd')+'</span></label>');
  bigRoot.insertAdjacentHTML('beforeend','<label class="s789-pattern-option"><input type="checkbox" value="'+pattern+'" id="s789Big'+i+'"><span>'+names(pattern,'big')+'</span></label>');
 }
 var savedCfg=null;try{savedCfg=JSON.parse(localStorage.getItem(FILTER_KEY)||'null')}catch(_){}
 var cfg=savedCfg&&Number.isInteger(savedCfg.sumMin)&&Number.isInteger(savedCfg.sumMax)?savedCfg:DEFAULT_FILTERS;
 get('s789SumMin').value=cfg.sumMin;get('s789SumMax').value=cfg.sumMax;if(get('s789RecentN'))get('s789RecentN').value=Number.isInteger(cfg.recentN)?cfg.recentN:750;
 for(var j=0;j<16;j++){
  var p=j.toString(2).padStart(4,'0');
  get('s789Odd'+j).checked=(cfg.odd||[]).indexOf(p)>=0;
  get('s789Big'+j).checked=(cfg.big||[]).indexOf(p)>=0;
 }
 updateRuleSummary();
}
function updateRuleSummary(){
 var cfg=currentFilterSettings(),format=function(list,kind){return list.length?list.map(function(p){return p.split('').map(function(b){return kind==='odd'?(b==='1'?'单':'双'):(b==='1'?'大':'小')}).join('')}).join('、'):'无'};
 if(get('s789RuleRecent'))get('s789RuleRecent').textContent='最近'+(cfg.recentN||0)+'期';if(get('s789RuleSum'))get('s789RuleSum').textContent='和值'+cfg.sumMin+'–'+cfg.sumMax;
 if(get('s789RuleOdd'))get('s789RuleOdd').textContent='单双排除：'+format(cfg.odd,'odd');
 if(get('s789RuleBig'))get('s789RuleBig').textContent='大小排除：'+format(cfg.big,'big');
 if(get('s789RuleTransition6'))get('s789RuleTransition6').textContent='六位置低频转移：'+(transitionEnabled()?'已启用':'已关闭');
}
function saveFilterSettings(){
 try{
  var cfg=readFilterSettings();localStorage.setItem(FILTER_KEY,JSON.stringify(cfg));nowBaseKey='';
  updateRuleSummary();
  if(historyRows.length&&validPairInputsPresent())preview();
  else resetMetrics();
  setStatus('筛选参数已保存并应用于10套号码。','ok');
 }catch(e){setStatus(e.message,'error')}
}
function resetFilterSettings(){
 get('s789SumMin').value=DEFAULT_FILTERS.sumMin;get('s789SumMax').value=DEFAULT_FILTERS.sumMax;
 document.querySelectorAll('#s789OddPatterns input,#s789BigPatterns input').forEach(function(x){x.checked=false});
 get('s789Odd15').checked=true;get('s789Big9').checked=true;
 saveFilterSettings();
}
function initNumbers(){
 if(info.length)return;
 loadCustomSets();
 for(var i=0;i<ALL;i++){
  var s=pad(i),a=s.split('').map(Number),freq={};a.forEach(function(k){freq[k]=(freq[k]||0)+1});
  var f=Object.values(freq).sort(function(x,y){return y-x}).join(',');
  if(f==='3,1'||f==='4'||f==='2,2')continue;
  if((a[1]===a[0]+1&&a[2]===a[1]+1)||(a[2]===a[1]+1&&a[3]===a[2]+1))continue;
  if((a[1]===a[0]-1&&a[2]===a[1]-1)||(a[2]===a[1]-1&&a[3]===a[2]-1))continue;
  info[i]={n:i,s:s,d:a,sum:a[0]+a[1]+a[2]+a[3],oddPattern:a.map(function(v){return v%2?'1':'0'}).join(''),bigPattern:a.map(function(v){return v>=5?'1':'0'}).join(''),pairValues:T6_PAIRS.map(function(pair){return s[pair[0]]+s[pair[1]]}),pairMask:bits(s),tierMask:0};
 }
 refreshSetMasks();
}
var T6_PAIRS=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],T6_KEY='gszw-s789-transition6-enabled-v1';
function transitionEnabled(){var el=get('s789Transition6Enabled');if(el)return !!el.checked;try{var v=localStorage.getItem(T6_KEY);return v===null?true:v==='1'}catch(_){return true}}
function transitionBans(prior){if(!prior||prior.length<2)return null;var out=[];T6_PAIRS.forEach(function(pair){var counts=new Uint32Array(100),state=Number(prior[prior.length-1][pair[0]]+prior[prior.length-1][pair[1]]);for(var i=1;i<prior.length;i++)if(Number(prior[i-1][pair[0]]+prior[i-1][pair[1]])===state)counts[Number(prior[i][pair[0]]+prior[i][pair[1]])]++;var low=0;for(var k=1;k<100;k++)if(counts[k]<counts[low])low=k;out.push(String(low).padStart(2,'0'))});return out}
function matchesTransitionBan(code,bans){return !!bans&&T6_PAIRS.some(function(pair,i){return code[pair[0]]+code[pair[1]]===bans[i]})}
function matchesEntryTransitionBan(entry,bans){return !!bans&&entry.pairValues.some(function(value,i){return value===bans[i]})}
function buildTransitionBanTimeline(end){
 var timeline=new Array(end),enabled=transitionEnabled();
 if(!enabled)return timeline;
 var hist=T6_PAIRS.map(function(){return new Uint32Array(10000)});
 for(var i=0;i<end;i++){
  if(i>=2){
   var from=historyRows[i-2],to=historyRows[i-1];
   for(var p=0;p<T6_PAIRS.length;p++){
    var pair=T6_PAIRS[p],state=Number(from[pair[0]]+from[pair[1]]),next=Number(to[pair[0]]+to[pair[1]]);
    hist[p][state*100+next]++;
   }
  }
  if(i<2){timeline[i]=null;continue;}
  var last=historyRows[i-1],bans=[];
  for(var q=0;q<T6_PAIRS.length;q++){
   var pp=T6_PAIRS[q],current=Number(last[pp[0]]+last[pp[1]]),offset=current*100,low=0;
   for(var k=1;k<100;k++)if(hist[q][offset+k]<hist[q][offset+low])low=k;
   bans.push(String(low).padStart(2,'0'));
  }
  timeline[i]=bans;
 }
 return timeline;
}
function baseFor(prior,precomputedBans,options){
 var isIndex=typeof prior==='number',length=isIndex?prior:prior.length,cfg=currentFilterSettings(),opts=options||{};
 var tenRows=isIndex?historyRows.slice(Math.max(0,length-10),length):prior.slice(-10);
 var recentN=opts.ignoreRecent?0:(Number.isInteger(cfg.recentN)?cfg.recentN:750);
 var recentCounts=opts.recentCounts instanceof Uint16Array?opts.recentCounts:null;
 var recentRows=!recentCounts&&recentN>0?(isIndex?historyRows.slice(Math.max(0,length-recentN),length):prior.slice(-recentN)):[];
 var ten=tenRows.map(function(s){return s.split('')}),recentSet=recentRows.length?new Set(recentRows):null;
 var bans=arguments.length>1?precomputedBans:(transitionEnabled()?transitionBans(prior):null),base=[];
 for(var i=0;i<ALL;i++){
  var e=info[i];if(!e||!filterEntry(e,cfg)||(recentCounts?recentCounts[e.n]>0:(recentSet&&recentSet.has(e.s)))||matchesEntryTransitionBan(e,bans))continue;
  var clash=ten.some(function(a){var matched=0;for(var j=0;j<4;j++){if(a[j]===e.s[j])matched++}return matched>=3});
  if(!clash)base.push(e);
 }
 return base;
}
function buildFilteredCandidates(cfg){
 var out=[];for(var i=0;i<ALL;i++){var e=info[i];if(e&&filterEntry(e,cfg))out.push(e)}return out;
}
var CLASH_PLACE=[1000,100,10,1];
function addClashDraw(counts,code,delta){
 var digits=code.split('').map(Number),number=Number(code);
 counts[number]+=delta;
 for(var p=0;p<4;p++){
  var base=number-digits[p]*CLASH_PLACE[p];
  for(var d=0;d<10;d++)if(d!==digits[p])counts[base+d*CLASH_PLACE[p]]+=delta;
 }
}
function createClashCounter(endIndex){
 var counts=new Uint8Array(ALL);
 for(var i=Math.max(0,endIndex-10);i<endIndex;i++)addClashDraw(counts,historyRows[i],1);
 return counts;
}
function slideClashCounter(counts,index){
 addClashDraw(counts,historyRows[index],1);
 var remove=index-10;if(remove>=0)addClashDraw(counts,historyRows[remove],-1);
}
function evaluatePeriod(index,bans,recentCounts,recentN,pairs,selectedPairMask,candidates,cfg,clashCounts){
 cfg=cfg||currentFilterSettings();
 var activeMask=selectedSetIndices.reduce(function(mask,j){return mask|(1<<j)},0),sizes=Array(10).fill(0),actual=Number(historyRows[index]),eligible=false,scan=candidates||buildFilteredCandidates(cfg);
 for(var i=0;i<scan.length;i++){
  var e=scan[i];
  if(recentCounts&&recentN>0&&recentCounts[e.n]>0)continue;
  if(matchesEntryTransitionBan(e,bans))continue;
  if(clashCounts?clashCounts[e.n]>0:false)continue;
  if(selectedPairMask!==null&&selectedPairMask!==undefined){if(e.pairMask&selectedPairMask)continue;}
  else if(pairs&&hasAnySelectedPair(e.s,pairs))continue;
  if(e.n===actual)eligible=true;
  var tierMask=e.tierMask&activeMask;
  if(tierMask)for(var j=0;j<10;j++)if(tierMask&(1<<j))sizes[j]++;
 }
 return {sizes:sizes,eligible:eligible};
}
function createRecentCounter(endIndex,recentN){
 var counts=new Uint16Array(ALL),from=Math.max(0,endIndex-recentN);
 for(var i=from;i<endIndex;i++)counts[Number(historyRows[i])]++;
 return counts;
}
function slideRecentCounter(counts,index,recentN){
 if(recentN<=0)return;
 counts[Number(historyRows[index])]++;
 var remove=index-recentN;
 if(remove>=0){var n=Number(historyRows[remove]);if(counts[n]>0)counts[n]--;}
}
function hasAnySelectedPair(code,pairs){return pairs.some(function(pair){return code.indexOf(pair[0])!==-1&&code.indexOf(pair[1])!==-1})}
function applyPairs(base,pairs){var out=Array.from({length:10},function(){return []});base.forEach(function(e){if(hasAnySelectedPair(e.s,pairs))return;for(var j=0;j<10;j++)if(e.tierMask&(1<<j))out[j].push(e.n)});return out;}
function baseCurrent(){
 var key=historyRows.length+'|'+historyFingerprint+'|'+JSON.stringify(currentFilterSettings())+'|t6:'+Number(transitionEnabled());
 if(key!==nowBaseKey){nowBase=baseFor(historyRows);nowBaseKey=key;}
 return nowBase;
}
function currentIssue(){
 var last=metadata&&metadata.draws&&metadata.draws.length?metadata.draws[metadata.draws.length-1]:null;
 if(last&&String(last.number||'').slice(0,4)===historyRows[historyRows.length-1]&&/^\d{7}$/.test(last.issue||'')){
  var year=last.issue.slice(0,4),seq=Number(last.issue.slice(4));
  if(seq>=1&&seq<365)return year+String(seq+1).padStart(3,'0');
 }
 return '历史第'+(historyRows.length+1)+'条（期号待核实）';
}
function recordKey(){return String(historyRows.length)}
function setStatus(msg,type){
 var e=get('s789Status');if(!e)return;
 e.textContent=msg;e.className='s789-status'+(type?' '+type:'');
}
function validRecordShape(x){
 if(!x||!Number.isInteger(x.asOfIndex)||x.asOfIndex<1||x.asOfIndex>1000000)return false;
 if(typeof x.baseLast!=='string'||!/^\d{4}$/.test(x.baseLast))return false;
 if(!Array.isArray(x.counts)||!Array.isArray(x.poolBits)||(x.counts.length<1||x.counts.length>10)||x.poolBits.length!==x.counts.length)return false;
 if(!x.counts.every(function(n){return Number.isInteger(n)&&n>=0&&n<=ALL}))return false;
 if(!x.poolBits.every(function(encoded){if(typeof encoded!=='string'||encoded.length!==1668)return false;try{return atob(encoded).length===1250}catch(_){return false}}))return false;
 var ps=Array.isArray(x.pairs)?x.pairs:[x.pairA,x.pairB].filter(Boolean);
 return ps.length>=1&&ps.length<=5&&ps.every(function(p){return typeof p==='string'&&/^\d\d$/.test(p)&&p[0]!==p[1]});
}
function saved(){
 try{var a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(validRecordShape):[]}catch(_){return []}
}
function store(array){localStorage.setItem(KEY,JSON.stringify(array))}
function codeBits(arr){
 var b=new Uint8Array(1250);arr.forEach(function(n){b[n>>3]|=1<<(n&7)});
 var raw='';for(var i=0;i<b.length;i++)raw+=String.fromCharCode(b[i]);
 return btoa(raw);
}
function hasCode(encoded,n){try{var raw=atob(encoded);return !!(raw.charCodeAt(n>>3)&(1<<(n&7)))}catch(_){return false}}
function recordForIndex(index){return recentRecords.find(function(r){return r.asOfIndex===index})}
function issueOrIndex(index){var r=recordForIndex(index);return r&&r.issue?r.issue:'历史第'+(index+1)+'条'}
function actualHits(record,code){var n=Number(code);return record.poolBits.map(function(b){return hasCode(b,n)?1:0})}
function missReasons(record,code){
 var a=code.split('').map(Number),issues=[],past=historyRows.slice(0,record.asOfIndex),sum=a.reduce(function(x,y){return x+y},0);
 var active=(record.selectedSetIndices||(record.poolBits&&record.poolBits.length===3?[0,1,2]:SETS.map(function(_,i){return i})));var uncovered=active.map(function(i,j){return record.setDigits&&record.setDigits[j]?{name:'第'+(i+1)+'套',digits:record.setDigits[j]}:SETS[i]}).filter(function(set){return !a.every(function(v,i){return set.digits[i]&&set.digits[i].indexOf(String(v))>=0})}).map(function(set){return (set.name||'号码套')+'位置缺码'});
 if(uncovered.length===active.length)issues.push('当前参与套数的位置均未覆盖');
 else if(uncovered.length)issues.push(uncovered.join('、'));
 /* 当前版本不排最近750期号码。 */
 var cfg=record.filters||currentFilterSettings();if(sum<cfg.sumMin||sum>cfg.sumMax)issues.push('和值'+sum+'超出'+cfg.sumMin+'–'+cfg.sumMax);
 var odd=a.map(function(v){return v%2?'1':'0'}).join(''),big=a.map(function(v){return v>=5?'1':'0'}).join('');
 if((cfg.odd||[]).indexOf(odd)>=0)issues.push('单双组合'+odd+'被排除');
 if((cfg.big||[]).indexOf(big)>=0)issues.push('大小组合'+big+'被排除');
 var f={};a.forEach(function(v){f[v]=(f[v]||0)+1});
 var pat=Object.values(f).sort(function(x,y){return y-x}).join(',');
 if(pat==='3,1')issues.push('三重');if(pat==='4')issues.push('四重');if(pat==='2,2')issues.push('双对子');
 if(a[0]>=5&&a[1]<5&&a[2]<5&&a[3]>=5)issues.push('大小小大');
 if(a.every(function(v){return v%2===1}))issues.push('单单单单');
 if((a[1]===a[0]+1&&a[2]===a[1]+1)||(a[2]===a[1]+1&&a[3]===a[2]+1))issues.push('三顺子');
 if((a[1]===a[0]-1&&a[2]===a[1]-1)||(a[2]===a[1]-1&&a[3]===a[2]-1))issues.push('三倒顺');
 if(past.slice(-10).some(function(t){var n=0;for(var i=0;i<4;i++)if(t[i]===code[i])n++;return n>=3}))issues.push('最近10期三位同位');
 if(record.transition6Enabled&&matchesTransitionBan(code,record.transition6Bans||transitionBans(past)))issues.push('六位置对低频转移排除');
 (record.pairs||[record.pairA,record.pairB].filter(Boolean)).forEach(function(pair){if(code.indexOf(pair[0])>=0&&code.indexOf(pair[1])>=0)issues.push('排除对数'+pair)});
 return issues.length?issues.join('；'):'未覆盖（请核对快照）';
}
function verifyRecord(record){
 if(!validRecordShape(record)||record.asOfIndex>=historyRows.length||historyRows[record.asOfIndex-1]!==record.baseLast)return null;
 if(record.baseFingerprint&&fingerprintRows(historyRows.slice(0,record.asOfIndex))!==record.baseFingerprint)return null;
 var act=historyRows[record.asOfIndex];
 var a=actualHits(record,act),hits=a.reduce(function(x,y){return x+y},0);
 return {actual:act,tiers:a,hits:hits,cost:record.counts.reduce(function(x,y){return x+y},0)*STAKE,prize:hits*PRIZE};
}
function updateInputs(){
 var locked=recordForIndex(historyRows.length);
 var el1=get('s789PairA'),el2=get('s789PairB');
 if(locked){el1.value=locked.pairA;el2.value=locked.pairB;el1.disabled=true;el2.disabled=true;}
 else{el1.disabled=false;el2.disabled=false;el1.value='';el2.value='';}
 get('s789Issue').textContent=currentIssue();
 get('s789HistoryInfo').textContent='10套自主输入 · 排除最近'+(currentFilterSettings().recentN||0)+'期'+(transitionEnabled()?' · 六位置低频转移已启用':'')+' · 当前已载入'+nfmt(historyRows.length)+'期开奖 · 最新前四位'+(historyRows[historyRows.length-1]||'----');
 get('s789Save').disabled=!!locked;
 if(locked){setStatus('本期对数已在这台设备保存并锁定：'+locked.pairA+'＋'+locked.pairB+'。开奖后将按保存的号码快照核对。','ok');preview()}
 else {setStatus('请选择两组不同对数，计算号码池后再保存本期。未保存的预览不会进入真实记录回测。');resetMetrics()}
}
function metric(id,text){var e=get(id);if(e)e.textContent=text}
function resetMetrics(){
 nowPools=null;
 for(var j=0;j<10;j++){var result=get('s789SetResult'+j);if(result)result.textContent='等待计算';}
 metric('s789Total','—');metric('s789Unique','—');metric('s789Cost','—');
 get('s789Download').disabled=true;get('s789Copy').disabled=true;updateBudget();refreshBatches();
}
function updateBudget(){
 var el=get('s789Budget'),v=el?Number(el.value):0,exposure=get('s789BudgetShare'),note=get('s789BudgetNote');if(!exposure||!note)return;
 if(!nowPools){exposure.textContent='待计算';note.textContent='先选择两组对数，生成本期注数后核算投入占比。';return}
 var cost=selectedSetIndices.reduce(function(n,i){return n+(nowPools[i]||[]).length},0)*STAKE;
 if(!(v>0)){exposure.textContent='请填写预算';note.textContent='金额必须大于0；这是支出提醒，不会自动购买或下注。';return}
 var pct=cost/v*100;exposure.textContent=pct.toFixed(1)+'%';exposure.className=pct>10?'negative':'';
 note.textContent='本期模拟投入'+strmoney(cost)+'，占预算'+pct.toFixed(1)+'%。'+(pct>10?'单期占比偏高；请控制资金风险，不要为了追回损失追加投入。':'仅供评估资金占用；本功能不会实际下单。');
}
function validPairs(){
 var a=get('s789PairA').value,b=get('s789PairB').value;
 if(P.indexOf(a)<0||P.indexOf(b)<0||a===b)throw Error('请选择两组不同的对数。');
 return [a,b];
}
function preview(){
 try{
  if(!historyRows.length)throw Error('历史数据尚未加载。');
  readFilterSettings();
  var pairs=validPairs();nowPools=applyPairs(baseCurrent(),pairs);
  var total=0,union=new Set();
  nowPools.forEach(function(p,j){var result=get('s789SetResult'+j);if(result)result.textContent=nfmt(p.length)+'组符合规则';if(selectedSetIndices.indexOf(j)>=0){total+=p.length;p.forEach(function(x){union.add(x)})}});
  metric('s789Total',nfmt(total)+' 注');metric('s789Unique',nfmt(union.size)+' 组');metric('s789Cost',strmoney(total*STAKE));updateBudget();batchIndex=0;refreshBatches();
  get('s789Download').disabled=false;get('s789Copy').disabled=false;
  var r=recordForIndex(historyRows.length);
  setStatus((r?'已保存并锁定本期方案。':'预览已完成，尚未保存。')+' 当前选中'+selectedSetIndices.length+'套，不去重 '+nfmt(total)+' 注。',r?'ok':'');
 }catch(e){resetMetrics();setStatus(e.message,'error')}
}
/* 七段复制：先完整列出7码，再8码、9码；只分段，不跨套去重。 */
function batchTickets(){
 if(!nowPools)return [];
 return selectedSetIndices.reduce(function(all,i){return all.concat(nowPools[i]||[])},[]);
}
function batchSlice(index){
 var all=batchTickets(),lo=Math.floor(all.length*index/7),hi=Math.floor(all.length*(index+1)/7);
 return {items:all.slice(lo,hi),from:lo,to:hi,total:all.length};
}
function refreshBatches(){
 var info=get('s789BatchInfo'),area=get('s789BatchText'),copy=get('s789BatchCopy');
 if(!info||!area||!copy)return;
 var all=nowPools?batchTickets():[];
 for(var i=0;i<7;i++){
  var btn=get('s789Batch'+i);if(!btn)continue;
  var start=Math.floor(all.length*i/7),end=Math.floor(all.length*(i+1)/7),count=end-start;
  btn.disabled=!nowPools;btn.classList.toggle('active',!!nowPools&&i===batchIndex);
  btn.textContent='第'+(i+1)+'段 · '+nfmt(count)+'注';
 }
 if(!nowPools){
  info.textContent='请先填写对数并点击“计算本期号码”。';
  area.value='';copy.disabled=true;return;
 }
 var seg=batchSlice(batchIndex);
 area.value=seg.items.map(pad).join(' ');
 copy.disabled=seg.items.length===0;
 info.textContent='第'+(batchIndex+1)+'/7段 · '+nfmt(seg.items.length)+'组 · 全部编号'+(seg.total?seg.from+1:0)+'—'+seg.to+' / '+nfmt(seg.total)+'注 · 保留各套重复号码';
}
function savePick(){
 try{
  var p=validPairs();
  if(recordForIndex(historyRows.length))throw Error('本期已保存，不能覆盖原始记录。');
  if(!nowPools)preview();
  if(!nowPools)throw Error('请先计算号码池。');
  var activeSets=selectedSetIndices.filter(function(i){return SETS[i].digits.every(function(v){return v.length>0})});if(!activeSets.length)throw Error('请至少完整填写一套万、千、百、十位号码。');var r={version:5,asOfIndex:historyRows.length,issue:currentIssue(),baseLast:historyRows[historyRows.length-1],baseFingerprint:fingerprintRows(historyRows),pairs:p.slice(),pairA:p[0],pairB:p[1],selectedSetIndices:activeSets,setDigits:activeSets.map(function(i){return SETS[i].digits.slice()}),filters:currentFilterSettings(),transition6Enabled:transitionEnabled(),transition6Bans:transitionEnabled()?transitionBans(historyRows):null,counts:activeSets.map(function(i){return nowPools[i].length}),poolBits:activeSets.map(function(i){return codeBits(nowPools[i])}),createdAt:new Date().toISOString(),origin:'local',rule:'custom10-transition6-fivepairs-v4',stake:STAKE,prize:PRIZE};
  var all=saved();all.push(r);store(all);recentRecords=all;
  updateInputs();renderRecords();
  setStatus('已保存本期 '+r.issue+'，对数 '+p.join('＋')+'；每套号码快照已记录在本机。','ok');
 }catch(e){setStatus('保存失败：'+e.message,'error')}
}
function buildTicketText(){
 if(!nowPools)throw Error('请先计算号码池。');
 var pair=validPairs(),chosenPools=selectedSetIndices.map(function(i){return nowPools[i]||[]}),lines=['观数知微 · 当前选中号码套','待开奖：'+currentIssue(),'开奖前历史尾号：'+historyRows[historyRows.length-1],'规则：不排最近设定期数、和值'+currentFilterSettings().sumMin+'—'+currentFilterSettings().sumMax+'、单双排除'+(currentFilterSettings().odd.join('、')||'无')+'、大小排除'+(currentFilterSettings().big.join('、')||'无')+'、三重四重双对子、三顺子三倒顺、最近10期三位同位','本期对数：排'+pair.join('、'),'不去重总注数：'+chosenPools.reduce(function(n,a){return n+a.length},0),'每注0.1元、中奖每注按932元模拟',''];
 selectedSetIndices.forEach(function(j){var pool=nowPools[j]||[];lines.push('====== '+SETS[j].name+' '+pool.length+'组 ======');lines.push(pool.map(pad).join(' '));lines.push('')});
 return lines.join('\n');
}
function buildSingleSetText(index){
 if(!nowPools)throw Error('请先计算号码池。');
 if(index<0||index>9||!nowPools[index])throw Error('找不到对应的号码套。');
 var pair=validPairs(),pool=nowPools[index],lines=['观数知微 · '+SETS[index].name+' 独立号码文件','待开奖：'+currentIssue(),'开奖前历史尾号：'+historyRows[historyRows.length-1],'本期对数：排'+pair.join('、'),'本套注数：'+pool.length,'规则：沿用网站当前共享筛选规则，不改变排码条件',''];
 lines.push(pool.map(pad).join(' '));
 return lines.join('\n');
}
function makeDownload(name,contents,type){
 var blob=new Blob([contents],{type:type||'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1500);
}
function copyText(txt){return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(txt):new Promise(function(resolve,reject){var t=document.createElement('textarea');t.value=txt;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{if(!document.execCommand('copy'))throw Error('不可复制');t.remove();resolve()}catch(e){t.remove();reject(e)}})}
function renderRecords(){
 recentRecords=saved();
 var el=get('s789RecordRows');if(!el)return;
 if(!recentRecords.length){el.innerHTML='<div class="s789-note">尚无记录。输入并保存本期两组对数后，开奖更新时才会自动核对；历史缺失期不补造记录。</div>';return}
 el.innerHTML=recentRecords.slice().sort(function(a,b){return b.asOfIndex-a.asOfIndex}).slice(0,18).map(function(r){
  var v=verifyRecord(r),valid=r.origin==='local',state=v?(v.hits?'命中'+v.hits+'套':'未中'):'待开奖',cls=v?(v.hits?'s789-pos':'s789-neg'):'';
  return '<div class="s789-record"><div><strong>'+escapeHTML(r.issue||'历史第'+(r.asOfIndex+1)+'条')+' · '+escapeHTML((r.pairs||[r.pairA,r.pairB].filter(Boolean)).join('＋'))+'</strong><small>'+(v?'开奖 '+escapeHTML(v.actual)+' · '+r.counts.join('/')+'注':'待开奖 · '+r.counts.join('/')+'注')+' · '+(valid?'本机保存':'外部导入')+'</small></div><div class="s789-record-right '+cls+'">'+state+(v?'<small>'+money(v.prize-v.cost)+'</small>':'')+'</div></div>';
 }).join('');
}
function backtestRecorded(n){
 var start=Math.max(0,historyRows.length-n),rows=saved().filter(function(r){return r.asOfIndex>=start&&r.asOfIndex<historyRows.length&&r.origin==='local'}).sort(function(a,b){return a.asOfIndex-b.asOfIndex});
 var hitPeriods=0,tickets=0,cost=0,prize=0,maxMiss=0,maxHit=0,miss=0,hit=0,lastIndex=-100,distribution=Array(11).fill(0),verifiedCount=0,data=[];
 rows.forEach(function(r){
  var v=verifyRecord(r);if(!v)return;verifiedCount++;
  if(r.asOfIndex!==lastIndex+1){miss=0;hit=0}
  if(v.hits){hit++;miss=0;hitPeriods++}else{miss++;hit=0}
  maxMiss=Math.max(maxMiss,miss);maxHit=Math.max(maxHit,hit);lastIndex=r.asOfIndex;
  distribution[v.hits]++;tickets+=v.hits;cost+=v.cost;prize+=v.prize;
  data.push({index:r.asOfIndex,record:r,verify:v});
 });
 showResults('已保存记录回测 · 最近'+n+'期',[
  ['有效记录',verifiedCount+' / '+n+'期'],['命中期数',hitPeriods+'期'],['中奖注数',tickets+'注'],['累计投入',strmoney(cost)],['模拟净收益',money(prize-cost)],['最长连错',maxMiss+'期']
 ],'记录范围内最长连续命中 '+maxHit+'期；命中0至10套分别 '+distribution.join(' / ')+' 期。未存档期不计入连中连错，连续期中间有空档会重置。'+(rows.length<n?' 未记录的'+(n-rows.length)+'期不能冒充真实回测。':''),
 data.slice(-40).reverse().map(function(x){return [escapeHTML(x.record.issue),escapeHTML(x.verify.actual),x.verify.tiers.join('/'),x.verify.hits+'注',money(x.verify.prize-x.verify.cost),x.verify.hits?'—':escapeHTML(missReasons(x.record,x.verify.actual))]}),['期号','开奖','10套','共中','净收益','未中原因']);
}
function sumCountsForPairs(base,pairs){var sizes=Array(10).fill(0);base.forEach(function(e){if(hasAnySelectedPair(e.s,pairs))return;selectedSetIndices.forEach(function(j){if(e.tierMask&(1<<j))sizes[j]++})});return sizes;}
function sumCountsForBase(base,selectedMask){
 var sizes=Array(10).fill(0);
 base.forEach(function(e){if(e.pairMask&selectedMask)return;selectedSetIndices.forEach(function(j){if(e.tierMask&(1<<j))sizes[j]++})});
 return sizes;
}
function engineSelfTest(){
 if(historyRows.length<20)throw Error('历史不足20期，不能执行引擎对照测试');
 var cfg=readFilterSettings(),candidates=buildFilteredCandidates(cfg),pairs=validPairInputsPresent()?validPairs():['05','16'],combos=comboMasks(),end=historyRows.length,count=Math.min(12,end-10),checks=0,failures=[];
 for(var k=0;k<count;k++){
  var index=end-count+k,bans=transitionEnabled()?transitionBans(historyRows.slice(0,index)):null;
  var recent=createRecentCounter(index,cfg.recentN),clashes=createClashCounter(index),legacy=baseFor(index,bans,{recentCounts:recent}),legacySizes=sumCountsForPairs(legacy,pairs);
  var fast=evaluatePeriod(index,bans,recent,cfg.recentN,pairs,null,candidates,cfg,clashes),legacyEligible=legacy.some(function(e){return e.n===Number(historyRows[index])})&&!hasAnySelectedPair(historyRows[index],pairs);
  checks++;
  if(JSON.stringify(legacySizes)!==JSON.stringify(fast.sizes)||legacyEligible!==fast.eligible)failures.push({index:index,mode:'normal'});
  var actualMask=bits(historyRows[index]),safePair=combos.find(function(pair){return !(pair.mask&actualMask)});
  if(!safePair)throw Error('自检期找不到事后安全对数组合');
  var safeLegacy=baseFor(index,bans,{ignoreRecent:true}),safeSizes=sumCountsForBase(safeLegacy,safePair.mask);
  var safeFast=evaluatePeriod(index,bans,null,0,null,safePair.mask,candidates,cfg,clashes);
  checks++;
  if(JSON.stringify(safeSizes)!==JSON.stringify(safeFast.sizes)||safeLegacy.some(function(e){return e.n===Number(historyRows[index])})!==safeFast.eligible)failures.push({index:index,mode:'safe-random'});
 }
 return {periods:count,checks:checks,failures:failures};
}
function engineBenchmark(periods){
 var cfg=readFilterSettings(),pairs=validPairInputsPresent()?validPairs():['05','16'],end=historyRows.length,n=Math.max(1,Math.min(Number(periods)||200,end-10)),start=end-n;
 var bans=buildTransitionBanTimeline(end),legacyCounts=createRecentCounter(start,cfg.recentN),legacyTotal=0,legacyEligible=0;
 var t0=performance.now();
 for(var i=start;i<end;i++){
  var base=baseFor(i,bans[i],{recentCounts:legacyCounts}),sizes=sumCountsForPairs(base,pairs);
  for(var j=0;j<10;j++)legacyTotal+=sizes[j];
  if(base.some(function(e){return e.n===Number(historyRows[i])})&&!hasAnySelectedPair(historyRows[i],pairs))legacyEligible++;
  slideRecentCounter(legacyCounts,i,cfg.recentN);
 }
 var legacyMs=performance.now()-t0,fastCounts=createRecentCounter(start,cfg.recentN),fastClashes=createClashCounter(start),fastTotal=0,fastEligible=0;
 t0=performance.now();
 var candidates=buildFilteredCandidates(cfg);
 for(var k=start;k<end;k++){
  var result=evaluatePeriod(k,bans[k],fastCounts,cfg.recentN,pairs,null,candidates,cfg,fastClashes);
  for(var z=0;z<10;z++)fastTotal+=result.sizes[z];
  if(result.eligible)fastEligible++;
  slideRecentCounter(fastCounts,k,cfg.recentN);slideClashCounter(fastClashes,k);
 }
 var optimizedMs=performance.now()-t0;
 if(legacyTotal!==fastTotal||legacyEligible!==fastEligible)throw Error('性能基准结果与原引擎不一致');
 return {periods:n,legacyMs:Math.round(legacyMs*100)/100,optimizedMs:Math.round(optimizedMs*100)/100,speedup:optimizedMs>0?Math.round(legacyMs/optimizedMs*100)/100:0,parity:true};
}
function comboMasks(){
 var out=[];for(var i=0;i<5;i++)for(var j=i+1;j<5;j++)out.push({a:P[i],b:P[j],mask:(1<<i)|(1<<j)});
 return out;
}
async function backtestSimulation(n){
 var pairs=validPairs(),cfg=currentFilterSettings(),candidates=buildFilteredCandidates(cfg),recentN=cfg.recentN,totalCost=0,totalHits=0,hitPeriods=0,averageSizes=Array(10).fill(0),rows=[],end=historyRows.length,start=Math.max(0,end-n),miss=0,maxMiss=0,banTimeline=buildTransitionBanTimeline(end),recentCounts=createRecentCounter(start,recentN),clashCounts=createClashCounter(start);
 for(var i=start;i<end;i++){
  var code=historyRows[i],e=info[Number(code)],evaluated=evaluatePeriod(i,banTimeline[i],recentCounts,recentN,pairs,null,candidates,cfg,clashCounts),sizes=evaluated.sizes,cost=sizes.reduce(function(a,x){return a+x},0)*STAKE;
  var wins=evaluated.eligible&&e?selectedSetIndices.reduce(function(a,j){return a+((e.tierMask&(1<<j))?1:0)},0):0;
  totalCost+=cost;totalHits+=wins;if(wins){hitPeriods++;miss=0}else{miss++;maxMiss=Math.max(maxMiss,miss)}
  for(var t=0;t<10;t++)averageSizes[t]+=sizes[t];
  if(i>=end-30)rows.push([historyIssueAt(i),escapeHTML(code),wins+'注',nfmt(sizes.reduce(function(a,x){return a+x},0)),strmoney(cost)]);
  slideRecentCounter(recentCounts,i,recentN);slideClashCounter(clashCounts,i);
  if((i-start)%5===0){get('s789BackStatus').textContent='按当前'+pairs.length+'组对数逐期回测：'+(i-start+1)+'/'+(end-start)+'期';await new Promise(function(done){setTimeout(done,0)})}
 }
 var period=end-start,prize=totalHits*PRIZE;
 showResults('当前所选'+pairs.length+'组对数 · 最近'+period+'期',[
  ['命中期数',hitPeriods+' / '+period+'期'],['中奖注数',totalHits+'注'],['累计投入',strmoney(totalCost)],['模拟奖金',strmoney(prize)],['模拟净收益',money(prize-totalCost)],['最长连续不中',maxMiss+'期'],['平均每期注数',nfmt(averageSizes.reduce(function(a,b){return a+b},0)/period)]
 ],'每一期只使用该期开奖前历史；排除开奖前最近'+(recentN||0)+'期出现过的完整前四位号码。当前所选对数全部同时生效：'+pairs.join('、')+'。每注0.1元，中奖按932元计算。',rows.reverse(),['期号','开奖','中奖注数','10套合计注数','当期投入']);
}
function historyIssueAt(index){
 var indexed=window.__GS_HISTORY_INDEX;
 if(Array.isArray(indexed)&&indexed[index]&&/^\d{7}$/.test(indexed[index].issue||''))return indexed[index].issue;
 return '历史第'+(index+1)+'条（期号索引缺失）';
}
/* 事后条件随机：每期先看实际开奖号，随机选两组均未完整出现的对数。
   此计算使用当期未来信息，仅作理想化条件模拟；绝不可计入实盘回测。 */
function safeRandom(seed){
 var state=(Number(seed)>>>0)||1;
 return function(){
  state=(state+0x6D2B79F5)>>>0;
  var t=state;
  t=Math.imul(t^(t>>>15),t|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 }
}
async function backtestSafeRandom(n){
 var seed=Number(get('s789RandomSeed').value);
 if(!Number.isSafeInteger(seed)||seed<1||seed>4294967295)throw Error('随机种子须在1—4294967295之间。');
 var random=safeRandom(seed),combos=comboMasks(),cfg=currentFilterSettings(),candidates=buildFilteredCandidates(cfg),end=historyRows.length,start=Math.max(0,end-n),banTimeline=buildTransitionBanTimeline(end),clashCounts=createClashCounter(start);
 var totalCost=0,totalPrize=0,totalHits=0,totalHitPeriods=0,totalGroups=0,byTier=Array(10).fill(0),byTierGroups=Array(10).fill(0),distribution=Array(11).fill(0),missStreak=0,hitStreak=0,maxMiss=0,maxHit=0,maxMissStart=-1,maxMissEnd=-1,maxHitStart=-1,maxHitEnd=-1;
 var outcomeStats=Array.from({length:11},function(){return {periods:0,tickets:0,cost:0,prize:0}}),tierStats=Array.from({length:10},function(){return {periods:0,tickets:0,cost:0,prize:0}}),combinationStats=Array.from({length:1024},function(){return {periods:0,cost:0,prize:0}});
 var records=[];
 for(var i=start;i<end;i++){
  var actual=historyRows[i],candidate=info[Number(actual)],actualPairMask=bits(actual);
  var safe=combos.filter(function(p){return !(p.mask&actualPairMask)});
  if(!safe.length)throw Error('历史第'+(i+1)+'期找不到两组排不中的对数。');
  var chosen=safe[Math.floor(random()*safe.length)];
  var evaluated=evaluatePeriod(i,banTimeline[i],null,0,null,chosen.mask,candidates,cfg,clashCounts),sizes=evaluated.sizes;
  var nGroups=sizes.reduce(function(a,b){return a+b},0),cost=nGroups*STAKE;
  var eligible=!!candidate&&evaluated.eligible;
  var tiers=Array.from({length:10},function(_,j){return eligible&&selectedSetIndices.indexOf(j)>=0&&(candidate.tierMask&(1<<j))?1:0});
  var hits=tiers.reduce(function(a,b){return a+b},0),prize=hits*PRIZE,profit=prize-cost;
  distribution[hits]++;totalHits+=hits;totalGroups+=nGroups;totalCost+=cost;totalPrize+=prize;
  var group=outcomeStats[hits];group.periods++;group.tickets+=hits;group.cost+=cost;group.prize+=prize;
  var comboIndex=tiers.reduce(function(mask,v,j){return mask|(v?(1<<j):0)},0),combo=combinationStats[comboIndex];combo.periods++;combo.cost+=cost;combo.prize+=prize;
  for(var k=0;k<10;k++){byTier[k]+=tiers[k];byTierGroups[k]+=sizes[k];tierStats[k].periods+=tiers[k];tierStats[k].tickets+=tiers[k];tierStats[k].cost+=sizes[k]*STAKE;tierStats[k].prize+=tiers[k]*PRIZE}
  if(hits){
   totalHitPeriods++;hitStreak++;missStreak=0;
   if(hitStreak>maxHit){maxHit=hitStreak;maxHitEnd=i;maxHitStart=i-hitStreak+1}
  }else{
   missStreak++;hitStreak=0;
   if(missStreak>maxMiss){maxMiss=missStreak;maxMissEnd=i;maxMissStart=i-missStreak+1}
  }
  records.push({index:i,actual:actual,pairA:chosen.a,pairB:chosen.b,tiers:tiers,hits:hits,groups:nGroups,cost:cost,profit:profit,miss:hits?null:missReasons({asOfIndex:i,pairA:chosen.a,pairB:chosen.b,selectedSetIndices:selectedSetIndices.slice()},actual)});
  slideClashCounter(clashCounts,i);
  if((i-start)%5===0){
   get('s789BackStatus').textContent='事后安全随机回测 '+(i-start+1)+'/'+(end-start)+'期…';
   await new Promise(function(resolve){setTimeout(resolve,0)});
  }
 }
 var count=end-start,moneyStr=money(totalPrize-totalCost);
 var indexName=function(j){return j<0?'—':historyIssueAt(j)};
 showResults('两组都排不中 · 事后安全随机 · 最近'+count+'期',[
  ['命中期数',totalHitPeriods+' / '+count+'期'],
  ['累计中奖注数',totalHits+'注'],
  ['命中0至10套分布',distribution.join(' / ')+'期'],
  ['10套各套中奖',byTier.join(' / ')+'注'],
  ['累计模拟投入',strmoney(totalCost)],
  ['模拟净收益',moneyStr],
  ['平均每期注数',nfmt(totalGroups/count)+'注'],
  ['最长连续不中',maxMiss+'期'],
  ['最长连续命中',maxHit+'期']
 ],'【事后条件模拟，不是开奖前真实预测】每期根据已知开奖号码，先筛出两组都不会完整出现的对数组合，再用固定种子'+seed+'随机挑选其中1种。每期均不排除最近'+(currentFilterSettings().recentN||0)+'期号码，按当前选中套数逐套统计且不去重。累计奖金'+strmoney(totalPrize)+'；平均每期10套注数'+byTierGroups.map(function(v){return nfmt(v/count)}).join(' / ')+'。最长连错：'+indexName(maxMissStart)+'—'+indexName(maxMissEnd)+'；最长连中：'+indexName(maxHitStart)+'—'+indexName(maxHitEnd)+'。同一种子结果可复现，换种子可重新随机；这利用了开奖后信息，不能代表实际盈利。',
 records.slice().reverse().map(function(r){
  return [escapeHTML(historyIssueAt(r.index)),escapeHTML(r.actual),escapeHTML(r.pairA+'＋'+r.pairB),r.tiers.join('/'),r.hits+'注',nfmt(r.groups),money(r.profit),r.miss?escapeHTML(r.miss):'—'];
 }),['期号','开奖号码','本期随机排除对数','10套命中','总中奖','总注数','净收益','未中原因']);
 renderSafeBreakdown(outcomeStats,tierStats,combinationStats,count);
}

function renderSafeBreakdown(byCount,bySet,byCombo,totalPeriods){
 var root=get('s789Breakdown');if(!root)return;
 var moneyCell=function(v){return '<td class="s789-tabular'+(v<0?' s789-neg':' s789-pos')+'">'+money(v)+'</td>'};
 var table=function(head,rows){
  return '<div class="s789-tablewrap"><table><thead><tr>'+head.map(function(t){return '<th>'+escapeHTML(t)+'</th>'}).join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
 };
 var rows=byCount.map(function(x,i){
  return '<tr><td><strong>'+i+'套</strong></td><td>'+x.periods+'期</td><td>'+x.tickets+'注</td><td>'+strmoney(x.prize)+'</td><td>'+strmoney(x.cost)+'</td>'+moneyCell(x.prize-x.cost)+moneyCell(x.periods?(x.prize-x.cost)/x.periods:0)+'</tr>';
 });
 var setRows=bySet.map(function(x,i){
  return '<tr><td><strong>'+SETS[i].id+'码</strong></td><td>'+x.periods+'期</td><td>'+x.tickets+'注</td><td>'+strmoney(x.prize)+'</td><td>'+strmoney(x.cost)+'</td>'+moneyCell(x.prize-x.cost)+'</tr>';
 });
 var combRows=byCombo.map(function(x,i){
  var label=i===0?'均未中':SETS.filter(function(set,j){return (i&(1<<j))!==0}).map(function(set){return set.name}).join('＋');
  return '<tr><td><strong>'+label+'</strong></td><td>'+x.periods+'期</td><td>'+strmoney(x.prize)+'</td><td>'+strmoney(x.cost)+'</td>'+moneyCell(x.prize-x.cost)+'</tr>';
 }).filter(function(row,i){return byCombo[i].periods>0});
 var totalPeriodsByCount=byCount.reduce(function(a,x){return a+x.periods},0);
 var costByCount=byCount.reduce(function(a,x){return a+x.cost},0),prizeByCount=byCount.reduce(function(a,x){return a+x.prize},0);
 var costBySet=bySet.reduce(function(a,x){return a+x.cost},0),prizeBySet=bySet.reduce(function(a,x){return a+x.prize},0);
 var periodsByCombo=byCombo.reduce(function(a,x){return a+x.periods},0);
 if(totalPeriodsByCount!==totalPeriods||periodsByCombo!==totalPeriods||Math.abs(costByCount-costBySet)>.01||Math.abs(prizeByCount-prizeBySet)>.01){
  root.innerHTML='<p class="s789-status error">分组投入、奖金校验未通过；请重新回测。</p>';
  root.style.display='block';return;
 }
 root.innerHTML='<div class="s789-divider"></div><h3 class="s789-smallhead">① 命中0至10套：各自盈利多少？</h3>'+
 '<p class="s789-helper">每一期归入对应的命中套数。每期投入按当前参与套数全部注数计算，不是只计算中奖那套；0套也是实付成本。</p>'+
 table(['命中','期数','奖金注数','奖金','当前参与套数投入','净收益','每期平均净收益'],rows)+
 '<h3 class="s789-smallhead s789-subhead">② 10套：各套独立盈亏</h3>'+
 '<p class="s789-helper">按每套自身的累计成本及中奖注数统计；同一个四位号码同时被多个套覆盖时，各套分别计注。</p>'+
 table(['套数','命中期数','中奖注数','奖金','本套投入','净收益'],setRows)+
 '<h3 class="s789-smallhead s789-subhead">③ 具体同时命中了哪几套？</h3>'+
 table(['实际命中组合','期数','奖金','当前参与套数投入','净收益'],combRows)+
 '<p class="s789-helper">核对：'+totalPeriodsByCount+'期，奖金'+strmoney(prizeByCount)+'，投入'+strmoney(costByCount)+'，净收益'+money(prizeByCount-costByCount)+'。所有金额仅为事后条件历史模拟。</p>';
 root.style.display='block';
}
function showResults(title,metrics,foot,rows,headers){
 var extra=get('s789Breakdown');if(extra){extra.style.display='none';extra.innerHTML=''}
 get('s789BackTitle').textContent=title;
 get('s789BackMetrics').innerHTML=metrics.map(function(x){return '<div class="s789-metric"><small>'+escapeHTML(x[0])+'</small><strong>'+escapeHTML(x[1])+'</strong></div>'}).join('');
 get('s789BackNote').textContent=foot;
 get('s789BackTable').innerHTML='<thead><tr>'+headers.map(function(h){return '<th>'+escapeHTML(h)+'</th>'}).join('')+'</tr></thead><tbody>'+rows.map(function(row){return '<tr>'+row.map(function(v){return '<td class="s789-tabular">'+v+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>';
}
async function setBacktestControlLock(locked){
 var root=get(ROOT);if(!root)return;
 if(locked){
  if(backtestControlStates.length)return;
  var controls=Array.from(root.querySelectorAll('input,select,textarea,button'));
  ['s789BackN','s789BackMode','s789RandomSeed','s789Reroll','s789RunBack'].forEach(function(id){var el=get(id);if(el&&controls.indexOf(el)<0)controls.push(el)});
  controls.forEach(function(el){backtestControlStates.push([el,el.disabled]);el.disabled=true});
 }else{
  backtestControlStates.forEach(function(entry){entry[0].disabled=entry[1]});
  backtestControlStates=[];
 }
}
var backtestControlStates=[];
async function runBacktest(){
 if(busy)return;
 busy=true;setBacktestControlLock(true);
 var n=Number(get('s789BackN').value),mode=get('s789BackMode').value;
 try{
  if(!Number.isSafeInteger(n)||n<1||n>historyRows.length)throw Error('回测期数须为1至'+historyRows.length+'之间的整数。');
  readFilterSettings();
  get('s789BackStatus').textContent='开始回测…';
  if(mode==='recorded'){backtestRecorded(n)}else if(mode==='safe-random'){await backtestSafeRandom(n)}else{await backtestSimulation(n)}
  get('s789BackStatus').textContent='回测完成。';
 }catch(e){get('s789BackStatus').textContent='回测失败：'+e.message}
 finally{setBacktestControlLock(false);busy=false}
}
function exportRecords(){
 var rows=saved(),payload={app:'观数知微',strategy:'custom-10-sets-shared-filter',exportedAt:new Date().toISOString(),records:rows};
 makeDownload('观数知微_10套自主排码_历史对数存档.json',JSON.stringify(payload,null,2),'application/json;charset=utf-8');
 setStatus('已导出'+rows.length+'条本机记录，可在其他手机导入，但导入记录无法独立证明提交时间。','ok');
}
function importRecords(file){
 var fr=new FileReader();fr.onload=function(){
  try{
   var p=JSON.parse(String(fr.result)),incoming=p.records;
   if(!Array.isArray(incoming))throw Error('不是有效的选号备份。');
   var items=saved(),num=0;
   incoming.forEach(function(r){
    if(!validRecordShape(r)||!Number.isInteger(r.asOfIndex)||!Array.isArray(r.poolBits)||(r.poolBits.length<1||r.poolBits.length>10)||r.poolBits.some(function(t){return typeof t!=='string'||t.length>6000})||!Array.isArray(r.counts)||(r.counts.length<1||r.counts.length>10)||!((Array.isArray(r.pairs)?r.pairs:[r.pairA,r.pairB].filter(Boolean)).length>=1&&(Array.isArray(r.pairs)?r.pairs:[r.pairA,r.pairB].filter(Boolean)).length<=5&&(Array.isArray(r.pairs)?r.pairs:[r.pairA,r.pairB].filter(Boolean)).every(function(p){return /^\d\d$/.test(p)&&p[0]!==p[1]}))||items.some(function(t){return t.asOfIndex===r.asOfIndex}))return;
    items.push({version:1,asOfIndex:r.asOfIndex,issue:String(r.issue||'历史第'+(r.asOfIndex+1)+'条'),baseLast:String(r.baseLast||''),baseFingerprint:r.baseFingerprint||null,pairs:(Array.isArray(r.pairs)?r.pairs:[r.pairA,r.pairB].filter(Boolean)),pairA:r.pairA||r.pairs[0],pairB:r.pairB||r.pairs[1]||r.pairs[0],filters:r.filters&&Number.isInteger(r.filters.sumMin)&&Number.isInteger(r.filters.sumMax)?r.filters:null,counts:r.counts,poolBits:r.poolBits,createdAt:r.createdAt,origin:'imported',selectedSetIndices:Array.isArray(r.selectedSetIndices)?r.selectedSetIndices.slice():[0,1,2],setDigits:Array.isArray(r.setDigits)?r.setDigits:[],rule:r.rule||'custom10-shared-filter',stake:STAKE,prize:PRIZE});num++;
   });
   store(items);recentRecords=items;updateInputs();renderRecords();setStatus('成功导入'+num+'条记录。外部导入的历史期次仅用于核对，不列为本机原始记录。','ok');
  }catch(e){setStatus('导入失败：'+e.message,'error')}
 };fr.readAsText(file);
}
function fingerprintRows(rows){
 var h=2166136261;
 for(var i=0;i<rows.length;i++){
  var s=String(rows[i]);
  for(var j=0;j<s.length;j++)h=Math.imul(h^s.charCodeAt(j),16777619);
 }
 return (h>>>0).toString(16);
}
function onHistoryChange(hist,meta){
 if(!Array.isArray(hist)||hist.length<20)return;
 var fingerprint=fingerprintRows(hist),key=hist.length+'|'+fingerprint;
 if(ready&&key===lastHistoryKey){metadata=meta||metadata;get('s789Issue').textContent=currentIssue();return;}
 lastHistoryKey=key;historyFingerprint=fingerprint;historyRows=hist.slice();metadata=meta||null;window.__GS_HISTORY_SNAPSHOT=historyRows.slice();nowBaseKey='';ready=true;recentRecords=saved();if(window.ExperimentalFourth&&window.ExperimentalFourth.onHistoryChange)window.ExperimentalFourth.onHistoryChange(historyRows);
 updateInputs();renderRecords();
}
function init(){
 if(!get(ROOT))return;
 loadCustomSets();renderSetInputs();
 buildPatternControls();
 var t6Toggle=get('s789Transition6Enabled');if(t6Toggle){try{var t6Saved=localStorage.getItem(T6_KEY);t6Toggle.checked=t6Saved===null?true:t6Saved==='1'}catch(_){t6Toggle.checked=true}updateRuleSummary();t6Toggle.onchange=function(){try{localStorage.setItem(T6_KEY,this.checked?'1':'0')}catch(_){}nowBaseKey='';if(historyRows.length&&validPairInputsPresent())preview();else resetMetrics();updateInputs();setStatus('六位置对低频转移规则已'+(this.checked?'启用':'关闭')+'，已重新应用到10套排码。','ok')}}
 get('s789SumMin').onchange=saveFilterSettings;get('s789SumMax').onchange=saveFilterSettings;if(get('s789RecentN'))get('s789RecentN').onchange=saveFilterSettings;
 document.querySelectorAll('#s789OddPatterns input,#s789BigPatterns input').forEach(function(x){x.onchange=saveFilterSettings});
 get('s789ResetFilters').onclick=resetFilterSettings;
 initNumbers();
 get('s789Preview').onclick=preview;
  var rc=get('s789RandomSetCount'),rb=get('s789RandomSets'),ab=get('s789SelectAllSets');
  function randomLabel(){var out=get('s789RandomSetResult');if(out)out.textContent='当前选中：'+selectedSetIndices.map(function(i){return '第'+(i+1)+'套'}).join('、')+'。复制、下载和回测按选中套数执行。'}
  if(rb)rb.onclick=function(){var n=Number(rc.value);if(!Number.isInteger(n)||n<1||n>10){setStatus('随机抽取套数须为1–10。','error');return}var pool=SETS.map(function(s,i){return s.digits.every(function(v){return v.length>0})?i:-1}).filter(function(i){return i>=0});if(n>pool.length){setStatus('目前只有'+pool.length+'套已完整填写四个位置，无法随机抽取'+n+'套。','error');return}for(var k=pool.length-1;k>0;k--){var j=Math.floor(Math.random()*(k+1)),tmp=pool[k];pool[k]=pool[j];pool[j]=tmp}selectedSetIndices=pool.slice(0,n).sort(function(x,y){return x-y});randomLabel();batchIndex=0;refreshBatches();if(historyRows.length&&validPairInputsPresent())preview();setStatus('已随机抽取'+n+'套：'+selectedSetIndices.map(function(i){return '第'+(i+1)+'套'}).join('、'),'ok')};
  if(ab)ab.onclick=function(){selectedSetIndices=SETS.map(function(s,i){return s.digits.every(function(v){return v.length>0})?i:-1}).filter(function(i){return i>=0});randomLabel();batchIndex=0;refreshBatches();if(historyRows.length&&validPairInputsPresent())preview()};
  randomLabel();
 get('s789Save').onclick=savePick;
 get('s789Download').onclick=function(){try{makeDownload('观数知微_当前选中10套_'+currentIssue()+'.txt',buildTicketText(),'text/plain;charset=utf-8');setStatus('号码TXT已经生成。','ok')}catch(e){setStatus(e.message,'error')}};
 
 get('s789Copy').onclick=function(){try{copyText(buildTicketText()).then(function(){setStatus('当前选中号码已复制到剪贴板。','ok')}).catch(function(){setStatus('复制受浏览器限制，请使用下载TXT。','error')})}catch(e){setStatus(e.message,'error')}};
 for(var bi=0;bi<7;bi++){
  (function(j){var btn=get('s789Batch'+j);if(btn)btn.onclick=function(){batchIndex=j;refreshBatches()}})(bi);
 }
 get('s789BatchCopy').onclick=function(){
  if(!nowPools)return;
  var seg=batchSlice(batchIndex);
  copyText(seg.items.map(pad).join(' ')).then(function(){get('s789BatchInfo').textContent='第'+(batchIndex+1)+'段已复制 · '+nfmt(seg.items.length)+'注（总数'+nfmt(seg.total)+'注，当前选中套不去重）'}).catch(function(){get('s789BatchInfo').textContent='自动复制被限制，可长按下方号码复制';get('s789BatchText').focus();get('s789BatchText').select()});
 };
 for(var pi=0;pi<10;pi++)(function(i){var el=get('s789Digit'+i);if(el)el.onchange=function(){nowPools=null;resetMetrics()}})(pi);
 get('s789RunBack').onclick=runBacktest;
 var seedInput=get('s789RandomSeed'),reroll=get('s789Reroll'),modeSelect=get('s789BackMode');
 if(seedInput&&reroll&&modeSelect){
  try{var lastSeed=localStorage.getItem('gszw-s789-safe-random-seed-v1');if(lastSeed&&Number(lastSeed)>0)seedInput.value=lastSeed}catch(_){}
  function refreshMode(){var show=modeSelect.value==='safe-random';get('s789RandomControls').style.display=show?'flex':'none';}
  seedInput.onchange=function(){try{localStorage.setItem('gszw-s789-safe-random-seed-v1',String(this.value))}catch(_){}};
  reroll.onclick=function(){
   var x=Number(seedInput.value);if(!Number.isSafeInteger(x)||x<1||x>4294967295)x=20261123;
   seedInput.value=String(x===4294967295?1:x+1);
   seedInput.onchange();
   runBacktest();
  };
  modeSelect.onchange=refreshMode;refreshMode();
 }

 var budget=get('s789Budget');if(budget){try{var old=localStorage.getItem('gszw-s789-budget-v1');if(old!==null&&Number(old)>0)budget.value=old}catch(_){}budget.onchange=function(){try{localStorage.setItem('gszw-s789-budget-v1',String(this.value))}catch(_){}updateBudget()}}
 get('s789Export').onclick=exportRecords;
 get('s789Import').onclick=function(){get('s789ImportFile').click()};
 get('s789ImportFile').onchange=function(){if(this.files&&this.files[0])importRecords(this.files[0]);this.value=''};
 window.Strategy789={onHistoryChange:onHistoryChange,runEngineSelfTest:engineSelfTest,runEngineBenchmark:engineBenchmark};
 try{if(typeof history!=='undefined'&&Array.isArray(history))onHistoryChange(history,typeof autoMeta!=='undefined'?autoMeta:null)}catch(e){setStatus('等待网站历史数据：'+e.message,'error')}
}


/* v14: five pairs, each built from two independent digit selectors. */
function validPairs(){var pairs=[],seen=new Set();for(var i=0;i<5;i++){var a=get('s789Digit'+(i*2)).value,b=get('s789Digit'+(i*2+1)).value;if(a===''&&b==='')continue;if(a===''||b==='')throw Error('第'+(i+1)+'组请把两个数字都选好，或两个都留空。');if(a===b)throw Error('第'+(i+1)+'组不能选择相同数字。');var p=a+b,key=p.split('').sort().join('');if(seen.has(key))throw Error('第'+(i+1)+'组对数重复。');seen.add(key);pairs.push(p)}if(!pairs.length)throw Error('请至少填写一组对数。');return pairs}
function validPairInputsPresent(){return Array.from({length:5},function(_,i){return get('s789Digit'+(i*2))}).some(function(el){return el&&el.value!==''})}
function updateInputs(){var locked=recordForIndex(historyRows.length),fields=Array.from({length:10},function(_,i){return get('s789Digit'+i)}),pairs=locked?(locked.pairs||[locked.pairA,locked.pairB].filter(Boolean)):[];fields.forEach(function(el,i){if(el){var pair=pairs[Math.floor(i/2)]||'';el.value=pair?pair[i%2]:'';el.disabled=!!locked}});if(locked&&Array.isArray(locked.selectedSetIndices))selectedSetIndices=locked.selectedSetIndices.slice();get('s789Issue').textContent=currentIssue();get('s789HistoryInfo').textContent='10套自主输入 · 排除最近'+(currentFilterSettings().recentN||0)+'期'+(transitionEnabled()?' · 六位置低频转移已启用':'')+' · 当前已载入'+nfmt(historyRows.length)+'期开奖 · 最新前四位'+(historyRows[historyRows.length-1]||'----');get('s789Save').disabled=!!locked;if(locked){setStatus('本期已锁定对数：'+pairs.map(function(p){return p[0]+'-'+p[1]}).join('、')+'。开奖后按保存的号码快照核对。','ok');preview()}else{setStatus('最多填写5组对数；已填写的每一组都会参与排除。计算后可保存本期。');resetMetrics()}}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();