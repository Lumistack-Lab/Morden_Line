// Scene content and screen resolution are independent budgets.
// id, 名称, 像素上限, 纹理, 阴影, 半径, 过滤, 场景灯, 泛光, 雪粒, AO, 反射步数, 阴影帧间隔, 角色近景, 动态灯, 百万像素预算, 太阳接触阴影步数, 碎片容量
export const PRESETS=[
 ['lite','清晰',1,512,2048,32,8,2,.17,5000,8,12,4,18,2,2.0,12,40],
 ['medium','均衡',1,512,2048,34,8,4,.18,7000,10,18,3,22,2,2.6,14,64],
 ['high','高',1.15,512,2048,52,12,8,.2,11000,12,26,2,28,2,4.2,18,80],
 ['cinema','极致',1.6,1024,4096,68,16,16,.22,18000,16,52,1,55,3,8.5,22,192]
].map(([id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips])=>
  Object.freeze({skyWidth:({lite:3072,medium:4096,high:6144,cinema:8192})[id],surface:id==='lite'?'flat':id==='medium'?'diffuse':'pbr',id,name,pixels,texture,shadow,span,aniso,lights,bloom,snow,ao,reflections,interval,detail,flashes,budget,contactSteps,chips}));
const legacy={low:'lite',basic:'medium',ultra:'cinema'};
export const qualityOf=id=>PRESETS.find(q=>q.id===(legacy[id]||id))||PRESETS[1];
export function pixelRatio(q,renderer){
  const side=Math.max(innerWidth,innerHeight,1);
  const ratio=q.reflections?Math.max(devicePixelRatio||1,q.id==='cinema'?1.25:1.08):devicePixelRatio||1;
  return Math.min(q.pixels,ratio,renderer.capabilities.maxTextureSize/side,
     Math.sqrt(q.budget*1e6/Math.max(1,innerWidth*innerHeight)));
}
const hints=["核显 / 轻薄本 · 轻量阴影、环境光遮蔽、低分辨率泛光，保留抗锯齿与天际线", "入门独显 · 完整天际线、漫反射光照与动态阴影", "游戏独显 · 物理材质、接触阴影和光束", "高性能独显 / 拍摄 · 实体远景、精细表面、霓虹湿地射线反射"];
export const qualityLabel=id=>hints[PRESETS.indexOf(qualityOf(id))];