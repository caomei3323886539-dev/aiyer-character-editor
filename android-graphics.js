/* V5.7.7: validated graphics settings and independently activated render capabilities. */
(function(){
'use strict';
const KEY='astral_graphics_v1',levels=Object.freeze(['low','medium','high','ultra']);
const fields=Object.freeze({resolution:Object.freeze([50,75,100]),aa:Object.freeze(['off','low','high']),lighting:levels,texture:levels,effects:levels});
const presets=Object.freeze(Object.fromEntries(levels.map((level,i)=>[level,Object.freeze({resolution:[50,75,100,100][i],aa:['off','low','high','high'][i],lighting:level,texture:level,effects:level})])));
const defaults=presets.high;
const effects=Object.freeze({low:Object.freeze({ring:false,particles:0,maxActive:4}),medium:Object.freeze({ring:true,particles:1,maxActive:8}),high:Object.freeze({ring:true,particles:3,maxActive:12}),ultra:Object.freeze({ring:true,particles:5,maxActive:16})});
// Only registered, implemented controls are available to the user.
const activeFields=Object.freeze(['resolution','aa','lighting','texture','effects']);
function normalize(input){const out={...defaults};for(const k of Object.keys(fields))if(input&&Object.prototype.hasOwnProperty.call(input,k)&&fields[k].includes(input[k]))out[k]=input[k];return out}
function load(storage){try{const raw=JSON.parse(storage.getItem(KEY)||'null');return raw?.schema===1?normalize(raw.values):{...defaults}}catch{return {...defaults}}}
function presetOf(values){return levels.find(level=>activeFields.every(k=>values[k]===presets[level][k]))||'custom'}
function create(storage){
 let values=load(storage);const listeners=new Set();
 function get(){return Object.freeze({...values})}
 function commit(next){
  if(activeFields.every(k=>next[k]===values[k]))return get();
  storage.setItem(KEY,JSON.stringify({schema:1,values:next}));values=next;
  const snapshot=get();for(const fn of listeners){try{fn(snapshot)}catch(e){if(typeof console!=='undefined')console.warn('AstralGraphics listener',e)}}
  return snapshot
 }
 function set(key,value){
  if(!activeFields.includes(key)||!fields[key].includes(value))throw Error('画质项目尚未启用或档位无效');
  return commit({...values,[key]:value})
 }
 function applyPreset(level){if(!levels.includes(level))throw Error('无效画质预设');return commit({...presets[level]})}
 function reset(){return applyPreset('high')}
 return Object.freeze({get,set,applyPreset,reset,preset:()=>presetOf(values),effectProfile:()=>effects[values.effects],subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}});
}
const api={KEY,fields,presets,defaults,effects,activeFields,normalize,presetOf,create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const state=create({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)});
window.AstralGraphics=Object.freeze({...api,...state});
const root=document.getElementById('astralGraphicsSettings');if(!root)return;
const group=document.createElement('section');group.className='asv-graphics';
const title=document.createElement('h3');title.textContent='图形质量';group.append(title);
const buttons=[],presetButtons=[];
const status=document.createElement('span');status.className='asv-preset-status';status.setAttribute('role','status');
function update(){const values=state.get(),preset=state.preset();for(const [key,value,b] of buttons)b.setAttribute('aria-pressed',String(values[key]===value));for(const [value,b] of presetButtons)b.setAttribute('aria-pressed',String(preset===value));status.textContent=preset==='custom'?'自定义':'已自动保存'}
function safely(action){try{action();update()}catch(e){window.AstralMessage?.notify('无法保存画质设置，请检查可用存储空间','error')}}
const presetRow=document.createElement('div');presetRow.className='asv-quality-row';const presetLabel=document.createElement('strong');presetLabel.textContent='整体画质';presetRow.append(presetLabel);
const presetChoices=document.createElement('div');presetChoices.className='asv-quality-options';presetChoices.style.setProperty('--asv-columns','4');presetChoices.setAttribute('role','group');presetChoices.setAttribute('aria-label','整体画质');
for(const [i,v] of levels.entries()){const b=document.createElement('button');b.type='button';b.className='asv-quality-option';b.textContent=['低','中','高','极高'][i];b.onclick=()=>safely(()=>state.applyPreset(v));presetChoices.append(b);presetButtons.push([v,b])}
presetRow.append(presetChoices);group.append(presetRow);const note=document.createElement('p');note.className='asv-quality-hint';note.append('选择预设联动五项画质，手动调整后自动识别。',status);group.append(note);
function options(key,name,labels,hintText){
 const row=document.createElement('div');row.className='asv-quality-row';
 const label=document.createElement('strong');label.textContent=name;row.append(label);
 const choices=document.createElement('div');choices.className='asv-quality-options';choices.style.setProperty('--asv-columns',String(fields[key].length));choices.setAttribute('role','group');choices.setAttribute('aria-label',name);
 for(const [i,v] of fields[key].entries()){const b=document.createElement('button');b.type='button';b.className='asv-quality-option';b.textContent=labels[i];b.onclick=()=>{try{state.set(key,v);update()}catch(e){window.AstralMessage?.notify('无法保存画质设置，请检查可用存储空间','error')}};choices.append(b);buttons.push([key,v,b])}
 row.append(choices);group.append(row);const hint=document.createElement('p');hint.className='asv-quality-hint';hint.textContent=hintText;group.append(hint)
}
options('resolution','渲染分辨率',['50%','75%','100%'],'控制大厅背景与点击光效内部缓冲区；文字、立绘和界面控件不降分辨率。');
options('aa','抗锯齿',['关闭','低','高'],'二维原画及光效重采样；不属于三维 MSAA。');
options('lighting','光影质量',['低','中','高','极高'],'控制大厅环境光、边缘暗影与立绘投影，保留原画昼夜光影。');
options('texture','纹理质量',['低','中','高','极高'],'控制大厅背景解码纹理尺寸；不修改原画或用户立绘。');
options('effects','特效质量',['低','中','高','极高'],'调节点击光效复杂度。交互设置中的光效开关仍优先。');
const actions=document.createElement('div');actions.className='asv-graphics-actions';const reset=document.createElement('button');reset.type='button';reset.className='asv-graphics-reset';reset.textContent='恢复默认画质';reset.onclick=()=>safely(()=>state.reset());actions.append(reset);group.append(actions);root.prepend(group);state.subscribe(update);update()
})();
