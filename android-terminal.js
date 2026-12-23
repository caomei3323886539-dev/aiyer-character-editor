(()=>{
'use strict';
const t=$('terminal'),base='assets/terminal-atlas/';
let active=false,fromTerminal=false,busy=false;
t.className='terminal-v3';t.hidden=true;t.replaceChildren();
function image(src,fallback,cls){
 const im=new Image();im.alt='';im.className=cls||'';im.decoding='async';
 if(fallback) im.addEventListener('error',()=>{im.src=fallback},{once:true});
 im.src=src;return im;
}
t.append(image('assets/terminal-v3/u-workspace.png','assets/landscape/hall_bg_day.png','u-background'));
const portraitViewport=document.createElement('div');portraitViewport.className='u-portrait-viewport';portraitViewport.append(image('assets/terminal-v2/u-portrait.png',null,'u-person'));t.append(portraitViewport);
const bubble=document.createElement('p');bubble.className='u-readiness';bubble.textContent='舰载系统 U 已就位。';t.append(bubble);
const menu=document.createElement('div');menu.className='u-menu';menu.id='terminalCards';
const cards=document.createElement('div');cards.className='u-card-grid';menu.append(cards);
t.append(menu);document.body.append(t);
function enter(section){if(!active)return;return openWorkspace(section,true)}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function releaseCard(b){if(!b.classList.contains('u-pressed'))return;b.classList.remove('u-pressed');b.classList.add('u-rebound')}
function bindCardFeedback(b){
 b.addEventListener('pointerdown',e=>{if(busy||!e.isPrimary||e.button!==0)return;b.classList.remove('u-rebound');b.classList.add('u-pressed')});
 b.addEventListener('pointerup',()=>releaseCard(b));
 for(const ev of ['pointercancel','pointerleave','lostpointercapture','blur'])b.addEventListener(ev,()=>{b.classList.remove('u-pressed','u-rebound')});
 b.addEventListener('animationend',e=>{if(e.animationName==='uCardRebound')b.classList.remove('u-rebound')});
}
const storyScreen=document.createElement('section');
storyScreen.className='u-story-screen';
storyScreen.hidden=true;
t.append(storyScreen);
const storyArt='assets/story/';
const hall=storyArt+'metatelon-hall.webp';
const chapters=[
 '星桥尽头，大厅的灯一盏盏亮起。U 在接待台唤醒了你的档案，登记完成后，你便可以开始阅读航行记录。',
 'U 展开星图，指出大厅与演练场之间的航路。先确认星桥的通行标记，再把导航数据写入你的个人档案。',
 '星图校验完毕。U 将演练记录与招募指南同步到终端。完成启航准备后，你可以从大厅进入招募。'
];
const collections=[['主线剧情',base+'story.png'],['个人剧情',storyArt+'personal.webp'],['地区剧情',storyArt+'region.webp'],['阵营剧情',storyArt+'faction.webp']];
const episodeTitle=i=>'序章（'+(i+1)+'）';
let page='',volume=0,episode=0,storyStep=null,storyStatus='',storyBusy=false,storyRevision=0;
let chromeTitle;
let bountyTrial=0, bountyDirection=0, bountyTier=0;
let bountyConfig=null, bountyLoading=false, bountyLoadFailed=false;
let bountyAccess=null, bountyBattle=null, bountyPending=null, bountyNotice='', bountyBusy=false, bountyTarget='';
const bountyKeys=[['character_exp','weapon_exp','contract_exp'],['character_ascension','weapon_ascension'],['magic_gear']];
function element(tag,parent,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!==undefined)el.textContent=text;
 parent.append(el);
 return el;
}
function storyButton(parent,label,action,cls){
 const button=element('button',parent,cls,label);
 button.type='button';
 button.onclick=action;
 return button;
}
function cover(parent,src,label,cls=''){
 const card=element('article',parent,'u-story-panel u-story-cover '+cls);
 card.append(image(src));
 element('strong',card,'u-story-caption',label);
 return card;
}
function row(parent,title,status,action,locked=false){
 const button=storyButton(parent,'',action,'u-story-row');
 button.disabled=locked;
 element('strong',button,'',title);
 if(status)element('span',button,'u-story-row-status',status);
 if(!locked)element('span',button,'u-story-chevron','›').setAttribute('aria-hidden','true');
 return button;
}
function setStory(next){
 storyRevision++;
 page=next;
 storyBusy=false;
 storyStatus='';
 storyScreen.hidden=!next;
 menu.hidden=portraitViewport.hidden=bubble.hidden=!!next;
 if(chromeTitle)chromeTitle.textContent={hub:'剧情',commissions:'日常委托',bounty:'大陆悬赏',volumes:'主线剧情',episodes:'序章',reader:episodeTitle(episode)}[next]||'U 终端';
 renderStory();
}
function renderHub(){
 const grid=element('div',storyScreen,'u-story-hub');
 collections.forEach(([title,src],i)=>{
  const card=storyButton(grid,'',()=>{
   if(i===0){volume=0;setStory('volumes');return}
   window.AstralMessage?.notice('暂无开放内容。',{title});
  },'u-story-panel u-story-card');
  card.append(image(src));
  const caption=element('span',card,'u-story-caption',title);
  if(i===0)element('small',caption,'','序章');
  element('span',caption,'u-story-chevron','›').setAttribute('aria-hidden','true');
 });
}
function renderVolumes(){
 const gallery=element('section',storyScreen,'u-story-gallery');
 const track=element('div',gallery,'u-story-track');
 track.tabIndex=0;
 track.setAttribute('aria-label','横向滑动选择大章');
 const cards=[cover(track,hall,'序章'),cover(track,'assets/landscape/hall_bg_day.png','待开放','u-story-locked-cover')];
 const controls=element('div',gallery,'u-story-controls');
 const prev=storyButton(controls,'‹',()=>move(0));
 prev.setAttribute('aria-label','上一大章');
 const indicator=element('span',controls,'','');
 indicator.setAttribute('aria-live','polite');
 const next=storyButton(controls,'›',()=>move(1));
 next.setAttribute('aria-label','下一大章');
 const details=element('aside',storyScreen,'u-story-panel u-story-details');
 function update(index){
  volume=index;
  cards.forEach((card,i)=>card.classList.toggle('is-current',i===index));
  prev.disabled=index===0;
  next.disabled=index===1;
  indicator.textContent=(index+1)+' / '+cards.length;
  details.replaceChildren();
  element('h3',details,'',index===0?'序章':'待开放');
  if(index===0)row(details,'序章','',()=>{setStory('episodes');void syncStory()});
 }
 function move(index){
  const left=index===0?0:track.scrollWidth-track.clientWidth;
  track.scrollTo({left,behavior:reducedMotion.matches?'instant':'smooth'});
  update(index);
 }
 track.addEventListener('scroll',()=>{
  const index=track.scrollLeft>(track.scrollWidth-track.clientWidth)/2?1:0;
  if(volume!==index)update(index);
 });
 update(volume);
 if(volume===1)track.scrollLeft=track.scrollWidth-track.clientWidth;
}
function renderEpisodes(){
 const card=cover(storyScreen,hall,'序章');
 element('small',card.querySelector('.u-story-caption'),'','进度 '+(storyStep??'—')+' / '+chapters.length);
 const list=element('section',storyScreen,'u-story-panel u-story-details');
 element('h3',list,'','小节列表');
 for(const [i] of chapters.entries()){
  const locked=i>(storyStep??0);
  row(list,String(i+1).padStart(2,'0')+'　'+episodeTitle(i),
   locked?'完成上一节后开放':i<storyStep?'已完成':'首通 +150 EXP',
   ()=>{episode=i;setStory('reader');if(storyStep===null)void syncStory()},locked);
 }
 if(storyStep===null&&!storyStatus&&window.AstralAccountUI?.state()?.account)element('p',list,'u-story-status','正在同步进度…');
 if(storyStatus){
  element('p',list,'u-story-status',storyStatus).setAttribute('role','status');
  storyButton(list,'重试',()=>void syncStory(),'at-aal-action');
 }
}
function renderReader(){
 const article=element('article',storyScreen,'u-story-panel u-story-reader');
 article.append(image(hall));
 const content=element('div',article,'u-story-reader-body');
 element('h3',content,'',episodeTitle(episode));
 element('p',content,'',chapters[episode]);
 if(storyStatus)element('p',content,'u-story-status',storyStatus).setAttribute('role','status');
 if(storyStep===episode){
  element('p',content,'u-story-status','首通奖励包含初级活力补充剂 ×1。');
  const complete=storyButton(content,storyBusy?'正在结算…':'完成本节 · 150 EXP',()=>void syncStory(true),'at-aal-action');
  complete.disabled=storyBusy;
 }else if(storyStep===null){
  const connected=!!window.AstralAccountUI?.state()?.account;
  storyButton(content,connected?'同步进度':'登录后完成',()=>connected?void syncStory():window.AstralAccountUI?.open(),'at-aal-action');
 }
}
function renderStory(){
 storyScreen.replaceChildren();
 storyScreen.dataset.page=page;
 if(page==='hub')renderHub();
 if(page==='volumes')renderVolumes();
 if(page==='episodes')renderEpisodes();
 if(page==='reader')renderReader();
 if(page==='commissions')renderCommissions();
 if(page==='bounty')renderBounty();
}
async function syncStory(complete=false){
 const api=window.AstralAccountUI;
 const owner=api?.state()?.account?.user_id;
 if(!owner||storyBusy)return;
 const revision=storyRevision, index=episode;
 storyBusy=true;
 storyStatus='';
 if(complete)renderStory();
 try{
  const result=complete?await api.accountLevel('story',index+1):await api.accountLevel();
  if(api.state()?.account?.user_id!==owner||revision!==storyRevision)return;
  storyStep=result.storyStep;paintStoryFeature();
  if(complete){
   setStory('episodes');
   void window.AstralAccountLevel?.refresh();
   void window.AstralStamina?.refresh();
   return;
  }
 }catch{
  if(revision===storyRevision)storyStatus='进度同步失败，请重试。';
 }finally{
  if(revision===storyRevision){storyBusy=false;renderStory()}
 }
}
window.addEventListener('astral-account-change',()=>{
 storyRevision++;
 storyBusy=false;
 storyStep=null;
 if(page==='commissions'){commission=null;void syncCommissions()}
 bountyAccess=bountyBattle=bountyPending=null;
 bountyNotice='';
 if(page==='bounty')void bountyCall('read');
 storyStatus='';
 if(page==='reader')setStory('episodes');
 if(page==='episodes'){renderStory();void syncStory()}
});
let commission=null;
const commissionArt='assets/commissions/card.webp';
const dailyTasks=[
 ['登录游戏',1,'assets/terminal-atlas/story.png'],
 ['领取免费活力补给',1,'assets/stamina/supplements/basic.png'],
 ['结算 60 点活力',60,'assets/stamina/astral-stamina.png'],
 ['正式战斗获胜',1,'assets/terminal-atlas/hunt.png'],
 ['角色交流',1,'assets/mailbox-v1/mail-unread.png']
];
const dailyStages=[[20,10,5000],[40,10,10000],[60,20,15000],[80,20,20000],[100,40,30000]];
function commissionReward(parent,icon,title,amount){
 const reward=element('span',parent,'u-commission-reward');
 reward.append(image(icon));
 element('span',reward,'','×'+amount.toLocaleString('zh-CN'));
 reward.setAttribute('aria-label',title+' '+amount);
 reward.title=title;
}
function renderCommissions(){
 const layout=element('div',storyScreen,'u-commission');
 const panel=element('section',layout,'u-story-panel u-commission-panel');
 const connected=window.AstralAccountUI?.state()?.account;
 const header=element('header',panel,'u-commission-header');
 header.append(image(commissionArt));
 const heading=element('div',header);
 element('h3',heading,'','今日委托');
 element('p',heading,'','北京时间 04:00 刷新');
 if(storyStatus||storyBusy||!connected||!commission?.unlocked){
  const status=element('p',panel,'u-commission-status',storyStatus||
   (storyBusy?'正在同步…':!connected?'登录后查看委托。':commission?'权能等级 Lv.10 解锁。':'同步委托进度'));
  status.setAttribute('role','status');
 }
 if(!connected){storyButton(panel,'登录账号',()=>window.AstralAccountUI?.open(),'at-aal-action');return}
 if(storyStatus||!commission){
  storyButton(panel,'同步进度',()=>void syncCommissions(),'at-aal-action').disabled=storyBusy;
 }
 if(!commission?.unlocked)return;
 const list=element('ul',panel,'u-commission-list');
 dailyTasks.forEach(([title,goal,icon],index)=>{
  const item=element('li',list,'u-commission-row');
  item.append(image(icon));
  element('strong',item,'',title);
  const done=commission.progress[index]>=goal;
  element('span',item,done?'u-commission-done':'',done?'✓ 已完成':commission.progress[index]+' / '+goal);
 });
 element('p',panel,'u-commission-exp','每项 +100 权能 EXP，全部完成额外 +300。');
 const summary=element('section',layout,'u-story-panel u-commission-panel');
 const progressHead=element('header',summary,'u-commission-header');
 element('h3',progressHead,'','今日活跃度');
 element('strong',progressHead,'u-commission-score',commission.activity+' / 100');
 const track=element('div',summary,'u-commission-track');
 const bar=element('progress',track);
 bar.max=100;bar.value=commission.activity;bar.setAttribute('aria-label','今日活跃度');
 const milestones=element('div',track,'u-commission-milestones');
 const stages=element('ul',summary,'u-commission-list u-commission-stages');
 dailyStages.forEach(([threshold,star,mana])=>{
  const claimed=commission.claimed.includes(threshold),ready=commission.activity>=threshold;
  element('span',milestones,ready?'is-reached':'',threshold);
  const row=element('li',stages,'u-commission-stage');
  element('strong',row,'',threshold);
  const rewards=element('div',row,'u-commission-items');
  commissionReward(rewards,'assets/currency/starstone.png','星石',star);
  commissionReward(rewards,'assets/currency/inmana.png','因玛那',mana);
  if(threshold===100)commissionReward(rewards,'assets/stamina/supplements/basic.png','初级活力补充剂',1);
  element('span',row,claimed?'u-commission-done':ready?'u-commission-ready':'',claimed?'已领取':ready?'可领取':'未达成');
 });
 if(commission.pendingMail)element('p',summary,'','有 '+commission.pendingMail+' 档往期奖励待领取，请查看邮箱。');
 storyButton(summary,'一键领取',()=>void syncCommissions('claim'),'u-commission-claim').disabled=
  storyBusy||!dailyStages.some(([n])=>n<=commission.activity&&!commission.claimed.includes(n));
}
async function syncCommissions(action='read'){
 const api=window.AstralAccountUI,owner=api?.state()?.account?.user_id;
 if(!owner||storyBusy)return;
 const revision=storyRevision;
 storyBusy=true;storyStatus='';renderStory();
 try{
  const result=await api.commissions(action);
  if(revision!==storyRevision||api.state()?.account?.user_id!==owner)return;
  commission=result;
  void window.AstralAccountLevel?.refresh();
  if(action==='claim'){void window.AstralWallet?.refresh();void window.AstralStamina?.refresh()}
 }catch{
  if(revision===storyRevision)storyStatus='日常委托同步失败，请重试。';
 }finally{
  if(revision===storyRevision){storyBusy=false;renderStory()}
 }
}
async function loadBounty(){
 if(bountyConfig||bountyLoading)return;
 bountyLoading=true;
 bountyLoadFailed=false;
 try{
  const response=await fetch('assets/bounty/rewards-v3.1.json');
  if(!response.ok)throw Error('Bounty configuration unavailable');
  const config=await response.json();
  if(config.version!=='3.1'||config.tiers.length!==3||
    config.trials.map(trial=>trial.directions.length).join(',')!=='3,2,1')throw Error('Invalid bounty configuration');
  bountyConfig=config;
 }catch{
  bountyLoadFailed=true;
 }finally{
  bountyLoading=false;
  if(page==='bounty')renderStory();
 }
}
function bountyOptions(parent,labels,selected,select){
 labels.forEach((label,index)=>{
  const button=storyButton(parent,label,()=>{select(index);renderStory()});
  button.setAttribute('aria-pressed',String(index===selected));
 });
}
async function bountyCall(action,payload={}){
 const api=window.AstralAccountUI;
 const actor=api?.state()?.account?.user_id;
 if(!actor||!api.bounty||bountyBusy)return;
 bountyBusy=true;
 bountyNotice='';
 if(page==='bounty')renderStory();
 try{
  const result=await api.bounty(action,payload);
  if(api.state()?.account?.user_id!==actor)return;
  if(action==='read')bountyAccess=result;
  else{
   bountyPending=null;
   const receipt=action==='sweep'?result:result.receipt;
   if(action!=='sweep'){
    bountyBattle=result;
    if(!result.enemies.some(unit=>unit.id===bountyTarget&&unit.hp>0))
     bountyTarget=result.enemies.find(unit=>unit.hp>0)?.id||'';
   }
   if(receipt){
    const labels=new Map(bountyConfig.trials.flatMap(trial=>trial.directions.flatMap(d=>
     d.drops.flat().map(item=>[item.materialId,item.name]))));
    const loot=Object.entries(receipt.rewards||{}).map(([id,amount])=>(labels.get(id)||id)+' ×'+amount);
    bountyNotice=receipt.state==='settled'?'已入库：'+loot.join('、'):'挑战未获胜，未扣体力。';
    void window.AstralStamina?.refresh();
    try{bountyAccess=await api.bounty('read')}catch{}
   }
  }
 }catch(e){
  const reasons={STA_INSUFFICIENT:'体力不足。',BOUNTY_ROSTER_REQUIRED:'需要持有可正式出战的斯蕾缇娅。',
   BOUNTY_ROSTER_UNAVAILABLE:'角色养成数据尚未同步，稍后重试。',BOUNTY_ACCOUNT_UNAVAILABLE:'暂未取得出战权限，请稍后重试。',BOUNTY_DISABLED:'大陆悬赏尚未开放。',BOUNTY_SWEEP_LOCKED:'本难度首通后解锁扫荡。',
   BOUNTY_TIER_LOCKED:'先通关上一难度。',BOUNTY_REQUEST_CONFLICT:'操作已变化，请同步战斗。'};
  bountyNotice=reasons[e.code]||'请求未确认，请重试。';
  if(reasons[e.code])bountyPending=null;
 }finally{
  bountyBusy=false;
  if(page==='bounty')renderStory();
 }
}
function sendBounty(action,payload){
 bountyPending={action,payload};
 void bountyCall(action,payload);
}
function renderBountyBattle(){
 const battle=bountyBattle,wrap=element('section',storyScreen,'u-story-panel u-bounty-detail');
 element('h3',wrap,'','大陆悬赏 · 第 '+battle.turns+' 行动');
 element('p',wrap,'u-bounty-info',battle.allies.map(unit=>unit.name+'　HP '+unit.hp+'/'+unit.maxHp+'　MP '+unit.mp+'/'+unit.maxMp+(unit.resonance?'　空域共鸣':'' )).join('　'));
 const enemies=element('div',wrap,'u-bounty-levels');
 for(const unit of battle.enemies){
  const button=storyButton(enemies,unit.name+'　HP '+unit.hp+'/'+unit.maxHp+(unit.rifts?.length?'　'+unit.rifts.map(m=>'空域裂痕 '+m.stacks+'/5 · '+m.remaining+' 回合').join('　'):''),()=>{bountyTarget=unit.id;renderStory()});
  button.disabled=bountyBusy||!unit.hp||!!battle.receipt;
  button.setAttribute('aria-pressed',String(unit.id===bountyTarget));
 }
 const commands=element('div',wrap,'u-bounty-levels u-bounty-commands');
 for(const skill of battle.skills){
  const button=storyButton(commands,skill.name,()=>sendBounty('turn',{
   requestId:battle.requestId,index:battle.index,slot:skill.slot,target:bountyTarget
  }));
  button.disabled=bountyBusy||!!bountyPending||!!skill.reason;
  button.title=skill.reason;
 }
 element('p',wrap,'u-bounty-status',bountyBusy?'正在结算…':bountyNotice||'选择敌人和技能。');
 if(bountyPending)storyButton(wrap,'重试上次指令',()=>void bountyCall(bountyPending.action,bountyPending.payload)).disabled=bountyBusy;
 if(!battle.receipt)storyButton(wrap,'同步战斗',()=>{
  bountyPending=null;
  void bountyCall('resume',{requestId:battle.requestId});
 }).disabled=bountyBusy;
 if(battle.receipt)storyButton(wrap,'返回悬赏',()=>{bountyBattle=null;renderStory()});
}
function renderBounty(){
 if(!bountyConfig){
  element('p',storyScreen,'u-bounty-status',bountyLoadFailed?'悬赏奖励配置加载失败。':'正在加载悬赏奖励…');
  if(bountyLoadFailed)storyButton(storyScreen,'重试',()=>{void loadBounty();renderStory()});
  return;
 }
 if(bountyBattle){renderBountyBattle();return}
 const {trials,tiers}=bountyConfig;
 const trial=trials[bountyTrial], direction=trial.directions[bountyDirection], tier=tiers[bountyTier];
 const tabs=element('div',storyScreen,'u-bounty-tabs');
 bountyOptions(tabs,trials.map(item=>item.name),bountyTrial,index=>{
  bountyTrial=index;
  bountyDirection=0;
  bountyTier=0;
 });
 const layout=element('div',storyScreen,'u-bounty-layout');
 const notice=element('section',layout,'u-story-panel u-bounty-notice');
 notice.append(image('assets/bounty/notice.webp'));
 const choices=element('div',notice,'u-bounty-directions');
 bountyOptions(choices,trial.directions.map(item=>item.name),bountyDirection,index=>{
  bountyDirection=index;
  bountyTier=0;
 });
 const detail=element('section',layout,'u-story-panel u-bounty-detail');
 const levels=element('div',detail,'u-bounty-levels');
 bountyOptions(levels,tiers.map((item,index)=>['I','II','III'][index]+' · '+item.name),
  bountyTier,index=>{bountyTier=index});
 const levelLabel='推荐 Lv.'+tier.level+(tier.levelConfirmed?'':'（暂定）');
 element('p',detail,'u-bounty-info',levelLabel+' · 成功消耗体力 '+tier.cost);
 if(bountyTier)element('p',detail,'u-bounty-info',tiers[bountyTier-1].name+'首通后解锁挑战');
 const drops=element('ul',detail,'u-bounty-drops');
 for(const reward of direction.drops[bountyTier]){
  const row=element('li',drops);
  if(reward.icon)row.append(image(reward.icon));
  element('span',row,'',reward.name+' ×'+reward.quantity);
 }
 const directionKey=bountyKeys[bountyTrial][bountyDirection], tierNumber=bountyTier+1;
 const cleared=level=>bountyAccess?.clears?.some(row=>row.direction===directionKey&&row.tier===level);
 const unlocked=bountyAccess?.enabled&&(tierNumber===1||cleared(tierNumber-1));
 element('p',detail,'u-bounty-status',bountyBusy?'正在同步…':bountyNotice||
  (bountyAccess?.enabled?'胜利后扣除体力，奖励自动入库。':'登录并同步后查看挑战状态。'));
 const actions=element('div',detail,'u-bounty-levels');
 storyButton(actions,cleared(tierNumber)?'扫荡':'扫荡 · 首通后解锁',()=>sendBounty('sweep',{
  p_request:crypto.randomUUID(),p_direction:directionKey,p_tier:tierNumber
 })).disabled=!unlocked||!cleared(tierNumber)||bountyBusy||!!bountyPending;
 storyButton(actions,'开始挑战',()=>sendBounty('start',{
  requestId:crypto.randomUUID(),direction:directionKey,tier:tierNumber
 })).disabled=!unlocked||bountyBusy||!!bountyPending;
 if(bountyPending)storyButton(detail,'重试上次请求',()=>void bountyCall(bountyPending.action,bountyPending.payload)).disabled=bountyBusy;
 else if(!bountyAccess?.enabled)storyButton(detail,'同步悬赏状态',()=>void bountyCall('read')).disabled=bountyBusy;

}
const modules=[
 ['讨伐','hunt','讨伐'],['主线','story',null],
 ['世界记录','world','世界记录'],['日常委托','commission',null],['大陆悬赏','bounty',null]
];
const moduleIcons={'讨伐':'icon-subjugation','主线':'icon-story','世界记录':'icon-memory-lobby','日常委托':'icon-daily-commission','大陆悬赏':'icon-weapon'};
const storyFeature=document.createElement('button');
storyFeature.type='button';storyFeature.className='u-story-feature u-featured u-story';
storyFeature.setAttribute('aria-label','主线');
const storyArtIm=image(hall);storyArtIm.className='u-story-art';
storyFeature.append(storyArtIm);
const storyBadges=document.createElement('span');storyBadges.className='u-story-badges';
storyBadges.innerHTML='<i>剧情推进</i><i>主线</i>';
storyFeature.append(storyBadges);
const storyCopy=document.createElement('span');storyCopy.className='u-story-copy';
const storyHead=document.createElement('span');storyHead.className='u-story-head';
const storyIcon=image('assets/ui-master/icons/icon-story.png');storyIcon.className='u-func-icon';
storyHead.append(storyIcon);
const storyTitles=document.createElement('span');
const storyName=document.createElement('strong');storyName.textContent='主线剧情';storyTitles.append(storyName);
const storyEn=document.createElement('small');storyEn.textContent='MAIN STORY · 序章';storyTitles.append(storyEn);
storyHead.append(storyTitles);storyCopy.append(storyHead);
const storyChap=document.createElement('span');storyChap.className='u-story-chap';
const storyChapRow=document.createElement('span');storyChapRow.className='u-story-chap-row';
const storyChapTitle=document.createElement('b');storyChapTitle.textContent='序章 · 星桥尽头';storyChapRow.append(storyChapTitle);
const storyChapProg=document.createElement('span');storyChapProg.className='u-story-chap-prog';storyChapProg.textContent='进度 — / '+chapters.length;storyChapRow.append(storyChapProg);
storyChap.append(storyChapRow);
const storyBar=document.createElement('span');storyBar.className='u-story-bar';
const storyBarFill=document.createElement('i');storyBar.append(storyBarFill);storyChap.append(storyBar);
const storyChapDesc=document.createElement('span');storyChapDesc.className='u-story-chap-desc';storyChapDesc.textContent=chapters[0];storyChap.append(storyChapDesc);
storyCopy.append(storyChap);
const storyFoot=document.createElement('span');storyFoot.className='u-story-foot';
const storyTags=document.createElement('span');storyTags.className='u-story-tags';
for(const label of ['主线剧情','个人剧情','地区剧情','阵营剧情']){const tag=document.createElement('i');tag.textContent=label;storyTags.append(tag)}
storyFoot.append(storyTags);
const storyGo=document.createElement('span');storyGo.className='u-story-go';
const storyGoText=document.createElement('span');storyGoText.textContent='前往出击';storyGo.append(storyGoText);
storyFoot.append(storyGo);storyCopy.append(storyFoot);storyFeature.append(storyCopy);
function paintStoryFeature(){
 const step=Number.isInteger(storyStep)?storyStep:null;
 storyChapProg.textContent='进度 '+(step??'—')+' / '+chapters.length;
 storyBarFill.style.width=((step??0)/chapters.length*100)+'%';
 storyChapDesc.textContent=chapters[Math.min(chapters.length-1,Math.max(0,(step??1)-1))]||chapters[0];
}
bindCardFeedback(storyFeature);
storyFeature.onclick=()=>{if(busy||!active||window.AstralTransition?.isBusy())return;storyFeature.classList.remove('u-pressed');storyFeature.classList.add('u-rebound');setStory('hub')};
if(typeof menu.insertBefore==='function')menu.insertBefore(storyFeature,cards);else menu.append(storyFeature);
for(const [title,art,section] of modules){
 if(title==='主线')continue;
 const icon=moduleIcons[title];
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',title);
 b.classList.add('u-featured');
 if(title==='讨伐')b.classList.add('u-primary');
 const face=document.createElement('span');face.className='u-face';
 if(art){
  const im=image(art==='commission'?commissionArt:art==='bounty'?'assets/bounty/card.webp':art==='hunt'?'assets/character/hunt/skybridge-cover.png':art==='world'?'assets/world-v1/world-library-bg.png':base+art+'.png');
  im.addEventListener('error',()=>{im.src=art==='commission'?commissionArt:art==='bounty'?'assets/bounty/card.webp':base+art+'.png'},{once:true});
  face.append(im);
 }
 const label=document.createElement('span');label.className='u-label';
 const func=image('assets/ui-master/icons/'+icon+'.png');func.className='u-func-icon';label.append(func);
 const caption=document.createElement('span');caption.textContent=title;label.append(caption);
 label.setAttribute('aria-hidden','true');face.append(label);b.append(face);
 bindCardFeedback(b);
 b.onclick=()=>{if(busy||!active||window.AstralTransition?.isBusy())return;
  b.classList.remove('u-pressed');b.classList.add('u-rebound');
  if(title==='日常委托'){commission=null;setStory('commissions');void syncCommissions();return}
  if(title==='大陆悬赏'){bountyTrial=bountyDirection=bountyTier=0;setStory('bounty');void loadBounty();void bountyCall('read');return}
  if(reducedMotion.matches){enter(section);return}
  busy=true;
  setTimeout(()=>{busy=false;if(active&&!document.hidden)enter(section)},180);
 };
 cards.append(b);
}
function show(){for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=true;t.hidden=false;document.body.classList.add('terminal-active');paintStoryFeature();if(storyStep===null)void syncStory()}
function hide(){setStory('');window.AstralSelect?.close();for(const b of menu.querySelectorAll('button'))b.classList.remove('u-pressed','u-rebound');active=false;t.hidden=true;document.body.classList.remove('terminal-active')}
async function toggle(open){if(busy||window.AstralTransition?.isBusy()||open===active)return;busy=true;try{const change=open?show:hide;if(window.AstralTransition)await window.AstralTransition.run(open?'U终端':null,change);else change()}finally{busy=false}}
const closeTerminal=()=>toggle(false);
function backTerminal(){
 if(window.AstralTransition?.isBusy())return true;
 if(!active)return false;
 if(page==='reader'){setStory('episodes');void syncStory()}
 else if(page)setStory({episodes:'volumes',volumes:'hub',hub:'',commissions:'',bounty:''}[page]);
 else void closeTerminal();
 return true;
}
function mountChrome(){
 if(window.AstralFourChrome?.mount){
  const head=window.AstralFourChrome.mount(t,{title:'U 终端',back:backTerminal,home:closeTerminal});
  chromeTitle=head?.querySelector('.four-title');
  if(chromeTitle&&!chromeTitle.querySelector('.aum-title-icon')){
   const icon=document.createElement('img');icon.className='aum-title-icon';icon.alt='';icon.src='assets/ui-master/icons/icon-u-terminal.png';
   chromeTitle.prepend(icon);
   const en=document.createElement('small');en.className='aum-title-en';en.textContent='U TERMINAL';chromeTitle.append(en);
  }
  return;
 }
 const header=document.createElement('div');header.className='u-header-fallback';
 const back=document.createElement('button');back.id='terminalBack';back.type='button';back.className='astral-back-button';back.setAttribute('aria-label','返回');back.onclick=backTerminal;
 const heading=document.createElement('strong');heading.textContent='U 终端';chromeTitle=heading;header.append(back,heading);t.append(header);
}
mountChrome();
$('terminalOpen').onclick=()=>toggle(true);
window.AstralTerminal={returnsToTerminal:()=>fromTerminal,clearReturn(){fromTerminal=false},beforeLobby(){if(fromTerminal){fromTerminal=false;show();return true}return false},beforeWorkspace(){if(active){fromTerminal=true;hide()}},back:backTerminal};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&window.AstralTerminal.back())e.preventDefault()});
})();
