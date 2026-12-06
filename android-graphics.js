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
function create(storage){
 let values=load(storage);const listeners=new Set();
 function get(){return Object.freeze({...values})}
 function set(key,value){
  if(!activeFields.includes(key)||!fields[key].includes(value))throw Error('画质项目尚未启用或档位无效');
  if(values[key]===value)return get();
  const next={...values,[key]:value};
  // Do not report a successful setting change if persistence fails.
  storage.setItem(KEY,JSON.stringify({schema:1,values:next}));values=next;
  for(const fn of listeners){try{fn(get())}catch(e){if(typeof console!=='undefined')console.warn('AstralGraphics listener',e)}}
  return get()
 }
 return Object.freeze({get,set,effectProfile:()=>effects[values.effects],subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}});
}
const api={KEY,fields,presets,defaults,effects,activeFields,normalize,create};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const state=create({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)});
window.AstralGraphics=Object.freeze({...api,...state});
const root=document.getElementById('astralGraphicsSettings');if(!root)return;
const group=document.createElement('section');group.className='asv-graphics';
const title=document.createElement('h3');title.textContent='图形质量';group.append(title);
const buttons=[];
function update(){const values=state.get();for(const [key,value,b] of buttons)b.setAttribute('aria-pressed',String(values[key]===value))}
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
root.append(group);state.subscribe(update);update()
})();
