const DATA_VERSION = "0.7.33-g-rank-reward-coverage-20261203";

const FULL_FILES = {
  skills:"./data/skills.json",
  armors:"./data/armors.json",
  armorSets:"./data/armor_sets.json",
  decorations:"./data/decorations.json",
  relicWeaponDecorations:"./data/relic_weapon_decorations.json",
  decorationUnlocks:"./data/decoration_unlocks.json",
  questUnlockIndex:"./data/quest_unlock_index.json",
  eventMajorRewards:"./data/event_major_rewards.json",
  weapons:"./data/weapons.json",
  weaponSummary:"./data/weapon_summary.json",
  melodies:"./data/melodies.json",
  items:"./data/items.json",
  itemReferenceIndex:"./data/item_reference_index.json",
  skillReferenceIndex:"./data/skill_reference_index.json",
  meals:"./data/meals.json",
  monsterSummary:"./data/monster_summary.json",
  monsterDetails:"./data/monster_details.json",
  monsterRewards:"./data/monster_rewards.json",
  monsterReferenceIndex:"./data/monster_reference_index.json",
  dragonExchange:"./data/dragon_exchange.json",
  dragonSell:"./data/dragon_sell.json",
  dragonIncrease:"./data/dragon_increase.json",
  compositions:"./data/compositions.json",
  quests:"./data/quests.json",
  questReferenceIndex:"./data/quest_reference_index.json",
  siteInfo:"./data/site_info.json",
  meta:"./data/meta.json",
  recommendedLoadouts:"./data/recommended_loadouts.json",
  weaponSkillPriorities:"./data/weapon_skill_priorities.json",
  relicEquipment:"./data/relic_equipment.json"
};

// 시뮬레이터 첫 화면에 필요한 필드만 담은 경량 데이터.
// 전체 DB 화면을 열 때는 FULL_FILES의 원본 JSON을 지연 로딩한다.
const SIMULATOR_FILES = {
  skills:"./data/skills.json",
  armors:"./data/sim_armors.json",
  armorSets:"./data/sim_armor_sets.json",
  decorations:"./data/decorations.json",
  relicWeaponDecorations:"./data/relic_weapon_decorations.json",
  skillReferenceIndex:"./data/skill_reference_index.json",
  weapons:"./data/sim_weapons.json",
  meta:"./data/meta.json",
  recommendedLoadouts:"./data/recommended_loadouts.json",
  weaponSkillPriorities:"./data/weapon_skill_priorities.json"
};

export const FULL_DATA_KEYS = Object.freeze(Object.keys(FULL_FILES));
const requestCache = new Map();

function emptyValue(key){
  return (key==="meta"||key==="siteInfo"||key==="weaponSkillPriorities"||key==="decorationUnlocks"||key==="questUnlockIndex"||key==="eventMajorRewards"||key==="relicEquipment"||key.endsWith("Index"))?{}:[];
}
function versioned(url){
  return `${url}?v=${DATA_VERSION}`;
}
async function fetchJson(key,url){
  const cacheKey=`${key}:${url}`;
  if(requestCache.has(cacheKey)) return requestCache.get(cacheKey);
  const promise=(async()=>{
    try{
      // 대부분 데이터는 버전 캐시를 사용하지만, 발굴 가이드 명칭은 새로고침 시 재검증한다.
      const r=await fetch(versioned(url),{cache:key==="relicEquipment"?"no-cache":"force-cache"});
      if(!r.ok) throw new Error(`${r.status}`);
      return await r.json();
    }catch(e){
      console.error("load failed",url,e);
      return emptyValue(key);
    }
  })();
  requestCache.set(cacheKey,promise);
  return promise;
}
function loadDalamadurPatch(){return fetchJson("dalamadurGRewards","./data/monster_dalamadur_g_rewards_20261203.json");}
async function loadMap(fileMap,keys=Object.keys(fileMap)){
  const selected=keys.filter(k=>fileMap[k]);
  const rows=await Promise.all(selected.map(async k=>[k,await fetchJson(k,fileMap[k])]));
  const result=Object.fromEntries(rows);

  // 대형 원본 DB는 보존하고, 검증된 콜라보 무기/방어구 보정 레코드를 병합한다.
  // 경량 시뮬레이터와 전체 DB 모두에서 사용하며 일본명 기준 중복을 방지한다.
  if(Array.isArray(result.weapons)||Array.isArray(result.armors)||Array.isArray(result.items)){
    const collab=await fetchJson("collabAdditions","./data/collab_additions_20261116.json");
    if(Array.isArray(result.armors)&&Array.isArray(collab?.armorOverrides)){
      const patches=new Map(collab.armorOverrides.map(x=>[x.id,x]));
      for(const armor of result.armors){
        const patch=patches.get(armor.id);
        if(patch&&Number.isFinite(patch.maxDefense))armor.maxDefense=patch.maxDefense;
      }
    }
    if(Array.isArray(result.items)&&Array.isArray(collab?.items)){
      const key=x=>String(x||"").normalize("NFKC").replace(/\s+/g,"");
      const seenIds=new Set(result.items.map(x=>String(x.id||"")));
      const seenNames=new Set(result.items.map(x=>key(x.nameJa)).filter(Boolean));
      for(const item of collab.items){
        if(seenIds.has(String(item.id||""))||seenNames.has(key(item.nameJa)))continue;
        result.items.push(item);
        seenIds.add(String(item.id||""));
        seenNames.add(key(item.nameJa));
      }
    }
    if(Array.isArray(result.weapons)&&Array.isArray(collab?.weapons)){
      const key=x=>String(x||"").normalize("NFKC").replace(/\s+/g,"");
      const seenIds=new Set(result.weapons.map(x=>String(x.id||"")));
      const seenNames=new Set(result.weapons.map(x=>key(x.nameJa)).filter(Boolean));
      for(const weapon of collab.weapons){
        const id=String(weapon.id||"");
        const nameJa=key(weapon.nameJa);
        if((id&&seenIds.has(id))||(nameJa&&seenNames.has(nameJa)))continue;
        result.weapons.push(weapon);
        if(id)seenIds.add(id);
        if(nameJa)seenNames.add(nameJa);
      }
    }
  }
  // 밀라 4종의 원본 누락 보수만 안전하게 보완한다. 다른 몬스터의 보수는 보존.
  if(Array.isArray(result.monsterRewards)){
    const [fatalis,chaotic]=await Promise.all([fetchJson("fatalisRewards","./data/monster_fatalis_rewards_20261117.json"),fetchJson("chaoticGoreRewards","./data/monster_chaotic_gore_rewards_20261117.json")]);
    const extra=[...(Array.isArray(fatalis)?fatalis:[]),...(Array.isArray(chaotic)?chaotic:[])];
    if(Array.isArray(extra)){
      const key=x=>[x.monster,x.rank,x.method,x.item].join("|");
      const existing=new Set(result.monsterRewards.map(key));
      for(const row of extra){
        if(!row.monster||!row.rank||!row.item)continue;
        if(existing.has(key(row)))continue;
        result.monsterRewards.push(row);
        existing.add(key(row));
      }
    }
  }
  // HU0117: G급 다라 아마듈라 원종 누락 보정. 원본과 별도 보정 파일을 보존한다.
  if(["items","monsterRewards","monsterReferenceIndex","itemReferenceIndex","quests","questReferenceIndex"].some(k=>Object.hasOwn(result,k))){
    const p=await loadDalamadurPatch();
    if(p?.version){
      if(Array.isArray(result.items)){const seen=new Set(result.items.map(x=>x.id));for(const x of p.items||[])if(!seen.has(x.id)){result.items.push(x);seen.add(x.id);}}
      if(Array.isArray(result.monsterRewards)){const key=x=>[x.monster,x.rank,x.method,x.item].join("|");const seen=new Set(result.monsterRewards.map(key));for(const x of p.monsterRewards||[]){if(!seen.has(key(x))){result.monsterRewards.push(x);seen.add(key(x));}}}
      if(result.itemReferenceIndex?.items)Object.assign(result.itemReferenceIndex.items,p.itemIndex||{});
      if(result.monsterReferenceIndex?.items&&p.monsterRef){result.monsterReferenceIndex.items[p.monsterRef.monster]=p.monsterIndex;Object.assign(result.monsterReferenceIndex.items,p.additionalMonsterIndexes||{});}
      if(Array.isArray(result.quests)){const q=result.quests.find(x=>x.id===p.questId);if(q)Object.assign(q,p.questOverrides);}
      if(result.questReferenceIndex?.quests?.[p.questId])Object.assign(result.questReferenceIndex.quests[p.questId],p.questRef);
    }
  }
  return result;
}

export function loadSimulatorData(){
  return loadMap(SIMULATOR_FILES);
}

export function loadFullData(keys=FULL_DATA_KEYS){
  return loadMap(FULL_FILES,keys);
}


export async function loadArmorProgression(armorId){
  const key=String(armorId||"").trim();
  if(!key) return null;
  const x=await fetchJson(`armorProgression:${key}`,`./data/armor_progressions/${encodeURIComponent(key)}.json`);
  return (x&&typeof x==="object"&&!Array.isArray(x))?x:null;
}

export async function loadItemReference(itemId){
  const key=String(itemId||"").trim();
  if(!key) return {id:key,acquire:[],uses:[]};
  const p=await loadDalamadurPatch();
  const x=p?.items?.some(i=>i.id===key)?{id:key,acquire:[],uses:[]}:await fetchJson(`itemRef:${key}`,`./data/item_refs/${encodeURIComponent(key)}.json`);
  const extra=p?.itemAcquireAdditions?.[key];
  return extra?{...x,acquire:[...(x?.acquire||[]),...extra],uses:x?.uses||[]}:x;
}

export async function loadSkillReference(file){
  const key=String(file||"").trim();
  if(!key) return {decorations:[],armors:[]};
  const x=await fetchJson(`skillRef:${key}`,`./data/skill_refs/${encodeURIComponent(key)}`);
  return (x&&typeof x==="object"&&!Array.isArray(x))?x:{decorations:[],armors:[]};
}

export async function loadMonsterReference(file){
  const key=String(file||"").trim();
  if(!key) return {monster:"",items:[],quests:[],uses:[]};
  const p=await loadDalamadurPatch();
  if(p?.monsterIndex?.file===key)return p.monsterRef;
  if(p?.additionalMonsterRefs?.[key])return p.additionalMonsterRefs[key];
  const x=await fetchJson(`monsterRef:${key}`,`./data/monster_refs/${encodeURIComponent(key)}.json`);
  return (x&&typeof x==="object"&&!Array.isArray(x))?x:null;
}

export async function loadMonsterReferencesFallback(){
  const x=await fetchJson("monsterReferencesFallback","./data/monster_references.json");
  const p=await loadDalamadurPatch();
  const refs=(x&&typeof x==="object"&&!Array.isArray(x))?x:{};
  if(p?.monsterRef)refs[p.monsterRef.monster]=p.monsterRef;
  for(const ref of Object.values(p?.additionalMonsterRefs||{}))refs[ref.monster]=ref;
  return refs;
}

// 이전 코드 호환용: 인자가 없으면 전체 데이터를 병렬 로딩한다.
export function loadData(){
  return loadFullData();
}

export function classifyImported(name,json){
  const lower=name.toLowerCase();
  const rules=[
    ["armor_sets","armorSets"],["armor","armors"],["quest_unlock_index","questUnlockIndex"],["decoration_unlocks","decorationUnlocks"],["event_major_rewards","eventMajorRewards"],["decor","decorations"],["weapon_summary","weaponSummary"],
    ["relic_equipment","relicEquipment"],["weapon","weapons"],["skill_reference_index","skillReferenceIndex"],["skill","skills"],["item_reference_index","itemReferenceIndex"],["item","items"],["meal","meals"],
    ["monster_summary","monsterSummary"],["monster_details","monsterDetails"],["monster_rewards","monsterRewards"],["monster_reference_index","monsterReferenceIndex"],
    ["dragon_exchange","dragonExchange"],["dragon_sell","dragonSell"],["dragon_increase","dragonIncrease"],
    ["composition","compositions"],["quest_reference_index","questReferenceIndex"],["quest","quests"],["melod","melodies"],["site_info","siteInfo"]
  ];
  for(const [needle,key] of rules) if(lower.includes(needle)) return key;
  if(Array.isArray(json)&&json.length){
    const x=json[0];
    if("pieces" in x&&"hunterType" in x) return "armorSets";
    if("part" in x&&"defense" in x) return "armors";
    if("activations" in x) return "skills";
    if("slots" in x&&"skills" in x&&!("part" in x)) return "decorations";
    if("attack" in x||"weaponType" in x) return "weapons";
    if("rare" in x&&("acquire" in x||"maxStack" in x)) return "items";
    if("questType" in x) return "quests";
    if("ingredient1" in x) return "meals";
    if("species" in x&&"weakspots" in x) return "monsterSummary";
    if("parts" in x&&"statuses" in x) return "monsterDetails";
    if("probability" in x&&"monster" in x) return "monsterRewards";
  }
  return null;
}
