(()=>{'use strict';
const E=window.AstralPortraitCombat;
function mount(root,{read,leave}){
root.classList.add('apb-workspace');root.replaceChildren();
const el=(tag,txt,parent,cls)=>{const n=document.createElement(tag);if(txt!==null)n.textContent=txt;if(cls)n.className=cls;if(parent)parent.append(n);return n};
const btn=(txt,parent,fn)=>{const b=el('button',txt,parent);b.type='button';b.onclick=fn;return b};
const panel=el('section',null,root,'apb-panel');
const header=el('header',null,panel,'apb-head');el('strong','讨伐 · 模拟作战',header);el('small','APB 0.1.0 / 测试数据 · 不写入存档',header);
const pick=el('div',null,panel,'apb-pick');const select=el('select',null,pick);select.setAttribute('aria-label','出战角色');
const list=read();select.add(new Option('训练角色（测试属性）','demo'));list.forEach((c,i)=>select.add(new Option(String(c.name||c.companionProfile472?.name||'未命名角色'),String(i))));
const hint=el('p','首期：单人训练战，角色档案只读；技能倍率为测试配置。',pick,'apb-note');
let state=null,chosen=null;
const board=el('div',null,panel,'apb-board');const cards=[];
for(const side of ['ally','enemy']){const card=el('div',null,board,'apb-card '+side);const img=el('img',null,card);img.alt='';img.hidden=true;img.onerror=()=>{img.hidden=true};const label=el('strong','',card);const hp=el('progress',null,card);hp.setAttribute('aria-label','生命');const mp=el('progress',null,card);mp.setAttribute('aria-label','魔力');const stats=el('small','',card);cards.push({img,label,hp,mp,stats})}
const actions=el('div',null,panel,'apb-actions');const buttons=E.skills.map((k,i)=>btn(k.name+' · '+k.cost+' MP',actions,()=>{if(!E.available(state,i))return;state=E.step(state,i);advance();draw()}));
const log=el('p','请选择出战角色。',panel,'apb-log');log.setAttribute('role','status');
function advance(){let count=0;while(!state.result&&E.actor(state)==='enemy'&&count++<200)state=E.step(state)}
function draw(){if(!state)return;const units=[state.ally,state.enemy];cards.forEach((c,i)=>{const u=units[i];c.hp.max=u.maxHp;c.hp.value=u.hp;c.mp.max=Math.max(1,u.maxMp);c.mp.value=u.mp;c.stats.textContent='HP '+Math.round(u.hp)+'/'+Math.round(u.maxHp)+' · MP '+Math.round(u.mp)+'/'+Math.round(u.maxMp)});buttons.forEach((b,i)=>b.disabled=!E.available(state,i));log.textContent=(state.result?({win:'战斗胜利',lose:'战斗失败',draw:'达到行动上限'}[state.result]+' · '):'')+state.log.slice(-3).map(x=>(x.side==='ally'?'我方':'敌方')+' '+x.skill+'：'+x.damage+' 伤害').join('；')}
function start(){try{chosen=select.value==='demo'?null:list[Number(select.value)];const demo={hp:6000,mp:100,attack:1200,defense:300,speed:120};const base=chosen?window.aiyerSettlement350.snapshot(chosen).base:demo;state=E.create(base,{hp:7000,mp:100,attack:650,defense:250,speed:95});cards[0].label.textContent=chosen?String(chosen.name||chosen.companionProfile472?.name||'未命名角色'):'训练角色';cards[1].label.textContent='训练魔物（测试）';const src=chosen?art(chosen):'';cards[0].img.hidden=true;cards[0].img.removeAttribute('src');if(typeof src==='string'&&/^data:image\/(png|jpeg|webp);/i.test(src)){cards[0].img.src=src;cards[0].img.hidden=false}advance();draw();hint.textContent=chosen?'已读取档案结算快照；技能仍为测试配置，不写入存档。':'使用训练属性，不写入存档。'}catch(e){state=null;buttons.forEach(b=>b.disabled=true);log.textContent='无法开始：'+e.message+'。请完善角色属性或选择训练角色。'}}
btn('开始 / 重新挑战',pick,start);buttons.forEach(b=>b.disabled=true);start();
}
window.AstralPortraitBattle={mount};
})();
