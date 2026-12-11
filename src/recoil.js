/**
 * Valorant-style Tactical Recoil & Steady Camera Controller
 * - Phase 1: Deterministic vertical climb
 * - Phase 2: Vertical Pitch Cap (stops climbing past threshold)
 * - Phase 3: Top horizontal sway + circular cone spread
 * - Steady Camera: ViewKick is a small, crisp fraction of bullet recoil (zero roll, zero noise wobble)
 */

export class Spring1D {
  constructor(stiffness = 280, damping = 26) {
    this.x = 0;
    this.v = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  addImpulse(vel) {
    this.v += vel;
  }

  update(dt) {
    const steps = dt > 0.02 ? 2 : 1;
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const accel = -this.stiffness * this.x - this.damping * this.v;
      this.v += accel * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x) < 1e-5 && Math.abs(this.v) < 1e-4) {
      this.x = 0;
      this.v = 0;
    }
    return this.x;
  }

  reset() {
    this.x = 0;
    this.v = 0;
  }
}

export class RecoilController {
  constructor() {
    // Bullet trajectory offset (climbs to pitchCap, then sways horizontally)
    this.bulletPitch = 0;
    this.bulletYaw = 0;
    this.swayDir = Math.random() < 0.5 ? 1 : -1;
    this.swayHold = 0;

    // Subtle crisp ViewKick spring (no roll, no high-freq noise -> zero 3D motion sickness)
    this.kickPitch = new Spring1D(300, 28);
    this.kickBack = new Spring1D(340, 28);
  }

  /**
   * Apply one shot's recoil:
   * - First shots climb vertically until `pitchCap`
   * - Once near/at `pitchCap` (or burstCount >= 4), horizontal sway engages
   */
  applyShot({
    basePitch,
    horizBase,
    fsm,
    burstCount,
    isADS,
    isBolt,
    viewKickScale,
    pitchCap = 0.095,
  }) {
    const kickScale = isADS && !isBolt ? 0.78 : 1.0;
    const fsmMult = burstCount === 0 && !isBolt ? fsm : 1.0;
    const pitchStep = basePitch * fsmMult * kickScale;

    // 1. Vertical climb capped at pitchCap (Valorant-style ceiling)
    const cap = isBolt ? 0.22 : pitchCap * (isADS ? 0.85 : 1.0);
    this.bulletPitch = Math.min(cap, this.bulletPitch + pitchStep);

    // 2. Horizontal sway engages after initial vertical burst (burstCount >= 4)
    if (!isBolt && (burstCount >= 4 || this.bulletPitch >= cap * 0.88)) {
      if (this.swayHold <= 0) {
        this.swayDir = Math.random() < 0.5 ? 1 : -1;
        this.swayHold = 2 + Math.floor(Math.random() * 3); // Hold sway direction for 2-4 shots
      }
      this.swayHold--;
      const maxHoriz = horizBase * 3.2 * kickScale;
      const step = this.swayDir * horizBase * (0.65 + Math.random() * 0.55) * kickScale;
      this.bulletYaw = Math.max(-maxHoriz, Math.min(maxHoriz, this.bulletYaw + step));
    } else if (isBolt) {
      this.bulletYaw = (Math.random() - 0.5) * horizBase;
    }

    // 3. Minimal, crisp camera ViewKick (no roll, no disorienting shake)
    const vk = viewKickScale;
    this.kickPitch.addImpulse(pitchStep * (isBolt ? 8.5 : 3.2) * vk);
    this.kickBack.addImpulse((isBolt ? 0.28 : isADS ? 0.03 : 0.05) * vk);
  }

  /**
   * Pull-down mouse compensation cancels accumulated bullet recoil first,
   * preventing overshoot/plummet when stopping a spray.
   */
  consumeMouseCompensation(dPitch, dYaw) {
    let remPitch = dPitch;
    if (dPitch < 0 && this.bulletPitch > 0) {
      const cancel = Math.min(-dPitch, this.bulletPitch);
      this.bulletPitch -= cancel;
      remPitch += cancel;
    }

    let remYaw = dYaw;
    if (dYaw !== 0 && this.bulletYaw !== 0 && Math.sign(dYaw) !== Math.sign(this.bulletYaw)) {
      const cancelY = Math.min(Math.abs(dYaw), Math.abs(this.bulletYaw));
      this.bulletYaw -= Math.sign(this.bulletYaw) * cancelY;
      remYaw = dYaw - Math.sign(dYaw) * cancelY;
    }

    return { dPitch: remPitch, dYaw: remYaw };
  }

  /**
   * Returns both camera offsets (small & steady) and bullet offsets (full climb + sway).
   */
  update(dt, isFiring, recoverSpeed, { isADS = false, camFollow = 0.25, shakeScale = 1.0 } = {}) {
    const rate = isFiring ? recoverSpeed * 0.15 : recoverSpeed;
    const decay = Math.exp(-rate * dt);
    this.bulletPitch *= decay;
    this.bulletYaw *= decay;
    if (this.bulletPitch < 1e-4) this.bulletPitch = 0;
    if (Math.abs(this.bulletYaw) < 1e-4) this.bulletYaw = 0;

    const springPitch = this.kickPitch.update(dt);
    const backKick = this.kickBack.update(dt);

    // Camera only follows a small fraction of bullet recoil (keeps world steady)
    const follow = isADS ? camFollow * 0.85 : camFollow;
    const camPitch = this.bulletPitch * follow + springPitch;
    const camYaw = this.bulletYaw * follow * 0.5;

    return {
      camPitch,
      camYaw,
      camRoll: 0,
      posX: 0,
      posY: 0,
      posZ: backKick * shakeScale,
      bulletPitch: this.bulletPitch,
      bulletYaw: this.bulletYaw,
    };
  }

  reset() {
    this.bulletPitch = 0;
    this.bulletYaw = 0;
    this.swayHold = 0;
    this.kickPitch.reset();
    this.kickBack.reset();
  }
}

/**
 * Sample a circular/Gaussian-weighted point inside a cone of radius `spread`.
 */
export function sampleConeSpread(spread) {
  if (spread <= 0) return { x: 0, y: 0 };
  const angle = Math.random() * Math.PI * 2;
  const r = ((Math.random() + Math.random()) * 0.5) * spread;
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
  };
}
