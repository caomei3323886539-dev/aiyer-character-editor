# V3.4.0 Art — 星辉幻晶

Status: specification only; artwork and runtime integration pending.

- frames/{common,fine,rare,epic,legendary}.png: transparent text-free artwork, left ornament and quality band fixed, center stretchable, right ornament fixed. Slice coordinates must be measured from final assets.
- elements/{fire,water,wind,thunder,ice,grass,earth,light,dark,void}.png: 256x256 RGBA target; preserve existing element identities (dark moon in circular base, void cube). Verify mapping against current game definitions before integration.
- stats/{hp,mp,attack,defense,speed,critRate,critDamage,healingBonus,energyEfficiency}.png: 256x256 RGBA target.
- skills/{skillLevel0,skillLevel1,skillLevel2,skillLevel3}.png: 256x256 RGBA target.
- controls/{locked,unlocked}.png: 256x256 RGBA target; retain accessible 44 CSS px hit targets.
- gear/{attack,defense,speed}.png: 256x256 RGBA target.

33 planned assets. Quality palette: silver, green, ice blue, gold (provisional; verify current epic palette), pink-blue-violet. No baked text or values. Keep current UI fallback until assets verified. Local relative paths; update existing service worker cache on integration. No changes to save schema, randomization, locking, settlement or equipped state. Verify transparency, small-size readability, long labels, preview parity, offline load and Android layout before release.
