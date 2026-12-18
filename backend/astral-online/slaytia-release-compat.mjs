/* Compatibility only. The public catalog remains the authority for visibility;
 * this previously issued public row is an R1 protocol projection, not a grant. */
const legacySlaytia = {
  "role": "输出",
  "element": "空数",
  "profile": {
    "race": "天翼族",
    "description": "来自神之谷的天翼族。冷静寡言，习惯先判断再行动；她的关心常藏在简短的提醒里。"
  },
  "revision": 1,
  "character_id": "CHR-900001",
  "display_name": "斯蕾缇娅",
  "battle_config": {
    "skills": [
      {
        "name": "空之镰·裁断"
      },
      {
        "name": "空域魔枪"
      },
      {
        "name": "虚空置换"
      },
      {
        "name": "神羽天击"
      }
    ]
  },
  "asset_manifest": [
    {
      "kind": "avatar",
      "path": "assets/character/official/CHR-900001/r1/avatar.png",
      "bytes": 117455,
      "sha256": "dff27df8c37627140e515d6b077cf8bb92db356db8dd27e0903121e4672106c5"
    },
    {
      "kind": "battle-portrait",
      "path": "assets/character/official/CHR-900001/r1/battle-portrait.png",
      "bytes": 1148442,
      "sha256": "6494912e66fd4f0d659a62d96420f87d4c28344ea3eb82957775cf17b757623f"
    },
    {
      "kind": "portrait",
      "path": "assets/character/official/CHR-900001/r1/portrait.png",
      "bytes": 2254395,
      "sha256": "a6e8400eafa9c01a56d5c7c0b53935d83dad99dbe89f81fd3463952caa0f7864"
    }
  ],
  "schema_version": 1
};

export const R2_PROTOCOL = 'slaytia-r2/1';
export function catalogForBattleProtocol(rows, protocol) {
  if (!Array.isArray(rows)) throw TypeError('Expected catalog rows');
  if (protocol === R2_PROTOCOL) return rows;
  return rows.map(row => row?.character_id === 'CHR-900001' && row.revision === 2
    ? structuredClone(legacySlaytia)
    : row);
}
