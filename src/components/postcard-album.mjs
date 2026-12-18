export function setupAlbum(cards, onSelect = (card) => {}) {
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
  const prepared = new Map();
  function prepare(url, priority = "low") {
    if (prepared.has(url)) return prepared.get(url);
    const resource = new Image();
    resource.fetchPriority = priority;
    resource.src = url;
    const pending = resource.decode().then(() => true, () => {
      prepared.delete(url);
      return false;
    });
    prepared.set(url, pending);
    return pending;
  }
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
    if (e.target.closest("button") || e.pointerType === "mouse") return;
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
    const ticket = ++version;
    selected = card;
    onSelect(card);
    animation?.cancel();
    flipping = true;
    aim(0,0);
    let ready = false;
    let revealed = false;
    const download = prepare(card.fullImage, "high").then(success => {
      ready = success;
      if (success && revealed && ticket === version) image.src = card.fullImage;
    });
    let previewReady = false;
    void prepare(card.image, "high").then(success => {
      previewReady = success;
      if (success && !ready && revealed && ticket === version) image.src = card.image;
    });
    try {
      const fade = reduced.matches;
      const face = (angle,opacity) => fade ? {opacity} : {transform:`perspective(800px) rotateY(${angle}deg)`};
      animation = flip.animate([face(0,1),face(90,0)],{duration:fade?90:250,fill:"forwards",easing:"ease-in"});
      await animation.finished;
      if (ticket !== version) return;
      revealed = true;
      image.src = ready ? card.fullImage : previewReady ? card.image : e.target.nextElementSibling.src;
      image.alt = card.scene;
      get("#cover-title b").textContent = card.destination;
      get("#cover-title span").textContent = card.title;
      animation.cancel();
      animation = flip.animate([face(-90,0),face(0,1)],{duration:fade?90:250,easing:"ease-out"});
      await animation.finished;
    } catch {
      // A later selection can interrupt this animation.
    } finally { if (ticket === version) { flipping = false; aim(gyroX,gyroY); } }
    await download;
  };
  for (const tile of document.querySelectorAll(".cover-grid label")) {
    const card = cards.find(c => c.id === tile.querySelector("input").value);
    let hoverTimer;
    tile.addEventListener("pointerenter", () => {
      hoverTimer = setTimeout(() => { void prepare(card.fullImage); }, 100);
    });
    tile.addEventListener("pointerleave", () => { clearTimeout(hoverTimer); });
    tile.addEventListener("focusin", () => { void prepare(card.fullImage); });
    tile.onpointerenter = tile.onpointermove = e => {
      if (e.pointerType !== "mouse" || reduced.matches) return;
      const r = tile.getBoundingClientRect();
      tile.style.setProperty("--turn", `${36*clamp(((e.clientX-r.left)/r.width*2-1)*1.4)}deg`);
    };
  }
  return () => selected;
}
