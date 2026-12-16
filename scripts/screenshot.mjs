import { parseArgs } from "node:util";
import { chromium, devices } from "playwright";

const { values } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3000" },
    out: { type: "string", default: "screenshot.png" },
    device: { type: "string", default: "Galaxy S10" },
    click: { type: "string", multiple: true, default: [] },
    element: { type: "string" },
    scale: { type: "string" },
    "full-page": { type: "boolean", default: false },
    slices: { type: "string" },
    scenario: { type: "string" },
    frames: { type: "string", default: "1" },
    interval: { type: "string", default: "40" },
    animations: { type: "boolean", default: false },
  },
});

const CUSTOM_DEVICES = {
  "Galaxy S10": {
    ...devices["Galaxy S9+"],
    viewport: { width: 360, height: 680 },
    screen: { width: 360, height: 760 },
    deviceScaleFactor: 3,
  },
};

const IGNORED_KEYFRAME_KEYS = ["offset", "computedOffset", "easing", "composite"];

function numberedPath(path, index) {
  return path.replace(/(\.png)?$/, `-${index}.png`);
}

function framePath(index, frameCount) {
  return frameCount === 1 ? values.out : numberedPath(values.out, index);
}

async function saveSlices(path, sliceHeight) {
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.scrollHeight,
  }));
  const paths = [];
  for (let y = 0, index = 0; y < height; y += sliceHeight, index++) {
    const slicePath = numberedPath(path, index);
    const clip = { x: 0, y, width, height: Math.min(sliceHeight, height - y) };
    await page.screenshot({ path: slicePath, clip, fullPage: true });
    paths.push(slicePath);
  }
  return paths;
}

async function runningAnimations(page) {
  return page.evaluate(
    (ignored) =>
      document.getAnimations().map((animation) => {
        const target = animation.effect?.target;
        const className = target?.getAttribute("class")?.split(" ")[0];
        const keyframes = animation.effect?.getKeyframes() ?? [];
        const properties = [...new Set(keyframes.flatMap((frame) => Object.keys(frame)))].filter(
          (key) => !ignored.includes(key),
        );
        return `${animation.constructor.name} ${target?.tagName ?? "?"}${className ? `.${className}` : ""} [${properties.join(", ")}] @${Math.round(Number(animation.currentTime ?? 0))}ms`;
      }),
    IGNORED_KEYFRAME_KEYS,
  );
}

const url = new URL(values.url);
if (values.scenario) {
  url.pathname = "/play/";
  url.searchParams.set("scenario", values.scenario);
}

const browser = await chromium.launch();
const device = CUSTOM_DEVICES[values.device] ?? devices[values.device];
const page = await browser.newPage({
  ...device,
  deviceScaleFactor: values.scale ? Number(values.scale) : device.deviceScaleFactor,
});
await page.goto(url.href, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
for (const selector of values.click) {
  await page.click(selector);
}

const frameCount = Number(values.frames);
const start = Date.now();
for (let index = 0; index < frameCount; index++) {
  const path = framePath(index, frameCount);
  const elapsed = Date.now() - start;
  const saved = [path];
  if (values.element) {
    await page.locator(values.element).screenshot({ path });
  } else if (values.slices) {
    saved.splice(0, 1, ...(await saveSlices(path, Number(values.slices))));
  } else {
    await page.screenshot({ path, fullPage: values["full-page"] });
  }
  console.log(`Saved ${saved.join(", ")} (+${elapsed}ms)`);
  if (values.animations) {
    for (const line of await runningAnimations(page)) {
      console.log(`  ${line}`);
    }
  }
  if (index < frameCount - 1) {
    await page.waitForTimeout(Number(values.interval));
  }
}
await browser.close();
