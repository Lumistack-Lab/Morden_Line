import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WeaponSystem } from '../js/weapons.js';
import { computeStats } from '../js/data.js';
import { DEG, MAX_VIEW_PITCH, recoilCeiling } from '../js/util.js';

function rig({ pitch = 0, rp = 0, punchV = 0, adsT = 0 } = {}) {
  const stats = computeStats('m4', {});
  const w = { id: 'm4', stats, att: {}, mag: 30, reserve: 90, heat: 0, firstFired: false,
    flash: { visible: false, userData: { base: 0.32 }, material: {}, scale: { setScalar() {} } } };
  const pl = {
    team: 'A', alive: true, stats: { shots: 0, hits: 0 }, pitch, punchV, crouchT: 0,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), revealT: 0, sprinting: false, mounted: null, ride: null,
    punch(v) { this.punchV += v; },
  };
  const cam = new THREE.PerspectiveCamera(72, 1.6, 0.02, 500);
  cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
  const calls = [];
  const effects = {
    tracer() {}, shell() {}, flashLight() { calls.push('flash'); },
    muzzle() { calls.push('muzzle'); },
  };
  const game = {
    camera: cam, world: { def: { size: 100 }, raycast: () => null }, entities: [], settings: {},
    effects, audio: { shot() { calls.push('shot'); } }, hud: { hitmarker() {}, popup() {} },
    makeNoise() {}, time: 0, onNetShot() {}, tacOpen: false,
  };
  const ws = Object.assign(Object.create(WeaponSystem.prototype), {
    game, owner: pl, slots: [w], cur: 0, state: 'idle', stateT: 0, stateDur: 0,
    adsT, rp, lastShot: -Infinity, shotsInRow: 0, cool: 0, cycleT: 0, boltT: 0, boltDur: 0,
    triggerHeld: false, sprintT: 0, sprintWait: 0, burstLeft: 0, burstGap: 0,
    vmKick: 0, vmRot: 0, vmRoll: 0, flashT: 0, flashDur: 0, bobPhase: 0,
    bladeEquipped: false, waitForTriggerRelease: false,
  });
  ws.currentSpread = () => 0;
  ws.muzzleWorld = out => out.set(0, 1.6, -0.5);
  ws.updateViewmodel = () => {};
  ws.aimInput = () => false;
  return { ws, pl, w, stats, game, calls };
}

test('recoil ceiling follows the current absolute pitch and never goes negative', () => {
  assert.equal(recoilCeiling(0), MAX_VIEW_PITCH);
  assert.ok(Math.abs(recoilCeiling(0.5) - (MAX_VIEW_PITCH - 0.5)) < 1e-12);
  assert.ok(recoilCeiling(-1.5) > MAX_VIEW_PITCH, 'pulling down opens more room than the old fixed cap');
  assert.equal(recoilCeiling(MAX_VIEW_PITCH), 0);
  assert.equal(recoilCeiling(MAX_VIEW_PITCH + 1), 0);
  assert.equal(recoilCeiling(0.2, 0.3), recoilCeiling(0.5));
});

test('firing past the old 0.33 cap keeps the same per-shot kick and opens room when pulling down', () => {
  const { ws, pl, stats } = rig({ pitch: 0, rp: 0.33 });
  const kick = stats.recoilV * 1.45 * DEG;
  ws.fire();
  assert.ok(ws.rp > 0.33, 'looking level leaves headroom above the old fixed offset cap');
  assert.ok(Math.abs(ws.rp - (0.33 + kick)) < 1e-12, 'per-shot vertical kick did not increase');
  assert.equal(pl.punchV,0,'shot does not duplicate recoil into punchV');
  assert.equal(ws.viewRise,ws.rp,'camera rise applies the same accumulated kick immediately');
  assert.equal(ws.viewYaw,ws.recoilYaw,'camera yaw applies the same accumulated kick immediately');
  ws.trackRecoil(1/120);
  assert.ok(Math.abs(ws.viewRise - ws.rp) < 1e-12, 'tracking adds no onset lag');
  assert.ok(ws.vmKick>0 && ws.vmRot>0);

  const down = rig({ pitch: -0.8, rp: 0.33, adsT: 0.5 });
  down.ws.fire();
  const adsKick = down.stats.recoilV * 1.45 * DEG * (1 + (0.75 - 1) * 0.5);
  assert.ok(Math.abs(down.ws.rp - (0.33 + adsKick)) < 1e-12, 'ADS multiplier still applies unchanged');
  engineShotFeedback(down);
});

test('recoil cannot climb past the absolute overhead limit in fire or update', () => {
  const shot = rig({ pitch: MAX_VIEW_PITCH, rp: 0.2 });
  shot.ws.fire();
  assert.equal(shot.ws.rp, 0);

  const mid = rig({ pitch: 0.7, rp: 0.83 });
  mid.ws.fire();
  assert.ok(Math.abs(mid.ws.rp - recoilCeiling(0.7)) < 1e-12, 'fire spends the remaining absolute headroom');

  const update = rig({ pitch: 0.8, rp: 0.5 });
  update.ws.lastShot = performance.now();
  update.ws.update(1 / 60, { fire: false, firePressed: false });
  assert.ok(update.ws.rp <= recoilCeiling(0.8, update.pl.punchV) + 1e-12, 'looking up clamps accumulated recoil to the ceiling');

  const pulled = rig({ pitch: -0.4, rp: 0.6 });
  pulled.ws.lastShot = performance.now();
  pulled.ws.update(1 / 60, { fire: false, firePressed: false });
  assert.equal(pulled.ws.rp, 0.6, 'looking down keeps accumulated recoil instead of applying a fixed cap');
});

function engineShotFeedback({ calls }) {
  assert.ok(calls.includes('shot') && calls.includes('flash') && calls.includes('muzzle'));
}

test('local fire adds the muzzle effect hook without duplicating shot sound or flash', () => {
  const { ws, calls } = rig();
  // Real effects.muzzle particles are covered by art tests; here the optional hook must fire exactly once.
  ws.fire();
  assert.equal(calls.filter(x => x === 'muzzle').length, 1);
  assert.equal(calls.filter(x => x === 'shot').length, 1);
  assert.equal(calls.filter(x => x === 'flash').length, 1);
});
