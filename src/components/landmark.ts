import { BufferAttribute, type BufferGeometry, type Group, Mesh, MeshStandardMaterial } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// One draw per finish, sharing the terrain's vertex-colour shader.
export function assemble(group: Group, parts: BufferGeometry[], color: number) {
  const geometry = mergeGeometries(parts);
  const colors = new Uint8Array(geometry.getAttribute("position").count*3).fill(255);
  geometry.setAttribute("color", new BufferAttribute(colors,3,true));
  const material = new MeshStandardMaterial({
    color, roughness:.84, metalness:.06, vertexColors:true
  });
  group.add(new Mesh(geometry,material));
  for (const part of parts) part.dispose();
  return material;
}
