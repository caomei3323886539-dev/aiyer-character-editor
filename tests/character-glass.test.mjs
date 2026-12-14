import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
const source=p=>read(p,'utf8')
test('glass art is two independent RGBA layers',()=>{
 for(const [file,w,h] of [['bar',2520,158],['panel',1200,1000]]){
  const a=read('assets/detail-glass/'+file+'.png')
  assert.deepEqual([a.readUInt32BE(16),a.readUInt32BE(20),a[25]],[w,h,6])
 }
})
test('official and local pages share rating, navigation and detail skins',()=>{
 for(const path of ['android-landscape.html','astral-official-catalog.html']){
  for(const name of ['astral-star-rating.css','character-glass.css','android-four-chrome.css','android-back-button.css'])assert(source(path).includes(name),name)
 }
 for(const p of ['astral-official-catalog.js','android-character-roster.js']){
  const js=source(p)
  for(const x of ['astral-star-rating','assets/recruitment/startrack/rating-star.png','assets/character-atlas/','aria-selected'])assert(js.includes(x),x)
 }
 assert(!source('character-glass.css').includes('margin-inline-start'))
})
