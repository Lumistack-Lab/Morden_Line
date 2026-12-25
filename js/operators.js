// Appearance travels with the selected class, never with armour stats or hit boxes.
export const operators=[
  ['standard','突击兵','Rifleman','#887854','制式作战服 · 轻型挂载','Field uniform'],
  ['scout','巡林者','Ranger','#477868','防风兜帽 · 交叠围巾','Hood and field scarf'],
  ['guard','重装卫士','Sentinel','#516883','分片肩甲 · 高领护颈','Segmented pauldrons'],
  ['cat','猫娘','Lynx','#ad79a6','短发猫耳 · 灵活动尾','Feline ears and articulated tail'],
  ['grub','蛆','Grub','#efe2b5','柔软分节 · 弹性落地','Soft segments and spring landing']
];
export const modelId=(value,unlocked=true)=>operators.find(([id],i)=>id===value&&(unlocked||i<3))?.[0]||'standard';
export const tintOf=s=>typeof s==='string'&&/^#[a-f0-9]{6}$/i.test(s)?s.toLowerCase():'';
export const baseTint=id=>operators.find(row=>row[0]===id)?.[3]||operators[0][3];
export const costumeGear=c=>({helmet:c.helmet,vest:c.vest,model:modelId(c.model),tint:tintOf(c.tint)});
export function outfitKey(g){return [modelId(g?.model),tintOf(g?.tint),g?.helmet||'',g?.vest||''].join(':');}
export function unpackOutfit(s){
  if(typeof s!=='string'||s.length>42)return null;
  const [model,tint,helmet,vest]=s.split(':');
  if(!['','none','standard','nvg','heavy'].includes(helmet)||!['','none','light','standard','heavy'].includes(vest))return null;
  const gear={model,tint,helmet,vest};return outfitKey(gear)===s?gear:null;
}
