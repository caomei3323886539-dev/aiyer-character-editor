# Magic gear launch · version 0.17.49 (288)

Construct and reforge each cost exactly ten units of material 020 (重构沙漏).
The server carries over all 53 existing affix types per slot, with unchanged
category budgets, role weights, rarity multipliers and skill +1 bonuses.
Account progression and the shared material ledger commit together. Reforge
preserves locked lines and equipment state. A same-request retry cannot charge
twice; insufficient material leaves the account unchanged. Constructed gear
starts unequipped. This update saves gear, slots and rolls; battle effect
integration is a separate feature.

Version 288 reads the precision-aware endpoint. Version 287 stays on the
read-only path for magic gear and cannot spend on actions it cannot display.
Skill upgrade and talent activation rules remain unchanged.

The bottom-left account label uses the confirmed public game UID, never an
email or authentication UUID. It is hidden on the title and for guests,
updates on account changes, and does not intercept touch events.
