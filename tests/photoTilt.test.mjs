import test from "node:test";
import assert from "node:assert/strict";
import { gravity, tiltAngles } from "../src/components/photoTilt.mjs";

test("ignore missing sensor values and calibrate at the current angle", () => {
  assert.equal(gravity({beta:null,gamma:0}), null);
  const base = gravity({beta:60,gamma:10});
  assert.ok(tiltAngles(base,base,0).every(v => v === 0));
  assert.ok(tiltAngles(gravity({beta:60.2,gamma:10}),base,0).every(v => v === 0));
});

test("tilt follows screen rotation and stays within six degrees", () => {
  const base = gravity({beta:0,gamma:0});
  const right = gravity({beta:0,gamma:45});
  const [,yaw] = tiltAngles(right,base,0);
  assert.ok(yaw > 0 && yaw <= 6);
  assert.equal(tiltAngles(right,base,90)[0], -yaw);
  assert.equal(tiltAngles(right,base,270)[0], yaw);
});
