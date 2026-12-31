// =========================================================
// CHAT Y AUDIO DE VOZ (Compatible con iOS + Android + Web)
// =========================================================
let audioQueue = [];
let isPlayingQueue = false;
let currentAudioPlaying = null;
let sharedAudioEl = null;
let audioUnlockDone = false;

const chatLogLobby = document.getElementById('chatLogLobby');
const chatInputLobby = document.getElementById('chatInputLobby');
const btnEnviarLobby = document.getElementById('btnEnviarLobby');
const btnMicLobby = document.getElementById('btnMicLobby');

const chatLogJugador = document.getElementById('chatLogJugador');
const chatInputJugador = document.getElementById('chatInputJugador');
const btnEnviarJugador = document.getElementById('btnEnviarJugador');
const btnMicJugador = document.getElementById('btnMicJugador');

const chatLogHost = document.getElementById('chatLogHost');
const chatInputHost = document.getElementById('chatInputHost');
const btnEnviarHost = document.getElementById('btnEnviarHost');
const btnMicHost = document.getElementById('btnMicHost');

const modalChatArcade = document.getElementById('modalChatArcade');
const chatLogModal = document.getElementById('chatLogModal');
const chatInputModal = document.getElementById('chatInputModal');
const btnEnviarModal = document.getElementById('btnEnviarModal');
const btnMicModal = document.getElementById('btnMicModal');
const btnCerrarChatModalX = document.getElementById('btnCerrarChatModalX');

function getSharedAudioEl() {
    if (!sharedAudioEl) {
        sharedAudioEl = new Audio();
        sharedAudioEl.playsInline = true;
        sharedAudioEl.preload = 'auto';
        sharedAudioEl.setAttribute('playsinline', '');
        sharedAudioEl.setAttribute('webkit-playsinline', '');
    }
    return sharedAudioEl;
}

function unlockAudioForIOS() {
    if (typeof SoundFX !== 'undefined') SoundFX.init();
    if (!audioUnlockDone) {
        try {
            const el = getSharedAudioEl();
            el.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
            const p = el.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    el.pause();
                    el.currentTime = 0;
                    audioUnlockDone = true;
                }).catch(() => {});
            }
        } catch (e) {}
    }
}
document.addEventListener('touchstart', unlockAudioForIOS, { passive: true, capture: true });
document.addEventListener('pointerdown', unlockAudioForIOS, { passive: true, capture: true });
document.addEventListener('click', unlockAudioForIOS, { passive: true, capture: true });

function dataUrlToArrayBuffer(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    if (!base64) throw new Error('DataURL sin base64');
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

function decodeAudioBufferCompat(ctx, arrayBuffer) {
    return new Promise((resolve, reject) => {
        ctx.decodeAudioData(
            arrayBuffer.slice(0),
            decoded => resolve(decoded),
            err => reject(err || new Error('decodeAudioData falló'))
        );
    });
}

function finishQueueItem(playBtn) {
    if (playBtn) {
        playBtn.classList.remove('reproduciendo');
        playBtn.textContent = '▶';
    }
    isPlayingQueue = false;
    currentAudioPlaying = null;
    processAudioQueue();
}

function playViaSharedAudioEl(dataUrl, onDone) {
    const el = getSharedAudioEl();
    currentAudioPlaying = el;
    el.onended = () => onDone();
    el.onerror = () => onDone();
    el.src = dataUrl;
    el.play().catch(err => {
        console.warn("Error al reproducir audio via sharedEl:", err);
        onDone();
    });
}

async function playAudioItem(dataUrl, playBtn, onDone) {
    if (typeof synth !== 'undefined' && synth && synth.speaking) {
        try { synth.cancel(); } catch (e) {}
    }
    if (playBtn) {
        playBtn.classList.add('reproduciendo');
        playBtn.innerHTML = '<span class="ic-svg ic-sm ic-sound"></span>';
    }

    if (typeof SoundFX !== 'undefined') {
        try {
            SoundFX.init();
            const ctx = SoundFX.ctx;
            if (ctx && ctx.state === 'suspended') await ctx.resume();
            if (ctx && ctx.state === 'running') {
                const arrayBuffer = dataUrlToArrayBuffer(dataUrl);
                const audioBuffer = await decodeAudioBufferCompat(ctx, arrayBuffer);
                const source = ctx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(ctx.destination);

                let ended = false;
                currentAudioPlaying = {
                    isSource: true,
                    paused: false,
                    ended: false,
                    pause: function () {
                        if (!ended) {
                            ended = true;
                            this.paused = true;
                            this.ended = true;
                            try { source.stop(); } catch (e) {}
                        }
                    },
                    play: function () { return Promise.resolve(); }
                };

                source.onended = () => {
                    if (!ended) {
                        ended = true;
                        onDone();
                    }
                };

                source.start(0);
                return;
            }
        } catch (err) {
            console.warn("AudioContext falló, usando fallback <audio>:", err);
        }
    }

    playViaSharedAudioEl(dataUrl, onDone);
}

function processAudioQueue() {
    if (isPlayingQueue || audioQueue.length === 0) return;
    isPlayingQueue = true;
    const item = audioQueue.shift();
    const dataUrl = typeof item === 'string' ? item : item.audioData;
    const playBtn = typeof item === 'object' ? item.playBtn : null;
    playAudioItem(dataUrl, playBtn, () => finishQueueItem(playBtn));
}

function mostrarMensajeChat(logElement, data, skipAutoPlay = false) {
    if (!logElement) return;
    const div = document.createElement('div');
    const now = new Date();
    const time = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    let html = `<span style="opacity:0.6;">[${time}] </span>`;
    if (data.type === 'usuario') {
        html += `<span class="msg-usuario">${data.nombre}:</span> <span class="msg-texto">${data.msg}</span>`;
    } else if (data.type === 'evento') {
        html += `<span class="msg-evento">${data.msg}</span>`;
    } else if (data.type === 'audio') {
        const durTexto = data.duracion ? ` (0:${String(data.duracion).padStart(2, '0')})` : '';
        html += `<span class="msg-usuario">${data.nombre}:</span> <span class="msg-texto" style="display:inline-flex; align-items:center; gap:6px;">Mensaje de voz${durTexto} <button type="button" class="btn-play-audio-msg" title="Reproducir audio">▶</button></span>`;
    } else if (data.type === 'alerta') {
        html += `<span class="msg-sistema">${data.msg}</span>`;
    } else {
        html += `<span class="msg-sistema">${data.msg}</span>`;
    }

    div.innerHTML = html;
    logElement.appendChild(div);
    logElement.scrollTop = logElement.scrollHeight;

    if (data.type === 'audio' && data.audioData) {
        const playBtn = div.querySelector('.btn-play-audio-msg');
        if (playBtn) {
            playBtn.addEventListener('click', () => {
                unlockAudioForIOS();
                playAudioItem(data.audioData, playBtn, () => {
                    playBtn.classList.remove('reproduciendo');
                    playBtn.textContent = '▶';
                });
            });
        }
        if (!skipAutoPlay && autoPlayAudio && data.nombre !== miNombre) {
            audioQueue.push({ audioData: data.audioData, playBtn });
            processAudioQueue();
        }
    }
}

function enviarMensaje(inputElement) {
    const mensaje = inputElement ? inputElement.value.trim() : '';
    if (!mensaje || !lobbyClave || !lobbyClave.textContent) return;
    socket.emit('sendMessage', {
        mensaje: mensaje,
        clave: lobbyClave.textContent,
        nombre: miNombre
    });
    inputElement.value = '';
    if (typeof SoundFX !== 'undefined') SoundFX.init();
}

if (btnEnviarLobby) btnEnviarLobby.addEventListener('click', () => enviarMensaje(chatInputLobby));
if (chatInputLobby) chatInputLobby.addEventListener('keydown', e => { if (e.key === 'Enter') enviarMensaje(chatInputLobby); });
if (btnEnviarJugador) btnEnviarJugador.addEventListener('click', () => enviarMensaje(chatInputJugador));
if (chatInputJugador) chatInputJugador.addEventListener('keydown', e => { if (e.key === 'Enter') enviarMensaje(chatInputJugador); });
if (btnEnviarHost) btnEnviarHost.addEventListener('click', () => enviarMensaje(chatInputHost));
if (chatInputHost) chatInputHost.addEventListener('keydown', e => { if (e.key === 'Enter') enviarMensaje(chatInputHost); });
if (btnEnviarModal) btnEnviarModal.addEventListener('click', () => enviarMensaje(chatInputModal));
if (chatInputModal) chatInputModal.addEventListener('keydown', e => { if (e.key === 'Enter') enviarMensaje(chatInputModal); });

function setupAudioRecording(btnElement, getClave) {
    if (!btnElement) return;
    let mediaRecorder;
    let audioChunks = [];
    let isRecording = false;
    let maxTimeTimeout;
    let recordStartTime = 0;

    btnElement.addEventListener('click', async () => {
        if (!isRecording) {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
                    mostrarAvisoArcade('La grabación de voz requiere una conexión segura (HTTPS).');
                } else {
                    mostrarAvisoArcade('Tu navegador no soporta grabación de audio o bloqueó el permiso.');
                }
                return;
            }
            try {
                if (currentAudioPlaying && !currentAudioPlaying.paused) {
                    currentAudioPlaying.pause();
                }
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                let preferredMimeType = '';
                if (typeof MediaRecorder.isTypeSupported === 'function') {
                    const mimeCandidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
                    preferredMimeType = mimeCandidates.find(t => MediaRecorder.isTypeSupported(t)) || '';
                }
                mediaRecorder = preferredMimeType
                    ? new MediaRecorder(stream, { mimeType: preferredMimeType })
                    : new MediaRecorder(stream);

                audioChunks = [];
                mediaRecorder.ondataavailable = event => {
                    if (event.data.size > 0) audioChunks.push(event.data);
                };

                mediaRecorder.onstop = () => {
                    stream.getTracks().forEach(track => track.stop());
                    const claveGrab = getClave();
                    if (claveGrab && claveGrab !== '---') {
                        socket.emit('grabandoAudio', { clave: claveGrab, nombre: miNombre, grabando: false });
                    }
                    const duracionSeg = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
                    const actualMimeType = mediaRecorder.mimeType || preferredMimeType || 'audio/mp4';
                    const audioBlob = new Blob(audioChunks, { type: actualMimeType });
                    const reader = new FileReader();
                    reader.readAsDataURL(audioBlob);
                    reader.onloadend = () => {
                        const base64Audio = reader.result;
                        const clave = getClave();
                        if (clave && clave !== '---') {
                            socket.emit('sendAudio', {
                                audioData: base64Audio,
                                duracion: duracionSeg,
                                clave: clave,
                                nombre: miNombre
                            });
                        }
                    };

                    btnElement.classList.remove('recording');
                    isRecording = false;
                    if (currentAudioPlaying && currentAudioPlaying.paused && !currentAudioPlaying.ended) {
                        currentAudioPlaying.play().catch(() => {});
                    }
                };

                recordStartTime = Date.now();
                mediaRecorder.start();
                isRecording = true;
                btnElement.classList.add('recording');
                const claveInicio = getClave();
                if (claveInicio && claveInicio !== '---') {
                    socket.emit('grabandoAudio', { clave: claveInicio, nombre: miNombre, grabando: true });
                }

                maxTimeTimeout = setTimeout(() => {
                    if (isRecording) mediaRecorder.stop();
                }, 10000);
            } catch (err) {
                console.error("Error al acceder al micrófono:", err);
                mostrarAvisoArcade('Permiso de micrófono denegado.');
            }
        } else if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
            clearTimeout(maxTimeTimeout);
        }
    });
}

setupAudioRecording(btnMicLobby, () => lobbyClave.textContent);
setupAudioRecording(btnMicHost, () => lobbyClave.textContent);
setupAudioRecording(btnMicJugador, () => lobbyClave.textContent);
setupAudioRecording(btnMicModal, () => lobbyClave.textContent);

let grabandoTimer = null;
socket.on('estadoGrabacion', datos => {
    document.querySelectorAll('.chat-grabando-indicator').forEach(el => {
        if (datos && datos.grabando && datos.nombre) {
            el.innerHTML = `<span class="ic-svg ic-sm ic-voice"></span> ${escapeBubbleHtml(datos.nombre)} está grabando un audio...`;
            el.classList.remove('oculto');
        } else {
            el.classList.add('oculto');
        }
    });
    if (grabandoTimer) clearTimeout(grabandoTimer);
    if (datos && datos.grabando) {
        grabandoTimer = setTimeout(() => {
            document.querySelectorAll('.chat-grabando-indicator').forEach(el => el.classList.add('oculto'));
        }, 12000);
    }
});

let burbujasChatActivas = localStorage.getItem('bingoBurbujasChat') !== 'false';
let botonBurbujaOculto = localStorage.getItem('bingoBotonBurbujaOculto') === 'true';
const checkBurbujasChat = document.getElementById('checkBurbujasChat');
let floatingChatQueue = [];
let floatingCurrent = null;
let floatingTimer = null;

if (checkBurbujasChat) {
    checkBurbujasChat.checked = burbujasChatActivas;
    checkBurbujasChat.addEventListener('change', () => {
        burbujasChatActivas = checkBurbujasChat.checked;
        localStorage.setItem('bingoBurbujasChat', burbujasChatActivas ? 'true' : 'false');
        if (burbujasChatActivas) {
            botonBurbujaOculto = false;
            localStorage.setItem('bingoBotonBurbujaOculto', 'false');
        } else {
            floatingChatQueue = [];
            floatingCurrent = null;
            if (floatingTimer) { clearTimeout(floatingTimer); floatingTimer = null; }
        }
        renderFloatingBubbles();
    });
}

function escapeBubbleHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderFloatingBubbles() {
    const containers = [
        document.getElementById('chatBubblesHost'),
        document.getElementById('chatBubblesJugador')
    ].filter(Boolean);

    const lobbySlot = document.getElementById('lobbyReactionSlot');
    const enLobby = pantallaLobby && pantallaLobby.classList.contains('activa');

    if (!burbujasChatActivas) {
        containers.forEach(c => { c.innerHTML = ''; });
        if (lobbySlot) lobbySlot.innerHTML = '';
        return;
    }

    // Si hay mensaje activo, mostramos foto + burbuja (ocultando el botón 💬 por defecto)
    if (floatingCurrent) {
        const item = floatingCurrent;
        if (enLobby && item.type === 'reaction' && lobbySlot) {
            const rxNonce = item.nonce || '';
            lobbySlot.innerHTML = `
                <div class="lobby-reaction-pill">
                    <span>${escapeBubbleHtml(item.nombre || '')}</span>
                    <img class="cbf-reaction-img" src="/images/rx/${item.tipo}.webp?v=${rxNonce}" alt="${escapeBubbleHtml(item.tipo)}">
                </div>
            `;
            const img = lobbySlot.querySelector('.cbf-reaction-img');
            if (img) {
                img.style.visibility = 'hidden';
                let fired = false;
                const onReady = () => {
                    if (fired) return;
                    fired = true;
                    img.style.visibility = 'visible';
                    if (typeof SoundFX !== 'undefined' && SoundFX.playReaction) SoundFX.playReaction(item.tipo);
                    if (floatingCurrent === item) {
                        if (floatingTimer) clearTimeout(floatingTimer);
                        floatingTimer = setTimeout(mostrarSiguienteBurbuja, 1580);
                    }
                };
                if (img.complete && img.naturalWidth > 0) onReady();
                else {
                    img.addEventListener('load', onReady, { once: true });
                    img.addEventListener('error', onReady, { once: true });
                }
            }
            return;
        }
        if (lobbySlot) lobbySlot.innerHTML = '';
        const inicial = escapeBubbleHtml((item.nombre || '?').trim().charAt(0).toUpperCase());
        const avatarHtml = item.avatar
            ? `<img class="cbf-avatar-img" src="${item.avatar}" alt="">`
            : `<span class="cbf-avatar-fallback">${inicial}</span>`;

        let bodyHtml = '';
        let bubbleExtraCls = '';
        if (item.type === 'reaction') {
            bubbleExtraCls = ' is-reaction-bubble';
            const rxNonce = item.nonce || '';
            bodyHtml = `<img class="cbf-reaction-img" src="/images/rx/${item.tipo}.webp?v=${rxNonce}" alt="${escapeBubbleHtml(item.tipo)}">`;
        } else if (item.type === 'audio') {
            const durTexto = item.duracion ? `0:${String(item.duracion).padStart(2, '0')}` : 'Audio';
            bodyHtml = `<span class="cbf-voice"><span class="ic-svg ic-sm ic-voice"></span> ${durTexto}</span>`;
        } else {
            bodyHtml = `<span class="cbf-text">${escapeBubbleHtml(item.msg)}</span>`;
        }

        const html = `
            <div class="chat-bubble-float bubble-newest${bubbleExtraCls}">
                <div class="cbf-avatar">${avatarHtml}</div>
                <div class="cbf-body">${bodyHtml}</div>
            </div>
        `;
        containers.forEach(c => {
            c.innerHTML = html;
            if (item.type === 'reaction') {
                const img = c.querySelector('.cbf-reaction-img');
                if (img) {
                    img.style.visibility = 'hidden';
                    let fired = false;
                    const onReady = () => {
                        if (fired) return;
                        fired = true;
                        img.style.visibility = 'visible';
                        if (c === containers[0]) {
                            if (typeof SoundFX !== 'undefined' && SoundFX.playReaction) {
                                SoundFX.playReaction(item.tipo);
                            }
                            if (floatingCurrent === item) {
                                if (floatingTimer) clearTimeout(floatingTimer);
                                floatingTimer = setTimeout(mostrarSiguienteBurbuja, 1580);
                            }
                        }
                    };
                    if (img.complete && img.naturalWidth > 0) onReady();
                    else {
                        img.addEventListener('load', onReady, { once: true });
                        img.addEventListener('error', onReady, { once: true });
                    }
                }
            }
        });
        return;
    }

    if (lobbySlot) lobbySlot.innerHTML = '';
    // Si no hay mensaje activo y no cerraron el botón, mostramos la burbuja azul rápida con ✕
    if (!botonBurbujaOculto) {
        const fabHtml = `
            <div class="chat-fab-wrap">
                <button type="button" class="chat-fab-btn" title="Abrir chat"><span class="ic-svg ic-lg ic-chat"></span></button>
                <button type="button" class="chat-fab-close" title="Ocultar burbuja">✕</button>
            </div>
        `;
        containers.forEach(c => { c.innerHTML = fabHtml; });
    } else {
        containers.forEach(c => { c.innerHTML = ''; });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    renderFloatingBubbles();
});

function abrirModalChat() {
    if (!modalChatArcade) return;
    modalChatArcade.classList.add('visible');
    if (chatLogModal) chatLogModal.scrollTop = chatLogModal.scrollHeight;
}

if (btnCerrarChatModalX && modalChatArcade) {
    btnCerrarChatModalX.addEventListener('click', () => modalChatArcade.classList.remove('visible'));
}
if (modalChatArcade) {
    modalChatArcade.addEventListener('click', e => {
        if (e.target === modalChatArcade) modalChatArcade.classList.remove('visible');
    });
}

function calcularDuracionBurbuja(item, hayCola) {
    if (item.type === 'audio') return hayCola ? 2200 : 3200;
    const len = (item.msg || '').length;
    if (hayCola) {
        return Math.min(2600, Math.max(1800, 1500 + len * 20));
    }
    return Math.min(5000, Math.max(2500, 2200 + len * 35));
}

function mostrarSiguienteBurbuja() {
    if (floatingTimer) { clearTimeout(floatingTimer); floatingTimer = null; }
    if (!burbujasChatActivas || floatingChatQueue.length === 0) {
        floatingCurrent = null;
        renderFloatingBubbles();
        return;
    }

    floatingCurrent = floatingChatQueue.shift();
    renderFloatingBubbles();
    if (floatingCurrent.type !== 'reaction' && typeof SoundFX !== 'undefined' && SoundFX.playChatBubble) {
        SoundFX.playChatBubble();
    }

    const duracionMs = floatingCurrent.type === 'reaction'
        ? 3500
        : calcularDuracionBurbuja(floatingCurrent, floatingChatQueue.length > 0);
    floatingTimer = setTimeout(mostrarSiguienteBurbuja, duracionMs);
}

function pushFloatingBubble(data) {
    if (!burbujasChatActivas) return;
    if (!data || (data.type !== 'usuario' && data.type !== 'audio' && data.type !== 'reaction')) return;

    floatingChatQueue.push({
        type: data.type,
        tipo: data.tipo || '',
        nonce: data.type === 'reaction' ? Date.now() : '',
        nombre: data.nombre || '',
        msg: data.msg || '',
        duracion: data.duracion || null,
        avatar: data.avatar || null
    });

    // Tope de 5 pendientes para no mostrar mensajes muy viejos si escriben 8-9 personas
    if (floatingChatQueue.length > 5) {
        floatingChatQueue.shift();
    }

    if (!floatingCurrent) {
        mostrarSiguienteBurbuja();
    }
}

function aplicarEstadoVozSala(habilitada) {
    const activo = habilitada !== false;
    document.body.classList.toggle('voz-deshabilitada', !activo);
}

socket.on('configSalaActualizada', datos => {
    if (!datos) return;
    aplicarEstadoVozSala(datos.vozHabilitada);
});

socket.on('errorChat', msg => {
    const targets = [chatLogModal, chatLogLobby, chatLogHost, chatLogJugador].filter(Boolean);
    const destino = (modalChatArcade && modalChatArcade.classList.contains('visible') && chatLogModal)
        ? chatLogModal
        : (pantallaLobby.classList.contains('activa') ? chatLogLobby : (pantallaJuegoAnfitrion.classList.contains('activa') ? chatLogHost : chatLogJugador));
    if (destino && targets.includes(destino)) {
        mostrarMensajeChat(destino, { type: 'alerta', msg: `${msg}` }, true);
    }
});

socket.on('systemLog', data => {
    mostrarMensajeChat(chatLogModal, data, true);
    if (pantallaLobby.classList.contains('activa')) {
        mostrarMensajeChat(chatLogLobby, data);
        return;
    }
    if (pantallaJuegoAnfitrion.classList.contains('activa')) {
        mostrarMensajeChat(chatLogHost, data);
        pushFloatingBubble(data);
    } else if (pantallaJuegoJugador.classList.contains('activa')) {
        mostrarMensajeChat(chatLogJugador, data);
        pushFloatingBubble(data);
    }
});

// Abrir modal de chat al tocar el botón 💬 de cualquier caja, la burbuja flotante o el botón azul flotante
document.querySelectorAll('.btn-toggle-chat').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        abrirModalChat();
    });
});
['chatBubblesHost', 'chatBubblesJugador'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target && e.target.closest('.chat-fab-close')) {
                botonBurbujaOculto = true;
                localStorage.setItem('bingoBotonBurbujaOculto', 'true');
                renderFloatingBubbles();
                return;
            }
            abrirModalChat();
        });
    }
});

// --- FRASES RÁPIDAS DEL CHAT (guardadas en localStorage) ---
const FRASES_RAPIDAS_KEY = 'bingoFrasesRapidas';
const FRASES_RAPIDAS_DEFAULT = ['¡Me falta 1! 🔥', '¡Suerte a todos! 🍀', '¡Casi! 😅', '¡Vamos! 🎉'];

function obtenerFrasesRapidas() {
    try {
        const raw = localStorage.getItem(FRASES_RAPIDAS_KEY);
        if (!raw) return [...FRASES_RAPIDAS_DEFAULT];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [...FRASES_RAPIDAS_DEFAULT];
    } catch {
        return [...FRASES_RAPIDAS_DEFAULT];
    }
}

function guardarFrasesRapidas(lista) {
    localStorage.setItem(FRASES_RAPIDAS_KEY, JSON.stringify(lista));
    renderizarFrasesRapidas();
}

function renderizarFrasesRapidas() {
    const frases = obtenerFrasesRapidas();
    const bar = document.getElementById('chatQuickPhrasesBar');
    if (bar) {
        bar.innerHTML = '';
        if (frases.length === 0) {
            bar.innerHTML = '<span style="font-size:11px; color:#8d6334; font-weight:700;">Sin frases guardadas (toca <span class="ic-svg ic-sm ic-gear"></span>)</span>';
        } else {
            frases.forEach(txt => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn-quick-phrase';
                btn.textContent = txt;
                btn.addEventListener('click', () => {
                    const clave = lobbyClave ? lobbyClave.textContent.trim() : '';
                    if (!clave || clave === '---') return;
                    socket.emit('sendMessage', { mensaje: txt, clave, nombre: miNombre });
                    if (typeof SoundFX !== 'undefined') SoundFX.init();
                });
                bar.appendChild(btn);
            });
        }
    }

    const editList = document.getElementById('listaFrasesRapidasEdit');
    if (editList) {
        editList.innerHTML = '';
        if (frases.length === 0) {
            editList.innerHTML = '<div style="text-align:center; font-size:12px; color:#8d6334; padding:10px;">Agrega una frase arriba.</div>';
        } else {
            frases.forEach((txt, idx) => {
                const row = document.createElement('div');
                row.className = 'frase-edit-row';
                row.innerHTML = `<span>${escapeBubbleHtml(txt)}</span><button type="button" class="btn-del-frase" title="Eliminar">✕</button>`;
                row.querySelector('button').addEventListener('click', () => {
                    const nueva = obtenerFrasesRapidas().filter((_, i) => i !== idx);
                    guardarFrasesRapidas(nueva);
                });
                editList.appendChild(row);
            });
        }
    }
}

const modalFrasesRapidas = document.getElementById('modalFrasesRapidas');
const btnAbrirFrasesRapidas = document.getElementById('btnAbrirFrasesRapidas');
const btnEditarFrasesDesdeChat = document.getElementById('btnEditarFrasesDesdeChat');
const btnCerrarFrasesModalX = document.getElementById('btnCerrarFrasesModalX');
const btnCerrarFrasesModal = document.getElementById('btnCerrarFrasesModal');
const inputNuevaFraseRapida = document.getElementById('inputNuevaFraseRapida');
const btnAgregarFraseRapida = document.getElementById('btnAgregarFraseRapida');

function abrirModalFrasesRapidas() {
    renderizarFrasesRapidas();
    if (modalFrasesRapidas) modalFrasesRapidas.classList.add('visible');
}

if (btnAbrirFrasesRapidas) btnAbrirFrasesRapidas.addEventListener('click', abrirModalFrasesRapidas);
if (btnEditarFrasesDesdeChat) btnEditarFrasesDesdeChat.addEventListener('click', abrirModalFrasesRapidas);
if (btnCerrarFrasesModalX && modalFrasesRapidas) btnCerrarFrasesModalX.addEventListener('click', () => modalFrasesRapidas.classList.remove('visible'));
if (btnCerrarFrasesModal && modalFrasesRapidas) btnCerrarFrasesModal.addEventListener('click', () => modalFrasesRapidas.classList.remove('visible'));
if (modalFrasesRapidas) {
    modalFrasesRapidas.addEventListener('click', e => {
        if (e.target === modalFrasesRapidas) modalFrasesRapidas.classList.remove('visible');
    });
}

function agregarFraseDesdeInput() {
    if (!inputNuevaFraseRapida) return;
    const txt = inputNuevaFraseRapida.value.trim().slice(0, 40);
    if (!txt) return;
    const actual = obtenerFrasesRapidas();
    if (actual.length >= 8) {
        mostrarAvisoArcade('Máximo 8 frases rápidas. Borra una primero.');
        return;
    }
    actual.unshift(txt);
    guardarFrasesRapidas(actual);
    inputNuevaFraseRapida.value = '';
}

if (btnAgregarFraseRapida) btnAgregarFraseRapida.addEventListener('click', agregarFraseDesdeInput);
if (inputNuevaFraseRapida) {
    inputNuevaFraseRapida.addEventListener('keydown', e => {
        if (e.key === 'Enter') agregarFraseDesdeInput();
    });
}

// Reacciones rápidas animadas (WebP 8 cuadros) dentro del modal de chat
(function initReaccionesChat() {
    const row = document.getElementById('chatReactionsRow');
    if (!row) return;
    row.querySelectorAll('.btn-reaccion-chat').forEach(btn => {
        const tipo = btn.dataset.rx;
        btn.addEventListener('click', () => {
            if (btn.disabled) return;
            socket.emit('reaccionRapida', { tipo });
            if (modalChatArcade) modalChatArcade.classList.remove('visible');
            btn.disabled = true;
            setTimeout(() => { btn.disabled = false; }, 1400);
        });
    });
})();

renderizarFrasesRapidas();
