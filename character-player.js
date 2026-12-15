// Only local archives can be changed here. Catalog rows are public projections.
(() => {
'use strict';
const slots=['attack','defense','speed'], names=['星锋魔装','星御魔装','星翼魔装'];
const stats={attack:'攻击',speed:'速度',defense:'防御',hp:'生命',mp:'魔力',critRate:'暴击率',critDamage:'暴击伤害',energyEfficiency:'魔力获取效率',healingBonus:'治疗加成',elementDamage:'元素伤害',elementPen:'元素穿透',elementResistance:'元素抗性',neutralResistance:'无视抗性',skillLevel0:'普攻等级',skillLevel1:'主力等级',skillLevel2:'衍生等级',skillLevel3:'绝招等级'};
const books=['中级魔导书','高级魔导书','特级魔导书'],xp=[8000,12000,25000];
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
let icons;
function show(box,c,page,i,select,saved){
 const local=!!saved, p=c.profile||{},stock=n=>inventory(p,n).amount;
 const el=(parent,tag,label,cls='')=>{
  const x=document.createElement(tag);x.className=cls;if(label!=null)x.textContent=label;parent.append(x);return x;
 };
 box.replaceChildren();
 const root=el(box,'div',null,'cp'),row=(cls='')=>el(root,'div',null,'cp-row '+cls);
 const notice=el(root,'small',local?'':c.owned?'账号养成数据暂未同步，仅展示资料':'未持有或持有状态待同步，仅展示资料','cp-status');
 notice.setAttribute('role','status');
 function action(parent,label,fn,disabled=false,cls=''){
  const b=el(parent,'button',label,cls);b.type='button';b.disabled=disabled;
  b.onclick=()=>{try{fn()}catch(e){notice.textContent=e.name==='QuotaExceededError'?'存储空间不足，未保存':e.message}};
  return b;
 }
 function save(fn){commit(c,fn);saved()}
 const image=(b,url)=>{const img=document.createElement('img');img.src=url;img.alt='';b.prepend(img);return img};
 const choice=row('cp-choice');
 function pick(j,label,url){
  const b=action(choice,label,()=>select(j));b.setAttribute('aria-pressed',String(i===j));
  const img=image(b,url);
  if(page==='skill'||page==='talent'){
   icons??=fetch('assets/astral-element-skill-art.json').then(r=>r.json()).then(v=>v.icons).catch(()=>({}));
   icons.then(map=>{const art=map[c.element]?.[j];if(art&&img.isConnected)img.src=art});
  }
 }
 const footer=()=>row('cp-footer');
 if(page==='growth'){
  let qty=1;
  books.forEach((v,j)=>pick(j,v+(local?' · '+stock(v):''),'assets/materials/icons/00'+(1+j)+'.png'));
  el(row(),'b','Lv.'+(c.level??'—')+' / 90　突破 '+(c.stage??'—')+' / 8');
  const r=row(),amount=el(r,'b'),max=Math.min(999,stock(books[i]));
  const adjust=v=>{qty=Math.max(1,Math.min(max,v));amount.textContent=qty+' 本　经验 +'+(xp[i]*qty).toLocaleString()};
  action(r,'−',()=>adjust(qty-1));action(r,'＋',()=>adjust(qty+1));action(r,'最大',()=>adjust(max));adjust(1);
  const g=p.growth||{},need=g.nextLevelXp,cap=Math.min(90,10*((c.stage??8)+1));
  const ready=local&&c.level>0&&c.level<cap&&Number.isSafeInteger(need)&&need>0&&max>0;
  const f=footer();el(f,'span',c.level>=cap?cap===90?'已满级':'需先突破':need?'经验 '+(g.xp||0)+' / '+need:'暂未配置升级经验');
  action(f,'使用魔导书',()=>save((src,profile)=>{
   const total=Number(g.xp||0)+qty*xp[i];
   if(!Number.isSafeInteger(total)||total<0)throw Error('经验数据异常');
   inventory(profile,books[i]).pay(qty);
   profile.growth.xp=total%need;
   const lv=Math.min(cap,c.level+Math.floor(total/need));
   profile.level=profile.growth.level=lv;
   if(src.combat)src.combat.level=lv;
  }),!ready,'cp-main');
 }else if(page==='skill'){
  const skills=c.skills||[];
  skills.forEach((s,j)=>pick(j,(s.slot||['普攻','主力','衍生','绝招'][j])+'\nLv.'+(local?s.level??1:'—')+'/10','assets/character-roster-v1/icon-skill.png'));
  const s=skills[i];if(!s){el(root,'p','暂无技能资料');return}
  const lv=Number(s.level??1),mat=1+Math.floor(lv/3),gold=lv*1000;
  el(row(),'b',[s.name,s.percent&&s.percent+'%',s.costPct!=null?'耗魔 '+s.costPct+'%':s.cost,s.cooldown?'冷却 '+s.cooldown+' 回合':''].filter(Boolean).join('　'));
  el(root,'div',[s.description,s.effect].filter(Boolean).join('　')||'暂无效果说明');
  const f=footer();
  if(lv>=10){el(f,'b','已达最高等级');return}
  image(f,'assets/materials/icons/004.png');
  el(f,'span',local?'最后的遗愿 × '+mat+'　因玛那 × '+gold:'最后的遗愿 · 因玛那　消耗待同步');
  action(f,'升级技能',()=>save((src,profile)=>{
   inventory(profile,'最后的遗愿').pay(mat);inventory(profile,'因玛那').pay(gold);
   profile.skills[i].level=lv+1;
  }),!local||!Number.isInteger(lv)||lv<1||stock('最后的遗愿')<mat||stock('因玛那')<gold,'cp-main');
 }else if(page==='talent'){
  const progress=t=>t.active?10:Math.min(10,Math.max(0,Number(t.stones??0)));
  c.talents.forEach((t,j)=>pick(j,(t.name||'天赋 '+(j+1))+'\n'+(local?progress(t):'—')+'/10','assets/character-roster-v1/icon-talent.png'));
  const t=c.talents[i];
  el(root,'div',[t?.effect,t?.bonus,c.trait?.body].filter(Boolean).join('　')||'暂无天赋资料');
  const left=t?10-progress(t):10,stone=c.name+'心魂石',f=footer();
  image(f,'assets/recruitment/startrack/heartstone.png');
  el(f,'span','每项需 10 心魂石'+(local?'　持有 '+stock(stone):''));
  action(f,!left?'已激活':local?'消耗 '+left+' 枚激活':'激活',()=>save(src=>{
   inventory(c.comp?src.companionProfile472:src,stone).pay(left);
   Object.assign(src.combat.talents[i],{active:true,stones:10});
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
