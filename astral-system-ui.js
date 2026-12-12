(()=>{'use strict';
const icons={character:'assets/lobby-suntrack/character.png',backpack:'assets/lobby-suntrack/backpack.png',weapon:'assets/lobby-suntrack/weapon.png',contract:'assets/lobby-suntrack/contract.png',recruit:'assets/lobby-suntrack/recruit.png'};
function image(src){const i=document.createElement('img');i.src=src;i.alt='';i.draggable=false;return i}
function title(el,system){if(!el||!icons[system])return;el.classList.add('asu-title');el.prepend(image(icons[system]));return el}
function home(head,action){const b=document.createElement('button');b.type='button';b.className='asu-home';b.setAttribute('aria-label','返回星辉大厅');b.append(image('assets/system-ui-v2/home.png'));b.onclick=action;head.append(b);return b}
window.AstralSystemUI=Object.freeze({title,home});
})();
