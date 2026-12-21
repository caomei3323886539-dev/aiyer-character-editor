(()=>{'use strict';
const C=window.AstralPortraitCombat,T=window.AstralPortraitTeam,X=window.AstralPortraitElements,V=window.AstralBattleVfx,A=window.AstralBattleCinematic;
const E={...C,...Object.fromEntries(['actor','reason','available','step','preview'].map(k=>[k,(s,...args)=>(s?.team?T:C)[k](s,...args)]))};
const ELEMENTS=['火','水','风','雷','冰','草','地','光','暗','空数'];
const COLORS=['#efb0a4','#91c7ef','#8bd5d1','#bdabe7','#a7ddf4','#a7d6a1','#cbb695','#f1d999','#a89ac7','#a7bdec'];
let cleanup=null,iconPromise=null;
function icons(){return iconPromise||(iconPromise=fetch('assets/astral-element-skill-art.json').then(r=>{if(!r.ok)throw Error('icons');return r.json()}).then(x=>x.icons||{}).catch(()=>{iconPromise=null;return {}}))}
function unmount(){if(cleanup)cleanup();cleanup=null}
function mount(root,{read,leave,autoStart=true,stageTitle='模拟作战',initialRole,lockRole=false,portrait=c=>c?.portrait,encounter=null,partyMode=false,official=false,onResult=null}){
unmount();root.replaceChildren();root.classList.add('apb-workspace');
const el=(tag,txt,parent,cls)=>{const n=document.createElement(tag);if(txt!==null)n.textContent=txt;if(cls)n.className=cls;if(parent)parent.append(n);return n};
const btn=(txt,parent,fn)=>{const b=el('button',txt,parent);b.type='button';b.onclick=fn;return b};
const img=(src,parent,cls)=>{const n=el('img',null,parent,cls);n.alt='';n.draggable=false;if(src)n.src=src;return n};
const safeImage=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(s);
const nm=c=>String(c?.characterType==='companion'?c.companionProfile472?.name||c.name||'未命名角色':c?.name||'未命名角色');
const element=c=>{let e=String(c?.characterType==='companion'?c.companionProfile472?.element||c.element||'':c?.element||c?.attribute||'').trim().replace(/元素$/,'');if(e==='木')e='草';return ELEMENTS.includes(e)?e:''};
const iceArt='assets/character/hunt/training-sentinel.png';
let enemyAffinity=ELEMENTS.includes(encounter?.enemyElement)?encounter.enemyElement:'';
const enemyMeta=encounter?X.encounter(enemyAffinity,encounter.resistance):null;
const enemyDefs=()=>encounter?.enemies?.map(e=>{const skill=(name,percent,cost,cooldown)=>({name,enabled:true,cost,cooldown,minAction:1,effects:[{type:'damage',stat:'attack',percent,element:'innate'}]});return {name:e.name,base:e.base,boss:e.boss,enemyAI:!encounter.training,elemental:X.encounter(e.element,e.resistance),config:encounter.training?null:{skills:[skill('晶刃冲击',100,0,0),skill('冰晶突袭',170,20,2),{enabled:false,issues:['未配置']},skill('星轨崩鸣',250,40,3)],regen:10}}})||[{name:'训练魔物',base:{hp:7000,mp:100,attack:650,defense:250,speed:95},elemental:enemyMeta}];
const meta=(c,snap)=>c?X.archive(c,snap,official&&c.revision===2?undefined:window.aiyerSettlement350):encounter?X.encounter('火'):null;
const badgeSrc=e=>'assets/elements/'+encodeURIComponent(e)+'.webp';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let state=null,chosen=null,affinity='',shownAlly=null,shownEnemy=null,attempt='',receipt=null,disposed=false,busy=false,epoch=0,timer=null,wake=null,artRevision=0,vfx=null,cinematic=null,fxMode='normal';
const custom=[null,null],urls=new Set(),cards=[],cinematicArt=new Map();
let elapsed=0,clockStart=null,clockPulse=null;
function paintClock(){
 const seconds=Math.floor((elapsed+(clockStart===null?0:performance.now()-clockStart))/1000);
 clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
function pauseClock(){
 if(clockStart!==null){elapsed+=performance.now()-clockStart;clockStart=null;}
 if(clockPulse!==null){clearInterval(clockPulse);clockPulse=null;}
 paintClock();
}
function syncClock(){
 if(disposed||document.hidden||!state||state.result){pauseClock();return;}
 if(clockStart===null){clockStart=performance.now();clockPulse=setInterval(paintClock,200);}
 paintClock();
}
function resumeHidden(){syncClock();if(document.hidden){vfx?.clear();window.AstralTouch?.stopBattle?.();if(timer!==null){clearTimeout(timer);timer=null;const r=wake;wake=null;r?.(!disposed)}}}
function stop(){epoch++;busy=false;cinematic?.cancel();vfx?.clear();window.AstralTouch?.stopBattle?.();if(timer!==null)clearTimeout(timer);timer=null;if(wake){const r=wake;wake=null;r(false)}for(const c of cards){c.visual.classList.remove('apb-strike','apb-hit');c.damage.hidden=true}}
function wait(ms,token){if(disposed||token!==epoch)return Promise.resolve(false);if(ms<=0||reduced.matches||document.hidden)return Promise.resolve(true);return new Promise(resolve=>{wake=resolve;timer=setTimeout(()=>{timer=null;wake=null;resolve(!disposed&&token===epoch)},ms)})}
cleanup=()=>{disposed=true;stop();pauseClock();document.removeEventListener('visibilitychange',resumeHidden);for(const u of urls)URL.revokeObjectURL(u);urls.clear();vfx?.destroy();cinematic?.destroy();cinematicArt.clear();root.replaceChildren()};
const panel=el('section',null,root,'apb-panel'+(encounter?' apb-hunt':''));
const top=el('div',null,panel,'apb-top');
const stage=el('div',null,top,'apb-stage');
el('small',encounter?'讨伐 / '+encounter.id:'TRAINING · APB 1.0 RC1',stage);el('strong',stageTitle,stage);
const timeline=el('div',null,top,'apb-timeline');timeline.setAttribute('aria-label','预计行动顺序');
const topRight=el('div',null,top,'apb-top-right');
const turn=el('div','行动 0',topRight,'apb-turn');
const tools=encounter?el('details',null,topRight,'apb-tools'):null;
if(tools)el('summary','战斗选项',tools);
const board=el('div',null,panel,'apb-board');
function createCard(side){
 const card=el('div',null,board,'apb-card '+side);
 const visual=el('div',null,card,'apb-visual');
 if(encounter)img('assets/character/hunt/'+(side==='ally'?'void':'ice')+'-orbit.png',visual,'apb-orbit');
 const picture=img('',visual,'apb-portrait');picture.hidden=true;
 const empty=el('div','未载入立绘',visual,'apb-empty');
 const glyph=img('',visual,'apb-glyph');glyph.hidden=true;
 const damage=el('div','',visual,'apb-damage');damage.hidden=true;damage.setAttribute('aria-hidden','true');
 const title=el('div',null,card,'apb-cardtitle');const badge=el('small',side==='ally'?'我方':'敌方',visual);const label=el('strong','',title);const role=el('small','',title);
 const stats=el('div',null,card,'apb-stats');
 function meter(k){const row=el('div',null,stats,'apb-meter '+k.toLowerCase());el('span',k,row);const prog=el('progress',null,row);prog.setAttribute('aria-label',k);const value=el('small','',row);return {prog,value}}
 return {card,visual,picture,empty,glyph,damage,badge,label,role,hp:meter('HP'),mp:meter('MP'),status:el('small','',stats,'apb-unit-status')};
}
cards.push(createCard('ally'));
const partyStrip=el('div',null,cards[0].card,'apb-party-strip');partyStrip.hidden=!partyMode;
const center=el('section',null,board,'apb-center');
const clockRow=el('div',null,center,'apb-clock');el('span','战斗时间',clockRow);
const clock=el('strong','00:00',clockRow);
document.addEventListener('visibilitychange',resumeHidden);
const dial=el('div',null,center,'apb-dial');el('small','ASTRAL BATTLE',dial,'apb-brand');
const active=el('strong','等待行动',dial,'apb-active');
const log=el('div','请选择出战角色。',center,'apb-log');log.setAttribute('role','status');log.setAttribute('aria-live','polite');
const options=tools?el('div',null,tools,'apb-options'):center;
const modeRow=el('label','战斗演出',options,'apb-vfx-mode');const modeSelect=el('select',null,modeRow);modeSelect.setAttribute('aria-label','战斗演出模式');for(const [label,value] of [['标准 ×1','normal'],['快速 ×2','fast'],['简化演出','simple']])modeSelect.add(new Option(label,value));modeSelect.onchange=()=>{fxMode=modeSelect.value};
const pick=el('div',null,options,'apb-pick');const select=el('select',null,pick);select.setAttribute('aria-label','出战角色');
const list=read(),portraits=list.map(c=>{try{const p=official?(c.battlePortrait||portrait(c)):portrait(c);return safeImage(p)?p:''}catch{return ''}});if(!official)select.add(new Option('训练角色（测试属性）','demo'));list.forEach((c,i)=>select.add(new Option(nm(c),String(i))));
if(initialRole!=null)select.value=initialRole;
select.hidden=lockRole;
const hint=el('small',official?'正式角色 · 讨伐演练':'训练战 · 技能数值为测试配置 · 不写入档案',options,'apb-note');
cards.push(createCard('enemy'));const enemyStrip=el('div',null,cards[1].card,'apb-enemy-strip');enemyStrip.hidden=true;vfx=V?.mount(board)||null;cinematic=A?.mount(document)||null;
const picker=el('input',null,official?null:center);picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.hidden=true;
let uploadSide=0,uploadActor='';const actorKey=c=>c&&typeof c.id==='string'&&c.id?c.id:c?'': '__training__';
const uploads=el('div',null,official?null:options,'apb-uploads');
for(const [i,t] of ['我方卡面','敌方卡面'].entries()){if(partyMode&&i===0)continue;btn('导入'+t,uploads,()=>{uploadSide=i;picker.click()});}
const resetArt=btn('恢复默认卡面',uploads,()=>{for(let i=0;i<2;i++)clearCustom(i);refreshArt()});
const aceOptions=el('details',null,official?null:options,'apb-rules');el('summary','专属绝招原画（本场临时）',aceOptions);const acePick=el('select',null,aceOptions);acePick.setAttribute('aria-label','绝招原画所属角色');if(!partyMode)acePick.add(new Option('训练角色','-1'));list.forEach((c,i)=>acePick.add(new Option(nm(c),String(i))));const selectedAce=()=>Number(acePick.value)===-1?'__training__':actorKey(list[Number(acePick.value)]);const aceImport=btn('导入16:9绝招原画',aceOptions,()=>{uploadActor=selectedAce();if(!uploadActor){hint.textContent='该档案没有稳定角色ID，无法绑定专属原画。';return}uploadSide=2;picker.click()});const aceReset=btn('清除该角色临时原画',aceOptions,()=>{const key=selectedAce(),u=cinematicArt.get(key);if(u){URL.revokeObjectURL(u);urls.delete(u);cinematicArt.delete(key)}hint.textContent='已恢复该角色默认绝招演出。'});
const restart=btn('开始 / 重新挑战',pick,start);const resultBox=el('dialog',null,panel,'apb-hunt-result');
resultBox.hidden=true;
resultBox.setAttribute('aria-labelledby','apb-result-title');
resultBox.addEventListener('cancel',event=>event.preventDefault());
const resultHero=el('div',null,resultBox,'apb-result-hero');
const resultTitle=el('strong','',resultHero,'apb-result-title');
resultTitle.id='apb-result-title';
el('small',encounter?encounter.id+'　'+stageTitle:stageTitle,resultHero);
const resultBody=el('div',null,resultBox,'apb-result-body');
const resultStats=el('div',null,resultBody,'apb-result-stats');
const resultValues=['战斗用时','行动次数','存活队员'].map(label=>{
 const stat=el('div',null,resultStats);
 el('small',label,stat);
 return el('b','—',stat);
});
const resultText=el('p','',resultBody,'apb-result-note');
const resultActions=el('footer',null,resultBody,'apb-result-actions');
const retrySave=btn('重试保存',resultActions,()=>{if(receipt){receipt.retry();renderResult()}});
retrySave.hidden=true;
const resultRestart=btn('重新挑战',resultActions,start);
const resultLeave=btn('返回编队',resultActions,()=>leave());
resultLeave.setAttribute('aria-label','返回编队');
const pass=btn('待机',encounter?center:pick,()=>play(-1));pass.className='apb-pass';pass.hidden=true;const rules=el('details',null,options,'apb-rules');el('summary','技能接入详情',rules);const rulesText=el('div',null,rules);
const commands=el('footer',null,panel,'apb-commands');commands.setAttribute('aria-label','战斗指令');
const actions=el('div',null,commands,'apb-actions');
if(encounter)commands.append(pass);
const buttons=E.skills.map((k,i)=>{const b=btn(null,actions,()=>play(i));const art=img('assets/interaction/'+(i===0?'combat':'skills')+'.png',b,'apb-skill-art');const detail=el('span',null,b);const title=el('strong',k.name,detail);const cost=el('small','',detail);return {b,art,cost,title}});
function clearCustom(i){if(custom[i]){URL.revokeObjectURL(custom[i]);urls.delete(custom[i]);custom[i]=null}}
function setPicture(c,src){if((c.picture.getAttribute('src')||'')===src)return;c.picture.onload=null;c.picture.onerror=null;c.picture.hidden=true;c.empty.hidden=false;c.picture.removeAttribute('src');if(!src)return;c.picture.onload=()=>{if(!disposed){c.picture.hidden=false;c.empty.hidden=true;if(!busy)draw()}};c.picture.onerror=()=>{c.picture.hidden=true;c.empty.hidden=false};c.picture.src=src}
function refreshArt(){
 const c=cards[0],e=cards[1];let source='';try{source=chosen?portrait(chosen):''}catch{}
 setPicture(c,custom[0]||(safeImage(source)?source:''));
 setPicture(e,custom[1]||(encounter?iceArt:''));c.empty.textContent=chosen?'未载入角色立绘':'训练角色';e.empty.textContent=state?.enemy?.name||'训练魔物';
 e.glyph.hidden=!enemyAffinity;if(enemyAffinity)e.glyph.src=badgeSrc(enemyAffinity);
 c.role.textContent=affinity;e.role.textContent=enemyAffinity;
 c.card.style.setProperty('--apb-element',COLORS[ELEMENTS.indexOf(affinity)]||'#a9c9ed');
 c.glyph.hidden=!affinity;if(affinity)c.glyph.src='assets/elements/'+encodeURIComponent(affinity)+'.webp';else c.glyph.removeAttribute('src');
 const revision=++artRevision;buttons.forEach(({art},i)=>art.src='assets/interaction/'+(i===0?'combat':'skills')+'.png');
 if(affinity)icons().then(all=>{if(disposed||revision!==artRevision)return;buttons.forEach(({art},i)=>{const v=all[affinity]?.[i];if(safeImage(v))art.src=v})});
}
picker.onchange=()=>{const file=picker.files?.[0],i=uploadSide,key=uploadActor;picker.value='';if(!file)return;if(file.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){hint.textContent='请选择不超过12 MB的PNG、JPEG或WebP。';return}const u=URL.createObjectURL(file);urls.add(u);const probe=new Image();probe.onload=()=>{if(disposed){URL.revokeObjectURL(u);urls.delete(u);return}if(probe.naturalWidth*probe.naturalHeight>12000000||Math.max(probe.naturalWidth,probe.naturalHeight)>4096){URL.revokeObjectURL(u);urls.delete(u);hint.textContent='卡面尺寸超出安全上限，请缩小至4096像素以内。';return}if(i===2){const ratio=probe.naturalWidth/probe.naturalHeight;if(Math.abs(ratio-16/9)>.1||!key){URL.revokeObjectURL(u);urls.delete(u);hint.textContent='专属绝招原画需采用16:9横版构图。';return}const old=cinematicArt.get(key);if(old){URL.revokeObjectURL(old);urls.delete(old)}cinematicArt.set(key,u);hint.textContent='已绑定本场专属绝招原画 · 不写入档案。'}else{clearCustom(i);custom[i]=u;refreshArt();hint.textContent='已导入临时卡面 · 退出讨伐后清除 · 原始档案不变。'}};probe.onerror=()=>{URL.revokeObjectURL(u);urls.delete(u);if(!disposed)hint.textContent='无法读取卡面图片。'};probe.src=u};
function refreshControls(){
 buttons.forEach(({b,cost,title},i)=>{const k=state?.skillset[i]||E.skills[i],a=state?.ally;b.disabled=busy||!state||!E.available(state,i);title.textContent=k.name;b.title=k.enabled===false?k.issues.join('；'):state?E.reason(state,i)||k.name:k.name;cost.textContent=(k.generic?'通用 · ':'')+(k.enabled===false?'待确认':a?.cd[i]>0?'冷却 '+a.cd[i]+' 行动':!state?.profile&&i===2&&!a?.chain?'等待衍生条件':state?.profile&&a.actions+1<k.minAction?'第'+k.minAction+'次行动':(state?C.cost(state,i):k.cost)+' MP')});pass.hidden=!state?.profile;pass.disabled=busy||!state||!E.available(state,-1);
 restart.disabled=busy||!!receipt?.status().error;resultRestart.disabled=busy||!!receipt?.status().error;resultLeave.disabled=busy;retrySave.disabled=busy;acePick.disabled=busy;aceImport.disabled=busy;aceReset.disabled=busy;modeSelect.disabled=busy;select.disabled=busy||lockRole;uploads.querySelectorAll('button').forEach(b=>b.disabled=busy)
}
function renderResult(){if(!state?.result||!encounter)return;resultBox.hidden=false;resultBox.dataset.outcome=state.result;if(!resultBox.open)resultBox.showModal();resultTitle.textContent={win:'战斗胜利',lose:'战斗失败',draw:'达到行动上限'}[state.result];const r=receipt?.status(),a=r?.answer;retrySave.hidden=!r?.error;
 resultText.textContent=r?.error?'本地记录写入失败，未确认奖励：'+r.error:state.result==='lose'?'队伍全员战斗不能。可调整阵容或重新挑战。':a?(a.first?'首次通关':'本次无新增首通奖励')+' · 讨伐凭证 +'+a.reward:'本次没有本地奖励记录';
 resultValues[0].textContent=clock.textContent;
 resultValues[1].textContent=state.turn;
 resultValues[2].textContent=state.team?state.allies.filter(u=>u.hp>0).length+' / '+state.allies.length:(state.ally.hp>0?'1 / 1':'0 / 1');
 refreshControls();
}
function settleResult(){if(!state?.result||!encounter)return;if(receipt&&!receipt.status().payload)receipt.submit({result:state.result,turns:state.turn,at:new Date().toISOString()});renderResult()}
function draw(){
 syncClock();if(!state){enemyStrip.hidden=true;partyStrip.replaceChildren();refreshControls();return}
 if(state.team){const id=state.ally.id;if(shownAlly!==id){shownAlly=id;chosen=list[state.ally.index];affinity=element(chosen);cards[0].label.textContent=state.ally.name;refreshArt()}
 partyStrip.replaceChildren();state.allies.forEach(u=>{const item=el('div',null,partyStrip,'apb-party-member'+(u.id===state.ally.id?' is-current':'')+(u.hp<=0?' is-down':''));item.dataset.unitId=u.id;const p=portraits[u.index];if(p)img(p,item,'apb-party-avatar');const detail=el('span',null,item);el('strong',u.name,detail);el('small',u.hp<=0?'战斗不能':'HP '+Math.round(u.hp)+' / '+Math.round(u.maxHp)+(u.shield?' · 盾 '+Math.round(u.shield):''),detail);});}
 if(state.team){if(shownEnemy!==state.enemy.id){shownEnemy=state.enemy.id;enemyAffinity=state.enemy.elemental?.element||'';cards[1].label.textContent=state.enemy.name;refreshArt()}enemyStrip.hidden=state.enemies.length<=1;enemyStrip.replaceChildren();if(!enemyStrip.hidden)state.enemies.forEach(u=>{const b=btn(u.name+' · '+(u.hp<=0?'战斗不能':'HP '+Math.round(u.hp)),enemyStrip,()=>{if(!busy){state=T.selectTarget(state,u.id);draw()}});b.disabled=busy||!!state.result||u.hp<=0||E.actor(state)!=='ally';b.setAttribute('aria-pressed',String(u.id===state.enemy.id))})}
 const us=[state.ally,state.enemy];cards.forEach((c,i)=>{const u=us[i];for(const [k,max] of [['hp','maxHp'],['mp','maxMp']]){c[k].prog.max=Math.max(1,u[max]);c[k].prog.value=u[k];c[k].value.textContent=Math.round(u[k])+'/'+Math.round(u[max])}c.status.textContent=[u.slaytiaResonance?'空域共鸣':'',...Object.values(u.slaytiaRifts||{}).map(m=>'空域裂痕 '+m.stacks+'/5 · '+m.remaining+' 回合'),u.shield?'护盾 '+Math.round(u.shield):'',...u.buffs.map(b=>(b.stat==='attack'?'攻击':'防御')+' +'+b.percent+'% / '+b.remaining+'行动')].filter(Boolean).join(' · ');c.card.classList.toggle('is-active',!state.result&&E.actor(state)===(i===0?'ally':'enemy'));c.card.classList.toggle('is-defeated',u.hp<=0)});
 timeline.replaceChildren();
 if(encounter&&!state.result)el('span','行动顺序',timeline,'apb-order-label');
 if(!state.result)(state.team?T.order(state,encounter?3:6):E.preview(state,encounter?3:6).map(side=>({side}))).forEach((entry,i)=>{const side=entry.side;
   const c=cards[side==='ally'?0:1],label=side==='ally'?'我方':'敌方',aff=side==='ally'?affinity:enemyAffinity;
   const item=el('span',null,timeline,'apb-order '+side+(i===0?' now':''));
   item.title=entry.name||c.label.textContent;
   if(i===0)item.setAttribute('aria-current','step');
   const actualAff=state.team?(side==='ally'?element(list[entry.index]):state.enemies[entry.index]?.elemental?.element):aff;if(actualAff)img(badgeSrc(actualAff),item);
   el('strong',label+(entry.name?' '+entry.name:''),item);
   if(i===0)el('small','当前',item);
 });
 turn.textContent='行动 '+state.turn;active.textContent=state.result?{win:'战斗胜利',lose:'战斗失败',draw:'达到行动上限'}[state.result]:(E.actor(state)==='ally'?'我方行动':'敌方行动');
 log.replaceChildren();state.log.slice(-3).forEach(x=>el('p',(x.actorName|| (x.side==='ally'?'我方':'敌方'))+' · '+x.skill+' '+[x.damage?'伤害 '+x.damage:'',x.elemental?.element?x.elemental.element+'元素 · 抗性 '+Number(x.elemental.effectiveResistance.toFixed(2))+'%':'',x.elemental?.critical?'暴击':'',x.elemental?.element&&x.elemental.resistance<0?'弱点命中':'',x.absorbed?'护盾吸收 '+x.absorbed:'',x.heal?'治疗 +'+x.heal:'',x.shield?'护盾 +'+x.shield:'',x.manaGain?'回魔 +'+Number(x.manaGain.toFixed(2)):'',x.hpCost?'生命消耗 '+x.hpCost:'',x.buffs?.length?'属性增益':'',x.support?.filter(e=>e.id&&e.id!==x.actorId).map(e=>e.name+' '+({heal:'治疗',shield:'护盾',manaGain:'回魔',buff:'增益'}[e.type]||e.type)+' +'+Number(e.amount.toFixed(2))).join('、'),x.triggers?.length?'联动：'+x.triggers.join('、'):''].filter(Boolean).join(' / '),log));if(!state.log.length)el('p','✦ 选择一项战斗指令',log);
 refreshControls();if(!busy)settleResult()
}
async function one(i,token){
 if(disposed||token!==epoch||!state||state.result)return false;
 const side=E.actor(state),idx=side==='ally'?0:1,attacker=cards[idx],target=cards[1-idx],before=state;
 // Calculate exactly one action. Presentation never rerolls or recalculates it.
 const next=E.step(before,i),event=next.log.at(-1),p=V.plan(event.slot??i,event,fxMode,reduced.matches||document.hidden);
 if(i===3&&side==='ally'&&cinematic){const key=actorKey(chosen),src=attacker.picture.hidden?'':attacker.picture.getAttribute('src')||'';const outcome=await cinematic.play({slot:i,side,mode:fxMode,reduced:reduced.matches,characterId:key,name:attacker.label.textContent,skill:event.skill,element:event.elemental?.element||affinity,portrait:src,temporaryScene:cinematicArt.get(key)||''});if(outcome==='cancelled'||disposed||token!==epoch)return false}
 const id=vfx?.begin(p,attacker.visual,target.visual);
 if(!p.simple&&p.attack)attacker.visual.classList.add('apb-strike');
 panel.style.setProperty('--apb-feedback-ms',Math.max(1,p.recover)+'ms');
 try{
  if(!await wait(p.prepare,token))return false;
  state=next;if(state.result){syncClock();settleResult()}if(!state.team)draw();
  const find=id=>id===before.ally.id?cards[0].visual:Array.from(partyStrip.children).find(el=>el.dataset.unitId===id);
  vfx?.impact(p,id,attacker.visual,target.visual,find);
  if(p.sound&&!document.hidden)window.AstralTouch?.play(p.sound,()=>!disposed&&token===epoch&&(!vfx||vfx.current(id)));
  if(!p.simple&&(event.damage||event.absorbed||event.elemental)){target.visual.classList.add('apb-hit');target.damage.textContent=(p.critical?'暴击 ':'')+(p.weak?'弱点 ':'')+(event.damage?'−'+event.damage:event.absorbed?'护盾吸收':'0');target.damage.hidden=false}
  if(!p.simple&&(event.heal||event.shield||event.buffs?.length)){attacker.damage.textContent=event.support?.some(e=>e.id&&e.id!==event.actorId)?'队伍支援':event.heal?'+'+event.heal:event.shield?'护盾 +'+event.shield:'属性提升';attacker.damage.hidden=false}
  if(!await wait(p.recover,token))return false;
  return true;
 }finally{if(!disposed&&token===epoch){attacker.visual.classList.remove('apb-strike');target.visual.classList.remove('apb-hit');target.damage.hidden=true;attacker.damage.hidden=true;vfx?.clear();draw()}}
}
async function enemies(token){while(!disposed&&token===epoch&&state&&!state.result&&E.actor(state)==='enemy'){if(!await one(0,token))break}}
async function play(i){if(disposed||busy||!state||!E.available(state,i))return;busy=true;const token=epoch;refreshControls();try{if(await one(i,token))await enemies(token)}catch(e){if(!disposed&&token===epoch)hint.textContent='战斗操作失败：'+e.message}finally{if(!disposed&&token===epoch){busy=false;draw()}}}
function battleSnapshot(c){
 if(official&&!window.AstralPlayerRoster?.canBattle(c))throw Error('角色未获得正式出战授权');
 return (official&&window.AstralPlayerRoster.battleSnapshot(c))||window.aiyerSettlement350.snapshot(c);
}
function battleConfig(c,snapshot){
 const skills=window.AstralPortraitSkills;
 if(official)return skills.compile(c,snapshot);
 return encounter?skills.compileHunt(c,snapshot,C.skills):skills.compile(c,snapshot);
}
async function start(){if(disposed||busy||receipt?.status().error)return;stop();pauseClock();elapsed=0;paintClock();if(tools)tools.open=false;const token=epoch;state=null;attempt=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);if(resultBox.open)resultBox.close();receipt=encounter&&onResult?window.AstralHuntProgress.receipt(onResult,attempt):null;resultBox.hidden=true;retrySave.hidden=true;enemyStrip.hidden=true;shownEnemy=null;try{const next=select.value==='demo'?null:list[Number(select.value)];if(next!==chosen)clearCustom(0);chosen=next;affinity=element(chosen)||(!chosen&&encounter?'火':'');const snapshot=chosen?battleSnapshot(chosen):null;const base=snapshot?snapshot.base:{hp:6000,mp:100,attack:1200,defense:300,speed:120};const cfg=chosen?battleConfig(chosen,snapshot):null;rulesText.replaceChildren();if(cfg){cfg.skills.forEach(k=>el('p',k.slot+' · '+k.name+'：'+(k.enabled?k.source+' / '+k.cost+' MP / 冷却 '+k.cooldown:k.issues.join('；')),rulesText));el('p','每次自身行动回魔：'+cfg.regen+'（'+cfg.regenSource+'）',rulesText);cfg.warnings.forEach(v=>el('p',v,rulesText));cfg.synergy?.pending.forEach(v=>el('p',v,rulesText));}else el('p','训练角色使用演示技能与衍生条件。',rulesText);if(partyMode){const defs=list.map(c=>{const snap=c===chosen?snapshot:battleSnapshot(c);return {name:nm(c),base:snap.base,config:battleConfig(c,snap),elemental:meta(c,snap)}});state=T.create(defs,enemyDefs());rulesText.replaceChildren();defs.forEach(d=>{el('strong',d.name,rulesText);d.config.skills.forEach(k=>el('p',k.slot+' · '+k.name+'：'+(k.enabled?k.source+' / '+k.cost+' MP / 冷却 '+k.cooldown:k.issues.join('；')),rulesText));el('p','每次自身行动基础回魔：'+d.config.regen,rulesText);el('p','已确认动态天赋 '+d.config.synergy.talents.length+' · 武器触发规则 '+d.config.synergy.weapon.rules.length,rulesText);d.config.synergy.pending.forEach(v=>el('p',v,rulesText))});shownAlly=null;}else state=E.create(base,{hp:7000,mp:100,attack:650,defense:250,speed:95},cfg,{ally:meta(chosen,snapshot),enemy:enemyMeta});cards[0].label.textContent=chosen?nm(chosen):'训练角色';cards[1].label.textContent=state.enemy.name||'训练魔物';cards[0].badge.textContent='我方 · 出战';cards[1].badge.textContent=encounter?'敌方 · 训练投影':'敌方';refreshArt();hint.textContent=partyMode?list.length+' 名角色出战 · '+state.enemies.length+' 名敌方 · 讨伐进度独立保存':cfg?'档案技能 '+cfg.skills.filter(k=>k.enabled).length+'/4 可执行 · 其余待确认 · 训练敌人 · 不写入存档':(encounter?'火元素训练角色与测试技能 · 不写入存档':'训练角色与测试技能 · 不写入存档');rules.open=!encounter&&!!cfg&&cfg.skills.some(k=>!k.enabled);busy=true;draw();await enemies(token)}catch(e){if(!disposed&&token===epoch){state=null;timeline.replaceChildren();active.textContent='无法开始';log.textContent=e.message+(official?'。请返回编队重试。':'。请完善角色属性或选择训练角色。');for(const c of cards){c.card.classList.remove('is-active','is-defeated');c.hp.prog.value=0;c.mp.prog.value=0;c.hp.value.textContent='—';c.mp.value.textContent='—'}}}finally{if(!disposed&&token===epoch){busy=false;draw();refreshControls()}}}
if(autoStart)start();else{active.textContent='选择角色后开始';cards[0].label.textContent='待选择';cards[1].label.textContent='训练魔物';refreshControls();}
}
window.AstralPortraitBattle=Object.freeze({mount,unmount});
})();
