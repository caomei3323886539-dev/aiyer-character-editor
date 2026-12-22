// Local archives and authenticated account growth use separate persistence paths.
(() => {
'use strict';
const slots=['attack','defense','speed'], names=['星锋魔装','星御魔装','星翼魔装'];
const stats={attack:'攻击',speed:'速度',defense:'防御',hp:'生命',mp:'魔力',critRate:'暴击率',critDamage:'暴击伤害',energyEfficiency:'魔力获取效率',healingBonus:'治疗加成',elementDamage:'元素伤害',elementPen:'元素穿透',elementResistance:'元素抗性',neutralResistance:'无视抗性',skillLevel0:'普攻等级',skillLevel1:'主力等级',skillLevel2:'衍生等级',skillLevel3:'绝招等级'};
const books=['中级魔导书','高级魔导书','特级魔导书'],xp=[8000,12000,25000];
// Indexed by the destination level. Each value is the XP for that step.
const levelXp=Object.freeze([
  0,
  0,1310,2180,3700,4000,4400,4800,5200,5500,5700,
  6270,7440,8620,9790,10960,12140,13310,14480,15660,16830,
  17000,17150,17300,17440,17590,17740,17890,18040,18190,18330,
  18510,19970,21430,22890,24350,25820,27280,28740,30200,31660,
  31980,32020,32070,32120,32170,32210,32260,32310,32360,32400,
  32720,37000,40980,45110,49240,53360,57490,61620,65750,69880,
  70580,72330,74090,75840,77600,79350,81110,82860,84620,86370,
  87230,93850,100460,107080,113690,120310,126920,133540,140150,146770,
  147280,147670,148060,148450,148840,149240,149630,150020,150400,150800
]);
function applyExperience(level,cap,total){
 if(![level,cap,total].every(Number.isSafeInteger)||level<1||cap<level||cap>90||total<0)throw Error('经验数据异常');
 while(level<cap&&total>=levelXp[level+1]){
  total-=levelXp[++level];
 }
 return {level,xp:level===90?0:total};
}
const breakthroughCosts=[
 [5,0,0,8000],[5,10,0,19800],[10,15,0,44000],[15,25,0,66500],
 [20,40,0,146100],[30,55,20,291600],[0,75,30,560200],[0,95,50,1121300]
];
const breakthroughMaterials=['新翠之愿','湛蓝之愿','圣洁之愿','因玛那'];
const key='aiyer_character_editor_v2';
function inventory(p,name){
 const bag=p.backpack??p.inventory??p.resources??p.equipment?.inventory;
 const items=bag?.items??bag;
 let obj=items,field=name;
 if(name==='因玛那'&&bag?.currency?.inmana!=null){obj=bag.currency;field='inmana'}
 else if(Array.isArray(items)||items?.[name] instanceof Object){
  obj=Array.isArray(items)?items.find(v=>v?.name===name):items[name];
  field=['qty','quantity','count','amount'].find(k=>obj?.[k]!=null);
 }
 const n=Number(obj?.[field]);
 return {amount:Number.isSafeInteger(n)&&n>0?n:0,pay(cost){
  if(!Number.isSafeInteger(cost)||cost<=0||cost>this.amount)throw Error(name+'不足');
  obj[field]=n-cost;
 }};
}
function gear(c,i){
 const item=c.gear?.[slots[i]],idx=item?.activeSlot330===-1?0:item?.activeSlot330??0;
 const slot=item?.slots330?.[idx],owner=slot?.affixes?slot:item;
 const field=owner===item?'crestAffixes300':'affixes';
 const rows=owner?.[field]??[],locks=owner?.lockedIndices??[];
 const exists=!!(item&&(item.name||item.mainValue||rows.length));
 return {item,rows,owner,field,locks,exists,worn:exists&&item.equipped!==false&&item.activeSlot330!==-1};
}
function commit(c,change){
 const raw=localStorage.getItem(key),doc=JSON.parse(raw);
 const list=doc?.list?.filter(v=>String(v.id)===c.id);
 if(window.parent!==window||list?.length!==1)throw Error('请从本地角色档案操作');
 const src=list[0],cached=window.AstralPortraitVault.cached(structuredClone(src));
 if(JSON.stringify(cached)!==JSON.stringify(c.source))throw Error('档案已变化，请重新打开角色');
 change(src,c.comp?src.companionProfile472:src);
 if(localStorage.getItem(key)!==raw)throw Error('档案已更新，请重试');
 localStorage.setItem(key,JSON.stringify(doc));
}
const talentArt='assets/character-roster-v1/talent-star-crystal.png';
let skillIcons, bondConfig;
function show(box,c,page,i,select,saved){
 const local=!!saved, p=c.profile||{},stock=n=>inventory(p,n).amount;
 const el=(parent,tag,label,cls='')=>{
  const x=document.createElement(tag);x.className=cls;if(label!=null)x.textContent=label;parent.append(x);return x;
 };
 box.replaceChildren();
 const root=el(box,'div',null,'cp'),row=(cls='')=>el(root,'div',null,'cp-row '+cls);
 const notice=el(root,'small',c.syncGrowth?(c.growthNotice||'') : local?'':c.owned?'账号养成数据暂未同步，仅展示资料':'未持有或持有状态待同步，仅展示资料','cp-status');
 notice.setAttribute('role','status');
 if(page==='bond'){
  notice.textContent='';
  const panel=el(root,'section',null,'cp-bond');
  const hero=el(panel,'header',null,'cp-bond-hero');
  el(hero,'small',c.name||'角色');
  el(hero,'h2','角色羁绊');
  const stats=el(panel,'div',null,'cp-bond-stats');
  for(const label of ['羁绊等级','羁绊经验','今日战斗 EXP']){
   const cell=el(stats,'div');
   el(cell,'small',label);el(cell,'strong','—');
  }
  const actions=el(panel,'section',null,'cp-bond-actions');
  el(actions,'h3','羁绊互动');
  let account=window.AstralAccountUI;
  try{
   if(!account&&window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.AstralCatalogHost)
    account=window.parent.AstralAccountUI;
  }catch{/* Standalone or cross-origin catalog. */}
  const owner=account?.state()?.account?.user_id;
  const ready=()=>Boolean(c.owned&&owner&&panel.isConnected&&account.state()?.account?.user_id===owner);
  let pending=false, progress=null, config=null, serviceMessage='';
  const talk=action(actions,'每日交流 +50 EXP',()=>change('talk'),true);
  const retryBond=action(actions,'重新同步羁绊',()=>change('read'),true);retryBond.hidden=true;
  for(const label of ['赠送礼物','个人剧情'])action(actions,label,()=>{},true);
  const rewards=el(panel,'section',null,'cp-bond-actions');
  el(rewards,'h3','阶段奖励');
  const status=el(rewards,'p','正在读取羁绊规则…');
  bondConfig??=fetch('assets/bond/progression-v2.json').then(response=>{
   if(!response.ok)throw Error('羁绊配置读取失败');
   return response.json();
  }).catch(error=>{bondConfig=null;throw error});
  let list;
  function render(){
   const values=stats.querySelectorAll('strong');
   if(progress){
    values[0].textContent='Lv.'+progress.level;
    const next=config.levels[progress.level];
    values[1].textContent=next?progress.xp.toLocaleString()+' / '+next.totalExp.toLocaleString():'已达最高等级';
    status.textContent='生命 +'+progress.hp+'　攻击 +'+progress.attack;
   }
   talk.disabled=!ready()||!progress||progress.talkedToday||progress.level===50||pending;
   talk.textContent=progress?.talkedToday?'今日已交流':'每日交流 +50 EXP';
   retryBond.hidden=!ready()||(!serviceMessage&&!!progress);
   retryBond.disabled=pending;
   if(pending&&!progress)status.textContent='正在同步羁绊…';
   else if(serviceMessage)status.textContent=serviceMessage;
   list.replaceChildren();
   for(const level of config.levels.filter(item=>item.reward&&item.level>1)){
    const reward=level.level===20&&c.id==='CHR-900001'?'空之镰 ×1':level.reward;
    const entry=el(list,'div',null,level.level===20?'cp-bond-featured':'');
    el(entry,'strong','Lv.'+level.level+'　'+reward);
    el(entry,'small',level.totalExp.toLocaleString()+' EXP · 生命 +'+level.hp+' · 攻击 +'+level.attack);
    if([15,25,50].includes(level.level)){
     const claimed=progress?.claimed.includes(level.level);
     action(entry,claimed?'已领取':'领取称号',()=>change('claim',level.level),pending||claimed||!(progress?.level>=level.level));
    }
   }
  }
  async function change(operation,level){
   if(pending||!ready())return;
   pending=true;render();
   try{
    const data=await account.bond(c.id,operation,level);
    if(ready()){progress=data;serviceMessage=''}
   }catch(error){if(ready())serviceMessage=error?.code==='BOND_NOT_OWNED'?'当前账号未持有该角色。':
     error?.code==='BOND_REWARD_UNAVAILABLE'?'尚未达到奖励等级，请同步后重试。':
     '羁绊暂未同步，请重新同步。'}
   finally{pending=false;if(ready())render();}
  }
  bondConfig.then(data=>{
   if(!rewards.isConnected)return;
   config=data;
   status.textContent=c.owned?'账号进度待同步':'持有角色后可开启羁绊';
   list=el(rewards,'div',null,'cp-bond-milestones');
   render();
   if(ready()&&account.bond)void change('read');
  }).catch(()=>{status.textContent='羁绊配置读取失败，请重新打开。'});
  return;
 }
 function action(parent,label,fn,disabled=false,cls=''){
  const b=el(parent,'button',label,cls);b.type='button';b.disabled=disabled;
  b.onclick=()=>{try{fn()}catch(e){notice.textContent=e.name==='QuotaExceededError'?'存储空间不足，未保存':e.message}};
  return b;
 }
 function save(fn){commit(c,fn);saved()}
 const image=(b,url)=>{const img=document.createElement('img');img.src=url;img.alt='';b.prepend(img);return img};
 const choice=row('cp-choice');
 const stage=c.stage??Math.max(0,Math.min(8,Math.ceil(Number(c.level||1)/10)-1));
 const skillCap=stage===8?10:stage+1;
 function pick(j,label,url){
  const b=action(choice,label,()=>select(j));b.setAttribute('aria-pressed',String(i===j));
  const img=image(b,url);
  if(page==='skill'){
   skillIcons??=fetch('assets/astral-element-skill-art.json').then(r=>r.json()).then(v=>v.icons).catch(()=>({}));
   skillIcons.then(map=>{const art=map[c.element]?.[j];if(art&&img.isConnected)img.src=art});
  }
  return img;
 }
 const footer=()=>row('cp-footer');
 // The active, owned character only reads and writes through the account authority.
 if(!local&&['skill','talent','gear'].includes(page)){
  root.classList.add('cp-official-dimension','cp-dimension-'+page);
  const category={skill:'技能养成',talent:'专属天赋',gear:'魔装养成'}[page];
  const section=el(root,'header',null,'cp-dimension-title');
  el(section,'h3',category);
  el(section,'span',!c.owned?'未持有 · 资料预览':c.growthRetry?'上次提交结果未确认':c.growthBusy?'正在同步':c.accountGrowth&&(page!=='gear'||c.dimensions)?'账号已同步':'待同步');
  root.insertBefore(section,choice);
  const g=c.accountGrowth,d=c.dimensions, f=()=>row('cp-footer cp-dimension-footer');
  const controls=()=>f();
  const number=(n)=>n==null?'—':Number(n).toLocaleString('zh-CN');
  const locked=!d||!g||c.growthBusy||c.growthRetry;
  const res=(parent,name,art,amount,cost)=>{
   const cell=el(parent,'div',null,'cp-resource');image(cell,art);
   el(cell,'span',name+(cost==null?'　'+number(amount):'　'+number(amount)+' / '+number(cost)));
  };
  const confirm=async(label,run)=>{
   const ui=window.AstralMessage||(window.parent!==window?window.parent.AstralMessage:null);
   if(ui&&await ui.confirm(label))void run();
  };
  if(page==='skill'){
   const skills=c.skills||[];
   skills.forEach((s,j)=>pick(j,(s.slot||['普攻','主力','衍生','绝招'][j])+'\n'+(g?'Lv.'+s.level:'Lv.—'),'assets/character-roster-v1/icon-skill.png'));
   const s=skills[i];
   if(s){
    const price=d?.skillPrices?.[i]||null;
    const card=el(root,'section',null,'cp-dimension-card');
    el(card,'h4',s.name);
    const description=el(card,'p',[s.effect||s.description,s.costPct!=null?'耗魔 '+s.costPct+'%':s.cost,s.cooldown!=null?'冷却 '+s.cooldown+' 回合':''].filter(Boolean).join('　')||'暂无效果说明');
    if(c.id==='CHR-900001'&&c.revision===2)description.classList.add('cp-slaytia-r2-description');
    el(card,'strong',g?'当前 Lv.'+s.level+(price?'　→　Lv.'+(s.level+1):''):'技能等级待同步');
    const foot=controls();
    res(foot,'最后的遗愿','assets/materials/icons/004.png',g?g.materials['004']??0:null,price?.material);
    res(foot,'因玛那','assets/shared-ui/inmana-counter.png',g?.inmana,price?.inmana);
    action(foot,g&&s.level>=10?'已满级':g&&s.level>=skillCap?'达到当前上限':'升级技能',()=>confirm('确认升级「'+s.name+'」？',()=>c.syncGrowth('skill',{p_slot:i+1})),locked||!price||s.level>=skillCap||(g.materials['004']??0)<price.material||Number(g.inmana)<price.inmana,'cp-main');
    if(c.owned&&g&&s.level<skillCap&&!price)el(card,'small','该等级的正式升级规则尚未开放。');
   }else el(root,'p','暂无公开技能。');
  }else if(page==='talent'){
   const talents=c.talents||[];
   talents.forEach((t,j)=>{
    const img=pick(j,t.name+'\n'+(g?t.active?'已激活':'未激活':'状态待同步'),talentArt);
    img.className='cp-talent-crystal';img.dataset.active=String(!!g&&t.active===true);
   });
   const t=talents[i];
   if(t){
    const count=g?talents.filter(t=>t.active).length:null,price=d?.talentPrices?.[i]||null;
    const card=el(root,'section',null,'cp-dimension-card');
    el(card,'h4',t.name);
    el(card,'p',t.effect||t.bonus||'暂无天赋说明。');
    el(card,'strong',count==null?'激活状态待同步':'专属天赋已激活 '+count+' / 4');
    const foot=controls();
    res(foot,c.name+'心魂石','assets/recruitment/startrack/heartstone.png',d?.heartstones,price);
    action(foot,g&&t.active?'已激活':'激活天赋',()=>confirm('确认激活「'+t.name+'」？',()=>c.syncGrowth('talent',{p_slot:i+1})),locked||!price||t.active||d.heartstones<price,'cp-main');
    if(c.owned&&g&&!t.active&&!price)el(card,'small','该天赋的正式激活规则尚未开放。');
   }else el(root,'p','暂无公开天赋。');
  }else{
   slots.forEach((s,j)=>pick(j,names[j]+'\n'+(d?d.gear[s]?.equipped?'已装备':d.gear[s]?'已构筑':'空槽位':'状态待同步'),'assets/astral-crystal/gear/'+s+'.png'));
   const item=d?.gear[slots[i]],price=d?.magicPrices?.[slots[i]], card=el(root,'section',null,'cp-dimension-card');
   el(card,'h4',names[i]);
   el(card,'p',!d?'账号魔装资料未同步。':item?item.equipped?'已装备':'已构筑 · 未装备':'当前槽位尚未构筑。');
   if(item){
    const grid=el(card,'div',null,'cp-row cp-grid cp-affixes');
    for(const [j,a] of item.affixes.entries()){
     const line=el(grid,'div'),held=item.locks.includes(j);
     const stat=el(line,'b',a.label+' +'+a.value+(a.unit||''));
     if(Number.isInteger(a.quality))stat.dataset.quality=String(a.quality);
     action(line,held?'解锁':'锁定',()=>void c.syncGrowth('lock',{p_slot:i+1,p_index:j}),locked||!held&&item.locks.length>=2);
    }
    const equip=el(card,'div',null,'cp-row cp-equip');
    el(equip,'small','已锁定 '+item.locks.length+' / 2 · 重铸只刷新未锁定词条');
    action(equip,item.equipped?'卸下魔装':'装备魔装',()=>void c.syncGrowth('equip',{p_slot:i+1,p_expected:d.revision}),locked);
   }
   const foot=controls(),cost=item?price?.reforge:price?.construct;
   res(foot,'重构沙漏','assets/materials/icons/magic-gear/重构沙漏.png',d?.hourglasses,cost);
   action(foot,item?'重铸魔装':'构筑魔装',()=>confirm('消耗 '+cost+' 个重构沙漏，'+(item?'重铸未锁定的词条？':'构筑'+names[i]+'？'),()=>c.syncGrowth(item?'reforge':'construct',{p_slot:i+1})),locked||!cost||d.hourglasses<cost,'cp-main');
   if(d&&!cost)el(card,'small',item?'正式重铸规则尚未开放。':'正式构筑规则尚未开放。');
  }
  if(c.owned&&c.syncGrowth){
   const refresh=row('cp-dimension-sync');
   action(refresh,c.growthRetry?'重试上次提交':'同步账号数据',()=>void c.syncGrowth(),c.growthBusy);
  }
  return;
 }
 if(page==='growth'&&c.syncGrowth){
  const g=c.accountGrowth;
  if(!g){
   action(footer(),'同步账号养成',()=>void c.syncGrowth(),c.growthBusy);
   return;
  }
  const materialIds=['001','002','003'], material=materialIds[i]||materialIds[0];
  const available=Math.min(999,g.materials[material]||0);
  let quantity=available?1:0;
  const cap=10*(g.stage+1), locked=c.growthBusy||c.growthRetry;
  books.forEach((name,j)=>pick(j,name+' · '+(g.materials[materialIds[j]]||0),'assets/materials/icons/'+materialIds[j]+'.png'));
  el(row(),'b','Lv.'+g.level+' / '+cap+'　突破 '+g.stage+' / 8');
  const bar=row(), amount=el(bar,'b');
  const adjust=delta=>{
   quantity=available?Math.min(available,Math.max(1,quantity+delta)):0;
   amount.textContent=quantity+' 本　经验 +'+(xp[i]*quantity).toLocaleString();
  };
  action(bar,'−',()=>adjust(-1),locked||!available);
  action(bar,'＋',()=>adjust(1),locked||!available);
  action(bar,'最大',()=>adjust(available),locked||!available);
  adjust(0);
  const f=footer();
  el(f,'span',g.level===90?'已满级':g.level===cap?'需先突破':'经验 '+g.xp+' / '+levelXp[g.level+1]);
  action(f,'使用魔导书',()=>void c.syncGrowth('train',{p_material:material,p_quantity:quantity}),
   locked||!available||g.level>=cap,'cp-main');
  if(g.stage<8){
   const costs=breakthroughCosts[g.stage], ids=['017','018','019'];
   const next=footer();
   el(next,'span','突破后等级上限 '+(cap+10));
   let canPay=Number(g.inmana)>=costs[3];
   for(let j=0;j<3;j++)if(costs[j]){
    const held=g.materials[ids[j]]||0;
    el(next,'span',breakthroughMaterials[j]+' '+held+' / '+costs[j]);
    canPay&&=held>=costs[j];
   }
   el(next,'span','因玛那 '+g.inmana+' / '+costs[3]);
   action(next,'突破',()=>void c.syncGrowth('ascend'),locked||g.level!==cap||!canPay,'cp-main');
  }
  action(footer(),c.growthRetry?'重试上次同步':'同步账号养成',()=>void c.syncGrowth(),c.growthBusy);
  return;
 }
 if(page==='growth'){
  let qty=1;
  books.forEach((v,j)=>pick(j,v+(local?' · '+stock(v):''),'assets/materials/icons/00'+(1+j)+'.png'));
  el(row(),'b','Lv.'+(c.level??'—')+' / 90　突破 '+stage+' / 8');
  const r=row(),amount=el(r,'b'),max=Math.min(999,stock(books[i]));
  const adjust=v=>{qty=Math.max(1,Math.min(max,v));amount.textContent=qty+' 本　经验 +'+(xp[i]*qty).toLocaleString()};
  action(r,'−',()=>adjust(qty-1));action(r,'＋',()=>adjust(qty+1));action(r,'最大',()=>adjust(max));adjust(1);
  const g=p.growth||{},need=levelXp[Number(c.level)+1],cap=Math.min(90,10*(stage+1));
  const ready=local&&c.level>0&&c.level<cap&&Number.isSafeInteger(need)&&need>0&&max>0;
  const f=footer();el(f,'span',c.level>=cap?cap===90?'已满级':'需先突破':need?'经验 '+(g.xp||0)+' / '+need:'暂未配置升级经验');
  action(f,'使用魔导书',()=>save((src,profile)=>{
   const total=Number(g.xp||0)+qty*xp[i];
   if(!Number.isSafeInteger(total)||total<0)throw Error('经验数据异常');
   inventory(profile,books[i]).pay(qty);
   const result=applyExperience(Number(c.level),cap,total);
   profile.growth??={};
   Object.assign(profile.growth,result);
   profile.level=result.level;
   if(src.combat)src.combat.level=result.level;
  }),!ready,'cp-main');
  if(stage<8){
   const costs=breakthroughCosts[stage].map((qty,j)=>[breakthroughMaterials[j],qty]).filter(([,qty])=>qty>0);
   const next=footer();
   el(next,'span','等阶 '+(stage+1)+'　等级上限 '+(cap+10)+'　技能上限 '+(stage===7?10:skillCap+1));
   for(const [name,qty] of costs){
    const label=el(next,'span',name+' × '+qty.toLocaleString());
    const materialIndex=breakthroughMaterials.indexOf(name);
    if(materialIndex<3){
     const file=['verdant-wish','azure-wish','sacred-wish'][materialIndex];
     const icon=image(label,'assets/materials/breakthrough/'+file+'.png');
     icon.style.cssText='width:2em;height:2em;object-fit:contain;vertical-align:middle;margin-inline-end:.35em';
     icon.onerror=()=>icon.remove();
    }
   }
   action(next,'突破',()=>save((src,profile)=>{
    for(const [name,qty] of costs)inventory(profile,name).pay(qty);
    profile.growth??={};
    const result=applyExperience(Number(c.level),cap+10,Number(profile.growth.xp||0));
    Object.assign(profile.growth,result,{stage:stage+1});
    profile.level=result.level;
    if(src.combat)src.combat.level=result.level;
   }),!local||c.level!==cap||costs.some(([name,qty])=>stock(name)<qty),'cp-main');
  }
 }else if(page==='skill'){
  const skills=c.skills||[];
  skills.forEach((s,j)=>pick(j,(s.slot||['普攻','主力','衍生','绝招'][j])+'\nLv.'+((local||c.accountGrowth)?s.level??1:'—')+'/'+((local||c.accountGrowth)?skillCap:10),'assets/character-roster-v1/icon-skill.png'));
  const s=skills[i];if(!s){el(root,'p','暂无技能资料');return}
  const lv=Number(s.level??1),mat=1+Math.floor(lv/3),gold=lv*1000;
  el(row(),'b',[s.name,s.percent&&s.percent+'%',s.costPct!=null?'耗魔 '+s.costPct+'%':s.cost,s.cooldown?'冷却 '+s.cooldown+' 回合':''].filter(Boolean).join('　'));
  el(root,'div',[s.description,s.effect].filter(Boolean).join('　')||'暂无效果说明');
  const f=footer();
  if(local&&lv>=skillCap){el(f,'b',lv>=10?'已达最高等级':'已达当前等阶技能上限');return}
  image(f,'assets/materials/icons/004.png');
  el(f,'span',local?'最后的遗愿 × '+mat+'　因玛那 × '+gold:c.accountGrowth?'账号技能等级已同步，正式升级尚未开放。':'最后的遗愿 · 因玛那　消耗待同步');
  action(f,'升级技能',()=>save((src,profile)=>{
   inventory(profile,'最后的遗愿').pay(mat);inventory(profile,'因玛那').pay(gold);
   profile.skills[i].level=lv+1;
  }),!local||!Number.isInteger(lv)||lv<1||stock('最后的遗愿')<mat||stock('因玛那')<gold,'cp-main');
 }else if(page==='talent'){
  const progress=t=>t.active===true?5:Math.min(5,Math.max(0,Number(t.stones??0)));
  const catalog=window.AstralOfficialCatalog;
  const talents=local&&catalog?.matchesSlaytiaArchive(c.source)
   ?catalog.slaytiaTalents.map(t=>({...t,...c.talents.find(v=>v.name===t.name)}))
   :c.talents;
  talents.forEach((t,j)=>{
   const img=pick(j,(t.name||'天赋 '+(j+1))+'\n'+((local||c.accountGrowth)?progress(t):'—')+'/5',talentArt);
   img.className='cp-talent-crystal';
   img.dataset.active=String(t.active===true);
  });
  const t=talents[i];
  el(root,'div',[t?.effect,t?.bonus,c.trait?.body].filter(Boolean).join('　')||'暂无天赋资料');
  const left=t?5-progress(t):5,stone=c.name+'心魂石',f=footer();
  image(f,'assets/recruitment/startrack/heartstone.png');
  el(f,'span','每项需 5 心魂石'+(local?'　持有 '+stock(stone):''));
  action(f,!left?'已激活':local?'消耗 '+left+' 枚激活':'激活',()=>save(src=>{
   inventory(c.comp?src.companionProfile472:src,stone).pay(left);
   src.combat??={};
   src.combat.talents??=[];
   let entry=src.combat.talents.find(v=>v.name===t.name);
   if(!entry){entry={name:t.name,effect:t.effect};src.combat.talents.push(entry)}
   Object.assign(entry,{active:true,stones:Math.max(5,Number(entry.stones)||0)});
  }),!local||!t||!left||stock(stone)<left,'cp-main');
 }else{
  names.forEach((n,j)=>pick(j,n,'assets/astral-crystal/gear/'+slots[j]+'.png'));
  const {item,owner,field,locks,rows,worn,exists}=gear(c,i);
  const r=row();el(r,'b',exists?(item.name||names[i])+'　'+stats[slots[i]]+' '+(item.mainValue??'—'):local?'暂无该魔装':'魔装资料待同步');
  el(r,'span','锁定 '+locks.length+' / 2');
  const grid=row('cp-grid');
  rows.forEach((a,j)=>{
   const d=el(grid,'div'),held=locks.includes(j);
   el(d,'b',(a.label||((a.element||'')+(stats[a.key]||a.key)))+' +'+a.value+(a.unit||''));
   action(d,held?'解锁':'锁定',()=>save(src=>{
    const g=gear({gear:src.equipment.magicGear.items},i);
    g.owner.lockedIndices=held?locks.filter(v=>v!==j):locks.concat(j);
   }),!local||(!held&&locks.length>=2),held?'cp-main':'');
  });
  const wear=row();el(wear,'b',worn?'已装备':'未装备');
  function equip(value){save(src=>{
   const v=src.equipment.magicGear.items[slots[i]];
   v.equipped=value;if(value&&v.activeSlot330===-1)v.activeSlot330=0;
  })}
  action(wear,'卸下魔装',()=>equip(false),!local||!worn);
  action(wear,'装备魔装',()=>equip(true),!local||worn||!exists,'cp-main');
  const f=footer(),badge=item?.reforgeBadge||'指定徽章';
  el(f,'span',badge+' × 1'+(local?'　持有 '+stock(badge):'')+'　仅刷新未锁定词条');
  action(f,'重铸',()=>save((src,profile)=>{
   const g=gear({gear:src.equipment.magicGear.items},i);
   g.owner[field]=window.AstralEquipmentGenerator.reroll(rows,locks,c.role);
   inventory(profile,badge).pay(1);
  }),!local||rows.length<=locks.length||stock(badge)<1,'cp-main');
 }
}
window.AstralCharacterPlayer={show};
})();
