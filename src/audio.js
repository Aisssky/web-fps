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
      hit_armor: './audio/hit_armor.mp3',
      hit_head: './audio/hit_head.mp3',
      voice_headshot: './audio/voice_headshot.m4a',
      voice_double: './audio/voice_double.m4a',
      voice_multi: './audio/voice_multi.m4a',
      voice_ultra: './audio/voice_ultra.m4a',
      voice_unstoppable: './audio/voice_unstoppable.m4a',
      voice_godlike: './audio/voice_godlike.m4a',
    };
    this.currentVoiceSrc = null;
    this.sfxVolume = 1.0;
    this.voiceVolume = 3.8;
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
    gain.gain.value = volume * this.sfxVolume;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(this.ctx.currentTime + delay);
  }

  playShot() {
    this.playBuffer('rifle_shot', { volume: 0.72, rate: 0.96 + Math.random() * 0.08 });
  }

  playSniperShot() {
    this.playBuffer('sniper_shot', { volume: 1.05, rate: 0.92 + Math.random() * 0.05 });
  }

  playReload(weaponId = 'rifle') {
    if (weaponId === 'sniper') {
      this.playBuffer('sniper_reload', { volume: 0.95 });
    } else {
      this.playBuffer('rifle_reload', { volume: 0.9 });
    }
  }

  playBoltCycle() {
    this.playBuffer('sniper_bolt', { volume: 0.95, delay: 0.22 });
  }

  playSwitch() {
    this.playBuffer('switch', { volume: 0.75 });
  }

  playHit(isHeadshot = false) {
    if (isHeadshot) {
      this.playBuffer('hit_head', { volume: 0.9, rate: 1.05 + Math.random() * 0.08 });
    } else {
      this.playBuffer('hit_armor', { volume: 0.65, rate: 0.95 + Math.random() * 0.12 });
    }
  }

  announceKill(voiceKey, isHighTier = false) {
    this.ensureContext();

    // Dramatic CF-style metallic bass chime
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHighTier ? 180 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    // Play pre-generated announcer voice clip via Web Audio API
    const buf = this.buffers[voiceKey];
    if (!buf) return;
    if (this.currentVoiceSrc) {
      try {
        this.currentVoiceSrc.stop();
      } catch {
        // Ignore already stopped
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.88; // Deep CF announcer timbre
    const vGain = ctx.createGain();
    vGain.gain.value = this.voiceVolume;
    src.connect(vGain);
    vGain.connect(ctx.destination);
    src.start(now + 0.04);
    this.currentVoiceSrc = src;
  }
}

export const sfx = new SoundFX();
