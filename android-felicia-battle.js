(()=>{
 'use strict';
 const outcome={win:'胜利',lose:'失败',draw:'平局'};
 const explanations=['选择一名敌人','选择已有灵魂印记的敌人','选择一名存活的队友','攻击敌方全体'];
 function mount(root,{stage,party,request,leave}){
  const first=party[0],ids=party.map(c=>c.id);
  let closed=false,busy=false,game=null,snapshot=null,receipt=null,phase='',selected=null,msg='';
  const doc=root.ownerDocument;
  const page=doc.createElement('section');
  page.className='asoul-battle';
  root.replaceChildren(page);
  function make(parent,tag,cls,txt){
   const node=doc.createElement(tag);
   if(cls)node.className=cls;
   if(txt!=null)node.textContent=txt;
   parent.append(node);
   return node;
  }
  function btn(parent,label,click,disabled=false){
   const b=make(parent,'button','asoul-btn',label);b.type='button';b.disabled=disabled;
   if(click)b.onclick=click;
   return b;
  }
  const header=make(page,'header','asoul-header');
  make(header,'span','',stage.title+' · 灵魂系演练');
  btn(header,'返回编队',leave);
  const status=make(page,'p','asoul-status');status.setAttribute('role','status');
  const body=make(page,'div','asoul-body');
  const actions=make(page,'div','asoul-actions');
  const names=()=>party.map(c=>c.name).concat(snapshot.options.enemies.map((_,i)=>stage.enemies[i]?.name||'训练目标 '+(i+1)));
  function combatView(parent,s,start,end){
   for(const u of s.units.slice(start,end)){
    const art=u.id<s.split?party[u.id].battlePortrait:'assets/character/hunt/training-sentinel.png';
    const card=make(parent,'article','asoul-unit');
    if(art){const img=make(card,'img','asoul-art');img.src=art;img.alt=''}
    make(card,'strong','',names()[u.id]);
    make(card,'span','','生命 '+u.hp+' / '+u.maxHp+' · 魔力 '+u.mp+' / '+u.maxMp);
    const tags=[u.mark?'灵魂印记 ×'+u.mark:'',s.link?.id===u.id?'伤害转移 '+s.link.ratio+'%':'',s.share?.id===u.id?'生命共享':'',u.shield?'护盾 '+u.shield:''].filter(Boolean);
    if(tags.length)make(card,'span','asoul-tags',tags.join(' · '));
   }
  }
  function draw(){
   if(closed)return;
   body.replaceChildren();actions.replaceChildren();
   const s=game?.view();
   status.textContent=msg||(busy?'正在同步服务端…':s?.outcome?outcome[s.outcome]+' · 等待服务器核对':s?'第 '+(s.round+1)+' 次行动 · '+(s.rest?'灵魂枯竭':'请选择技能'):'等待开始');
   if(!s){
    if(!busy&&phase==='start-error')btn(actions,'重新开始',start);
    return;
   }
   combatView(make(body,'section','asoul-side'),s,0,s.split);
   combatView(make(body,'section','asoul-side'),s,s.split,s.units.length);
   if(receipt){make(actions,'strong','',outcome[receipt.result.outcome]+' · 服务端已确认（训练无奖励）');return}
   if(s.outcome){
    if(!busy&&phase==='finish-error')btn(actions,'重试提交战斗',finish);
    return;
   }
   const available=game.choices();
   const skillButtons=make(actions,'div','asoul-skills');
   snapshot.profile.skills.forEach((skill,slot)=>{
    const choices=available.filter(c=>c.slot===slot);
    const b=btn(skillButtons,skill.name,()=>{
     if(slot===3){act(choices[0]);return}
     selected=slot;draw();
    },busy||!choices.length);
    b.setAttribute('aria-pressed',String(selected===slot));
    b.title=choices.length?explanations[slot]:'条件、魔力或冷却未满足';
   });
   if(selected!==null){
    const targets=make(actions,'div','asoul-targets');make(targets,'span','',explanations[selected]);
    for(const cmd of available.filter(c=>c.slot===selected)){
     btn(targets,names()[cmd.target],()=>act(cmd),busy);
    }
   }
  }
  function act(cmd){
   if(closed||busy||!cmd)return;
   try{
    game.act(cmd);selected=null;msg='';draw();
    if(game.view().outcome)void finish();
   }catch{msg='该指令当前无法执行。';draw()}
  }
  async function finish(){
   if(closed||busy||receipt||!game?.view().outcome)return;
   busy=true;msg='';draw();
   try{
    const replay=game.request();
    const received=await request('finish',replay);
    if(closed)return;
    if(received?.battleId!==replay.battleId||received?.credited!==false||received?.pending!==false||received?.result?.outcome!==game.view().outcome)throw Error('receipt');
    receipt=received;msg='';
   }catch(e){
    phase='finish-error';
    msg=e.code==='FELICIA_MATCH_CHANGED'?'编队、养成或角色发行状态已变化，请返回编队重新开始。':'服务器未确认结算。可重试同一场战斗。';
   }finally{busy=false;draw()}
  }
  async function start(){
   if(busy||closed)return;
   if(stage.id!=='01-01'||first?.mechanism!=='soul-link-v1'||ids.slice(1).some(id=>id!=='CHR-900001')){
    msg='当前仅星桥演练开放验收：请将菲莉娅放在第一位，队友可选已持有的斯蕾缇娅。';draw();return;
   }
   busy=true;msg='';draw();
   try{
    const data=await request('start',{ids});
    if(closed)return;
    if(data?.profile?.id!==first.id||data.profile.revision!==first.revision||
      data.profile.mechanism!==first.mechanism||data.options?.allies?.length!==ids.length-1||
      !data.options?.enemies?.length||typeof data.battleId!=='string')throw Error('snapshot');
    snapshot=data;game=window.AstralFormation.play(snapshot);
   }catch{phase='start-error';msg='未能取得正式战斗快照。请确认验收服与账号角色授权后重试。'}
   finally{busy=false;draw()}
   if(!closed&&game?.view().outcome)void finish();
  }
  void start();
  return ()=>{closed=true;page.remove()};
 }
 window.AstralSoulBattle=Object.freeze({mount});
})();
