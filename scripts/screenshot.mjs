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

function framePath(index, frameCount) {
  return frameCount === 1 ? values.out : values.out.replace(/(\.png)?$/, `-${index}.png`);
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
  if (values.element) {
    await page.locator(values.element).screenshot({ path });
  } else {
    await page.screenshot({ path, fullPage: values["full-page"] });
  }
  console.log(`Saved ${path} (+${elapsed}ms)`);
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
