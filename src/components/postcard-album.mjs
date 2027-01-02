// A cover is already available as an individual full-resolution WebP.
// Share in-flight decodes with adjacent-card prefetches and allow failed requests to retry.
export function createCoverLoader(maxEntries = 6) {
  const entries = new Map();
  return function load(card, priority = "high") {
    const existing = entries.get(card.id);
    if (existing) {
      if (priority === "high") existing.image.fetchPriority = priority;
      entries.delete(card.id);
      entries.set(card.id, existing);
      return existing.ready;
    }
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = priority;
    image.src = card.fullImage;
    // The page and form must recover even if the connection stalls indefinitely.
    const timeout = setTimeout(() => image.removeAttribute("src"), 30000);
    const ready = image.decode().then(() => image).catch(error => {
      if (entries.get(card.id)?.image === image) entries.delete(card.id);
      throw error;
    }).finally(() => clearTimeout(timeout));
    entries.set(card.id, { image, ready });
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
    return ready;
  };
}

export function setupAlbum(cards, onSelect, load, onPending) {
  const get = (selector) => document.querySelector(selector);
  const stage = get(".stage");
  const sheet = get(".sheet");
  const flip = get(".flip");
  const image = get("#cover-preview");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  let selected = cards[0], version = 0, animation, flipping = false;
  let x = 0, y = 0, targetX = 0, targetY = 0, frame = 0;
  let gyroX = 0, gyroY = 0, touching = false;
  function paint() {
    frame = 0;
    x += (targetX - x) * .16;
    y += (targetY - y) * .16;
    sheet.style.transform = `perspective(800px) rotateX(${-y*12}deg) rotateY(${x*12}deg)`;
    if (Math.abs(targetX-x)+Math.abs(targetY-y) > .002) frame = requestAnimationFrame(paint);
  }
  function aim(a,b) {
    targetX = reduced.matches || flipping ? 0 : clamp(a);
    targetY = reduced.matches || flipping ? 0 : clamp(b);
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function position(e) {
    const r = stage.getBoundingClientRect();
    const sign = e.pointerType === "mouse" ? -1 : 1;
    aim(sign*((e.clientX-r.left)/r.width*2-1),sign*((e.clientY-r.top)/r.height*2-1));
  }
  stage.onpointerdown = (e) => {
    if (stage.classList.contains("reading") || e.target.closest("button") || e.pointerType === "mouse") return;
    touching = true;
    stage.setPointerCapture(e.pointerId);
    position(e);
  };
  stage.onpointermove = (e) => { if (touching || e.pointerType === "mouse") position(e); };
  stage.onlostpointercapture = () => { touching = false; aim(gyroX,gyroY); };
  stage.onpointerleave = () => { if (!touching) aim(gyroX,gyroY); };
  const sensor = get(".sensor");
  const orientation = window.DeviceOrientationEvent;
  if (orientation && matchMedia("(pointer: coarse)").matches && !reduced.matches) {
    let zero;
    function follow(e) {
      if (e.beta == null || e.gamma == null) return;
      zero ??= [e.gamma,e.beta];
      const angle = (screen.orientation?.angle ?? window.orientation ?? 0)*Math.PI/180;
      const a = ((e.gamma-zero[0]+540)%360-180)/30;
      const b = ((e.beta-zero[1]+540)%360-180)/30;
      gyroX = clamp(a*Math.cos(angle)+b*Math.sin(angle));
      gyroY = clamp(b*Math.cos(angle)-a*Math.sin(angle));
      if (!touching) aim(gyroX,gyroY);
    }
    if (typeof orientation.requestPermission === "function") {
      sensor.hidden = false;
      sensor.onclick = async () => {
        try { if (await orientation.requestPermission() === "granted") window.addEventListener("deviceorientation",follow); }
        catch { /* Touch remains available. */ }
        sensor.hidden = true;
      };
    } else window.addEventListener("deviceorientation",follow);
  }
  get(".covers").onchange = async (e) => {
    const card = cards.find(c => c.id === e.target.value);
    if (!card) return;
    const ticket = ++version;
    animation?.cancel();
    onPending(true);
    flipping = true;
    aim(0,0);
    try {
      const cover = await load(card);
      if (ticket !== version) return;
      const fade = reduced.matches;
      const face = (angle,opacity) => fade ? {opacity} : {transform:`perspective(800px) rotateY(${angle}deg)`};
      animation = flip.animate([face(0,1),face(90,0)],{duration:fade?90:250,fill:"forwards",easing:"ease-in"});
      await animation.finished;
      if (ticket !== version) return;
      image.src = cover.src;
      selected = card;
      onSelect(card);
      image.alt = card.scene;
      get("#cover-title b").textContent = card.destination;
      get("#cover-title span").textContent = card.title;
      animation.cancel();
      animation = flip.animate([face(-90,0),face(0,1)],{duration:fade?90:250,easing:"ease-out"});
      await animation.finished;
    } catch {
      if (ticket !== version) return;
      animation?.cancel();
      for (const radio of document.querySelectorAll('.covers input')) radio.checked = radio.value === selected.id;
      get("#form-status").textContent = "封面加载失败，请重新选择。";
    } finally {
      if (ticket === version) {
        flipping = false;
        aim(gyroX,gyroY);
        onPending(false);
      }
    }
  };
  for (const tile of document.querySelectorAll(".cover-grid label")) {
    tile.onpointerenter = tile.onpointermove = e => {
      if (e.pointerType !== "mouse" || reduced.matches) return;
      const r = tile.getBoundingClientRect();
      tile.style.setProperty("--turn", `${36*clamp(((e.clientX-r.left)/r.width*2-1)*1.4)}deg`);
    };
  }
  return () => selected;
}
