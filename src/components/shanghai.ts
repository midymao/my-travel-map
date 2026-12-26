// Coordinates in the centred Shanghai relief grid. The river bend is
// widened locally to leave room for the display-scale tripod at Lujiazui.
export const lujiazui = { x: .0064, z: .0116 };
export const feet = Array.from({ length: 3 }, (_, i) => {
  const angle = i * 2 * Math.PI / 3 + .2;
  return { x: Math.cos(angle) * .052, z: Math.sin(angle) * .052 };
});

// Offsets from the tower, footprint and height of each miniature.
export const buildings = [
  [.072, -.015, .026, .032, .082],
  [.108, .021, .030, .030, .135],
  [.144, .043, .024, .033, .097],
  [.080, .061, .022, .029, .060],
  [.124, .092, .032, .025, .074],
  [.177, .084, .020, .034, .046],
  [.057, .106, .030, .023, .037],
  [.093, .129, .024, .022, .045],
  [.026, .078, .018, .021, .049],
  [.156, .138, .029, .021, .034]
] as const;

// Schematic Huangpu centreline, upstream to the estuary. Only existing
// mainland vertices are displaced. The coastline mask and indices stay intact.
const river = [
  [-.317,.282],[-.258,.267],[-.219,.276],[-.182,.252],[-.137,.256],
  [-.093,.219],[-.059,.225],[-.023,.206],[.002,.174],[.002,.151],
  [-.026,.123],[-.038,.084],[-.060,.061],[-.066,.030],[-.060,.001],
  [-.042,-.028],[-.010,-.052],[.004,-.073],[-.008,-.125]
];

export function sculptShanghai(x:number, z:number, height:number, colors:number[]) {
  let distance = Infinity;
  for (let i=1; i<river.length; i++) {
    const [a,b] = river[i-1], [c,d] = river[i];
    if (z < Math.min(b,d)-.016 || z > Math.max(b,d)+.016) continue;
    const dx=c-a, dz=d-b;
    const t=Math.max(0, Math.min(1, ((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    distance=Math.min(distance, Math.hypot(x-a-t*dx,z-b-t*dz));
  }
  const water=Math.max(0, 1-(distance/.014)**2);
  const u=x-lujiazui.x, v=z-lujiazui.z;
  let shade=1;
  if (Math.abs(u)<.23 && Math.abs(v)<.2) {
    // Soft ambient occlusion follows the feet and building footprints.
    shade-=.25*Math.exp(-(u*u+v*v)/.002);
    for (const foot of feet) {
      shade-=.48*Math.exp(-((u-foot.x)**2+(v-foot.z)**2)/.00023);
    }
    for (const [cx,cz,w,d] of buildings) {
      const dx=Math.max(0, Math.abs(u-cx)-w/2);
      const dz=Math.max(0, Math.abs(v-cz)-d/2);
      shade-=.36*Math.exp(-(dx*dx+dz*dz)/.00009);
    }
  }
  const start=colors.length-3;
  for(let j=start; j<colors.length; j++)colors[j]*=shade*(1-.55*water);
  return height-.005*water;
}
