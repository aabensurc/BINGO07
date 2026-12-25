const SoundFX = {
    ctx: null,
    muted: false,
    unlocked: false,
    buffers: {},
    loading: {},
    soundUrls: {
        modal_open: '/sounds/modal_open.mp3',
        chat_bubble: '/sounds/chat_bubble.mp3',
        game_over: '/sounds/game_over.mp3',
        game_start: '/sounds/game_start.mp3',
        btn_press: '/sounds/btn_press.mp3',
        winner: '/sounds/winner.mp3',
        player_join: '/sounds/player_join.mp3',
        player_leave: '/sounds/player_leave.mp3',
        room_created: '/sounds/room_created.mp3'
    },

    setMute: function(isMuted) {
        this.muted = isMuted;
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

    playPop: function() {
        if (!this.canPlay()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.1);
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
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.1);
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
    const unlockOnce = () => {
        if (typeof SoundFX !== 'undefined') SoundFX.init();
        document.removeEventListener('pointerdown', unlockOnce);
    };
    document.addEventListener('pointerdown', unlockOnce, { passive: true });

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
        SoundFX.playButtonPress();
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
                    SoundFX.playModalOpen();
                }
            }
        });
        document.querySelectorAll('.modal-overlay').forEach(modal => {
            obs.observe(modal, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
        });
    });
})();
