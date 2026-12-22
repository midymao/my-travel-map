import test from "node:test";
import assert from "node:assert/strict";
import { gravity, tiltAngles } from "../src/components/photoTilt.mjs";

test("ignore missing sensor values and calibrate at the current angle", () => {
  assert.equal(gravity({beta:null,gamma:0}), null);
  const base = gravity({beta:60,gamma:10});
  assert.ok(tiltAngles(base,base,0).every(v => v === 0));
  assert.ok(tiltAngles(gravity({beta:60.2,gamma:10}),base,0).every(v => v === 0));
});

test("small movements at a handheld angle visibly tilt the print", () => {
  const base = gravity({beta:60,gamma:0});
  const [pitch] = tiltAngles(gravity({beta:65,gamma:0}),base,0);
  const [,yaw] = tiltAngles(gravity({beta:60,gamma:10}),base,0);
  assert.ok(pitch > 3.5 && pitch < 5);
  assert.ok(yaw > 3.5 && yaw < 5);
});

test("tilt follows screen rotation and stays within twelve degrees", () => {
  const base = gravity({beta:0,gamma:0});
  const right = gravity({beta:0,gamma:45});
  const [,yaw] = tiltAngles(right,base,0);
  assert.ok(yaw > 11 && yaw <= 12);
  assert.equal(tiltAngles(right,base,90)[0], -yaw);
  assert.equal(tiltAngles(right,base,270)[0], yaw);
});
