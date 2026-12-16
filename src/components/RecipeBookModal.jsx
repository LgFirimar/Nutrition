import React, { useState } from 'react';
import { loadCustomDB, loadRecipes, saveCustomDB, saveRecipes } from '../lib/storage.js';
import { C } from '../lib/nutrition.js';
import { AddEditRecipeModal } from './AddEditRecipeModal.jsx';
import { RecipeCard } from './RecipeCard.jsx';
import { SaveFavNameSheet } from './SaveFavNameSheet.jsx';

function formatRecipeShare(recipe,isHe){
  const lines=[`📖 ${recipe.name}`,''];
  if(recipe.ingredients?.length){
    lines.push(isHe?'🧂 מצרכים:':'🧂 Ingredients:');
    recipe.ingredients.forEach(i=>lines.push(`• ${i.amount} ${i.unit} ${i.item}`));
    lines.push('');
  }
  if(recipe.steps?.length){
    lines.push(isHe?'👨‍🍳 הכנה:':'👨‍🍳 Instructions:');
    recipe.steps.forEach((s,i)=>lines.push(`${i+1}. ${s}`));
    lines.push('');
  }
  if(recipe.kcalPerPerson) lines.push(`📊 ${isHe?'לכל מנה':'Per serving'}: ${Math.round(recipe.kcalPerPerson)} kcal · ${(recipe.carbsPerPerson||0).toFixed(1)}g carbs · ${(recipe.proteinPerPerson||0).toFixed(1)}g prot`);
  return lines.join('\n');
}

export function RecipeBookModal({onClose,lang,pid,onAddToDay,onSaveQuickFood,initialEdit}){
  const isHe=(lang||'he')!=='en';
  const activePid=pid||window._activePid||'default';
  const [recipes,setRecipes]=useState(()=>loadRecipes(activePid));
  const [openId,setOpenId]=useState(null);
  const [search,setSearch]=useState('');
  const [showAdd,setShowAdd]=useState(false);
  const [editRecipe,setEditRecipe]=useState(initialEdit||null);
  const [pendingFav,setPendingFav]=useState(null);
  const [exportMode,setExportMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState(new Set());
  const [copyFlash,setCopyFlash]=useState(false);
  const [importMode,setImportMode]=useState(false);
  const [importText,setImportText]=useState('');
  const [importError,setImportError]=useState('');

  const save=r=>{setRecipes(r);saveRecipes(r,activePid);};
  const remove=id=>save(recipes.filter(r=>r.id!==id));

  const saveAsQuickFood=recipe=>{
    if(!recipe.kcalPerPerson) return false;
    const pid=window._activePid||activePid;
    const entry={names:[recipe.name.toLowerCase()],label:`📖 ${recipe.name}`,
      kcal:Math.round(recipe.kcalPerPerson||0),carbs:parseFloat((recipe.carbsPerPerson||0).toFixed(1)),
      protein:parseFloat((recipe.proteinPerPerson||0).toFixed(1)),fat:parseFloat((recipe.fatPerPerson||0).toFixed(1)),
      defaultAmt:1,unit:"מנה",source:'recipe'};
    const db=loadCustomDB(pid);
    saveCustomDB([...db.filter(f=>f.label!==entry.label),entry],pid);
    return true;
  };

  const saveToQuickFoods=recipe=>{
    if(!recipe.kcalPerPerson) return false;
    const food={id:`qf_recipe_${Date.now()}`,label:`📖 ${recipe.name}`,
      kcal:Math.round(recipe.kcalPerPerson||0),carbs:parseFloat((recipe.carbsPerPerson||0).toFixed(1)),
      protein:parseFloat((recipe.proteinPerPerson||0).toFixed(1)),fat:parseFloat((recipe.fatPerPerson||0).toFixed(1))};
    setPendingFav(food);
    return true;
  };

  const share=recipe=>{const msg=formatRecipeShare(recipe,isHe);window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`,'_blank');};
  const email=recipe=>{const msg=formatRecipeShare(recipe,isHe);window.open(`mailto:?subject=${encodeURIComponent(recipe.name)}&body=${encodeURIComponent(msg)}`,'_blank');};

  const toggleExportMode=()=>{setExportMode(v=>!v);setSelectedIds(new Set());setImportMode(false);};
  const toggleImport=()=>{setImportMode(v=>!v);setImportText('');setImportError('');setExportMode(false);setSelectedIds(new Set());};
  const doImport=()=>{
    try{
      let cleaned=importText.trim().replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u00AD]/g,'');
      if(cleaned.toLowerCase().startsWith('rb1:'))cleaned=decodeURIComponent(escape(atob(cleaned.slice(4))));
      const data=JSON.parse(cleaned);
      const rec=data.recipe||data;
      if(!rec||!rec.name)throw new Error("פורמט לא תקין – חסר שם מתכון");
      const recipe={...rec,id:`recipe_${Date.now()}`,savedAt:new Date().toISOString()};
      save([recipe,...recipes]);setImportMode(false);setImportText('');setImportError('');
    }catch(err){setImportError(err.message||"שגיאה בפענוח ה-JSON");}
  };
  const toggleSelect=id=>setSelectedIds(prev=>{const s=new Set(prev);s.has(id)?s.delete(id):s.add(id);return s;});
  const selectAll=()=>setSelectedIds(new Set(filtered.map(r=>r.id)));
  const exportSelected=()=>{
    const sel=recipes.filter(r=>selectedIds.has(r.id));
    const payload=JSON.stringify({type:"recipe_book_export",recipes:sel},null,2);
    const msg=`${payload}\n\n---\nהדבקתי ${sel.length} מתכון${sel.length>1?'ות':''} מאפליקציית התזונה שלי. אנא צור/עדכן ארטיפקט ספר מתכונים.`;
    navigator.clipboard.writeText(msg).then(()=>{setCopyFlash(true);setTimeout(()=>setCopyFlash(false),2500);});
  };

  const handleAddToDay=(recipe,qty=1,unit="מנות")=>{
    const isByServing=unit==="מנות"||unit==="יח׳";
    const factor=isByServing?qty:qty/100;
    const unitLabel=isByServing?(qty===1?(isHe?"מנה":"serving"):`${qty} ${unit}`):`${qty}${unit}`;
    onAddToDay({uid:Date.now()+Math.random(),label:`📖 ${recipe.name} (${unitLabel})`,
      kcal:Math.round((recipe.kcalPerPerson||0)*factor),
      carbs:parseFloat(((recipe.carbsPerPerson||0)*factor).toFixed(1)),
      protein:parseFloat(((recipe.proteinPerPerson||0)*factor).toFixed(1)),
      fat:parseFloat(((recipe.fatPerPerson||0)*factor).toFixed(1))});
    onClose();
  };

  const filtered=search.trim()?recipes.filter(r=>r.name.toLowerCase().includes(search.toLowerCase())):recipes;

  if(showAdd||editRecipe){
    return <AddEditRecipeModal recipe={editRecipe} lang={lang} onAddToDay={e=>{onAddToDay(e);onClose();}}
      onClose={()=>{setShowAdd(false);setEditRecipe(null);}}
      onSave={r=>{const updated=editRecipe?recipes.map(x=>x.id===r.id?r:x):[r,...recipes];save(updated);setShowAdd(false);setEditRecipe(null);}}/>;
  }

  return(
    <div className="overlay" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div className="modal-sheet slide" style={{maxHeight:"90vh",overflowY:"auto"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
          <div style={{fontSize:15,fontWeight:700}}>📖 {isHe?"ספר מתכונים":"My Recipes"}</div>
          <div style={{display:"flex",gap:6,alignItems:"center"}}>
            <button onClick={toggleImport} title={isHe?"ייבא מארטיפקט":"Import from artifact"} style={{background:importMode?"#059669":"rgba(5,150,105,.1)",border:`1px solid ${importMode?"#059669":"rgba(5,150,105,.3)"}`,borderRadius:7,padding:"4px 9px",fontSize:11,fontWeight:600,color:importMode?"#fff":"#059669",cursor:"pointer",fontFamily:"inherit"}}>
              {importMode?(isHe?"ביטול":"Cancel"):"📥 ייבא"}
            </button>
            {recipes.length>0&&<button onClick={toggleExportMode} title={isHe?"ייצוא לארטיפקט":"Export to artifact"} style={{background:exportMode?"#3b82f6":"rgba(59,130,246,.1)",border:`1px solid ${exportMode?"#3b82f6":"rgba(59,130,246,.3)"}`,borderRadius:7,padding:"4px 9px",fontSize:11,fontWeight:600,color:exportMode?"#fff":"#3b82f6",cursor:"pointer",fontFamily:"inherit"}}>
              {exportMode?(isHe?"ביטול":"Cancel"):"📤 Claude"}
            </button>}
            <button onClick={onClose} style={{background:"none",border:"none",fontSize:22,cursor:"pointer",color:C.muted}}>×</button>
          </div>
        </div>
        {importMode&&<div style={{marginBottom:12}}>
          <div style={{fontSize:12,color:"#065f46",background:"rgba(5,150,105,.07)",border:"1px solid rgba(5,150,105,.2)",borderRadius:10,padding:"8px 12px",marginBottom:8}}>
            {isHe?"העתק מתכון מארטיפקט ספר המתכונים (כפתור 📲 ייצא לאפ) והדבק כאן:":"Copy a recipe from the cookbook artifact (📲 export button) and paste here:"}
          </div>
          <textarea value={importText} onChange={e=>setImportText(e.target.value)}
            placeholder='{ "type": "nutrition_app_import", "recipe": { ... } }'
            style={{width:"100%",minHeight:100,fontFamily:"monospace",fontSize:11,border:`1px solid ${C.border}`,borderRadius:10,padding:10,background:"rgba(0,0,0,.03)",resize:"vertical",direction:"ltr",textAlign:"left"}} autoCorrect="off" autoCapitalize="none" spellCheck={false}/>
          {importError&&<div style={{color:"#dc2626",fontSize:12,marginTop:4}}>{importError}</div>}
          <button onClick={doImport} disabled={!importText.trim()} style={{marginTop:8,width:"100%",background:"#059669",color:"#fff",border:"none",borderRadius:10,padding:"11px",fontSize:14,fontWeight:700,cursor:importText.trim()?"pointer":"default",opacity:importText.trim()?1:.5,fontFamily:"inherit"}}>
            📥 {isHe?"ייבא מתכון":"Import Recipe"}
          </button>
        </div>}
        {exportMode&&<div style={{background:"rgba(59,130,246,.07)",border:"1px solid rgba(59,130,246,.2)",borderRadius:10,padding:"10px 12px",marginBottom:12,fontSize:12,color:"#1e40af",lineHeight:1.5}}>
          {isHe?"בחר מתכונים ולחץ 📋 העתק — לאחר מכן הדבק בצ׳אט עם Claude.":"Select recipes and tap 📋 Copy — then paste in Claude chat."}
          <button onClick={selectAll} style={{marginRight:8,background:"none",border:"none",color:"#3b82f6",cursor:"pointer",fontSize:12,fontWeight:700,textDecoration:"underline",fontFamily:"inherit"}}>{isHe?"בחר הכל":"Select all"}</button>
        </div>}
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={isHe?"חפש מתכון...":"Search recipes..."} className="inp" style={{marginBottom:10}}/>
        {!exportMode&&<button onClick={()=>setShowAdd(true)} style={{width:"100%",background:"transparent",border:`1px dashed ${C.border}`,borderRadius:10,padding:10,fontSize:12,color:C.accent,cursor:"pointer",marginBottom:12,fontWeight:700}}>
          + {isHe?"הוסף מתכון":"Add Recipe"}
        </button>}
        {filtered.length===0
          ?<div style={{textAlign:"center",color:C.muted,padding:30,fontSize:13}}>{isHe?"אין עדיין מתכונים":"No recipes yet"}</div>
          :filtered.map(recipe=>(
            <div key={recipe.id} style={{display:"flex",alignItems:"flex-start",gap:8}}>
              {exportMode&&<input type="checkbox" checked={selectedIds.has(recipe.id)} onChange={()=>toggleSelect(recipe.id)}
                style={{marginTop:14,width:18,height:18,cursor:"pointer",flexShrink:0,accentColor:"#3b82f6"}}/>}
              <div style={{flex:1}}>
                <RecipeCard recipe={recipe} isHe={isHe}
                  open={!exportMode&&openId===recipe.id} onToggle={()=>!exportMode&&setOpenId(openId===recipe.id?null:recipe.id)}
                  onEdit={()=>setEditRecipe(recipe)} onDelete={()=>remove(recipe.id)}
                  onShare={()=>share(recipe)} onEmail={()=>email(recipe)}
                  onAddToDay={(qty,unit)=>handleAddToDay(recipe,qty,unit)}
                  onSaveToDb={()=>saveAsQuickFood(recipe)}
                  onSaveQuickFood={()=>saveToQuickFoods(recipe)}/>
              </div>
            </div>
          ))
        }
        {exportMode&&selectedIds.size>0&&<div style={{position:"sticky",bottom:0,background:"#fff",paddingTop:10,borderTop:`1px solid ${C.border}`,marginTop:8}}>
          <button onClick={exportSelected} style={{width:"100%",background:copyFlash?"#16a34a":"#3b82f6",border:"none",borderRadius:10,padding:"12px",fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer",transition:"background .3s",fontFamily:"inherit"}}>
            {copyFlash?(isHe?"✓ הועתק! כעת הדבק ב-Claude":"✓ Copied! Paste in Claude"):`📋 ${isHe?`העתק ${selectedIds.size} מתכון${selectedIds.size>1?"ות":""}`:`Copy ${selectedIds.size} recipe${selectedIds.size>1?"s":""}`}`}
          </button>
        </div>}
      </div>
      {pendingFav&&<SaveFavNameSheet defaultName={pendingFav.label} onConfirm={name=>{onSaveQuickFood?.({...pendingFav,label:name});setPendingFav(null);}} onClose={()=>setPendingFav(null)}/>}
    </div>
  );
}