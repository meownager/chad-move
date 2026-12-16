export const T={sharp:60,dark:50,bright:220,minSide:480};
const fit=(b,max)=>{const s=Math.min(1,max/Math.max(b.width,b.height));return[Math.round(b.width*s),Math.round(b.height*s)]};
export function features(b){const[w,h]=fit(b,512),c=new OffscreenCanvas(w,h).getContext('2d');c.drawImage(b,0,0,w,h);
const d=c.getImageData(0,0,w,h).data,g=new Float32Array(w*h);let sum=0;
for(let i=0;i<w*h;i++){g[i]=.299*d[4*i]+.587*d[4*i+1]+.114*d[4*i+2];sum+=g[i]}
let n=0,m=0,m2=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=g[i-1]+g[i+1]+g[i-w]+g[i+w]-4*g[i];m+=l;m2+=l*l;n++}
return{sharp:Math.round(m2/n-(m/n)**2),bright:Math.round(sum/(w*h)),minSide:Math.min(b.width,b.height)}}
export function judge(f,t=T){const issues=[];if(f.sharp<t.sharp)issues.push('blurry');if(f.bright<t.dark)issues.push('too dark');if(f.bright>t.bright)issues.push('overexposed');if(f.minSide<t.minSide)issues.push('low resolution');return{...f,ok:!issues.length,issues}}
export async function checkPhoto(file){return judge(features(await createImageBitmap(file)))}
export async function compress(file,max=1280,q=.7){const b=await createImageBitmap(file),[w,h]=fit(b,max),c=new OffscreenCanvas(w,h);c.getContext('2d').drawImage(b,0,0,w,h);return c.convertToBlob({type:'image/jpeg',quality:q})}
