/** Deterministic edge flood-fill, not subject segmentation. Uses the top-left sampled color. */
export function removeSolidBackdrop(data:Uint8ClampedArray,width:number,height:number,tolerance:number){
 const size=width*height;if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||size>4_000_000||data.length!==size*4)throw Error("Invalid image dimensions.");
 const r=data[0],g=data[1],b=data[2],threshold=Math.max(0,Math.min(150,tolerance))**2;
 const seen=new Uint8Array(size),queue=new Int32Array(size);let head=0,tail=0,removed=0;
 function visit(i:number){if(seen[i])return;seen[i]=1;const p=i*4,dr=data[p]-r,dg=data[p+1]-g,db=data[p+2]-b;if(data[p+3]===0||dr*dr+dg*dg+db*db<=threshold){queue[tail++]=i;if(data[p+3]!==0){data[p+3]=0;removed++}}}
 for(let x=0;x<width;x++){visit(x);visit((height-1)*width+x)}for(let y=0;y<height;y++){visit(y*width);visit(y*width+width-1)}
 while(head<tail){const i=queue[head++],x=i%width;if(x>0)visit(i-1);if(x<width-1)visit(i+1);if(i>=width)visit(i-width);if(i<size-width)visit(i+width)}
 return removed;
}
