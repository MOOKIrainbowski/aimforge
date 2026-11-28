import { getWeapon, isWeaponId } from "./weapons.js";

// Which finish each weapon wears: its own (null) or its one skin from
// weapons.js. One localStorage map, `aimonsite:skins` = { weaponId: skinId }.
// Every change is announced with an `aimonsite:skinchange` event so the
// viewmodel, the picker and the home loadout repaint without knowing each other.
const STORAGE_KEY = "aimonsite:skins";

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

// The skin object for this weapon, or null for its default finish. A stored id
// that no longer matches the weapon's skin (renamed in a later version) reads
// as the default rather than as an error.
export function getSelectedSkin(weaponId) {
  if (!isWeaponId(weaponId)) return null;
  const weapon = getWeapon(weaponId);
  return weapon.skin && read()[weapon.id] === weapon.skin.id ? weapon.skin : null;
}

export function setSelectedSkin(weaponId, skinIdOrNull) {
  if (!isWeaponId(weaponId)) return;
  const weapon = getWeapon(weaponId);
  const all = read();
  if (skinIdOrNull && weapon.skin && skinIdOrNull === weapon.skin.id) all[weapon.id] = skinIdOrNull;
  else delete all[weapon.id];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage unavailable: the choice holds for this page only.
  }
  document.dispatchEvent(new CustomEvent("aimonsite:skinchange", { detail: { weaponId: weapon.id } }));
}
