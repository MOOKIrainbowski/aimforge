// Split in F2: model loading lives in weaponAssets.js (T3 owns it), the
// camera-attached viewmodel in viewmodel.js (T4 owns it), so those two tasks
// never edit the same file. This shim keeps existing imports working until
// their owners move to the new paths.
export * from "./weaponAssets.js";
export * from "./viewmodel.js";
