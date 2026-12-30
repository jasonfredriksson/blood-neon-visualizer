import { test, expect } from "./fixtures.mjs";
import { ControlsPage } from "./pages/ControlsPage.mjs";
import { PARAMS } from "../web/params.js";

const index = key => PARAMS.findIndex(p => p.key === key);

test.describe("Custom colors, shapes and particle scenes", () => {
  test("custom colors validate hex and reach both engines", async ({ healablePage }) => {
    const viz = new ControlsPage(healablePage);
    await viz.goto();
    await viz.openControls();
    await viz.choose("palette", 2);
    await expect(viz.controlFields.c1.main).toHaveValue("#9d00ff");

    await viz.typeValue("c1", "#12xy");
    await expect(viz.controlFields.c1.error).toContainText("six-digit hex color");
    await expect(viz.controlFields.c1.exact).toHaveAttribute("aria-invalid", "true");
    expect((await viz.wasmValues())[index("palette")]).toBe(2);

    await viz.typeValue("c1", "#a6ff00");
    await expect(viz.controlFields.c1.error).toBeHidden();
    await expect(viz.controlFields.palette.main).toHaveValue("5");
    await viz.setColor("c2", "#a6ff00");
    await viz.setColor("c3", "#a6ff00");
    let values = await viz.wasmValues();
    expect(values.slice(index("c1"), index("c3") + 1)).toEqual([0xa6ff00, 0xa6ff00, 0xa6ff00]);
    await expect.poll(async () => (await viz.frameHash()).lime).toBeGreaterThan(100);

    await viz.switchToRust();
    expect(await viz.wasmValues()).toEqual(values);
    await expect.poll(async () => (await viz.frameHash()).lime).toBeGreaterThan(100);

    const shared = viz.currentUrl();
    await viz.resetControls();
    await viz.openUrl(shared);
    expect(await viz.wasmValues()).toEqual(values);
  });

  test("selects every shape and controls the particle system", async ({ healablePage }) => {
    test.setTimeout(60000);
    const viz = new ControlsPage(healablePage);
    await viz.goto("?w=480&h=270");
    await viz.openControls();

    for (const scene of [0, 1, 2]) {
      await viz.choose("scene", scene);
      for (let shape = 0; shape < 6; shape++) {
        await viz.choose("shape", shape);
        const values = await viz.wasmValues();
        expect(values[index("scene")]).toBe(scene);
        expect(values[index("shape")]).toBe(shape);
      }
    }
    await viz.choose("scene", 1);
    await viz.choose("shape", 1);
    await viz.setSlider("sides", 7);
    await viz.setSlider("pcount", 800);
    await viz.setSlider("psize", 1.5);
    await viz.setSlider("ptrail", 0.8);
    await viz.setSlider("pspeed", 1.2);
    await viz.setSlider("pattract", -0.5);
    const values = await viz.wasmValues();
    expect(values.slice(index("pcount"))).toEqual([800, 1.5, Math.fround(0.8), Math.fround(1.2), -0.5]);
    expect(values[index("sides")]).toBe(7);

    await viz.switchToRust();
    expect(await viz.wasmValues()).toEqual(values);
    expect((await viz.sampleCanvasStats()).bright).toBeGreaterThan(20);
    const shared = new URL(viz.currentUrl());
    expect(shared.searchParams.get("scene")).toBe("1");
    expect(shared.searchParams.get("pattract")).toBe("-0.5");

    await viz.typeValue("sides", 20);
    await expect(viz.controlFields.sides.exact).toHaveValue("12");
    await expect(viz.controlFields.sides.error).toContainText("Limited to 3–12");
    await viz.typeValue("pcount", 0);
    expect((await viz.wasmValues())[index("pcount")]).toBe(0);
  });
});
