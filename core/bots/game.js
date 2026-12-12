// "Bocage Sweep" P4 prototype (GDD §14): 60 Hz fixed-step sim + rAF render. Greybox arena, exact movement
// speeds, F interaction, HP / low-HP rules, one Normal bot. Weapons reuse core/viewmodel + weapons + weaponRuntime.
import * as THREE from "three";
import { PointerLockCameraControls } from "../controls.js";
import { createRenderer, createCamera, applyFov } from "../scene.js";
import { getQuality } from "../quality.js";
import { Viewmodel } from "../weaponModel.js";
import { WeaponRuntime, buildShotRays } from "../weaponRuntime.js";
import { getWeapon, isAutomatic } from "../weapons.js";
import { spawnTracer, updateTracers } from "../tracer.js";
import { playGunshot } from "../audio/gunshot.js";
import { getAudioContext, scheduleTone } from "../audio/engine.js";
import { PLAYER_SPAWN, PICKUPS, CRATE, inBush } from "./arena.js";
import { createPhysics, STAND_HEIGHT, CROUCH_HEIGHT } from "./physics.js";
import { createNav } from "./nav.js";
import { buildWorld, updateHinged } from "./world.js";
import { Bot } from "./bot.js";

const STEP = 1 / 60;
const SPEED = { walk: 5.0, sneak: 2.6, crouch: 2.1 }; // GDD §4
const CROUCH_SPREAD = 0.55;
const LOW_HP = 35;
const LOW_HP_MULT = 0.85;
const EYE = { stand: 1.6, crouch: 1.05 };
const INTERACT_RANGE = 2.2;
const BASE_FOV = 96;
const DAMAGE = { pistol: 22, rifle: 28 }; // per round; full table arrives with core/bots/weaponStats.js (M2)
const HEAL = { bandage: 25, bandageS: 2.0 };

export async function startGame({ canvas, hud, debug = false }) {
  const quality = getQuality();
  const renderer = createRenderer(canvas, quality);
  const camera = createCamera(BASE_FOV);
  const scene = new THREE.Scene();
  scene.add(camera);
  const world = buildWorld(scene);
  const [physics, nav] = await Promise.all([createPhysics(), createNav()]);
  const viewmodel = new Viewmodel(camera);
  const bot = new Bot(scene);
  const controls = new PointerLockCameraControls(camera, canvas, { onLockChange: onLock });
  controls.connect();
  controls.yaw = PLAYER_SPAWN.yaw;
  // flush() only writes the quaternion when mouse input is pending, so apply the spawn yaw by hand (P4-r1 MF-1).
  camera.quaternion.setFromEuler(new THREE.Euler(controls.pitch, controls.yaw, 0, "YXZ"));

  // ---------- player ----------
  const player = { x: PLAYER_SPAWN.x, y: 0, z: PLAYER_SPAWN.z, vy: 0, hp: 100, bandages: 0, heal: 0, eye: EYE.stand, dead: false };
  const keys = new Set();
  const runtimes = {};
  let weaponId = "pistol";
  let weapon = getWeapon(weaponId);
  let runtime = null;
  let zoomed = false;
  let zoomT = 0;
  let triggerHeld = false;
  let simTime = 0;
  let acc = 0;
  let stepTimer = 0;
  let pausedAt = 0;
  const owned = new Set(["pistol"]);
  let crateOpen = false;

  async function equip(id) {
    weaponId = id;
    weapon = getWeapon(id);
    runtimes[id] ??= new WeaponRuntime(weapon, { magazineLimit: true });
    runtime = runtimes[id];
    zoomed = false;
    await viewmodel.setWeapon(id, null);
  }
  await equip("pistol");

  // ---------- interaction ----------
  const door = world.hinged.door;
  const shutter = world.hinged.shutter;
  // The prompt sits on the closed panel's centre (the doorway), so it stays put while the panel swings.
  const hingedPos = (h) => {
    const a = h.def.closed;
    return new THREE.Vector3(h.def.hinge[0] + Math.cos(a) * h.def.len / 2, h.def.y0 + h.def.h / 2, h.def.hinge[1] + Math.sin(a) * h.def.len / 2);
  };
  const interactables = [
    { id: "door", pos: () => hingedPos(door), ok: () => true, label: () => (door.target ? "Close door" : "Open door"), use: () => (door.target = door.target ? 0 : 1) },
    { id: "shutter", pos: () => hingedPos(shutter), ok: () => true, label: () => (shutter.target ? "Close shutter" : "Open shutter"), use: () => (shutter.target = shutter.target ? 0 : 1) },
    {
      id: "crate", pos: () => new THREE.Vector3(CRATE.pos[0], 0.95, CRATE.pos[2]), ok: () => !crateOpen, label: () => "Open crate",
      use() {
        crateOpen = true;
        world.pickups.rifle.group.visible = true;
        crateTween = 0;
      },
    },
    ...PICKUPS.map((p) => ({
      id: p.id, pos: () => world.pickups[p.id].group.position, ok: () => world.pickups[p.id].group.visible && !world.pickups[p.id].taken, label: () => `Pick up ${p.label}`,
      use() {
        world.pickups[p.id].taken = true;
        world.pickups[p.id].group.visible = false;
        if (p.kind === "bandage") player.bandages++;
        else { owned.add(p.weapon); equip(p.weapon); }
      },
    })),
  ];
  let crateTween = 1;
  let prompt = null;
  const _v = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  function updatePrompt() {
    camera.updateMatrixWorld();
    camera.getWorldDirection(_fwd);
    const eye = new THREE.Vector3(player.x, player.y + player.eye, player.z);
    let best = null;
    for (const it of interactables) {
      if (!it.ok()) continue;
      const p = it.pos();
      const dist = eye.distanceTo(p);
      if (dist > INTERACT_RANGE || _v.copy(p).sub(eye).normalize().dot(_fwd) < 0.2) continue;
      if (!best || dist < best.dist) best = { it, dist, p };
    }
    prompt = best;
    if (!best) {
      hud.prompt.hidden = true;
      return;
    }
    _v.copy(best.p).project(camera);
    hud.prompt.hidden = false;
    hud.prompt.dataset.target = best.it.id;
    hud.prompt.querySelector("span").textContent = best.it.label();
    hud.prompt.style.left = `${(_v.x * 0.5 + 0.5) * innerWidth}px`;
    hud.prompt.style.top = `${(-_v.y * 0.5 + 0.5) * innerHeight}px`;
  }

  // ---------- input ----------
  addEventListener("keydown", (e) => {
    if (e.repeat || !controls.locked) return;
    keys.add(e.code);
    if (e.code === "KeyF" && prompt) prompt.it.use();
    else if (e.code === "KeyR") runtime.startReload(performance.now());
    else if (e.code === "KeyV") viewmodel.startInspect();
    else if (e.code === "Digit3") startHeal();
    else if (e.code === "Digit1" && owned.has("rifle") && weaponId !== "rifle") equip("rifle");
    else if (e.code === "Digit2" && weaponId !== "pistol") equip("pistol");
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("mousedown", (e) => {
    if (!controls.locked) return;
    if (e.button === 0) { triggerHeld = true; tryFire(performance.now()); }
    if (e.button === 2) { zoomed = true; viewmodel.setAimed(true); }
  });
  addEventListener("mouseup", (e) => {
    if (e.button === 0) triggerHeld = false;
    if (e.button === 2) { zoomed = false; viewmodel.setAimed(false); }
  });
  hud.bandageBtn.addEventListener("click", () => startHeal());
  hud.overlay.addEventListener("click", () => (player.dead ? location.reload() : controls.requestLock()));

  function onLock(locked) {
    hud.overlay.hidden = locked || player.dead;
    if (!locked) { pausedAt = performance.now(); keys.clear(); triggerHeld = false; viewmodel.cancelInspect(); }
    else if (pausedAt) { runtime.shiftClock(performance.now() - pausedAt); pausedAt = 0; }
  }

  function startHeal() {
    if (player.bandages > 0 && player.hp < 100 && player.heal === 0 && !player.dead) player.heal = HEAL.bandageS;
  }

  // ---------- shooting ----------
  const _muzzle = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  let hitmarkerAt = 0;

  const isCrouched = () => keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyC");
  // GDD §14.1 item 2: crouching halves the hip spread (0.55x), bloom included (P4-r1 MF-2).
  function aimRays(now) {
    let w = weapon;
    let bloomDeg = runtime.getBloomDeg(now);
    if (isCrouched() && w.accuracy) {
      w = { ...w, accuracy: { ...w.accuracy, hipDeg: w.accuracy.hipDeg * CROUCH_SPREAD } };
      bloomDeg *= CROUCH_SPREAD;
    }
    return buildShotRays(w, camera, { aimT: zoomT, bloomDeg });
  }

  function tryFire(now) {
    if (!controls.locked || player.dead || !runtime.canFire(now)) return;
    controls.flush();
    camera.updateMatrixWorld();
    const rays = aimRays(now);
    viewmodel.getMuzzleWorld(_muzzle);
    const origin = camera.position;
    for (const ray of rays) {
      _dir.set(ray.x, ray.y, 0.5).unproject(camera).sub(origin).normalize();
      const wall = physics.castRay(origin, _dir, 100);
      const hit = bot.hitTest(origin, _dir, wall);
      if (hit) {
        bot.damage(DAMAGE[weaponId] ?? 25, hit.zone);
        hitmarkerAt = now;
        hud.hitmarker.classList.add("on");
      }
      const reach = hit ? hit.dist : Math.min(wall, 60);
      spawnTracer(scene, _muzzle, origin.clone().addScaledVector(_dir, reach), 0xffe9a0);
    }
    runtime.consume(now);
    viewmodel.kick();
    playGunshot(weapon);
    bot.hear(player.x, player.z, 40);
    player.heal = 0; // firing cancels a bandage
  }

  // ---------- bot context ----------
  const botCtx = {
    nav, physics, inBush, now: 0,
    player: { x: 0, z: 0, eyeY: 0 },
    telegraph(a, b) {
      if (botCtx.now - botCtx.teleAt < 0.12) return;
      botCtx.teleAt = botCtx.now;
      spawnTracer(scene, a, b, 0xff2a2a);
    },
    teleAt: -1,
    fire(a, b, dmg) {
      spawnTracer(scene, a, b, 0xff8a3a);
      if (dmg > 0) hurt(dmg);
    },
  };
  function hurt(n) {
    if (player.dead) return;
    player.hp = Math.max(0, player.hp - n);
    if (player.hp === 0) {
      player.dead = true;
      hud.overlay.querySelector("h1").textContent = "Down";
      hud.overlay.hidden = false;
      document.exitPointerLock();
    }
  }

  // ---------- simulation ----------
  function step() {
    simTime += STEP;
    const crouch = isCrouched();
    const sneak = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const f = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
    const r = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const yaw = controls.yaw;
    let vx = 0, vz = 0;
    const moving = (f || r) && !player.dead && controls.locked;
    if (moving) {
      let speed = crouch ? SPEED.crouch : sneak ? SPEED.sneak : SPEED.walk;
      if (player.hp <= LOW_HP) speed *= LOW_HP_MULT;
      const n = Math.hypot(f, r);
      vx = ((-Math.sin(yaw) * f + Math.cos(yaw) * r) / n) * speed;
      vz = ((-Math.cos(yaw) * f - Math.sin(yaw) * r) / n) * speed;
    }
    const eyeTarget = crouch ? EYE.crouch : EYE.stand;
    player.eye += Math.sign(eyeTarget - player.eye) * Math.min(Math.abs(eyeTarget - player.eye), 4 * STEP);
    if (!player.grounded) player.vy -= 20 * STEP;
    const res = physics.movePlayer(player, { x: vx * STEP, y: player.vy * STEP, z: vz * STEP }, crouch ? CROUCH_HEIGHT : STAND_HEIGHT);
    player.x = res.x; player.y = res.y; player.z = res.z;
    player.grounded = res.grounded;
    if (res.grounded) player.vy = 0;

    // Audible step ticks only for a normal walk (GDD §4): sneaking and crouching are silent.
    if (moving && !sneak && !crouch) {
      stepTimer += STEP;
      if (stepTimer >= 0.45) {
        stepTimer = 0;
        bot.hear(player.x, player.z, 12);
        const ctx = getAudioContext();
        if (ctx) scheduleTone(ctx, ctx.currentTime, 95, 45, 0.06);
      }
    } else stepTimer = 0.3;

    if (player.heal > 0) {
      player.heal -= STEP;
      if (player.heal <= 0) { player.heal = 0; player.bandages--; player.hp = Math.min(100, player.hp + HEAL.bandage); }
    }

    updateHinged(world, STEP, (def, a) => physics.setHinged(def, a));
    physics.step();
    botCtx.now = simTime;
    botCtx.player.x = player.x; botCtx.player.z = player.z; botCtx.player.eyeY = player.y + player.eye;
    bot.update(STEP, botCtx);
  }

  // ---------- render ----------
  function renderViewmodel() {
    const hidden = [];
    for (const o of scene.children) {
      if (o !== camera && !o.isLight && o.visible) { o.visible = false; hidden.push(o); }
    }
    const { background, fog } = scene;
    scene.background = null;
    scene.fog = null;
    renderer.autoClear = false;
    viewmodel.camera.visible = true;
    renderer.clearDepth();
    renderer.render(scene, viewmodel.camera);
    viewmodel.camera.visible = false;
    renderer.autoClear = true;
    scene.background = background;
    scene.fog = fog;
    for (const o of hidden) o.visible = true;
  }

  function updateHud() {
    hud.hpFill.style.width = `${player.hp}%`;
    hud.hpNum.textContent = Math.ceil(player.hp);
    hud.bandageCount.textContent = player.bandages;
    hud.bandageBtn.classList.toggle("healing", player.heal > 0);
    const low = player.hp <= LOW_HP;
    hud.hpBar.classList.toggle("low", low);
    hud.lowTint.style.opacity = low ? String(0.25 + 0.35 * (1 - player.hp / LOW_HP)) : "0";
    hud.ammo.textContent = `${weapon.name ?? weaponId} ${runtime.ammo}/${weapon.magazine}`;
    if (hud.hitmarker.classList.contains("on") && performance.now() - hitmarkerAt > 120) hud.hitmarker.classList.remove("on");
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (controls.locked && !player.dead) {
      acc += dt;
      while (acc >= STEP) { step(); acc -= STEP; }
      runtime.update(now);
      if (triggerHeld && isAutomatic(weapon)) tryFire(now);
      const block = runtime.getBlockProgress(now);
      viewmodel.setActionProgress(block?.kind === "cycle" ? block.t : null);
      viewmodel.setReloadProgress(block?.kind === "reload" ? block.t : null);
    }
    const zt = zoomed ? 1 : 0;
    if (zoomT !== zt) {
      zoomT += Math.sign(zt - zoomT) * Math.min(Math.abs(zt - zoomT), dt / 0.15);
      applyFov(camera, BASE_FOV + (weapon.adsFov - BASE_FOV) * zoomT);
    }
    if (crateTween < 1) {
      crateTween = Math.min(1, crateTween + dt / 0.5);
      world.lidPivot.rotation.x = -crateTween * 1.9;
    }
    controls.update(dt);
    camera.position.set(player.x, player.y + player.eye, player.z);
    updateTracers();
    viewmodel.update(dt);
    updatePrompt();
    updateHud();
    renderer.render(scene, camera);
    renderViewmodel();
    requestAnimationFrame(frame);
  }

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    applyFov(camera, BASE_FOV + (weapon.adsFov - BASE_FOV) * zoomT);
    renderer.setSize(innerWidth, innerHeight);
  });
  camera.position.set(player.x, player.eye, player.z);

  if (debug) {
    window.__bots = {
      bot, player, controls, physics, nav,
      state: () => ({
        simTime, locked: controls.locked, pos: { x: player.x, y: player.y, z: player.z }, hp: player.hp, eye: player.eye, bandages: player.bandages, weapon: weaponId, ammo: runtime.ammo,
        tint: Number(getComputedStyle(hud.lowTint).opacity),
        prompt: prompt ? { id: prompt.it.id, dist: prompt.dist, visible: !hud.prompt.hidden } : null,
        doors: { door: { angle: door.angle, t: door.t }, shutter: { angle: shutter.angle, t: shutter.t } },
        crateOpen, owned: [...owned],
        bot: { hp: bot.hp, state: bot.state, alive: bot.alive, x: bot.x, z: bot.z },
      }),
      setHp: (n) => { player.hp = n; },
      teleport: (x, z, yaw = controls.yaw) => { player.x = x; player.z = z; player.y = 0; player.vy = 0; controls.yaw = yaw; controls.pitch = 0; controls.camera.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0, "YXZ")); },
      setBot: (x, z, ai = true, yaw = Math.PI) => { bot.x = x; bot.z = z; bot.yaw = yaw; bot.state = "PATROL"; bot.ai = ai; bot.path = []; bot.sync(); },
      lookAt: (x, y, z) => {
        const dx = x - player.x, dy = y - (player.y + player.eye), dz = z - player.z;
        controls.yaw = Math.atan2(-dx, -dz);
        controls.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        controls.camera.quaternion.setFromEuler(new THREE.Euler(controls.pitch, controls.yaw, 0, "YXZ"));
      },
      // Mean |NDC offset| of 300 shots at the current stance: the harness compares standing vs crouched.
      meanSpread: () => { let t = 0; for (let i = 0; i < 300; i++) { const r = aimRays(0)[0]; t += Math.hypot(r.x, r.y); } return t / 300; },
      equip,
      giveRifle: () => { owned.add("rifle"); return equip("rifle"); },
    };
  }

  hud.overlay.hidden = false;
  requestAnimationFrame(frame);
  return { bot, player };
}
