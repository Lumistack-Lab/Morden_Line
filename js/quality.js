// Scene content and screen resolution are independent budgets.
// id, 名称, 像素上限, 纹理, 阴影, 半径, 过滤, 场景灯, 泛光, 雪粒, AO, 反射步数, 阴影帧间隔, 角色近景, 动态灯, 百万像素预算, 太阳接触阴影步数, 碎片容量
export const PRESETS=[
 ['lite','清晰',1,256,256,18,2,0,0,1800,0,0,6,0,0,1.65,0,0],
 ['medium','均衡',1,384,1024,26,3,2,0,4100,0,0,4,9,1,2.35,0,16],
 ['high','高',1.15,512,2048,49,8,8,.15,11000,6,0,2,26,2,3.8,5,80],
 ['cinema','极致',1.6,1024,4096,68,16,16,.22,18000,16,52,1,55,3,8.5,22,192]
].map(([id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips])=>
  Object.freeze({skyWidth:({lite:1536,medium:3072,high:5120,cinema:8192})[id],surface:id==='lite'?'flat':id==='medium'?'diffuse':'pbr',id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips}));
const legacy={low:'lite',basic:'medium',ultra:'cinema'};
export const qualityOf=id=>PRESETS.find(q=>q.id===(legacy[id]||id))||PRESETS[1];
export function pixelRatio(q,renderer){
  const side=Math.max(innerWidth,innerHeight,1);
  const ratio=q.reflections?Math.max(devicePixelRatio||1,q.id==='cinema'?1.25:1.08):devicePixelRatio||1;
  return Math.min(q.pixels,ratio,renderer.capabilities.maxTextureSize/side,
     Math.sqrt(q.budget*1e6/Math.max(1,innerWidth*innerHeight)));
}
const hints=["核显 / 轻薄本 · 轻纹理、简化山脊，保留抗锯齿", "入门独显 · 单层天际线、简化装饰、关闭动态阴影", "游戏独显 · 双层远景、立体材质、接触阴影和光束", "高性能独显 / 拍摄 · 实体远景、精细表面、霓虹湿地射线反射"];
export const qualityLabel=id=>hints[PRESETS.indexOf(qualityOf(id))];