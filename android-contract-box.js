/* Android contract storage is a read-only view of the character archive. */
(() => {
  'use strict';
  const ART='assets/contract-box-v1/';
  const SIZE=30;
  const ELEMENTS=['火','水','风','雷','冰','草','地','光','暗','空数'];
  const COLORS=['#ffe7e5','#e1f2ff','#d7f4ff','#f0e6ff','#e2efff','#e3f5e9','#faedde','#fff3d9','#eee5fa','#e8e7fc'];
  const scalar=x=>typeof x==='string'||typeof x==='number'?String(x).trim():'';
  const first=(...x)=>x.map(scalar).find(Boolean)||'';
  const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const localArt=x=>typeof x==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(x);
  const number=n=>String(n).padStart(2,'0');
  function mark(x) {
    const seed=scalar(x.individualSeed294);
    if(/^\d+$/.test(seed)&&Number.isSafeInteger(Number(seed)))return String(Number(seed)%10000).padStart(4,'0');
    // Same deterministic ID fallback as the Web contract profile. Never write it back.
    let hash=2166136261;
    const key=[x.name,x.species,x.race,x.type,x.description].map(v=>String(v||'')).join('|');
    for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
    return String((hash>>>0)%10000).padStart(4,'0');
  }
  function records(list) {
    const out=[];
    (Array.isArray(list)?list:[]).forEach((c,i)=>{
      if(!object(c))return;
      const equipment=c.equipment||{},types=equipment.contractTypes463||{};
      const companion=c.characterType==='companion';
      const cp=companion?c.companionProfile472||{}:{};
      function add(x,slot,type) {
        if(!object(x))return;
        const artwork=[x.contractArtwork2126,x.image,x.imageUrl,x.portrait,x.avatar].find(localArt)||'';
        const pixel=localArt(x.contractPixelArtwork)?x.contractPixelArtwork:'';
        const rawElement=first(x.element,x.attribute,x.elementType).replace(/元素$/,'').replace(/^木$/,'草');
        const personality=first(x.personality2100,x.personality), meeting=first(x.meetingPlace2100,x.meetingPlace);
        const description=scalar(x.description), name=scalar(x.name);
        const stats=['hp','attack','defense','magicAttack','magicDefense','speed'].some(k=>scalar(x[k])!=='');
        if(![name,rawElement,description,personality,meeting,artwork,pixel,scalar(x.species),scalar(x.race),scalar(x.position),
          scalar(x.individualSeed294),object(x.initialSpeciesStats296)&&Object.keys(x.initialSpeciesStats296).length,Number(x.level)>1,stats].some(Boolean))return;
        const owner=(companion?[cp.name,cp.contractorName,cp.characterName,x.owner,x.master,c.name]:[x.owner,x.master,c.name])
          .map(scalar).find(value=>value&&!['未命名角色','未命名伴生器','未设定','—'].includes(value))||'';
        out.push({id:i+':'+slot,type,name:name||'未命名契约物',artwork,pixel,element:rawElement,owner,number:mark(x),personality,meeting,description});
      }
      add(equipment.contract,'main','普通契约物');
      if(companion)add(types.companion,'companion','伴生物');
      if(Array.isArray(types.ordinary))types.ordinary.forEach((x,j)=>add(x,'ordinary'+j,'普通契约物'));
    });
    return out;
  }
  function view(items,{box=0,element=''}={}) {
    // Filtering leaves records in their original box; no implicit reorganization.
    const pages=Math.max(1,Math.ceil(items.length/SIZE));
    const page=Math.max(0,Math.min(pages-1,Number.isInteger(box)?box:0));
    const slots=items.slice(page*SIZE,(page+1)*SIZE);
    const match=x=>!element||(element==='none'?!x.element:x.element===element);
    return {page,pages,occupied:slots.length,slots:Array.from({length:SIZE},(_,i)=>slots[i]&&match(slots[i])?slots[i]:null)};
  }
  const elementIcon=e=>ELEMENTS.includes(e)?'assets/elements/'+encodeURIComponent(e)+'.webp':'';
  const WHITE_FEATHER_SIGNATURES=new Set([
    'bb0986ac515e095094cd87d7d704e984a4f2372433e00482523de41551a69e12',
    // Known Web export encodings of the same supplied artwork.
    '2248750a80a0e195399ea27042cbc92660fc07c1a9728bc3a75d0a51c5edd7a3',
    '93ee8311e35dea6da872b150676f1c308a8e16258cbe8dbd08cd66401ba865d1',
    '3bcc20187d175c2578ec59709dbe973d512ac9f664cbc6b26e3dff41009554a3',
    '8101e376c56c8183c71486f5e97e68424ce81ec9204068535210f307e4585c22',
    '264bef49994eefdff5544afaaaae9681aff6f5e10aedb2ed278b04691d99a239',
  ]);
  async function thumbnail(data) {
    // The reference sprite is selected by matching the actual art, never an element or a name.
    if(globalThis.crypto?.subtle && data.length<=7e6){
      try{
        const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),ch=>ch.charCodeAt(0));
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
        if(WHITE_FEATHER_SIGNATURES.has(digest))return ART+'white-feather.png';
      }catch{}
    }
    const source=new Image();source.src=data;await source.decode();
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
    const ratio=30/Math.max(source.naturalWidth,source.naturalHeight);
    const w=Math.max(1,Math.round(source.naturalWidth*ratio)),h=Math.max(1,Math.round(source.naturalHeight*ratio));
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,Math.floor((32-w)/2),Math.floor((32-h)/2),w,h);
    const pixels=ctx.getImageData(0,0,32,32);
    for(let i=0;i<pixels.data.length;i+=4){
      pixels.data[i+3]=pixels.data[i+3]>=128?255:0;
      for(let c=0;c<3;c++)pixels.data[i+c]=Math.round(pixels.data[i+c]/36)*36;
    }
    ctx.putImageData(pixels,0,0);
    return canvas.toDataURL('image/png');
  }
  let s=null;
  function add(parent,tag,cls,text) {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent,cls,text,action,label){
    const b=add(parent,'button',cls,text);b.type='button';
    if(label)b.setAttribute('aria-label',label);
    b.onclick=action;return b;
  }
  function image(parent,cls,src,alt=''){
    const img=add(parent,'img',cls);img.src=src;img.alt=alt;img.draggable=false;
    return img;
  }
  function showPixel(cell,record){
    const fallback=ART+'archive-egg.png';
    const img=image(cell,'acb-sprite',record.pixel||fallback);
    img.onerror=()=>{img.onerror=null;img.src=fallback;};
    if(record.pixel||!record.artwork)return;
    if(!s.previews.has(record.id))s.previews.set(record.id,thumbnail(record.artwork).catch(()=>fallback));
    s.previews.get(record.id).then(src=>{if(img.isConnected)img.src=src;});
  }
  function drawDetail(panel,record){
    if(!record){
      panel.classList.add('acb-detail-empty');
      const empty=add(panel,'div','acb-empty-center');
      image(empty,'acb-empty-emblem',ART+'archive-egg.png');
      add(empty,'h2','',s.items.length?'当前箱没有符合条件的契约物':'暂无契约物');
      add(empty,'p','',s.items.length?'试试切换收纳箱，或清除元素筛选。':'在契约档案中查看资料；有记录时会显示在收纳格。');
      if(s.element)button(empty,'acb-detail-choice','清除筛选',()=>{s.element='';s.open=false;render('filter')});
      else if(!s.items.length)button(empty,'acb-detail-choice','查看契约档案',()=>s.host.querySelector('.acb-head .ael-entry')?.click());
      return;
    }
    const stage=add(panel,'div','acb-portrait');panel.classList.toggle('acb-detail-no-art',!record.artwork);
    if(record?.artwork){
      const backdrop=image(stage,'acb-artfill',record.artwork);
      backdrop.setAttribute('aria-hidden','true');
      const main=image(stage,'acb-art',record.artwork,record.name+'原画');
      main.onerror=()=>{main.remove();backdrop.remove();panel.classList.add('acb-detail-no-art');image(stage,'acb-art-empty',ART+'archive-egg.png');add(stage,'span','acb-empty-art-note','立绘暂不可用');};
    }else{
      image(stage,'acb-art-empty',ART+'archive-egg.png');
      add(stage,'span','acb-empty-art-note','尚未配置立绘');
    }

    const info=add(panel,'section','acb-info');
    const title=add(info,'div','acb-info-head');
    add(title,'h2','',record.name);
    const fields=add(info,'dl','acb-fields');
    for(const [label,value] of [['契约类型',record.type],['属性',record.element],['主人',record.owner],['编号',record.number]]){
      const row=add(fields,'div');add(row,'dt','',label);
      const dd=add(row,'dd');
      if(label==='属性'&&elementIcon(value))image(dd,'acb-mini',elementIcon(value));
      const text=add(dd,'span','',value||'—');if(value)text.title=value;
    }
    const story=add(info,'div','acb-story');
    if(record.personality){const p=add(story,'p');add(p,'b','','性格：');p.append(record.personality);}
    const meeting=add(story,'p','acb-meeting');
    image(meeting,'acb-meeting-icon','assets/character-roster-v1/icon-star.png');
    add(meeting,'b','','相遇记录');add(meeting,'span','',record.meeting||'待填写');
    if(record.description&&record.description!==record.meeting){const p=add(story,'p');add(p,'b','','说明：');p.append(record.description);}
    const nav=add(info,'div','acb-detail-nav');
    nav.setAttribute('role','group');nav.setAttribute('aria-label','契约物资料分类');
    const buttons=['基本资料','相遇记录'].map((label,i)=>button(nav,'acb-detail-choice',label,()=>show(i)));
    function show(index){fields.hidden=index!==0;story.hidden=index!==1;buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));}
    show(0);
  }
  function render(focus){
    const v=view(s.items,s);
    s.box=v.page;
    if(!v.slots.some(r=>r&&r.id===s.selected))s.selected=v.slots.find(Boolean)?.id||'';
    const root=s.host;root.replaceChildren();
    const stage=add(root,'section','acb-stage');stage.setAttribute('aria-label','契约物');
    const head=add(stage,'header','acb-head');
    button(head,'astral-back-button',null,()=>s.leave(),'返回星辉大厅');
    const title=add(head,'div','acb-title');window.AstralSystemUI?.title(add(title,'h1','','契约物'),'contract');
    add(head,'i','acb-rule').setAttribute('aria-hidden','true');
    const entry=button(head,'ael-entry','契约档案',()=>window.AstralEquipmentGallery.open(entry,{type:'contract',onChange:()=>{if(s){s.items=records(s.read());s.previews.clear();render()}}}));
    window.AstralSystemUI?.home(head,()=>s.leave());
    const layout=add(stage,'div','acb-layout');
    const list=add(layout,'section','acb-panel acb-list');
    const bar=add(list,'div','acb-bar');
    const previous=button(bar,'acb-flip acb-prev',null,()=>turn(-1),'上一箱');
    previous.disabled=v.page===0;
    const heading=add(bar,'div','acb-box-title');
    add(heading,'h2','','收纳箱');add(heading,'b','acb-page',number(v.page+1)).setAttribute('aria-live','polite');
    const next=button(bar,'acb-flip acb-next',null,()=>turn(1),'下一箱');
    next.disabled=v.page+1===v.pages;
    const filter=button(bar,'acb-filter',null,()=>{s.open=!s.open;render(s.open?'filter-first':'filter');});
    image(filter,'acb-mini',ART+'filter.png');
    add(filter,'span','',s.element?(s.element==='none'?'未设定':s.element+'元素'):'元素筛选');
    filter.setAttribute('aria-expanded',String(s.open));filter.setAttribute('aria-label','元素筛选');
    if(s.open){
      const pop=add(list,'div','acb-filters');pop.setAttribute('role','group');pop.setAttribute('aria-label','选择契约物元素');
      const values=[...new Set(s.items.map(x=>x.element).filter(Boolean))];
      for(const [key,label] of [['','全部'],...ELEMENTS.map(e=>[e,e]),...values.filter(e=>!ELEMENTS.includes(e)).map(e=>[e,e]),['none','未设定']]){
        const b=button(pop,'acb-chip',null,()=>{s.element=key;s.open=false;render('filter');});
        if(elementIcon(key))image(b,'acb-mini',elementIcon(key));
        add(b,'span','',label);b.setAttribute('aria-pressed',String(s.element===key));
      }
    }
    const vault=add(list,'div','acb-vault');
    const grid=add(vault,'div','acb-grid');grid.setAttribute('aria-label','契约物收纳格');
    for(const r of v.slots){
      if(!r){add(grid,'div','acb-slot-empty').setAttribute('aria-hidden','true');continue;}
      const sel=s.selected===r.id;
      const cell=button(grid,'acb-slot',null,()=>{s.selected=r.id;render('slot');},r.name+(r.owner?' · '+r.owner:''));
      cell.setAttribute('aria-pressed',String(sel));
      const c=COLORS[ELEMENTS.indexOf(r.element)];if(c)cell.style.setProperty('--slot-color',c);
      showPixel(cell,r);
      if(elementIcon(r.element))image(cell,'acb-element',elementIcon(r.element),r.element+'元素');
    }
    const count=add(vault,'div','acb-count');
    add(count,'span','','当前箱占用');add(count,'b','',number(v.occupied)+' / '+SIZE);
    const foot=add(list,'footer','acb-list-foot');
    add(foot,'span','',s.element?'当前箱符合筛选：'+v.slots.filter(Boolean).length+' 只':'点击格子查看契约物');
    add(foot,'span','',number(v.page+1)+' 号箱');
    const panel=add(layout,'section','acb-panel acb-detail');panel.setAttribute('aria-label','契约物详情');
    drawDetail(panel,v.slots.find(r=>r&&r.id===s.selected));
    const footer=add(stage,'footer','acb-foot');add(footer,'span','','✦　星界档案');add(footer,'span','','本地契约档案');
    const target={'filter':filter,'filter-first':root.querySelector('.acb-chip[aria-pressed="true"]'),'slot':root.querySelector('.acb-slot[aria-pressed="true"]'),
      'previous':previous.disabled?next:previous,'next':next.disabled?previous:next}[focus];
    target?.focus({preventScroll:true});
  }
  function turn(step){
    s.box+=step;s.selected='';render(step<0?'previous':'next');
  }
  function back(){
    if(!s?.open)return false;
    s.open=false;render('filter');return true;
  }
  window.AstralContractBox=Object.freeze({
    records,view,back,
    mount(host,{read,leave}){
      host.classList.add('acb-workspace');
      s={host,leave,read,items:records(read()),box:0,element:'',selected:'',open:false,previews:new Map()};
      render();
    },
    unmount(){s=null;}
  });
})();
