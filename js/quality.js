// Rendering budgets only. No changes to simulation, optic cadence or cover.
export const PRESETS=[
  {id:'lite',name:'性能',texture:128,aniso:2,pixels:1,budget:1.05,skyWidth:3072,surface:'flat',shadow:512,span:25,
    lights:2,bloom:0,snow:3200,ao:0,reflections:0,interval:5,detail:15,flashes:1,contactSteps:0,chips:25},
  {id:'medium',name:'均衡',texture:256,aniso:4,pixels:1.15,budget:2.1,skyWidth:4096,surface:'diffuse',shadow:1024,span:34,
    lights:4,bloom:.10,snow:6200,ao:4,reflections:0,interval:3,detail:30,flashes:2,contactSteps:3,chips:50},
  {id:'high',name:'高',texture:384,aniso:8,pixels:1.5,budget:4.15,skyWidth:6144,surface:'pbr',shadow:2048,span:49,
    lights:8,bloom:.16,snow:11000,ao:6,reflections:16,interval:2,detail:55,flashes:3,contactSteps:9,chips:100},
  {id:'cinema',name:'极致',texture:512,aniso:16,pixels:1.5,budget:8.5,skyWidth:8192,surface:'pbr',shadow:3072,span:62,
    lights:12,bloom:.18,snow:12400,ao:12,reflections:48,interval:1,detail:98,flashes:3,contactSteps:20,chips:128}
].map(Object.freeze);
const legacy={low:'lite',basic:'medium',ultra:'cinema'};
export const qualityOf=id=>PRESETS.find(q=>q.id===(legacy[id]||id))||PRESETS[1];
export function pixelRatio(q,renderer){
  return Math.min(q.pixels,devicePixelRatio||1,renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight,1),
    Math.sqrt(q.budget*1e6/Math.max(1,innerWidth*innerHeight)));
}
const notes={
  lite:'核显优先 · 约 105 万基础像素，合批材质、近景阴影，关闭屏幕空间遮蔽和泛光',
  medium:'均衡 · 约 210 万基础像素，漫反射材质、轻量遮蔽和泛光',
  high:'高 · 物理材质、接触阴影、湿地反射与立体光场',
  cinema:'极致 · 高精度阴影、更远的植被细节与多采样反射'
};
export const qualityLabel=id=>notes[qualityOf(id).id];
