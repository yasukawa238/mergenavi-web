import {R,course,xy,validPoint} from './core.mjs';
export const MAX_LAT=85.05112878;
export function world(p,z){const n=256*2**z,lat=Math.max(-MAX_LAT,Math.min(MAX_LAT,p.lat))*Math.PI/180;return {x:(p.lon+180)/360*n,y:(1-Math.asinh(Math.tan(lat))/Math.PI)/2*n};}
export function geo(p,z){const n=256*2**z;return {lat:Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(n,p.y))/n)))*180/Math.PI,lon:((p.x/n*360)%360+360)%360-180};}
export function relative(p,center,z,w,h){const a=world(p,z),b=world(center,z),n=256*2**z;return {x:w/2+((a.x-b.x+n/2)%n+n)%n-n/2,y:h/2+a.y-b.y};}
export function fromScreen(p,center,z,w,h){const b=world(center,z);return geo({x:b.x+p.x-w/2,y:b.y+p.y-h/2},z);}
export function arrivalLine(start,end,half=4){const c=course(start,end);const d=180/Math.PI/R;const cos=Math.cos(c.start.lat*Math.PI/180);return [-1,1].map(k=>({lat:end.lat+k*c.ux*half*d,lon:((end.lon-k*c.uy*half*d/cos+540)%360)-180}));}
export function fitPoints(points,w,h,maxZoom=22){const a=points.filter(p=>validPoint(p)&&Math.abs(p.lat)<=MAX_LAT);if(!a.length)return null;const z=0,b=world(a[0],z),n=256;const v=a.map(p=>{const x=world(p,z);return {x:b.x+((x.x-b.x+n/2)%n+n)%n-n/2,y:x.y}});const xs=v.map(p=>p.x),ys=v.map(p=>p.y),loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);const dx=hiX-loX,dy=hiY-loY;const zoom=Math.max(2,Math.min(maxZoom,Math.floor(Math.log2(Math.min((Math.max(80,w-100))/(dx||1e-10),(Math.max(80,h-100))/(dy||1e-10))))));return {center:geo({x:(loX+hiX)/2,y:(loY+hiY)/2},0),zoom};}
