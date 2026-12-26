import {
  BoxGeometry, BufferAttribute, type BufferGeometry, CylinderGeometry, Group, Quaternion,
  Mesh, MeshStandardMaterial, SphereGeometry, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildings, feet, lujiazui } from "./shanghai";

export function orientalPearl() {
  const district = new Group();
  district.position.set(lujiazui.x, 0, lujiazui.z);
  const stone: BufferGeometry[] = [];
  const pearls: BufferGeometry[] = [];
  const up = new Vector3(0, 1, 0);

  function shaft(y: number, end: number, radius: number, top = radius) {
    stone.push(new CylinderGeometry(top, radius, end-y, 16).translate(0, (y+end)/2, 0));
  }
  function sphere(y: number, radius: number) {
    pearls.push(new SphereGeometry(radius, 32, 20).translate(0, y, 0));
  }

  for (const {x,z} of feet) {
    const base = new Vector3(x, -.003, z);
    const tip = new Vector3(x*.28, .104, z*.28);
    const brace = new CylinderGeometry(.007, .010, base.distanceTo(tip), 12);
    const rotation = new Quaternion().setFromUnitVectors(up, tip.clone().sub(base).normalize());
    const centre = base.lerp(tip,.5);
    stone.push(brace.applyQuaternion(rotation).translate(centre.x,centre.y,centre.z));
    stone.push(new CylinderGeometry(.005, .007, .281, 12).translate(x*.31, .138, z*.31));
  }
  sphere(.099, .046);
  for (let i=0; i<5; i++) sphere(.151+i*.021, .0105);
  sphere(.278, .039);
  // Narrow observation decks and a stepped aerial keep the silhouette legible.
  for (const [y,r] of [[.099,.046], [.278,.039]]) {
    shaft(y-.003, y+.003, r*1.02);
  }
  shaft(.305, .366, .012, .007);
  sphere(.366, .019);
  shaft(.381, .424, .005, .0035);
  shaft(.424, .462, .0035, .0016);

  for (const [x,z,w,d,h] of buildings) {
    stone.push(new BoxGeometry(w,h+.002,d).translate(x,h/2-.001,z));
    if (h>.08) stone.push(new BoxGeometry(w*.72,.009,d*.72).translate(x,h+.004,z));
  }

  // Batch fixed shapes by finish, using the same vertex-colour shader as the land.
  function assemble(parts: BufferGeometry[], color: number) {
    const geometry = mergeGeometries(parts);
    const colors = new Uint8Array(geometry.getAttribute("position").count*3).fill(255);
    geometry.setAttribute("color", new BufferAttribute(colors,3,true));
    const material = new MeshStandardMaterial({
      color, roughness:.84, metalness:.06, vertexColors:true
    });
    district.add(new Mesh(geometry,material));
    for (const part of parts) part.dispose();
  }
  assemble(stone, 0x8499a8);
  assemble(pearls, 0xf2dfbc);
  return district;
}
