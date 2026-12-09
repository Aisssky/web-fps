class SoundFX {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.loading = false;
    this.files = {
      rifle_shot: './audio/rifle_shot.ogg',
      rifle_reload: './audio/rifle_reload.mp3',
      sniper_shot: './audio/sniper_shot.ogg',
      sniper_reload: './audio/sniper_reload.mp3',
      sniper_bolt: './audio/sniper_bolt.mp3',
      switch: './audio/switch.ogg',
    };
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.loading) {
      this.loading = true;
      this.preloadAll();
    }
  }

  async preloadAll() {
    const entries = Object.entries(this.files);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.buffers[key] = await this.ctx.decodeAudioData(arr);
        } catch {
          // Ignore decode errors
        }
      })
    );
  }

  playBuffer(key, { volume = 0.7, rate = 1.0, delay = 0 } = {}) {
    this.ensureContext();
    const buf = this.buffers[key];
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(this.ctx.currentTime + delay);
  }

  playShot() {
    this.playBuffer('rifle_shot', { volume: 0.55, rate: 0.96 + Math.random() * 0.08 });
  }

  playSniperShot() {
    this.playBuffer('sniper_shot', { volume: 0.85, rate: 0.92 + Math.random() * 0.05 });
  }

  playReload(weaponId = 'rifle') {
    if (weaponId === 'sniper') {
      this.playBuffer('sniper_reload', { volume: 0.75 });
    } else {
      this.playBuffer('rifle_reload', { volume: 0.7 });
    }
  }

  playBoltCycle() {
    this.playBuffer('sniper_bolt', { volume: 0.75, delay: 0.22 });
  }

  playSwitch() {
    this.playBuffer('switch', { volume: 0.55 });
  }
}

export const sfx = new SoundFX();
