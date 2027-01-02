const rad = Math.PI / 180;

// Gravity stays continuous when beta and gamma wrap near vertical.
export function gravity({ beta, gamma }) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const b = beta * rad, g = gamma * rad;
  return [Math.sin(g) * Math.cos(b), Math.sin(b), Math.cos(g) * Math.cos(b)];
}

export function tiltAngles([x,y,z], [x0,y0,z0], angle) {
  const dx = x - x0, dy = y*z0 - z*y0;
  const c = Math.cos(angle * rad), s = Math.sin(angle * rad);
  // Amplify small wrist movements while retaining the neutral jitter threshold.
  const limit = v => Math.sign(v) * 12 * Math.tanh(Math.max(0, Math.abs(v)-.012)*4.6);
  return [limit(dy*c - dx*s), limit(dx*c + dy*s)];
}

/** @param {((pitch: number, yaw: number) => void) | null} [onAngles] */
export function setupPhotoTilt(control, photo, onAngles = null) {
  const button = control.querySelector("button");
  const status = control.querySelector("span");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let enabled = false, visible = false, inView = false, listening = false;
  let origin, frame, timeout, message, latest;
  const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;

  function sample(event) {
    const point = gravity(event);
    if (!point) return;
    clearTimeout(timeout);
    origin ??= point;
    latest = point;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const [pitch,yaw] = tiltAngles(latest, origin, angle());
      if (onAngles) return onAngles(pitch,yaw);
      photo.style.setProperty("--tilt-x", -pitch + "deg");
      photo.style.setProperty("--tilt-y", yaw + "deg");
      photo.style.setProperty("--gleam-x", -yaw*3.5 + "%");
      photo.style.setProperty("--gleam-y", -pitch*3.5 + "%");
      photo.toggleAttribute("data-tilting", true);
    });
  }

  function sync() {
    control.hidden = !visible || reduced.matches || !navigator.maxTouchPoints;
    control.inert = control.hidden;
    button.setAttribute("aria-pressed", String(enabled));
    const active = enabled && !control.hidden && inView && !document.hidden;
    if (active === listening) return;
    listening = active;
    if (active) {
      window.addEventListener("deviceorientation", sample);
      timeout = setTimeout(() => fail("未收到方向数据，请检查手机的运动权限"), 4000);
    } else {
      window.removeEventListener("deviceorientation", sample);
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      frame = 0;
      origin = null;
      onAngles?.(0,0);
      photo.removeAttribute("data-tilting");
    }
  }

  function fail(text) {
    enabled = false;
    sync();
    status.textContent = text;
    message = setTimeout(() => status.textContent = "", 3600);
  }

  button.addEventListener("click", async () => {
    clearTimeout(message);
    status.textContent = "";
    if (enabled) {
      enabled = false;
      sync();
      return;
    }
    const sensor = window.DeviceOrientationEvent;
    if (!window.isSecureContext) return fail("请使用 HTTPS 打开页面以开启体感");
    if (!sensor) return fail("当前浏览器不支持体感");
    button.disabled = true;
    try {
      if (sensor.requestPermission && await sensor.requestPermission() !== "granted") {
        return fail("未授权运动与方向访问");
      }
      enabled = true;
      sync();
    } catch {
      fail("无法开启体感，请检查浏览器权限");
    } finally {
      button.disabled = false;
    }
  });

  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  }).observe(photo);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  const reset = () => { origin = null; };
  if (screen.orientation?.addEventListener) screen.orientation.addEventListener("change", reset);
  else window.addEventListener("orientationchange", reset);
  return { show(value) { visible = value; sync(); } };
}
