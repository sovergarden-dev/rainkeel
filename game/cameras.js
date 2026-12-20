import * as T from './vendor/three.module.min.js';
import { DAM, RAD, angleError, clamp, terrain } from './state.js';

export function projectDam(camera, width, height) {
  const center = new T.Vector3(DAM.x, DAM.y, -DAM.n).project(camera);
  if (center.z < -1 || center.z > 1 || Math.abs(center.x) > 1 || Math.abs(center.y) > 1) return null;
  const top = new T.Vector3(DAM.x, DAM.y + DAM.radius, -DAM.n).project(camera);
  return { x: (center.x + 1) * width / 2, y: (1 - center.y) * height / 2, radius: Math.abs(top.y - center.y) * height / 2 };
}

export function createChaseCamera() {
  const camera=new T.PerspectiveCamera(56,1,.22,12000);
  const aim=new T.Vector3(), position=new T.Vector3();
  let heading=0, offset=0, lake=0, landing=0;
  return {camera,reset(s){heading=s.heading;offset=s.camera;lake=0;landing=0;},tick(s){
    heading+=angleError(s.heading,heading)*.13;
    offset+=(s.camera-offset)*.085;
    const height = s.y - terrain(s.x,s.n);
    lake += ((s.scoop > .1 && !s.gearDown ? clamp((8-height)/7,0,1) : 0)-lake)*.045;
    landing += ((s.gearDown ? clamp((40-height)/34,0,1) : 0)-landing)*.035;
  },draw(s,pose,width,height){
    camera.aspect=width/height;camera.updateProjectionMatrix();
    const h=heading*RAD, a=(offset*38+lake*22-landing*28)*RAD;
    const distance=38+offset*5-lake*5-landing*4;
    const side=distance*Math.sin(a),behind=distance*Math.cos(a);
    const sx=Math.cos(h),sn=-Math.sin(h),fx=Math.sin(h),fn=Math.cos(h);
    position.set(pose.x+sx*side-fx*behind,pose.y+10.9+offset*3.6-lake*5.7-landing*5.5,-(pose.n+sn*side-fn*behind));
    const ahead=5+offset*3+lake*3+landing*7;
    aim.set(pose.x+fx*ahead+sx*offset*3.5,pose.y+1.2-offset*5+lake*1.8-landing*.9,-(pose.n+fn*ahead+sn*offset*3.5));
    camera.position.copy(position);camera.up.set(Math.cos(h)*Math.sin(pose.bank*RAD*.075),1,-sn*Math.sin(pose.bank*RAD*.075)).normalize();
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  }};
}
