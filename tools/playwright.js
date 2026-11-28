// Every harness gets Playwright from here instead of from "playwright".
//
// Why: the harnesses click the canvas to take pointer lock, and Chromium on
// Windows implements pointer lock with the OS ClipCursor call — even headless.
// Its (invisible) window sits at the screen's top-left, so the developer's real
// mouse got trapped in a 1280×800 / 960×540 box on the desktop while tests ran
// (measured 2026-11-28 with a GetClipCursor watcher).
//
// The fix keeps pointer lock entirely inside the page: requestPointerLock /
// exitPointerLock / document.pointerLockElement / Escape behave as the app
// expects and fire `pointerlockchange`, but the browser never asks the OS to
// lock the cursor. Mouse movement still arrives as normal mousemove events.
const playwright = require("playwright");

const FAKE_POINTER_LOCK = `(() => {
  let locked = null;
  const announce = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")), 0);
  Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get: () => locked });
  Element.prototype.requestPointerLock = function () {
    locked = this;
    announce();
    return Promise.resolve();
  };
  Document.prototype.exitPointerLock = function () {
    if (!locked) return;
    locked = null;
    announce();
  };
  // A real lock is released by the browser on Escape; keep that behaviour.
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && locked) document.exitPointerLock();
  }, true);
})();`;

const launch = playwright.chromium.launch.bind(playwright.chromium);
playwright.chromium.launch = async (...args) => {
  const browser = await launch(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...opts) => {
    const context = await newContext(...opts);
    await context.addInitScript(FAKE_POINTER_LOCK);
    return context;
  };
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (...opts) => {
    const page = await newPage(...opts);
    await page.context().addInitScript(FAKE_POINTER_LOCK);
    return page;
  };
  return browser;
};

module.exports = playwright;
