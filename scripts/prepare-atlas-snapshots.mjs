// Run after updating the relief artwork: node scripts/prepare-atlas-snapshots.mjs dist
// Requires Playwright with Chromium. The normal site build uses the checked-in WebPs.
import { createRequire } from "node:module";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const root = process.argv[2] || "dist";
const modules = await readdir(join(root, "_astro"));
const atlasModule = modules.find(name => /^chinaRelief\.[\w-]+\.js$/.test(name));
if (!atlasModule) throw Error("Build the site into a clean directory first");
const browser = await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try {
  const page = await browser.newPage({ viewport: {width: 1500, height: 940}, deviceScaleFactor: 2 });
  const html = await readFile(join(root, "index.html"), "utf8");
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://localhost") return route.abort();
    if (url.pathname === "/") {
      return route.fulfill({contentType: "text/html", body: html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")});
    }
    if (url.pathname.includes("atlas-snapshot")) return route.abort();
    return route.fulfill({path:join(root,url.pathname)});
  });
  await page.goto("http://localhost/");
  await page.evaluate(async name => {
    document.querySelector(".hero").dataset.homeReady = "true";
    const {mountAtlas} = await import("/_astro/" + name);
    await mountAtlas(matchMedia("screen"));
  }, atlasModule);
  await page.waitForSelector(".relief .lit", {state:"attached"});
  // Capture in map coordinates. Rotation and the active province stay interactive.
  await page.addStyleTag({content:`
    html,body { background:transparent!important;scrollbar-gutter:auto!important;overflow:hidden!important }
    body * {visibility:hidden!important}
    .bedrock,.relief,.bedrock *,.relief * {visibility:visible!important}
    .atlas,.layout,.terrain,.stage,.journey {transform:none!important;opacity:1!important;
      position:static!important;overflow:visible!important;background:none!important}
    .bedrock,.relief {position:fixed!important;inset:0!important;width:1500px!important;height:940px!important;transform:none!important}
    .relief .region {transform:none!important}
    .points,.sunlit {display:none!important}
  `});
  await page.evaluate(async()=>{
    for (const svg of document.querySelectorAll(".bedrock,.relief")) {
      svg.setAttribute("viewBox","-100 -160 1500 940");
      const matrix=svg.getScreenCTM();
      if(!matrix || matrix.a!==1 || matrix.d!==1 ||
         matrix.b!==0 || matrix.c!==0 || matrix.e!==100 || matrix.f!==160){
        throw Error("Misaligned "+svg.getAttribute("class")+": "+DOMMatrix.fromMatrix(matrix));
      }
    }
    await Promise.all(Array.from(document.querySelectorAll(".atlas image[href]"), image=>image.decode()));
  });
  for (const [variant,opacity,width] of [["desktop",.4,3000],["mobile",.23,1800]]) {
    await page.locator(".context").evaluate((node,value)=>node.style.opacity=value,opacity);
    const image = await page.screenshot({omitBackground:true});
    const output = await sharp(image).resize(width).webp({quality:94,alphaQuality:96})
      .toFile("public/data/atlas-snapshot-"+variant+".webp");
    console.log(variant,output.size);
  }
  // Match the orthographic camera's 1.4 x 1.16 minimum frame. With motion
  // reduced the renderer holds its initial angle while the full grid loads.
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addStyleTag({content:`
    .bedrock,.relief {display:none!important}
    .plate, aside {transform:none!important;position:static!important;overflow:visible!important}
    .plate canvas {position:fixed!important;top:0!important;left:0!important;visibility:visible!important;
      width:700px!important;height:580px!important;filter:none!important;opacity:1!important}
  `});
  await page.evaluate(()=>document.querySelector(".hero").dispatchEvent(new Event("atlas-enter")));
  for(const code of await page.locator("[data-province]").evaluateAll(buttons=>buttons.map(b=>b.dataset.province))){
    await page.locator(`[data-province="${code}"]`).evaluate(button=>button.click());
    await page.waitForSelector(`.plate[data-ready="${code}"]`,{state:"attached"});
    await page.waitForTimeout(450);
    const still=await page.screenshot({omitBackground:true,clip:{x:0,y:0,width:700,height:580}});
    await sharp(still).resize(700).webp({quality:94}).toFile(`public/data/atlas-snapshot-${code}.webp`);
  }
} finally {
  await browser.close();
}
