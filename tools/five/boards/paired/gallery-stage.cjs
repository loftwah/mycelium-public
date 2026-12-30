module.exports = function (s, patch, read) {
  const change = (key, value) => {
    s = patch(s, key, value);
  };
  change(
    "function render(){\n clearPreviews()",
    read("cards.js") +
      "\n" +
      read("more.js") +
      "\nfunction render(append=false){\n if(append!==true)clearPreviews()",
  );
  change(
    " reactionRow(tile,x)\n grid.append(tile)",
    " reactionRow(tile,x)\n archiveCard(tile,x,b,compare,row)\n grid.append(tile)",
  );
  change(
    " voteControls()\n readout.textContent=",
    " updateShortcut()\n syncPages(page)\n voteControls()\n readout.textContent=",
  );
  change(
    " grid.replaceChildren()\n for(const x of page.items){",
    `
 let batch=page.items
 if(append!==true){
   grid.replaceChildren()
   if(expanded){
     const liked=new Set([...votes].filter(([,v])=>v.liked).map(([id])=>id))
     const earlier=[]
     const cursors=stack.slice(-expanded)
     for(const [index,cursor] of cursors.entries()){
       const prev=galleryPage(rows,teamEdits,{...filters,after:cursor},liked)
       if(prev.nextAfter!==(cursors[index+1]??after)){expanded=0;break}
       earlier.push(...prev.items)
     }
     if(expanded)batch=earlier.concat(batch)
   }
 }
 lastStart=grid.childElementCount+batch.length-page.items.length
 for(const x of batch){`,
  );
  change(
    "&& !after && !shelf",
    "&& (!after||expanded===stack.length) && !shelf",
  );
  change(
    "visible:[...grid.children].map",
    "visible:[...grid.children].slice(lastStart).map",
  );
  change("function fieldsRestore(v){", "function fieldsRestore(v){expanded=0;");
  change(
    "function reset(){clearTimeout(timer);",
    "function reset(){expanded=0;clearTimeout(timer);",
  );
  change(
    "stack.push(after);after=page.nextAfter;render();showResults()",
    "expanded=0;stack.push(after);after=page.nextAfter;render();showResults()",
  );
  change(
    "after=stack.pop()||'';render();showResults()",
    "expanded=0;after=stack.pop()||'';render();showResults()",
  );
  change(
    "artworkLabel(x.project)+' · '+x.category",
    "artworkLabel(x.project)+' · '+([...form.elements.category.options].find(o=>o.value===x.category)?.textContent||x.category)",
  );
  return s;
};
