// A half-shell of one wing. Its reflected back and two rotated copies
// share the same vertex buffers. Units here are the original 200×200 SVG.
function labRelief({curves,scale,origin}) {
 const {sqrt,cos,PI}=Math
 function point(curve,t) {
  const p=curve.slice()
  for(let n=p.length-2;n>0;n-=2)
   for(let k=0;k<n;k++)p[k]+=(p[k+2]-p[k])*t
  return p.slice(0,2)
 }
 function arc(c,start,end) {
  return t=>point(c,start+(end-start)*t)
 }

 // Smooth distance from the outline via the mean-value boundary integral.
 // Unlike the distance to the nearest edge, it has no crease down the middle
 // of a wing. Differentiate the half-angle sum to get smooth chrome normals.
 function interior(x,y) {
  let ax=boundary[0]-x,ay=boundary[1]-y,a=sqrt(ax*ax+ay*ay),ia=1/a
  let sum=0,gx=0,gy=0
  for(let i=2;i<boundary.length;i+=2){
   const bx=boundary[i]-x,by=boundary[i+1]-y,b=sqrt(bx*bx+by*by),ib=1/b
   const dot=ax*bx+ay*by,cross=ax*by-ay*bx
   const t=dot<0?(a*b-dot)/cross:cross/(a*b+dot)
   const w=ia+ib,q=.5*(1+t*t)*w
   sum+=w*t
   gx+=q*(by*ib*ib-ay*ia*ia)+t*(ax*ia*ia*ia+bx*ib*ib*ib)
   gy+=q*(ax*ia*ia-bx*ib*ib)+t*(ay*ia*ia*ia+by*ib*ib*ib)
   ax=bx;ay=by;a=b;ia=ib
  }
  const d=2/sum
  const z=3.9*sqrt(d),g=.25*z*d
  return [z,g*gx,g*gy,1]
 }
 function rim(curve,t,sign) {
  const a=curve(t-.00001),b=curve(t+.00001)
  return [0,sign*(b[1]-a[1]),sign*(a[0]-b[0]),0]
 }
 const vertices=[],indices=[]
 const [a,b,c,d,e]=curves
 // Partition at the concavities, leaving one shared diagonal across the
 // bottom tip. Identical samples on the two sides of each seam are welded.
 const diagonal=[...point(d,.4),...point(c,.45)]
 const n=40
 const strips=[
  [arc(a,0,.31),   arc(e,1,0),      36],
  [arc(a,.31,.6),  arc(d,1,.7),     32],
  [arc(a,.6,1),    arc(d,.7,.4),    44],
  [arc(b,0,.35),   arc(diagonal,0,1),n],
  [arc(b,.35,1),   arc(c,.45,0),    60],
  [arc(d,0,.4),    arc(c,1,.45),    44]
 ]

 const spacing=(i,m)=>.5-.5*cos(PI*i/m)
 // Integrate on the same edge samples as the mesh. In particular, a
 // polygon with coarser sampling would cut off the tips near the rim.
 const edge=[]
 function sample(k,side){
  const [upper,lower,m]=strips[k]
  const steps=m*2
  for(let i=0;i<steps;i++){
   edge.push(...(side?lower:upper)(spacing(side?steps-i:i,steps)))
  }
 }
 for(let i=0;i<=4;i++)sample(i,0)
 sample(4,1)
 sample(5,1)
 sample(5,0)
 sample(2,1)
 sample(1,1)
 sample(0,1)
 const boundary=new Float64Array([...edge,edge[0],edge[1]])
 function vertex(x,y,profile){
  const [z,nx,ny,nz]=profile
  const length=sqrt(nx*nx+ny*ny+nz*nz)
  const id=vertices.length/6
  vertices.push((x-100)*scale*.01,(100-y)*scale*.01,z*scale*.01,nx/length,-ny/length,nz/length)
  return id
 }
 let prev
 const bridge=[]
 for(const [index,[top,bottom,count]] of strips.entries()){
  for(let i=0;i<=count;i++){
   if(i===0&&index>0&&index<5)continue // reuse the entire previous row
   const t=spacing(i,count),p=top(t),q=bottom(t)
   const tip=(i===0&&(index===0||index===5))||(i===count&&index===4)
   const row=[]
   for(let j=0;j<=n;j++){
    const u=spacing(j,n)
    const x=p[0]+(q[0]-p[0])*u,y=p[1]+(q[1]-p[1])*u
    let id
    if(tip&&j>0)id=row[0]
    else if(index===5&&i===count)id=bridge[j]
    else if(j===0)id=vertex(x,y,rim(top,t,1))
    else if(j===n&&index===3&&i===count)id=vertex(x,y,rim(strips[4][1],0,-1))
    else if(j===n&&index!==3)id=vertex(x,y,rim(bottom,t,-1))
    else id=vertex(x,y,interior(x,y))
    row.push(id)
    if(i&&j){
     const l=prev[j-1],r=prev[j],k=row[j-1]
     if(l!==r)indices.push(l,r,k)
     if(k!==id)indices.push(k,r,id)
    }
   }
   if(index===2&&i===count||index===3)bridge.push(row[n])
   prev=row
  }
 }
 return {
  vertices:new Float32Array(vertices),indices:new Uint16Array(indices),
  offset:[(100-origin[0])*scale*.01,(origin[1]-100)*scale*.01]
 }
}

// Transfer the arrays without copying them back to the UI thread.
self.onmessage=({data:{index,outline}})=>{
 const mesh=labRelief(outline)
 self.postMessage({index,mesh},[mesh.vertices.buffer,mesh.indices.buffer])
}
