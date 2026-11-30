// MH4G meal design workbench, v3. Original meals.json remains unchanged.
// The activation field is a mod design target, not a runtime game effect.
const DEFAULT_CONFIG = {
  "schema": "mh4g-meal-config-v1",
  "preset": "v3",
  "normal": [
    "야옹방어술[대]",
    "야옹보너스술",
    "야옹근성",
    "야옹연마술",
    "야옹보너스술",
    "야옹체술",
    "야옹화약술",
    "야옹특수공격술",
    "야옹KO술",
    "야옹!약한놈덤벼!",
    "야옹단기최면술",
    "야옹채집술"
  ],
  "alcohol": [
    "야옹해체술[대]",
    "복고양이의 격운",
    "복고양이의 금전운",
    "복고양이의 행운",
    "야옹근성",
    "야옹체술",
    "야옹연마술",
    "야옹특수공격술"
  ],
  "activation": "guaranteed_target"
};
function skillKey(s){return String(s).replace(/\s+/g,"").replace(/[【［]/g,"[").replace(/[】］]/g,"]").replace(/!/g,"").toLowerCase();}

function validateConfig(c){
 if(!c||c.schema!=="mh4g-meal-config-v1"||c.activation!=="guaranteed_target")throw new Error("지원하지 않는 식사 설정 형식");
 for(const [k,n] of [["normal",12],["alcohol",8]])if(!Array.isArray(c[k])||c[k].length!==n||c[k].some(s=>typeof s!=="string"||!s.trim()||s.length>80||/^추첨스킬/.test(s)))throw new Error(k+" 추첨스킬 형식 오류");
 return {schema:c.schema,preset:typeof c.preset==="string"?c.preset.slice(0,40):"custom",normal:c.normal.slice(),alcohol:c.alcohol.slice(),activation:c.activation};
}

function resolveMeals(rows,c){
 const config=validateConfig(c);
 return rows.map(r=>{
 const pool=r.ingredient1==="술"||r.ingredient2==="술"?config.alcohol:config.normal;
 const slots=(r.skills||[]).map(s=>{
 const m=String(s).match(/^추첨스킬\s*(\d+)$/);
 if(!m)return {name:s,fixed:true};
 const index=Number(m[1])-1;
 if(index<0||index>=pool.length)throw new Error("잘못된 추첨 번호: "+s);
 return {name:pool[index],fixed:false,number:index+1};
 });
 return {...r,skills:slots.map(s=>s.name),mealSlots:slots};
 });
}

function auditMeals(rows){
 const counts={total:rows.length,duplicate:0,family:0,badLuck:0};
 const issues=[];
 for(const r of rows){
 const keys=r.skills.map(skillKey), families=keys.map(s=>s.replace(/\[(대|소)\]$/,""));
 const duplicate=new Set(keys).size!==keys.length;
 const family=keys.some((k,i)=>keys.some((l,j)=>i!==j&&k!==l&&families[i]===families[j]));
 const badLuck=keys.includes(skillKey("복고양이의 악운"));
 if(duplicate)counts.duplicate++;if(family)counts.family++;if(badLuck)counts.badLuck++;
 if(duplicate||family||badLuck)issues.push({id:r.id,label:r.ingredient1+"+"+r.ingredient2+" / "+r.method,duplicate,family,badLuck});
 }
 return {counts,issues};
}

function searchMeals(rows,required,effect,ingredient2,method){
 const keys=required.filter(Boolean).map(skillKey);
 return rows.filter(r=>(!effect||r.effect===effect)&&(!ingredient2||r.ingredient1===ingredient2||r.ingredient2===ingredient2)&&(!method||r.method===method)&&keys.every(k=>r.skills.some(s=>skillKey(s)===k)));
}

function mountMealWorkbench(rows,rerender){
 let host=document.getElementById("mealWorkbench");
 if(!host){
  host=document.createElement("section");host.id="mealWorkbench";host.className="panel";host.style.marginBottom="12px";host.style.padding="12px";
  const grid=document.getElementById("mealGrid");grid.parentNode.insertBefore(host,grid);
 }
 let st=host.mealState;
 if(!st){
  let config=validateConfig(DEFAULT_CONFIG);
  try{const raw=localStorage.getItem("mh4g-meal-config-v1");if(raw)config=validateConfig(JSON.parse(raw));}catch(e){/* reset invalid local data */}
  st=host.mealState={config,mode:"stock",required:["","",""],effect:"",ingredient2:"",method:"",editor:false,notice:"",rows:null};
 }
 const el=(tag,txt)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;return x;};
 const styleRow=x=>{x.style.display="flex";x.style.flexWrap="wrap";x.style.gap="8px";x.style.alignItems="center";};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b;};
 const select=(label,values,value,onChange)=>{const wrap=el("label");wrap.style.display="grid";wrap.style.gap="4px";wrap.append(el("span",label));const s=el("select");for(const v of values){const o=el("option",v.label);o.value=v.value;s.append(o);}s.value=value;s.onchange=()=>onChange(s.value);wrap.append(s);return wrap;};
 const options=(values,all="전체")=>[{label:all,value:""},...values.map(v=>({label:v,value:v}))];
 const save=()=>{try{localStorage.setItem("mh4g-meal-config-v1",JSON.stringify(st.config));}catch(e){st.notice="로컬 저장 실패: JSON 내보내기로 보관하세요.";}};
 const available=st.mode==="custom"?resolveMeals(rows,st.config):rows;
 const skills=[...new Set(available.flatMap(r=>r.skills||[]).filter(s=>!/^추첨스킬/.test(s)))].sort((a,b)=>a.localeCompare(b,"ko"));
 const effects=[...new Set(rows.map(r=>r.effect))],ingredients=[...new Set(rows.flatMap(r=>[r.ingredient1,r.ingredient2]))],methods=[...new Set(rows.map(r=>r.method))];
 const filtered=searchMeals(available,st.required,st.effect,st.ingredient2,st.method);
 const audit=auditMeals(st.mode==="custom"?available:resolveMeals(rows,st.config));
 // Only rebuild on workbench state/data changes, not every keystroke in the original search.
 const signature=JSON.stringify([st.mode,st.required,st.effect,st.ingredient2,st.method,st.editor,st.notice,st.config,rows.map(r=>[r.id,r.skills])]);
 if(host.mealSignature!==signature){
  host.mealSignature=signature;host.replaceChildren();
  const top=el("div");styleRow(top);
  top.append(el("strong","식사 설계 · 정방향 / 역검색"),button(st.mode==="stock"?"순정 ✓":"순정",()=>{st.mode="stock";st.required=["","",""];rerender();}),button(st.mode==="custom"?"커스텀 ✓":"커스텀",()=>{st.mode="custom";st.required=["","",""];rerender();}),button(st.editor?"추첨 설정 닫기":"추첨 설정",()=>{st.editor=!st.editor;rerender();}));
  host.append(top);
  const info=el("p",st.mode==="stock"?"순정: 고정 스킬만 역검색 가능하며, 일일 추첨 번호는 원본 그대로 표시합니다.":"커스텀: 추첨 번호를 설정된 스킬로 치환한 설계 결과입니다. 100% 발동은 모드 목표이며 아직 게임에 적용되지 않았습니다.");
  host.append(info);
  const controls=el("div");styleRow(controls);
  for(let i=0;i<3;i++)controls.append(select("필수 스킬 "+(i+1),options([...new Set([...skills,...(st.required[i]?[st.required[i]]:[])])],"선택 안 함"),st.required[i],v=>{st.required[i]=v;rerender();}));
  controls.append(select("식사 효과",options(effects),st.effect,v=>{st.effect=v;rerender();}),select("추가 식재료 필터",options(ingredients),st.ingredient2,v=>{st.ingredient2=v;rerender();}),select("조리법",options(methods),st.method,v=>{st.method=v;rerender();}),button("검색 초기화",()=>{st.required=["","",""];st.effect="";st.ingredient2="";st.method="";document.getElementById("mealSearch").value="";document.getElementById("mealIngredientFilter").value="all";rerender();}));
  host.append(controls,el("p","복합 조건 일치: "+filtered.length+" / "+rows.length+" (아래 기존 검색 조건 추가 적용)"));
  const summary=el("p","커스텀 전체 검사: "+audit.counts.total+"개 · 동일 중복 "+audit.counts.duplicate+" · 대/소 충돌 "+audit.counts.family+" · 악운 "+audit.counts.badLuck);host.append(summary);
  if(st.editor){
   const edit=el("div");edit.style.borderTop="1px solid currentColor";edit.style.paddingTop="8px";
   edit.append(el("p","v3 기본 배정. 추첨 후보의 실제 한국판 허용 여부와 스킬 ID는 미검증입니다. 고정 스킬과 순정 데이터는 수정하지 않습니다."));
   const catalog=[...new Set([...rows.flatMap(r=>r.skills).filter(s=>!/^추첨스킬/.test(s)),...DEFAULT_CONFIG.normal,...DEFAULT_CONFIG.alcohol,...st.config.normal,...st.config.alcohol])].sort((a,b)=>a.localeCompare(b,"ko"));
   for(const [k,n,label] of [["normal",12,"일반"],["alcohol",8,"술"]]){
    edit.append(el("h4",label+" 추첨"));
    const box=el("div");styleRow(box);
    for(let i=0;i<n;i++)box.append(select((i+1)+"번",catalog.map(v=>({label:v,value:v})),st.config[k][i],v=>{st.config[k][i]=v;st.config.preset="custom";save();rerender();}));
    edit.append(box);
   }
   const actions=el("div");styleRow(actions);
   actions.append(button("v3 초기값 복원",()=>{st.config=validateConfig(DEFAULT_CONFIG);save();rerender();}),button("JSON 내보내기",()=>{
    const u=URL.createObjectURL(new Blob([JSON.stringify(st.config,null,2)+"\n"],{type:"application/json"}));const a=el("a");a.href=u;a.download="meal_config.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
   }));
   const imp=el("input");imp.type="file";imp.accept=".json,application/json";imp.onchange=async()=>{try{const file=imp.files[0];if(!file)return;if(file.size>65536)throw new Error("파일이 너무 큽니다.");st.config=validateConfig(JSON.parse(await file.text()));st.notice="설정 불러오기 완료";save();rerender();}catch(e){st.notice="설정 불러오기 실패: "+e.message;rerender();}};const lab=el("label","JSON 불러오기 ");lab.append(imp);actions.append(lab);edit.append(actions);
   if(audit.issues.length){const details=el("details");details.append(el("summary","충돌 및 악운 식사 "+audit.issues.length+"건"));for(const x of audit.issues)details.append(el("div",x.label+" — "+[x.duplicate?"동일 중복":"",x.family?"대/소 충돌":"",x.badLuck?"악운":""].filter(Boolean).join(", ")));edit.append(details);}
   host.append(edit);
  }
  if(st.notice)host.append(el("p",st.notice));
 }
 return filtered;
}
export { DEFAULT_CONFIG, validateConfig, resolveMeals, auditMeals, searchMeals, mountMealWorkbench };
