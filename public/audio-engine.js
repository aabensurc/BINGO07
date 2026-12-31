const SoundFX = {
    ctx: null,
    muted: false,
    musicMuted: localStorage.getItem('bingoMusicaMute') === 'true',
    unlocked: false,
    buffers: {},
    loading: {},
    _loops: {},
    soundUrls: {
        modal_open: '/sounds/modal_open.mp3',
        chat_bubble: '/sounds/chat_bubble.mp3',
        game_over: '/sounds/game_over.mp3',
        game_start: '/sounds/room_created.mp3',
        btn_press: '/sounds/btn_press.mp3',
        winner: '/sounds/winner.mp3',
        player_join: '/sounds/player_join.mp3',
        player_leave: '/sounds/player_leave.mp3',
        room_created: '/sounds/game_start.mp3',
        shake_bag: '/sounds/shake_bag.mp3',
        drumroll: '/sounds/drumroll.mp3'
    },

    setMute: function(isMuted) {
        this.muted = isMuted;
        if (isMuted) {
            this.stopAllLoops(0.05);
        }
    },

    setMusicMute: function(isMuted) {
        this.musicMuted = !!isMuted;
        localStorage.setItem('bingoMusicaMute', this.musicMuted ? 'true' : 'false');
        if (this.musicMuted) {
            this.stopHomeMusic(0); // iOS: pausar y mutear de inmediato, sin fade
        } else {
            const pInicio = document.getElementById('pantalla-bienvenida');
            if (pInicio && pInicio.classList.contains('activa')) {
                this.startHomeMusic();
            }
        }
    },

    // --- MÚSICA DE FONDO EN INICIO (compatible iOS Safari + Android) ---
    _homeAudio: null,
    _homeFadeTimer: null,
    _homeTargetVol: 0.28,

    _ensureHomeAudio: function() {
        if (!this._homeAudio) {
            const a = new Audio('/sounds/home_music.mp3');
            a.loop = true;
            a.preload = 'none';
            a.muted = false;
            try { a.volume = this._homeTargetVol; } catch (e) {}
            this._homeAudio = a;
        }
        return this._homeAudio;
    },

    startHomeMusic: function() {
        if (this.musicMuted) return;
        const pInicio = document.getElementById('pantalla-bienvenida');
        if (pInicio && !pInicio.classList.contains('activa')) return;
        const a = this._ensureHomeAudio();
        if (this._homeFadeTimer) { clearInterval(this._homeFadeTimer); this._homeFadeTimer = null; }
        a.muted = false;
        try { a.volume = 0.05; } catch (e) {}
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        let step = 0;
        const totalSteps = 8;
        this._homeFadeTimer = setInterval(() => {
            if (this.musicMuted) { this.stopHomeMusic(0); return; }
            step++;
            const ratio = Math.min(1, step / totalSteps);
            try { a.volume = this._homeTargetVol * ratio; } catch (e) {}
            if (step >= totalSteps) {
                clearInterval(this._homeFadeTimer);
                this._homeFadeTimer = null;
            }
        }, 45);
    },

    stopHomeMusic: function(fadeSec = 0.35) {
        const a = this._homeAudio;
        if (!a) return;
        if (this._homeFadeTimer) { clearInterval(this._homeFadeTimer); this._homeFadeTimer = null; }
        if (fadeSec <= 0) {
            a.muted = true;
            try { a.pause(); } catch (e) {}
            return;
        }
        const totalSteps = Math.max(1, Math.round((fadeSec * 1000) / 40));
        let step = 0;
        let startVol = this._homeTargetVol;
        try { startVol = a.volume; } catch (e) {}
        this._homeFadeTimer = setInterval(() => {
            step++;
            const ratio = Math.max(0, 1 - step / totalSteps);
            try { a.volume = startVol * ratio; } catch (e) {}
            if (step >= totalSteps) {
                a.muted = true;
                try { a.pause(); } catch (e) {}
                clearInterval(this._homeFadeTimer);
                this._homeFadeTimer = null;
            }
        }, 40);
    },

    init: function() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        // Desbloqueo real en iOS Safari con un buffer silencioso de 1 muestra
        if (!this.unlocked && this.ctx.state === 'running') {
            try {
                const buffer = this.ctx.createBuffer(1, 1, 22050);
                const source = this.ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(this.ctx.destination);
                source.start(0);
                this.unlocked = true;
            } catch (e) {}
        }
        this.preloadAll();
    },

    canPlay: function() {
        if (this.muted) return false;
        this.init();
        return true;
    },

    loadBuffer: function(key) {
        if (this.buffers[key] || this.loading[key]) return this.loading[key];
        const url = this.soundUrls[key];
        if (!url || !this.ctx) return Promise.resolve(null);
        this.loading[key] = fetch(url)
            .then(r => r.ok ? r.arrayBuffer() : null)
            .then(ab => ab ? this.ctx.decodeAudioData(ab.slice(0)) : null)
            .then(decoded => {
                if (decoded) this.buffers[key] = decoded;
                return decoded;
            })
            .catch(() => null);
        return this.loading[key];
    },

    preloadAll: function() {
        if (!this.ctx) return;
        Object.keys(this.soundUrls).forEach(k => this.loadBuffer(k));
    },

    playFile: function(key, volume = 0.8) {
        if (!this.canPlay()) return;
        const buf = this.buffers[key];
        if (buf) {
            try {
                const src = this.ctx.createBufferSource();
                const gain = this.ctx.createGain();
                src.buffer = buf;
                gain.gain.value = volume;
                src.connect(gain);
                gain.connect(this.ctx.destination);
                src.start(0);
            } catch (e) {}
        } else {
            this.loadBuffer(key).then(decoded => {
                if (!decoded || this.muted || !this.ctx) return;
                try {
                    const src = this.ctx.createBufferSource();
                    const gain = this.ctx.createGain();
                    src.buffer = decoded;
                    gain.gain.value = volume;
                    src.connect(gain);
                    gain.connect(this.ctx.destination);
                    src.start(0);
                } catch (e) {}
            });
        }
    },

    playModalOpen: function() { this.playFile('modal_open', 0.65); },
    playChatBubble: function() { this.playFile('chat_bubble', 0.6); },
    playGameOver: function() { this.playFile('game_over', 0.78); },
    playGameStart: function() { this.playFile('game_start', 0.78); },
    playButtonPress: function() { this.playFile('btn_press', 0.55); },
    playWinner: function() { this.playFile('winner', 0.8); },
    playPlayerJoin: function() { this.playFile('player_join', 0.7); },
    playPlayerLeave: function() { this.playFile('player_leave', 0.7); },
    playRoomCreated: function() { this.playFile('room_created', 0.75); },
    // Activa cada reacción a true cuando agregues public/sounds/reaction_<tipo>.mp3
    reactionSoundsReady: {
        risa: false,
        llanto: false,
        sorpresa: false,
        ira: false,
        feliz: false,
        tension: false,
        sarcasmo: false
    },
    playReaction: function(tipo) {
        if (!this.reactionSoundsReady || !this.reactionSoundsReady[tipo]) return;
        const key = `reaction_${tipo}`;
        if (!this.soundUrls[key]) this.soundUrls[key] = `/sounds/reaction_${tipo}.mp3`;
        this.playFile(key, 0.72);
    },

    startLoop: function(key, volume = 0.72) {
        if (!this.canPlay()) return;
        if (this._loops[key]) return; // Ya está sonando
        const startWithBuffer = (buf) => {
            if (!buf || this.muted || !this.ctx || this._loops[key]) return;
            try {
                const src = this.ctx.createBufferSource();
                const gain = this.ctx.createGain();
                src.buffer = buf;
                src.loop = true;
                gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
                gain.gain.linearRampToValueAtTime(volume, this.ctx.currentTime + 0.05);
                src.connect(gain);
                gain.connect(this.ctx.destination);
                src.start(0);
                this._loops[key] = { src, gain };
            } catch (e) {}
        };
        if (this.buffers[key]) {
            startWithBuffer(this.buffers[key]);
        } else {
            this.loadBuffer(key).then(startWithBuffer);
        }
    },

    stopLoop: function(key, fadeSec = 0.14) {
        const entry = this._loops[key];
        if (!entry) return;
        delete this._loops[key];
        try {
            const now = this.ctx ? this.ctx.currentTime : 0;
            entry.gain.gain.cancelScheduledValues(now);
            entry.gain.gain.setValueAtTime(Math.max(0.001, entry.gain.gain.value), now);
            entry.gain.gain.exponentialRampToValueAtTime(0.001, now + fadeSec);
            entry.src.stop(now + fadeSec + 0.02);
        } catch (e) {
            try { entry.src.stop(); } catch (_) {}
        }
    },

    stopAllLoops: function(fadeSec = 0.12) {
        Object.keys(this._loops).forEach(k => this.stopLoop(k, fadeSec));
    },

    startShake: function() { this.startLoop('shake_bag', 0.72); },
    stopShake: function() { this.stopLoop('shake_bag', 0.15); },
    startDrumroll: function() { this.startLoop('drumroll', 0.65); },
    stopDrumroll: function() { this.stopLoop('drumroll', 0.18); },

    playPop: function() {
        if (!this.canPlay()) return;
        const now = this.ctx.currentTime;
        // Sello táctil cálido + mini clic arcade al marcar ficha
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.085);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.42, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);

        // Chispazo sutil de ataque (sensación de marcador/botón físico)
        const snap = this.ctx.createOscillator();
        const snapGain = this.ctx.createGain();
        snap.type = 'triangle';
        snap.frequency.setValueAtTime(1180, now);
        snap.frequency.exponentialRampToValueAtTime(420, now + 0.03);
        snapGain.gain.setValueAtTime(0.14, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        snap.connect(snapGain);
        snapGain.connect(this.ctx.destination);
        snap.start(now);
        snap.stop(now + 0.04);
    },

    playChime: function() {
        if (!this.canPlay()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1200, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 1.5);
        osc.start();
        osc.stop(this.ctx.currentTime + 1.5);
    },

    playNewBall: function() {
        if (!this.canPlay()) return;
        const now = this.ctx.currentTime;
        // Rebote suave de bolilla + campanita corta dorada
        const body = this.ctx.createOscillator();
        const bodyGain = this.ctx.createGain();
        body.type = 'sine';
        body.frequency.setValueAtTime(340, now);
        body.frequency.exponentialRampToValueAtTime(680, now + 0.09);
        bodyGain.gain.setValueAtTime(0.001, now);
        bodyGain.gain.linearRampToValueAtTime(0.24, now + 0.01);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        body.connect(bodyGain);
        bodyGain.connect(this.ctx.destination);
        body.start(now);
        body.stop(now + 0.15);

        const ding = this.ctx.createOscillator();
        const dingGain = this.ctx.createGain();
        ding.type = 'triangle';
        ding.frequency.setValueAtTime(1046.5, now + 0.06); // C6
        ding.frequency.exponentialRampToValueAtTime(1318.5, now + 0.18); // E6
        dingGain.gain.setValueAtTime(0.001, now + 0.06);
        dingGain.gain.linearRampToValueAtTime(0.18, now + 0.08);
        dingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        ding.connect(dingGain);
        dingGain.connect(this.ctx.destination);
        ding.start(now + 0.06);
        ding.stop(now + 0.30);
    },

    playWin: function() {
        this.playWinner();
    },

    playError: function() {
        if (!this.canPlay()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(100, this.ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    },

    tocarNota: function(freq, time, duration, type = 'sine') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.type = type;
        osc.frequency.setValueAtTime(freq, time);
        gain.gain.setValueAtTime(0.2, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + duration);
        osc.start(time);
        osc.stop(time + duration);
    }
};

// Desbloquear y precargar en la primera interacción del usuario
(function initSoundHooks() {
    const unlockOnce = (e) => {
        if (typeof SoundFX !== 'undefined') {
            SoundFX.init();
            const esBotonMute = e && e.target && e.target.closest && e.target.closest('#btnQuickSonido');
            const pInicio = document.getElementById('pantalla-bienvenida');
            if (!esBotonMute && pInicio && pInicio.classList.contains('activa') && !SoundFX.musicMuted) {
                SoundFX.startHomeMusic();
            }
        }
        document.removeEventListener('pointerdown', unlockOnce);
    };
    document.addEventListener('pointerdown', unlockOnce, { passive: true });
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof SoundFX !== 'undefined' && !SoundFX.musicMuted) {
            SoundFX.startHomeMusic();
        }
    });

    // Sonido general de botones de menú/modales (excluye cartilla, jugar bolilla y cantar bingo)
    const BTN_SELECTOR = [
        '.btn-arcade',
        '.btn-arcade-icon',
        '.btn-arcade-close',
        '.btn-copiar-link',
        '.btn-privacidad-sala',
        '.btn-max-jug',
        '.btn-ver-tablero-75',
        '.btn-listo-jugador',
        '.btn-chat-enviar',
        '.btn-confirm-mini',
        '.btn-patron-opcion',
        '.btn-preset-apuesta',
        '.btn-tab-unirse',
        '.btn-tab-cuenta',
        '.btn-tab-ganadores',
        '.btn-link-privacidad',
        '.lobby-patron-btn',
        '.lobby-apuesta-btn',
        '.hj-codigo-pill',
        '.hj-btn-gear'
    ].join(',');

    document.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest(BTN_SELECTOR);
        if (!btn || btn.disabled) return;
        if (btn.id === 'btnSortearFicha' || btn.id === 'btnCantarBingo' || btn.id === 'btnCantarBingoHost') return;
        if (btn.closest('.cartilla-grid, #cartillaJugador, #cartillaHostContainer')) return;
        if (SoundFX._btnTimer) clearTimeout(SoundFX._btnTimer);
        SoundFX._btnTimer = setTimeout(() => {
            SoundFX._btnTimer = null;
            SoundFX.playButtonPress();
        }, 35);
    }, true);

    // Sonido pop-up #1 al abrir cualquier modal (.modal-overlay), excepto #modalFinJuego
    document.addEventListener('DOMContentLoaded', () => {
        const obs = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
                const el = m.target;
                if (!el.classList || !el.classList.contains('modal-overlay')) continue;
                if (el.id === 'modalFinJuego') continue;
                const wasVisible = (m.oldValue || '').split(/\s+/).includes('visible');
                const isVisible = el.classList.contains('visible');
                if (!wasVisible && isVisible) {
                    if (SoundFX._btnTimer) {
                        clearTimeout(SoundFX._btnTimer);
                        SoundFX._btnTimer = null;
                    }
                    SoundFX.playModalOpen();
                }
            }
        });
        document.querySelectorAll('.modal-overlay').forEach(modal => {
            obs.observe(modal, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
        });
    });
})();
