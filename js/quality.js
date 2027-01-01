// Presets change the sampled material resolution, not the scene, light transport,
// cover, weather, optics, simulation or the display's independent render scale.
const scene={pixels:1.5,budget:8.5,skyWidth:6144,surface:'pbr',shadow:2048,span:49,
  lights:8,bloom:.16,snow:11000,ao:6,reflections:16,interval:2,detail:55,flashes:3,contactSteps:9,chips:100};
export const PRESETS=[['lite','清晰',128,2],['medium','均衡',256,4],['high','高',384,8],['cinema','极致',512,16]]
  .map(([id,name,texture,aniso])=>Object.freeze({...scene,id,name,texture,aniso}));
const legacy={low:'lite',basic:'medium',ultra:'cinema'};
export const qualityOf=id=>PRESETS.find(q=>q.id===(legacy[id]||id))||PRESETS[1];
export function pixelRatio(q,renderer){
  return Math.min(q.pixels,devicePixelRatio||1,renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight,1),
    Math.sqrt(q.budget*1e6/Math.max(1,innerWidth*innerHeight)));
}
export const qualityLabel=id=>`材质清晰度 ${qualityOf(id).texture/512*100}% · 场景、光影和特效保持一致`;
