import * as T from './vendor/three.module.min.js';
import { RAD, angleError } from './state.js';

export function createChaseCamera() {
  const camera=new T.PerspectiveCamera(56,1,.22,12000);
  const aim=new T.Vector3(), position=new T.Vector3();
  let heading=0, offset=0;
  return {camera,reset(s){heading=s.heading;offset=s.camera;},tick(s){
    heading+=angleError(s.heading,heading)*.13;
    offset+=(s.camera-offset)*.085;
  },draw(s,pose,width,height){
    camera.aspect=width/height;camera.updateProjectionMatrix();
    const h=heading*RAD, a=offset*35*RAD,side=38*Math.sin(a),behind=38*Math.cos(a);
    const sx=Math.cos(h),sn=-Math.sin(h),fx=Math.sin(h),fn=Math.cos(h);
    position.set(pose.x+sx*side-fx*behind,pose.y+10.9+offset*1.7,-(pose.n+sn*side-fn*behind));
    aim.set(pose.x+fx*(5-offset*2)+sx*offset*1.4,pose.y+1.2-offset*2.5,-(pose.n+fn*(5-offset*2)+sn*offset*1.4));
    camera.position.copy(position);camera.up.set(Math.cos(h)*Math.sin(pose.bank*RAD*.075),1,-sn*Math.sin(pose.bank*RAD*.075)).normalize();
    camera.lookAt(aim);
  }};
}
