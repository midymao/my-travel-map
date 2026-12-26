// Projected position and footprint shared by the model and both terrain meshes.
export const temple = { x:.0082, z:.2299, scale:.85, radius:.153 };

export function templeShade(x:number,z:number) {
  const gap=Math.max(0,Math.hypot(x-temple.x,z-temple.z)/temple.scale-temple.radius);
  return gap>.06 ? 1 : 1-.62*Math.exp(-((gap/.023)**2));
}
