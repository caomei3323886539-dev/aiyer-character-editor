// Local player archives only. Keep roster entries intact when switching equipment.
(() => {
'use strict';
const key='aiyer_character_editor_v2';
const fields={hp:'生命',attack:'攻击',defense:'防御',magicAttack:'特攻',magicDefense:'特防',speed:'速度'};
function resolve(e,kind,slot){
  if(kind==='exclusive')return e.exclusive;
  if(kind==='weapon')return e.weapons?.[slot];
  if(kind==='slot')return e.slots?.[slot[0]]?.[slot[1]];
  if(slot==='main')return e.contract;
  if(slot==='companion')return e.contractTypes463?.companion;
  return e.contractTypes463?.ordinary?.[Number(slot.slice(8))];
}
function current(e={}){
  const ref=e.activeWeapon255;
  return ref?resolve(e,ref.kind,ref.slot):e.exclusive;
}
function sync(c){
  const e=c.equipment,t=e.contractTypes463||{};
  const bonus={hp:0,attack:0,defense:0,speed:0,mp:0};
  for(const x of [e.contract,c.characterType==='companion'&&t.companion,...(t.ordinary||[])]){
    if(x?.ownerBonus2128!==true)continue;
    for(const k of ['hp','attack','defense','speed']){
      const alt=k==='attack'?x.magicAttack:k==='defense'?x.magicDefense:0;
      bonus[k]+=Math.round(.3*Math.max(0,Number(x[k])||0,Number(alt)||0));
    }
  }
  e.ownerContractBonus2128=bonus;
  c.combat??={};
  const base=c.combat.baseAttributes??={};
  for(const [k,v] of Object.entries(bonus))(base[k]??={}).contractBonus=String(v);
}
// Growth curves from the archive editor and equipment generator.
function contractSpecies295(x){if(x.speciesProfile298&&contractBaseStats296[x.speciesProfile298])return x.speciesProfile298;const t=[x.species,x.race,x.type,x.name].filter(Boolean).join(' ');return /龙|巨龙/.test(t)?'龙裔':/精灵|妖精|灵体/.test(t)?'星灵':/兽|狼|狐|猫|虎|狮/.test(t)?'兽裔':/机械|构装|人偶|机甲/.test(t)?'构装':/植物|花|树|藤/.test(t)?'森灵':'泛用'}
const contractBaseStats296={龙裔:[336,69,55,68,53,48],星灵:[285,49,47,78,64,61],兽裔:[312,73,49,47,48,70],构装:[324,65,65,52,60,44],森灵:[330,49,57,65,62,50],泛用:[300,60,50,60,50,55]};
const contractStatKeys296=['hp','attack','defense','magicAttack','magicDefense','speed'];
function contractInitial296(x){const preset=x.initialSpeciesStats296||{};const defaults=contractBaseStats296[contractSpecies295(x)];return Object.fromEntries(contractStatKeys296.map((k,i)=>[k,Number.isInteger(Number(preset[k]))&&String(preset[k]??'')!==''&&Number(preset[k])>=1&&Number(preset[k])<=9999?Number(preset[k]):defaults[i]]))}
function contractSeed294(x){const src=[x.name,x.species,x.race,x.type,x.description].map(v=>String(v||'')).join('|');let h=2166136261;for(let i=0;i<src.length;i++)h=Math.imul(h^src.charCodeAt(i),16777619);return (h>>>0)%10000}
function contractIndividual294(x){const seed=Number.isInteger(Number(x.individualSeed294))&&String(x.individualSeed294??'')!==''?Number(x.individualSeed294)%10000:contractSeed294(x);const keys=['hp','attack','defense','magicAttack','magicDefense','speed'];return Object.fromEntries(keys.map((k,i)=>[k,((Math.imul(seed^(i+1)*2654435761,2246822519)>>>0)%17)-8]))}
const contractNatures2110={
 '均衡':{up:null,down:null},'勇敢':{up:'attack',down:'speed'},'固执':{up:'attack',down:'magicAttack'},'顽皮':{up:'attack',down:'magicDefense'},
 '大胆':{up:'defense',down:'attack'},'淘气':{up:'defense',down:'magicAttack'},'悠闲':{up:'defense',down:'speed'},
 '内敛':{up:'magicAttack',down:'attack'},'冷静':{up:'magicAttack',down:'speed'},
 '沉着':{up:'magicDefense',down:'attack'},'温和':{up:'magicDefense',down:'defense'},
 '胆小':{up:'speed',down:'attack'},'爽朗':{up:'speed',down:'magicAttack'}
};
function contractNature2110(x){return contractNatures2110[x.nature2110]?x.nature2110:'均衡'}
function contractDraft286(x,level,stars){
 const l=Math.max(1,Math.min(90,Math.floor(Number(level)||1))),s=Math.max(1,Math.min(5,Math.floor(Number(stars)||1)));
 const scale=(.6+.1*s)*(1+(l-1)*.025),individual=contractIndividual294(x),initial=contractInitial296(x),nature=contractNatures2110[contractNature2110(x)];
 return Object.fromEntries(contractStatKeys296.map(k=>{
 const modifier=k===nature.up?1.1:(k===nature.down?0.9:1);
 return [k,Math.max(1,Math.round(initial[k]*scale*(1+individual[k]/100)*modifier))];
 }));
}
const weaponTypeOptions={'巨剑':'重型','巨斧':'重型','战锤':'重型','巨镰':'重型','重炮':'重型','盾牌':'防御','法杖':'元素专精','魔导书':'元素专精','法球':'元素专精','双刃':'迅捷','匕首':'迅捷','短剑':'迅捷','长弓':'远程','弩':'远程','枪械':'远程','长枪':'长柄','长镰':'长柄','戟':'长柄','单手剑':'均衡','刀':'均衡','其他':'通用'};const weaponRoles=['输出','坦克','辅助','治疗','召唤'];
function weaponGrowth(x,level,stars,element){
const l=Math.max(1,Math.min(90,Math.floor(Number(level)||1))),s=Math.max(1,Math.min(5,Math.floor(Number(stars)||1)));
const lore=[x.name,x.effect,x.description].map(v=>String(v||'')).join(' ');
const types=[['重型',/巨剑|大剑|双手剑|巨斧|战锤|重炮|巨镰|重型/,1.18,.88],['防御',/重盾|盾牌|盾/, .82,1.03],['元素专精',/法杖|魔导书|法典|魔杖|法球|元素核心/, .88,1.20],['迅捷',/双刃|匕首|短剑|双刀/, .94,1.08],['远程',/长弓|弓|弩|枪械|炮/,1.06,.96],['长柄',/长枪|长矛|长镰|镰|戟/,1.10,.94],['均衡',/剑|刀/,1,1]];
const t=(x.weaponType&&Object.hasOwn(weaponTypeOptions,x.weaponType)?types.find(v=>v[0]===weaponTypeOptions[x.weaponType]):types.find(v=>v[1].test(lore)))||['通用',null,1,1];
const elemental=/元素专精|元素共鸣|元素增幅|魔力凝聚|元素转化/.test(lore),physical=/物理专精|重击|破甲|纯物理/.test(lore);
const bias=elemental&&!physical?-.07:physical&&!elemental?.07:0;
const role=x.position==='坦克'?80:['辅助','治疗','召唤'].includes(x.position)?90:120;
const advance=Math.min(8,Math.floor((l-1)/10)),growth=1+(l-1)*.022+advance*.035;
const elementWeight=({'火':1.02,'水':1,'风':1,'雷':1.02,'冰':1,'草':1,'地':.98,'光':1,'暗':1.02,'空数':1.04})[element]||1;
return {attack:Math.round(role*(.6+.1*s)*growth*(t[2]+bias)),damage:Math.round((3+s+(l-1)*.09+advance*.13)*(t[3]-bias)*elementWeight*10)/10,level:l,stars:s,profile:t[0],advance};
}
function train(c,x,kind){
  const pet=kind==='contract',e=c.equipment;
  const policy=kind==='exclusive'?e.progression46?.weapon:null;
  const lv=Number(policy?.level||x.level||1),stars=Number(x.stars||x.star||x.starLevel||1);
  const cap=Math.min(90,Number(policy?.maxLevel??90));
  if(!Number.isInteger(lv)||lv<1||!Number.isInteger(cap)||lv>=cap)throw Error('已达等级上限或等级无效');
  const growth=l=>pet?contractDraft286(x,l,stars):weaponGrowth({...x,position:x.generationRole||x.role,weaponType:x.generationWeaponType||x.weaponType},l,stars,x.element);
  const a=growth(lv),b=growth(lv+1);
  const lines=['Lv. '+lv+' → Lv. '+(lv+1)];
  for(const [k,title] of Object.entries(pet?fields:{attack:'基础攻击',elementDamage:'元素伤害'})){
    const g=k==='elementDamage'?'damage':k;
    const stored=x[k]??(k==='attack'?x.baseAttack:undefined);
    const old=stored==null||stored===''?a[g]:Number(stored);
    if(!Number.isFinite(old))throw Error('属性格式无效');
    x[k]=Math.round((old+b[g]-a[g])*10)/10;
    lines.push(title+' '+old+' → '+x[k]);
  }
  const qty=Number(policy?.materialPerLevel??0),fee=Number(policy?.currencyPerLevel??0);
  if(![qty,fee].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('消耗配置无效');
  const bag=e.inventory;
  if(qty){
    let need=qty;
    if(!policy.materialName)throw Error('缺少材料配置');
    for(const items of Object.values(bag?.categories||{})){
      if(!Array.isArray(items))continue;
      for(const item of items){
        if(item?.name!==policy.materialName||!Number.isSafeInteger(Number(item.qty))||item.qty<1)continue;
        const used=Math.min(need,item.qty);item.qty-=used;need-=used;
        if(!need)break;
      }
      if(!need)break;
    }
    if(need)throw Error(policy.materialName+'不足，需要 '+qty);
    lines.push(policy.materialName+' × '+qty);
  }
  if(fee){
    if(!Number.isSafeInteger(Number(bag?.currency))||bag.currency<fee)throw Error('本地货币不足，需要 '+fee);
    bag.currency-=fee;
    lines.push('本地货币 × '+fee);
  }
  if(!qty&&!fee)lines.push('本地档案未设置消耗');
  x.level=lv+1;
  if(policy)policy.level=x.level;
  if(pet&&x.ownerBonus2128)sync(c);
  return lines.join('\n');
}
function dialog(title,body,accept){
  const d=document.createElement('dialog');d.className='loadout-dialog';
  const heading=document.createElement('strong'),p=document.createElement('p');
  heading.textContent=title;p.textContent=body;d.append(heading,p);
  function action(label,fn){
    const b=document.createElement('button');b.textContent=label;
    b.onclick=()=>{d.close();fn?.()};d.append(b);
  }
  action(accept?'取消':'关闭');
  if(accept)action('确认培养',accept);
  d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
function controls(parent,record,refresh){
  const {kind,slot,ownerId,index,snapshot}=record,pet=kind==='contract';
  const row=document.createElement('div');row.className='loadout-actions';parent.append(row);
  function perform(action){
    const before=localStorage.getItem(key),data=JSON.parse(before||'null'),c=data?.list?.[index];
    const e=c?.equipment||{},x=resolve(e,kind,slot);
    if(window.parent!==window&&window.parent.aiyerProfileBridge)throw Error('请在本地角色档案中操作');
    if(!ownerId||String(c?.id)!==ownerId||!x||typeof x!=='object'||JSON.stringify(e)!==snapshot)throw Error('档案已变化或缺少本地记录，请重新进入页面');
    function commit(){
      if(!row.isConnected||localStorage.getItem(key)!==before)throw Error('档案已变化，请重新进入页面');
      localStorage.setItem(key,JSON.stringify(data));refresh();
    }
    if(action==='培养')return dialog(record.name+' · 本地培养',train(c,x,kind),()=>attempt(commit));
    if(pet){x.ownerBonus2128=action==='出战';sync(c)}
    else if(action==='装备'){
      const old=current(e);if(old)old.equipped=false;
      if(kind==='exclusive')delete e.activeWeapon255;
      else e.activeWeapon255={kind,slot};
      x.equipped=true;
    }else x.equipped=false;
    commit();
  }
  function attempt(fn){try{fn()}catch(err){dialog('操作未完成',err.message)}}
  for(const [i,label] of (pet?['培养','出战','休息']:['培养','装备','卸下']).entries()){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.disabled=i===1?record.active:i===2?!record.active:false;
    b.onclick=()=>attempt(()=>perform(label));row.append(b);
  }
}
window.AstralLoadout={controls,current,fields};
})();
