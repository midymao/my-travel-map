import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, Group, LatheGeometry, SphereGeometry, Vector2
} from "three";
import { assemble } from "./landmark";
import { temple } from "./beijing";

export function templeOfHeaven() {
  const hall = new Group();
  // Hall of Prayer for Good Harvests, projected into the Beijing relief grid.
  hall.position.set(temple.x, 0, temple.z);
  hall.scale.setScalar(temple.scale);
  hall.rotation.y = .12;
  const stone: BufferGeometry[] = [], tile: BufferGeometry[] = [], gold: BufferGeometry[] = [];
  const shadow: BufferGeometry[] = [], lacquer: BufferGeometry[] = [];
  function drum(parts: BufferGeometry[], r: number, bottom: number, top: number, end = r) {
    parts.push(new CylinderGeometry(end,r,top-bottom,48).translate(0,(bottom+top)/2,0));
  }

  // Continue the same four flights through all three terrace levels.
  drum(shadow,temple.radius,-.002,.006,.148);
  for (let i=0;i<3;i++) {
    const r=.145-.018*i, y=.006+.015*i;
    drum(shadow,r-.004,y,y+.009);
    drum(stone,r,y+.009,y+.015);
    for (let side=0;side<4;side++) {
      const angle=side*Math.PI/2;
      for (let j=0;j<3;j++) {
        const h=y+.005*(j+1);
        stone.push(new BoxGeometry(.042,h,.006).translate(0,h/2,r+.013-j*.006).rotateY(angle));
      }
      if (!i) stone.push(new BoxGeometry(.042,.006,.019).translate(0,.003,.1705).rotateY(angle));
    }
  }
  drum(shadow,.073,.051,.123);
  for (let i=0;i<12;i++) {
    const a=(i+.5)*Math.PI/6;
    lacquer.push(new CylinderGeometry(.005,.006,.076,10)
      .translate(.085*Math.sin(a),.089,.085*Math.cos(a)));
  }

  // Recessed dark drums separate the thin, swept-out roof edges.
  for (const [y,r,neck,h] of [[.123,.13,.063,.036],[.187,.105,.043,.032],[.249,.081,.009,.062]]) {
    // Keep the shadow line visible from the elevated camera at phone scale.
    drum(shadow,r*.97,y-.012,y,r);
    const rim = [[r,y],[r,y+.002],[r*.94,y+.003]];
    stone.push(new LatheGeometry(rim.map(([radius,height])=>new Vector2(radius,height)),48));
    const profile = [[r*.94,y+.003],[r*.82,y+.006],[r*.68,y+h*.4],[neck,y+h]];
    tile.push(new LatheGeometry(profile.map(([x,z])=>new Vector2(x,z)),48));
    if (neck>.01) {
      drum(shadow,neck,y+h-.001,y+.065);
      drum(stone,neck+.003,y+h,y+h+.005);
    }
  }
  drum(gold,.012,.31,.324,.009);
  gold.push(new SphereGeometry(.015,20,12).translate(0,.327,0));
  drum(gold,.006,.335,.354,.001);
  assemble(hall,stone,0x808b91);
  assemble(hall,shadow,0x1a2a39);
  assemble(hall,lacquer,0x974e43);
  assemble(hall,tile,0x496b89);
  assemble(hall,gold,0xf2dfbc);
  return hall;
}
