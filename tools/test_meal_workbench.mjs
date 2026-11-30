// Read-only regression test for the meal design workbench (2026-11-30).
// Run: node tools/test_meal_workbench.mjs
// v3 is a simulation preset, not a game patch. The default design was checked
// against 84 original meals before publication; browser and actual game tests pending.
// Existing fixed exceptions: one combination-skill L/S pair and six bad-luck meals.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../js/meal-workbench.js",import.meta.url),"utf8");
const {DEFAULT_CONFIG,validateConfig,resolveMeals,auditMeals,searchMeals}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const rows=JSON.parse(await readFile(new URL("../data/meals.json",import.meta.url),"utf8"));
const before=JSON.stringify(rows);
const resolved=resolveMeals(rows,DEFAULT_CONFIG);
assert.equal(rows.length,84);
assert.deepEqual(auditMeals(resolved).counts,{total:84,duplicate:0,family:1,badLuck:6});
assert.equal(JSON.stringify(rows),before);
for(let i=0;i<rows.length;i++){
 assert.equal(resolved[i].id,rows[i].id);
 assert.equal(resolved[i].effect,rows[i].effect);
 assert.equal(resolved[i].skills.length,rows[i].skills.length);
 resolved[i].mealSlots.forEach((s,j)=>{if(s.fixed)assert.equal(s.name,rows[i].skills[j]);});
}
const fire=searchMeals(resolved,["야옹방어술[대]","야옹보너스술"],"불내성","","");
assert(fire.some(r=>r.ingredient1==="어패"&&r.ingredient2==="어패"&&r.method==="볶기"));
assert(searchMeals(resolved,["야옹방어술[대]","야옹!약한놈덤벼!"],"방어력","","").some(r=>r.ingredient1==="어패"&&r.ingredient2==="곡물"&&r.method==="튀기기"));
assert.deepEqual(validateConfig(JSON.parse(JSON.stringify(DEFAULT_CONFIG))),DEFAULT_CONFIG);
assert.throws(()=>validateConfig({...DEFAULT_CONFIG,normal:[]}));
assert.throws(()=>validateConfig({...DEFAULT_CONFIG,activation:"unknown"}));
const edited=validateConfig(DEFAULT_CONFIG);
edited.normal[1]=edited.normal[0];
assert(auditMeals(resolveMeals(rows,edited)).counts.duplicate>0);
assert.equal(auditMeals(resolveMeals(rows,DEFAULT_CONFIG)).counts.duplicate,0);
assert.equal(searchMeals(rows,["야옹방어술[대]"],"불내성","","").length,0);
console.log("Meal workbench data checks passed (84 meals). Browser/game not covered.");
