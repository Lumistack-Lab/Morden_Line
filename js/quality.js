// 分档决定哪些渲染工作实际执行。旧存档的三个键仍有效。
// id, 名称, 像素上限, 纹理, 阴影, 半径, 过滤, 场景灯, 泛光, 雪粒, AO, 反射步数, 阴影帧间隔, 角色近景, 动态灯, 百万像素预算, 太阳接触阴影步数, 碎片容量
export const PRESETS=[
 ['lite','极低',.52,128,256,18,1,1,0,1400,0,0,6,7,0,.42,0,0],
 ['low','低',.64,192,512,23,1,1,0,2600,0,0,5,10,0,.78,0,0],
 ['basic','流畅',.82,384,1024,31,3,3,0,5900,0,0,3,17,1,1.65,0,24],
 ['medium','中',.91,512,1536,40,4,5,.095,8400,0,0,2,21,2,2.2,0,48],
 ['high','高',1,512,2048,49,8,8,.15,11300,6,0,3,26,2,3.8,5,80],
 ['ultra','超高',1.25,768,3072,59,12,12,.18,14800,10,12,1,34,3,5.9,9,128],
 ['cinema','极致',1.6,1024,4096,68,16,16,.21,18000,16,24,1,42,3,8.5,14,192]
].map(([id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips])=>
  Object.freeze({id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips}));
export const qualityOf=id=>PRESETS.find(q=>q.id===id)||PRESETS[4];
export function pixelRatio(q,renderer){
  const side=Math.max(innerWidth,innerHeight,1);
  const ratio=q.reflections?Math.max(devicePixelRatio||1,q.id==='cinema'?1.25:1.08):devicePixelRatio||1;
  return Math.min(q.pixels,ratio,renderer.capabilities.maxTextureSize/side,
     Math.sqrt(q.budget*1e6/Math.max(1,innerWidth*innerHeight)));
}
export function qualityLabel(id){
  const q=qualityOf(id);
  return `${q.shadow} 阴影 · ${q.texture} 纹理 · ${q.aniso}× 过滤 · ${q.lights} 盏局部灯 · `+
    (q.ao?`AO · 屏幕空间阴影 ${q.contactSteps} 步与光束${q.reflections?` · 雨夜反射 ${q.reflections} 步`:''}`:`阴影每 ${q.interval} 帧更新`);
}