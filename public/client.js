// 1. Inicia la conexión con el servidor
const socket = io();

// Variables de estado
let datosGanadorTemp = null;
let intervaloCuenta = null;
let listaGanadoresFinal = [];
let patronSeleccionado = 'linea';
let miCartilla = null;
let esperandoCargaFavorito = false;
let soyAnfitrion = false;
let misMarcas = [];
let temporizadorSorteo = null;
let miNombre = "";
const PLAYER_ID_KEY = 'bingoPlayerId';
let isReconnecting = false; // Flag para silent reconnection

// --- COLA DE AUDIO (Audio Queue compatible con iOS + Android) ---
let audioQueue = [];
let isPlayingQueue = false;
let currentAudioPlaying = null; // HTMLAudioElement o { stop, isSource: true }
let sharedAudioEl = null; // Único <audio> reutilizable (mejor compatibilidad en iOS)
let audioUnlockDone = false;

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

// Desbloquear AudioContext y el <audio> compartido en el primer toque/clic
function unlockAudioForIOS() {
    if (typeof SoundFX !== 'undefined') {
        SoundFX.init();
    }
    if (!audioUnlockDone) {
        try {
            const el = getSharedAudioEl();
            // Micro WAV silencioso para desbloquear la sesión multimedia de iOS Safari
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
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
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

    el.onended = () => {
        onDone();
    };
    el.onerror = () => {
        onDone();
    };

    el.src = dataUrl;
    el.play().then(() => {
    }).catch(err => {
        console.warn("Error al reproducir audio via sharedEl:", err);
        onDone();
    });
}

async function playAudioItem(dataUrl, playBtn, onDone) {
    // Evitar cruce con la voz TTS de fichas
    if (typeof synth !== 'undefined' && synth && synth.speaking) {
        try { synth.cancel(); } catch (e) {}
    }
    if (playBtn) {
        playBtn.classList.add('reproduciendo');
        playBtn.textContent = '🔊';
    }

    // 1. Intentar primero vía Web Audio API (AudioContext) - funciona sin bloqueo de autoplay en iOS
    if (typeof SoundFX !== 'undefined') {
        try {
            SoundFX.init();
            const ctx = SoundFX.ctx;
            if (ctx && ctx.state === 'suspended') {
                await ctx.resume();
            }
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

    // 2. Fallback: único elemento <audio playsinline> reutilizable
    playViaSharedAudioEl(dataUrl, onDone);
}

function processAudioQueue() {
    if (isPlayingQueue || audioQueue.length === 0) return;

    isPlayingQueue = true;
    const item = audioQueue.shift();
    const dataUrl = typeof item === 'string' ? item : item.audioData;
    const playBtn = typeof item === 'object' ? item.playBtn : null;

    console.log("Reproduciendo audio de cola...");

    playAudioItem(dataUrl, playBtn, () => finishQueueItem(playBtn));
}

// NUEVA VARIABLE DE ESTADO GLOBAL PARA EL NOMBRE AUTENTICADO
let usuarioLogueadoNombre = "";

// NUEVOS ELEMENTOS DE LOGIN
const tabInvitado = document.getElementById('tabInvitado');
const tabUsuario = document.getElementById('tabUsuario');
const tabRegistro = document.getElementById('tabRegistro');
const formInvitado = document.getElementById('formInvitado');
const formUsuario = document.getElementById('formUsuario');
const formRegistro = document.getElementById('formRegistro');
const btnLoginUsuario = document.getElementById('btnLoginUsuario');
const inputUsuario = document.getElementById('inputUsuario');
const inputContrasena = document.getElementById('inputContrasena');
const btnRegistrarUsuario = document.getElementById('btnRegistrarUsuario');
const regNombre = document.getElementById('regNombre');
const regUsuario = document.getElementById('regUsuario');
const regContrasena = document.getElementById('regContrasena');
const regAvatarInput = document.getElementById('regAvatarInput');
const regAvatarPreview = document.getElementById('regAvatarPreview');
const regAvatarPlaceholder = document.getElementById('regAvatarPlaceholder');
const errorFlotanteUsuario = document.getElementById('errorFlotanteUsuario');
const errorFlotanteInvitado = document.getElementById('errorFlotanteInvitado');
const errorFlotanteRegistro = document.getElementById('errorFlotanteRegistro');
const mensajeBienvenida = document.getElementById('mensajeBienvenida');
const bienvenidaNombre = document.getElementById('bienvenidaNombre');
const tabsContainer = document.getElementById('tabsContainer');

let miPerfilUsuario = null;
let catalogoLogros = {};
let registroAvatarBase64 = null;

const btnLogout = document.getElementById('btnLogout');

// --- VOZ Y SONIDO (Variables Globales) ---
let vozMuteada = false;
let efectosMuteados = false;
let autoPlayAudio = true; // NUEVO: Por defecto Activado
let vozSeleccionada = null;
const synth = window.speechSynthesis;

// Elementos Checkbox Sonido
const checkVozJugador = document.getElementById('checkVozJugador');
const checkEfectosJugador = document.getElementById('checkEfectosJugador');
const checkAutoPlayJugador = document.getElementById('checkAutoPlayJugador'); // NUEVO

const checkVozAnfitrion = document.getElementById('checkVozAnfitrion');
const checkEfectosAnfitrion = document.getElementById('checkEfectosAnfitrion');
const checkAutoPlayAnfitrion = document.getElementById('checkAutoPlayAnfitrion'); // NUEVO

// --- ELEMENTOS DOM ---
const pantallaBienvenida = document.getElementById('pantalla-bienvenida');
const pantallaLobby = document.getElementById('pantalla-lobby');
const pantallaJuegoAnfitrion = document.getElementById('pantalla-juego-anfitrion');
const pantallaJuegoJugador = document.getElementById('pantalla-juego-jugador');

const inputNombre = document.getElementById('inputNombre');
const btnCrearPartida = document.getElementById('btnCrearPartida');
const inputClave = document.getElementById('inputClave');
const btnUnirsePartida = document.getElementById('btnUnirsePartida'); // <--- ¡ASEGÚRATE DE QUE ESTO EXISTA!
const mensajeError = document.getElementById('mensajeError');

const lobbyClave = document.getElementById('lobbyClave');
const lobbyListaJugadores = document.getElementById('lobbyListaJugadores');
const lobbyVistaAnfitrion = document.getElementById('lobby-vista-anfitrion');
const lobbyVistaJugador = document.getElementById('lobby-vista-jugador');
const btnEmpezarPartida = document.getElementById('btnEmpezarPartida');

// Elementos Anfitrión
const btnSalirPartidaHost = document.getElementById('btnSalirPartidaHost');
const btnSortearFicha = document.getElementById('btnSortearFicha');
const fichaActual = document.getElementById('fichaActual');
const fichaAnterior = document.getElementById('fichaAnterior');
const tableroControlAnfitrion = document.getElementById('grid75');
const nombreAnfitrionDisplay = document.getElementById('nombreAnfitrionDisplay');
const displayClaveAnfitrion = document.getElementById('displayClaveAnfitrion'); // ¡NUEVO!
const displayClaveJugador = document.getElementById('displayClaveJugador');
const checkAutomatico = document.getElementById('checkAutomatico');
const inputIntervalo = document.getElementById('inputIntervalo');
const btnNuevaRondaHost = document.getElementById('btnNuevaRondaHost');

// Elementos Híbridos (Panel Desplegable Host)
const btnToggleCartillaHost = document.getElementById('btnToggleCartillaHost');
const panelCartillaHost = document.getElementById('panelCartillaHost');
const cartillaHostContainer = document.getElementById('cartillaHostContainer');
const btnCantarBingoHost = document.getElementById('btnCantarBingoHost');
const hostPatronTexto = document.getElementById('hostPatronTexto');

// Elementos Jugador
const nombreJugadorDisplay = document.getElementById('nombreJugadorDisplay');
const jugadorPatron = document.getElementById('jugadorPatron');
const cartillaJugador = document.getElementById('cartillaJugador');
const btnCantarBingo = document.getElementById('btnCantarBingo');
const historialContenedor = document.getElementById('historialContenedor');
const btnCambiarCarton = document.getElementById('btnCambiarCarton');
const btnCambiarCartonHost = document.getElementById('btnCambiarCartonHost');
const mensajeCambioCarton = document.getElementById('mensajeCambioCarton');
const checkGuardarFavorito = document.getElementById('checkGuardarFavorito');


// Modales
const modalFinJuego = document.getElementById('modalFinJuego');
const btnVolverAlLobby = document.getElementById('btnVolverAlLobby');
const btnSalirLobby = document.getElementById('btnSalirLobby');
const btnSalirPartidaJugador = document.getElementById('btnSalirPartidaJugador');
const contenedorCartillaGanadora = document.getElementById('contenedorCartillaGanadora');
const contenedorListaGanadores = document.getElementById('contenedorListaGanadores');
const avisoCuentaRegresiva = document.getElementById('avisoCuentaRegresiva');
const segundosRestantes = document.getElementById('segundosRestantes');

// --- LISTENERS PARA CARGAR CARTÓN (HOST Y JUGADOR) ---
const btnCargarCartonHost = document.getElementById('btnCargarCartonHost');
const btnCargarCartonJugador = document.getElementById('btnCargarCartonJugador');
const btnCerrarGestor = document.getElementById('btnCerrarGestor');

// Elementos Chat
const chatLogLobby = document.getElementById('chatLogLobby');
const chatInputLobby = document.getElementById('chatInputLobby');
const btnEnviarLobby = document.getElementById('btnEnviarLobby');
const btnMicLobby = document.getElementById('btnMicLobby'); // NUEVO

const chatLogJugador = document.getElementById('chatLogJugador');
const chatInputJugador = document.getElementById('chatInputJugador');
const btnEnviarJugador = document.getElementById('btnEnviarJugador');
const btnMicJugador = document.getElementById('btnMicJugador'); // NUEVO

const chatLogHost = document.getElementById('chatLogHost');
const chatInputHost = document.getElementById('chatInputHost');
const btnEnviarHost = document.getElementById('btnEnviarHost');
const btnMicHost = document.getElementById('btnMicHost'); // NUEVO

const inputMontoApuesta = document.getElementById('inputMontoApuesta');
const displaySaldoJugador = document.getElementById('displaySaldoJugador');
const displaySaldoAnfitrion = document.getElementById('displaySaldoAnfitrion');



// --- FUNCIONES AUXILIARES ---

function mostrarMensajeChat(logElement, data) {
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
        // Indicador visual + botón ▶ para reproducir manualmente o volver a escuchar
        html += `<span class="msg-usuario" style="color:#e74c3c; display:inline-flex; align-items:center; gap:6px;">
                    🎤 Audio de ${data.nombre}${durTexto}
                    <button type="button" class="btn-play-audio-msg" title="Reproducir audio">▶</button>
                 </span>`;

    } else if (data.type === 'alerta') {
        html += `<span class="msg-sistema">${data.msg}</span>`;
    } else {
        html += `<span class="msg-sistema">${data.msg}</span>`;
    }

    div.innerHTML = html;
    logElement.appendChild(div);

    // Auto-scroll al final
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

        // --- LÓGICA DE AUTO-PLAY CON COLA ---
        if (autoPlayAudio && data.nombre !== miNombre) {
            audioQueue.push({ audioData: data.audioData, playBtn });
            processAudioQueue();
        }
    }
}

// Abrir Modal
if (btnCargarCartonHost) {
    btnCargarCartonHost.addEventListener('click', () => {
        CardManager.abrirModal();
    });
}

if (btnCargarCartonJugador) {
    btnCargarCartonJugador.addEventListener('click', () => {
        CardManager.abrirModal();
    });
}
// Cerrar Modal
if (btnCerrarGestor) {
    btnCerrarGestor.addEventListener('click', () => {
        CardManager.cerrarModal();
    });
}

// FUNCIÓN PUENTE: Recibe la cartilla desde el Gestor
function recibirCartonDesdeGestor(nuevaCartilla) {
    // 1. Asignar globalmente
    miCartilla = nuevaCartilla;

    // 2. Avisar al servidor (para sincronizar persistencia del lado servidor si la hubiera)
    // Usamos el evento existente 'usarCartonFavorito' que ya tenías
    socket.emit('usarCartonFavorito', nuevaCartilla);

    // 3. Sincronizar el Toggle (Como elegí uno guardado, el toggle debe estar ON)
    if (checkGuardarFavorito) checkGuardarFavorito.checked = true;

    hablar("Cartón cargado exitosamente.");
}

function sincronizarToggleFavorito() {
    // 1. Verificamos si tenemos cartilla cargada
    if (!miCartilla) return;

    // 2. Consultamos al Manager si hay un ID Activo seleccionado
    const idActivo = CardManager.obtenerIdActivo();
    let debeEstarPrendido = false;

    if (idActivo) {
        // Si hay un ID activo, significa que este cartón proviene de la colección (o fue guardado).
        // Por lo tanto, el toggle debe estar ENCENDIDO.
        debeEstarPrendido = true;
    }

    // 3. Actualizamos visualmente el botón del Jugador
    if (checkGuardarFavorito) checkGuardarFavorito.checked = debeEstarPrendido;

    // 4. Actualizamos visualmente el botón del Anfitrión
    if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = debeEstarPrendido;
}

// --- LÓGICA DE SALIDA MANUAL ---

function salirDelJuegoTotalmente() {
    if (confirm("¿Seguro que quieres salir?")) {
        // 1. Avisar al servidor para que me borre de la lista
        socket.emit('abandonarPartida');

        // 2. Borrar mis credenciales locales
        localStorage.removeItem(PLAYER_ID_KEY);
        // Opcional: Borrar también marcas y favoritos si quieres limpieza total
        // localStorage.removeItem('bingoCartonFavorito'); 

        // 3. Recargar página para ir al inicio
        location.reload();
    }
}

// Botón X en el Lobby
if (btnSalirLobby) {
    btnSalirLobby.addEventListener('click', salirDelJuegoTotalmente);
}

// Opción Roja en el Menú de Juego
if (btnSalirPartidaJugador) {
    btnSalirPartidaJugador.addEventListener('click', () => {
        // Ocultar menú primero
        document.getElementById('menuAjustes').classList.remove('visible');
        salirDelJuegoTotalmente();
    });
}

if (btnSalirPartidaHost) {
    btnSalirPartidaHost.addEventListener('click', () => {
        // 1. Ocultar el menú visualmente
        const menu = document.getElementById('menuAjustesAnfitrion');
        if (menu) menu.classList.remove('visible');

        // 2. Confirmación de seguridad
        if (confirm("⚠️ ¿Estás seguro de cerrar la sala?\n\nEsto terminará la partida para TODOS los jugadores.")) {

            // 3. Avisar al servidor (El server borrará la sala y sacará a todos)
            socket.emit('abandonarPartida');

            // 4. Limpieza local
            localStorage.removeItem(PLAYER_ID_KEY);

            // 5. Recargar para volver al inicio
            location.reload();
        }
    });
}

// --- SCREEN WAKE LOCK (Evitar que se apague la pantalla en móvil) ---
let wakeLockSentinel = null;

async function solicitarWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
        if (!wakeLockSentinel) {
            wakeLockSentinel = await navigator.wakeLock.request('screen');
            wakeLockSentinel.addEventListener('release', () => {
                wakeLockSentinel = null;
            });
        }
    } catch (e) {}
}

function liberarWakeLock() {
    if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
    }
}

function cambiarPantalla(idSiguientePantalla) {
    document.querySelectorAll('.pantalla').forEach(p => {
        p.classList.remove('activa');
    });
    document.getElementById(idSiguientePantalla).classList.add('activa');

    if (idSiguientePantalla === 'pantalla-bienvenida') {
        liberarWakeLock();
    } else {
        solicitarWakeLock();
    }
}

function cargarVoz() {
    const voces = synth.getVoices();

    // 1. Buscamos Español Estados Unidos (Preferido en Android Latam)
    vozSeleccionada = voces.find(v => v.lang === 'es-US' || v.lang === 'es_US');

    // 2. Si no, Español España
    if (!vozSeleccionada) vozSeleccionada = voces.find(v => v.lang === 'es-ES' || v.lang === 'es_ES');

    // 3. Si no, cualquier español
    if (!vozSeleccionada) vozSeleccionada = voces.find(v => v.lang.startsWith('es'));

    // Si sigue siendo null, no pasa nada. 
    // La nueva función 'hablar' se encargará de usar el default del sistema.
}

cargarVoz();
if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = cargarVoz;

function hablar(texto) {
    // CAMBIO: Quitamos "!vozSeleccionada" del bloqueo.
    // Ahora permitimos que hable aunque no haya encontrado una voz específica.
    if (vozMuteada || !synth || isPlayingQueue) return;

    synth.cancel();
    const anuncio = new SpeechSynthesisUtterance(texto);

    if (vozSeleccionada) {
        // ESCENARIO IDEAL: Encontramos la voz perfecta (US o ES)
        anuncio.voice = vozSeleccionada;
        anuncio.lang = vozSeleccionada.lang;
    } else {
        // ESCENARIO PLAN B: No encontramos la voz en la lista,
        // pero forzamos al navegador a hablar en Español Estándar.
        // Esto usará la configuración por defecto de tu Android (que ya pusiste en Español).
        anuncio.lang = 'es-ES';
    }

    anuncio.rate = 0.95;
    synth.speak(anuncio);
}

// Configuración de Ajustes (Color, Sonido)
if (typeof configurarBotonesAjustes === 'function') configurarBotonesAjustes();





function cargarPreferenciasSonido() {
    // 1. Leer de LocalStorage (Si no existe, asume 'false' o sea Activado)
    const savedVoz = localStorage.getItem('bingoVozMute');
    const savedFX = localStorage.getItem('bingoFXMute');

    vozMuteada = (savedVoz === 'true');
    efectosMuteados = (savedFX === 'true');

    // 2. Aplicar a la lógica
    if (typeof SoundFX !== 'undefined') {
        SoundFX.setMute(efectosMuteados);
    }

    // 3. Sincronizar UI visualmente (Checkboxes)
    // Nota: Los checkboxes dicen "Activado", así que si está Muteado, el check va en false.
    const vozActivada = !vozMuteada;
    const fxActivado = !efectosMuteados;

    if (checkVozJugador) checkVozJugador.checked = vozActivada;
    if (checkEfectosJugador) checkEfectosJugador.checked = fxActivado;
    if (checkAutoPlayJugador) checkAutoPlayJugador.checked = autoPlayAudio;

    if (checkVozAnfitrion) checkVozAnfitrion.checked = vozActivada;
    if (checkEfectosAnfitrion) checkEfectosAnfitrion.checked = fxActivado;
    if (checkAutoPlayAnfitrion) checkAutoPlayAnfitrion.checked = autoPlayAudio;
}

// Guardar cambios
function actualizarPreferencias(tipo, estadoActivado) {
    if (tipo === 'voz') {
        vozMuteada = !estadoActivado;
        localStorage.setItem('bingoVozMute', vozMuteada);
        if (checkVozJugador) checkVozJugador.checked = estadoActivado;
        if (checkVozAnfitrion) checkVozAnfitrion.checked = estadoActivado;
        if (vozMuteada) synth.cancel();
    }
    else if (tipo === 'fx') {
        efectosMuteados = !estadoActivado;
        localStorage.setItem('bingoFXMute', efectosMuteados);
        if (typeof SoundFX !== 'undefined') SoundFX.setMute(efectosMuteados);
        if (checkEfectosJugador) checkEfectosJugador.checked = estadoActivado;
        if (checkEfectosAnfitrion) checkEfectosAnfitrion.checked = estadoActivado;
    }
    else if (tipo === 'autoplay') { // NUEVO
        autoPlayAudio = estadoActivado;
        // Sincronizar UI
        if (checkAutoPlayJugador) checkAutoPlayJugador.checked = autoPlayAudio;
        if (checkAutoPlayAnfitrion) checkAutoPlayAnfitrion.checked = autoPlayAudio;
    }
}

// LLAMAR AL INICIO
cargarPreferenciasSonido();


// --- EVENTOS DOM: INICIO Y LOBBY ---

// client.js - Listener btnCrearPartida

btnCrearPartida.addEventListener('click', () => {
    // PROTECCIÓN DE RECONEXIÓN SILENCIOSA
    if (isReconnecting) {
        mostrarErrorFlotante(errorFlotanteInvitado || mensajeError, '⏳ Verificando sesión anterior... espera un momento.');
        return;
    }

    // 1. Validaciones de nombre
    const nombreAUsar = usuarioLogueadoNombre || inputNombre.value.trim();

    if (nombreAUsar.length < 2) {
        mostrarErrorFlotante(errorFlotanteInvitado || mensajeError, 'Debes ingresar un nombre para crear la partida.');
        return;
    }

    if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, '', true);

    miNombre = nombreAUsar;

    // 2. LÓGICA DE CARTÓN FAVORITO PARA ANFITRION
    // Antes de crear, verificamos si el usuario tiene un cartón activo seleccionado en el Gestor
    let cartillaParaEnviar = null;
    const idActivo = CardManager.obtenerIdActivo();

    if (idActivo) {
        const coleccion = CardManager.obtenerColeccion();
        const cartonGuardado = coleccion.find(c => c.id === idActivo);
        if (cartonGuardado) {
            cartillaParaEnviar = cartonGuardado.cartilla;
            console.log("Creando partida con cartón favorito: " + cartonGuardado.nombre);
        }
    }

    // 3. Emitir con la cartilla (si existe) y playerId persistente
    let playerId = localStorage.getItem(PLAYER_ID_KEY);
    if (!playerId) {
        playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
        localStorage.setItem(PLAYER_ID_KEY, playerId);
    }
    socket.emit('crearPartida', {
        nombre: miNombre,
        playerId: playerId,
        cartilla: cartillaParaEnviar // Si es null, el server genera uno random
    });
});

// --- Evento: UNIRSE A LA PARTIDA (MODIFICADO para soportar Login) ---
btnUnirsePartida.addEventListener('click', () => {
    // PROTECCIÓN DE RECONEXIÓN SILENCIOSA
    if (isReconnecting) {
        if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, '⏳ Verificando sesión anterior...', false);
        return;
    }

    // Habilitar temporalmente los campos por si estaban desactivados
    btnUnirsePartida.disabled = false;
    inputClave.disabled = false;

    // 1. Lógica de selección de nombre 
    const nombreAUsar = usuarioLogueadoNombre || inputNombre.value.trim();
    const clave = inputClave.value.trim().toUpperCase();

    // Resetear el error
    if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, '', true);

    // 2. Validación de Campos
    if (nombreAUsar.length < 2) {
        if (errorFlotanteInvitado) {
            mostrarErrorFlotante(errorFlotanteInvitado, 'Ingresa un nombre válido (mín. 2 letras).');
        } else {
            // Fallback si errorFlotanteInvitado no existe (para evitar que se bloquee)
            alert('Ingresa un nombre válido (mín. 2 letras).');
        }
        return;
    }
    if (clave.length !== 4) {
        if (errorFlotanteInvitado) {
            mostrarErrorFlotante(errorFlotanteInvitado, 'La clave de la sala debe ser de 4 letras.');
        } else {
            alert('La clave de la sala debe ser de 4 letras.');
        }
        return;
    }

    // 3. Establecer el nombre global y obtener o generar el PlayerId
    miNombre = nombreAUsar;
    let playerId = localStorage.getItem(PLAYER_ID_KEY);

    // Generar un ID si es invitado nuevo
    if (!playerId) {
        playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
        localStorage.setItem(PLAYER_ID_KEY, playerId);
    }


    // 4. Emitir el evento de unión
    socket.emit('unirsePartida', { // <--- CORRECCIÓN IMPORTANTE: el server.js espera 'unirsePartida' o 'unirseSala'?
        // Según server.js, espera 'unirsePartida'
        nombre: miNombre,
        clave: clave,
        playerId: playerId
    });

    // 5. Bloquear UI mientras se conecta
    btnUnirsePartida.disabled = true;
    inputClave.disabled = true;

});

// --- EVENTOS DE SONIDO (NUEVO) ---
if (checkVozJugador) {
    checkVozJugador.addEventListener('change', (e) => actualizarPreferencias('voz', e.target.checked));
}
if (checkEfectosJugador) {
    checkEfectosJugador.addEventListener('change', (e) => actualizarPreferencias('fx', e.target.checked));
}
if (checkVozAnfitrion) {
    checkVozAnfitrion.addEventListener('change', (e) => actualizarPreferencias('voz', e.target.checked));
}
if (checkEfectosAnfitrion) {
    checkEfectosAnfitrion.addEventListener('change', (e) => actualizarPreferencias('fx', e.target.checked));
}
if (checkAutoPlayJugador) {
    checkAutoPlayJugador.addEventListener('change', (e) => actualizarPreferencias('autoplay', e.target.checked));
}
if (checkAutoPlayAnfitrion) {
    checkAutoPlayAnfitrion.addEventListener('change', (e) => actualizarPreferencias('autoplay', e.target.checked));
}

// Lógica Selector Patrones (Dropdown)
const dropdown = document.getElementById('dropdownPatrones');
if (dropdown) {
    const trigger = dropdown.querySelector('.select-trigger');
    const textoTrigger = document.getElementById('textoPatronSeleccionado');
    const opciones = dropdown.querySelectorAll('.option');

    trigger.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.toggle('open'); });
    opciones.forEach(opcion => {
        opcion.addEventListener('click', () => {
            opciones.forEach(op => op.classList.remove('selected'));
            opcion.classList.add('selected');
            patronSeleccionado = opcion.dataset.value;
            if (textoTrigger) textoTrigger.textContent = opcion.textContent;
            dropdown.classList.remove('open');
        });
    });
    document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target)) dropdown.classList.remove('open');
    });
}

btnEmpezarPartida.addEventListener('click', () => {
    const monto = inputMontoApuesta ? inputMontoApuesta.value : 0;
    socket.emit('empezarPartida', {
        patron: patronSeleccionado,
        montoApuesta: monto
    });
});

//Listener Toggle Anfitrión (MODIFICADO)

if (checkGuardarFavoritoHost) {
    checkGuardarFavoritoHost.addEventListener('change', () => {
        if (checkGuardarFavoritoHost.checked) {
            // INTENCIÓN: GUARDAR PERMANENTE
            if (miCartilla) {
                CardManager.guardarFavorito(miCartilla);
                hablar("Cartón guardado en colección.");
            }
        } else {
            // INTENCIÓN: ELIMINAR DE COLECCIÓN (Volver temporal)
            CardManager.eliminarActivoDeColeccion();
            hablar("Cartón ya no es favorito.");
        }

        // Sincronizar visualmente el toggle del jugador por si el anfitrión cambia de rol
        if (typeof sincronizarToggleFavorito === 'function') sincronizarToggleFavorito();
    });
}


// --- EVENTOS DOM: ANFITRIÓN / HÍBRIDO ---

// Helper para enviar mensaje y limpiar input
function enviarMensaje(inputElement, logElement) {
    const mensaje = inputElement.value.trim();
    if (!mensaje || !lobbyClave.textContent) return;

    socket.emit('sendMessage', {
        mensaje: mensaje,
        clave: lobbyClave.textContent,
        nombre: miNombre
    });
    inputElement.value = '';

    // Inicializar AudioContext en el primer click (por política del navegador)
    if (typeof SoundFX !== 'undefined') SoundFX.init();
}

// Conectar botones
if (btnEnviarLobby) btnEnviarLobby.addEventListener('click', () => enviarMensaje(chatInputLobby, chatLogLobby));
if (chatInputLobby) chatInputLobby.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarMensaje(chatInputLobby, chatLogLobby); });

if (btnEnviarJugador) btnEnviarJugador.addEventListener('click', () => enviarMensaje(chatInputJugador, chatLogJugador));
if (chatInputJugador) chatInputJugador.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarMensaje(chatInputJugador, chatLogJugador); });

if (btnEnviarHost) btnEnviarHost.addEventListener('click', () => enviarMensaje(chatInputHost, chatLogHost));
if (chatInputHost) chatInputHost.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarMensaje(chatInputHost, chatLogHost); });

// Panel Desplegable (Acordeón)
if (btnToggleCartillaHost && panelCartillaHost) {
    btnToggleCartillaHost.addEventListener('click', () => {
        panelCartillaHost.classList.toggle('abierto');
    });
}

// Botón Cantar Bingo del Host
if (btnCantarBingoHost) {
    btnCantarBingoHost.addEventListener('click', () => {
        socket.emit('cantarBingo');
        btnCantarBingoHost.disabled = true;
        btnCantarBingoHost.textContent = 'VERIFICANDO...';
    });
}

// Sorteo
btnSortearFicha.addEventListener('click', () => {
    if (checkAutomatico.checked) return;
    btnSortearFicha.disabled = true;
    socket.emit('sortearFicha');
});

// --- NUEVO: LÓGICA DE GRABACIÓN DE AUDIO ---

function setupAudioRecording(btnElement, getClave) {
    if (!btnElement) return;

    let mediaRecorder;
    let audioChunks = [];
    let isRecording = false;
    let maxTimeTimeout;
    let recordStartTime = 0;

    btnElement.addEventListener('click', async () => {
        // Toggle Grabación
        if (!isRecording) {
            // INICIAR GRABACIÓN
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                // Mejora del mensaje de error para móviles
                if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
                    alert("⚠️ ¡Atención!\n\nLa grabación de voz requiere una conexión segura (HTTPS).\n\nComo estás entrando por IP local (HTTP), el navegador bloquea el micrófono por seguridad.\n\nPrueba subiendo el proyecto a Render (HTTPS) o usa 'ngrok' para testear.");
                } else {
                    alert("Tu navegador no soporta grabación de audio o bloqueó el permiso.");
                }
                console.error("MediaDevices API no disponible. (¿Contexto inseguro?)");
                return;
            }

            try {
                // PRIMERO: MUTEAMOS LO QUE SUENA (Si hay algo)
                if (currentAudioPlaying && !currentAudioPlaying.paused) {
                    console.log("Silenciando audio entrante para grabar...");
                    currentAudioPlaying.pause();
                }

                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

                // Preferir audio/mp4 (compatible tanto con iPhone Safari como con Android Chrome moderno)
                let preferredMimeType = '';
                if (typeof MediaRecorder.isTypeSupported === 'function') {
                    const mimeCandidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
                    preferredMimeType = mimeCandidates.find(t => MediaRecorder.isTypeSupported(t)) || '';
                }
                mediaRecorder = preferredMimeType
                    ? new MediaRecorder(stream, { mimeType: preferredMimeType })
                    : new MediaRecorder(stream);

                audioChunks = [];
                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) audioChunks.push(event.data);
                };

                mediaRecorder.onstop = () => {
                    // Detener tracks
                    stream.getTracks().forEach(track => track.stop());
                    const claveGrab = getClave();
                    if (claveGrab && claveGrab !== '---') {
                        socket.emit('grabandoAudio', { clave: claveGrab, nombre: miNombre, grabando: false });
                    }
                    const duracionSeg = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));

                    // Usar el mimeType real del grabador (evita etiquetar MP4 como audio/webm en iOS)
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

                    // Reset UI
                    btnElement.classList.remove('recording');
                    isRecording = false;

                    // RESTAURAR AUDIO PREVIO (Si lo pausamos y no ha terminado)
                    if (currentAudioPlaying && currentAudioPlaying.paused && !currentAudioPlaying.ended) {
                        console.log("Restaurando audio pausado...");
                        currentAudioPlaying.play().catch(e => console.log("No se pudo restaurar audio:", e));
                    }
                };

                // Iniciar
                recordStartTime = Date.now();
                mediaRecorder.start();
                isRecording = true;
                btnElement.classList.add('recording');
                const claveInicio = getClave();
                if (claveInicio && claveInicio !== '---') {
                    socket.emit('grabandoAudio', { clave: claveInicio, nombre: miNombre, grabando: true });
                }

                // Límite de 10 segundos
                maxTimeTimeout = setTimeout(() => {
                    if (isRecording) {
                        mediaRecorder.stop();
                        // alert("Máximo 10 segundos alcanzado. Enviando...");
                    }
                }, 10000);

            } catch (err) {
                console.error("Error al acceder al micrófono:", err);
                alert("Permiso de micrófono denegado.");
            }
        } else {
            // DETENER GRABACIÓN MANUALMENTE
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
                clearTimeout(maxTimeTimeout);
            }
        }
    });
}

// Inicializar los botones de audio
setupAudioRecording(btnMicLobby, () => lobbyClave.textContent);
setupAudioRecording(btnMicHost, () => lobbyClave.textContent);
setupAudioRecording(btnMicJugador, () => lobbyClave.textContent);

checkAutomatico.addEventListener('change', () => {
    if (checkAutomatico.checked) {
        let intervalo = parseInt(inputIntervalo.value, 10);
        if (isNaN(intervalo) || intervalo < 3) intervalo = 5;
        inputIntervalo.value = intervalo;
        inputIntervalo.disabled = true;

        const cicloAutomatico = () => {
            if (!btnSortearFicha.disabled) {
                btnSortearFicha.disabled = true;
                socket.emit('sortearFicha');
            }
        };
        temporizadorSorteo = setInterval(cicloAutomatico, intervalo * 1000);
        cicloAutomatico();
    } else {
        if (temporizadorSorteo) { clearInterval(temporizadorSorteo); temporizadorSorteo = null; }
        inputIntervalo.disabled = false;
        btnSortearFicha.disabled = false;
    }
});


// --- EVENTOS DOM: JUGADOR (Comunes) ---

// Marcar Cartilla (Función genérica para usar en ambos contenedores)
function manejarClickCartilla(e) {
    const celda = e.target.closest('.celda-3d');
    if (celda && celda.dataset.numero) {
        if (celda.dataset.numero === 'GRATIS') return;
        celda.classList.toggle('marcada');

        const numero = parseInt(celda.dataset.numero);
        if (celda.classList.contains('marcada')) {
            SoundFX.playPop(); // <--- AQUÍ
            if (!misMarcas.includes(numero)) misMarcas.push(numero);
        } else {
            misMarcas = misMarcas.filter(n => n !== numero);
        }

        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) localStorage.setItem(`bingoMarks-${playerId}`, JSON.stringify(misMarcas));
    }
}

// Asignar listener a ambos contenedores si existen
if (cartillaJugador) cartillaJugador.addEventListener('click', manejarClickCartilla);
if (cartillaHostContainer) cartillaHostContainer.addEventListener('click', manejarClickCartilla);

if (btnCantarBingo) {
    btnCantarBingo.addEventListener('click', () => {
        socket.emit('cantarBingo');
        btnCantarBingo.disabled = true;
        btnCantarBingo.textContent = 'VERIFICANDO...';
    });
}

// (Listener Botón Cambiar Cartón JUGADOR)
btnCambiarCarton.addEventListener('click', () => {
    // 1. Limpiar la persistencia (ID Activo = null)
    CardManager.fijarIdActivo(null);

    // 2. APAGAR EL TOGGLE VISUALMENTE (Crucial)
    if (checkGuardarFavorito) checkGuardarFavorito.checked = false;

    // 3. Visual y Socket
    btnCambiarCarton.disabled = true;
    btnCambiarCarton.textContent = "🔄 Generando...";
    socket.emit('pedirNuevoCarton');
});

// (Listener Botón Cambiar Cartón HOST)
if (btnCambiarCartonHost) {
    btnCambiarCartonHost.addEventListener('click', () => {
        // 1. Limpiar persistencia
        CardManager.fijarIdActivo(null);

        // 2. Apagar toggles
        if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = false;
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;

        btnCambiarCartonHost.disabled = true;
        btnCambiarCartonHost.textContent = "🔄 Generando...";
        socket.emit('pedirNuevoCarton');
    });
}

//Listener Toggle Jugador (MODIFICADO)
if (checkGuardarFavorito) {
    checkGuardarFavorito.addEventListener('change', () => {
        if (checkGuardarFavorito.checked) {
            // INTENCIÓN: GUARDAR PERMANENTE
            // Si el cartón actual (miCartilla) existe, lo guardamos en la colección.
            if (miCartilla) {
                CardManager.guardarFavorito(miCartilla);
                hablar("Cartón guardado en colección.");
            }
        } else {
            // INTENCIÓN: ELIMINAR DE COLECCIÓN (Volver temporal)
            // Quitamos el cartón activo de la lista de guardados.
            CardManager.eliminarActivoDeColeccion();
            hablar("Cartón ya no es favorito.");
        }

        // Opcional: Sincronizar visualmente si tuvieras ambos menús abiertos (raro, pero posible)
        if (typeof sincronizarToggleFavorito === 'function') sincronizarToggleFavorito();
    });
}


/**
 * Muestra el error en el elemento HTML especificado.
 * @param {HTMLElement} elementoError - El div de error a mostrar.
 * @param {string} mensaje - El mensaje de error.
 * @param {boolean} limpiar - Si es true, solo limpia el error (para reset).
 */
function mostrarErrorFlotante(elementoError, mensaje, limpiar = false) {
    if (limpiar || mensaje === '') {
        elementoError.textContent = '';
        elementoError.classList.add('oculto');
        return;
    }

    elementoError.textContent = mensaje;
    elementoError.classList.remove('oculto');

    // Ocultar después de 5 segundos
    setTimeout(() => {
        mostrarErrorFlotante(elementoError, '', true);
    }, 5000);
}

/**
 * Maneja el cambio entre el formulario de Invitado y Usuario.
 * @param {string} modo - 'invitado' o 'usuario'.
 */
function cambiarModoLogin(modo) {
    const inputClaveEl = document.getElementById('inputClave');
    const btnUnirseEl = document.getElementById('btnUnirsePartida');

    if (formInvitado) formInvitado.classList.add('oculto');
    if (formUsuario) formUsuario.classList.add('oculto');
    if (formRegistro) formRegistro.classList.add('oculto');
    if (tabInvitado) tabInvitado.classList.remove('activo');
    if (tabUsuario) tabUsuario.classList.remove('activo');
    if (tabRegistro) tabRegistro.classList.remove('activo');
    if (errorFlotanteUsuario) mostrarErrorFlotante(errorFlotanteUsuario, '', true);
    if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, '', true);
    if (errorFlotanteRegistro) mostrarErrorFlotante(errorFlotanteRegistro, '', true);

    if (modo === 'invitado') {
        if (formInvitado) formInvitado.classList.remove('oculto');
        if (tabInvitado) tabInvitado.classList.add('activo');
        if (inputClaveEl) inputClaveEl.classList.remove('oculto');
        if (btnUnirseEl) btnUnirseEl.classList.remove('oculto');
    } else if (modo === 'registro') {
        if (formRegistro) formRegistro.classList.remove('oculto');
        if (tabRegistro) tabRegistro.classList.add('activo');
        if (inputClaveEl) inputClaveEl.classList.add('oculto');
        if (btnUnirseEl) btnUnirseEl.classList.add('oculto');
    } else {
        if (formUsuario) formUsuario.classList.remove('oculto');
        if (tabUsuario) tabUsuario.classList.add('activo');
        if (inputClaveEl) inputClaveEl.classList.add('oculto');
        if (btnUnirseEl) btnUnirseEl.classList.add('oculto');
    }

    // Resetear UI
    if (mensajeBienvenida) mensajeBienvenida.classList.add('oculto');
    if (inputNombre) inputNombre.classList.remove('oculto');
    if (tabsContainer) tabsContainer.classList.remove('oculto');
}


/**
 * Transforma la interfaz de Bienvenida a la vista post-login (solo código de sala).
 * @param {string} nombre - Nombre del usuario logueado.
 */
function transformarAPostLogin(nombre) {
    // 1. OCULTAR ELEMENTOS DE AUTENTICACIÓN
    if (tabsContainer) tabsContainer.classList.add('oculto');
    if (formInvitado) formInvitado.classList.add('oculto');
    if (formUsuario) formUsuario.classList.add('oculto');
    if (formRegistro) formRegistro.classList.add('oculto');

    // 2. MOSTRAR EL MENSAJE DE BIENVENIDA
    if (mensajeBienvenida) {
        mensajeBienvenida.classList.remove('oculto');
        bienvenidaNombre.textContent = `¡Hola, ${nombre}! 👋`;
    }

    // 3. MOSTRAR INPUT DE SALA Y BOTÓN DE UNIRSE
    const inputClaveEl = document.getElementById('inputClave');
    const btnUnirseEl = document.getElementById('btnUnirsePartida');

    if (inputClaveEl) { inputClaveEl.classList.remove('oculto'); inputClaveEl.disabled = false; }
    if (btnUnirseEl) { btnUnirseEl.classList.remove('oculto'); btnUnirseEl.disabled = false; }

    // 4. CONTROL DE BOTONES INFERIORES
    if (btnCrearPartida) btnCrearPartida.style.display = 'block';
    if (btnConexionFavorito) btnConexionFavorito.style.display = 'block';

    // 5. NUEVO: MOSTRAR BOTÓN DE LOGOUT
    if (btnLogout) btnLogout.classList.remove('oculto');
}


const btnConexionFavorito = document.getElementById('btnConexionFavorito');

if (btnConexionFavorito) {
    btnConexionFavorito.addEventListener('click', () => {
        const playerId = localStorage.getItem(PLAYER_ID_KEY);

        if (playerId) {
            console.log("Reconexión manual forzada.");
            // Usamos la misma lógica del on('connect')
            if (formInvitado) formInvitado.classList.add('oculto');
            if (tabsContainer) tabsContainer.classList.add('oculto');
            if (mensajeBienvenida) {
                mensajeBienvenida.classList.remove('oculto');
                bienvenidaNombre.textContent = "Intentando reconexión...";
            }
            socket.emit('quieroReconectar', { playerId: playerId });
        } else {
            alert("No hay datos de partida guardados en tu navegador.");
        }
    });
}

/**
 * Configura los Event Listeners para el Login (Tabs y Botones)
 */
// Compresor de imagen en cliente (máx 128x128) para avatares ligeros
function comprimirImagenAvatar(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const size = 128;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                const minDim = Math.min(img.width, img.height);
                const sx = (img.width - minDim) / 2;
                const sy = (img.height - minDim) / 2;
                ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
                const out = canvas.toDataURL('image/jpeg', 0.78);
                resolve(out);
            };
            img.onerror = reject;
            img.src = ev.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function aplicarPerfilEnUI(perfil) {
    if (!perfil) return;
    miPerfilUsuario = perfil;

    const img = document.getElementById('perfilAvatarImg');
    const fb = document.getElementById('perfilAvatarFallback');
    const lvl = document.getElementById('perfilNivelBadge');
    const xp = document.getElementById('perfilXpTexto');

    if (img && fb) {
        if (perfil.avatar) {
            img.src = perfil.avatar;
            img.classList.remove('oculto');
            fb.classList.add('oculto');
        } else {
            img.classList.add('oculto');
            fb.classList.remove('oculto');
        }
    }
    if (lvl) lvl.textContent = `Nv. ${perfil.nivel || 1}`;
    if (xp) xp.textContent = `${perfil.xp || 0} XP`;

    // Actualizar avatar en cabeceras de juego
    document.querySelectorAll('.avatar-img').forEach(el => {
        if (perfil.avatar) {
            el.style.backgroundImage = `url("${perfil.avatar}")`;
            el.style.backgroundSize = 'cover';
            el.style.backgroundPosition = 'center';
        }
    });
}

function setupLoginListeners() {
    // 1. Manejo de Pestañas
    if (tabInvitado) tabInvitado.addEventListener('click', () => cambiarModoLogin('invitado'));
    if (tabUsuario) tabUsuario.addEventListener('click', () => cambiarModoLogin('usuario'));
    if (tabRegistro) tabRegistro.addEventListener('click', () => cambiarModoLogin('registro'));

    // 2. Botón de Iniciar Sesión (Usuario)
    if (btnLoginUsuario) {
        btnLoginUsuario.addEventListener('click', () => {
            const usuario = inputUsuario.value.trim();
            const contrasena = inputContrasena.value.trim();

            mostrarErrorFlotante(errorFlotanteUsuario, '', true); // Limpiar errores

            if (usuario === '' || contrasena === '') {
                mostrarErrorFlotante(errorFlotanteUsuario, 'Debes ingresar usuario y contraseña.');
                return;
            }

            // Emitir el evento al servidor
            socket.emit('loginUsuario', { usuario, contrasena });

            // Bloquear temporalmente el botón
            btnLoginUsuario.disabled = true;
            btnLoginUsuario.textContent = 'Iniciando...';
        });
    }

    // 3. Avatar en registro
    if (regAvatarInput) {
        regAvatarInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
                registroAvatarBase64 = await comprimirImagenAvatar(file);
                if (regAvatarPreview) {
                    regAvatarPreview.src = registroAvatarBase64;
                    regAvatarPreview.classList.remove('oculto');
                }
                if (regAvatarPlaceholder) regAvatarPlaceholder.textContent = '✅ Foto lista';
            } catch {
                registroAvatarBase64 = null;
            }
        });
    }

    // 4. Botón de Registro
    if (btnRegistrarUsuario) {
        btnRegistrarUsuario.addEventListener('click', () => {
            const nombre = regNombre ? regNombre.value.trim() : '';
            const usuario = regUsuario ? regUsuario.value.trim() : '';
            const contrasena = regContrasena ? regContrasena.value.trim() : '';
            if (errorFlotanteRegistro) mostrarErrorFlotante(errorFlotanteRegistro, '', true);

            if (nombre.length < 2 || usuario.length < 3 || contrasena.length < 4) {
                if (errorFlotanteRegistro) {
                    mostrarErrorFlotante(errorFlotanteRegistro, 'Completa nombre (2+), usuario (3+) y contraseña (4+).');
                }
                return;
            }
            btnRegistrarUsuario.disabled = true;
            btnRegistrarUsuario.textContent = 'Creando...';
            socket.emit('registrarUsuario', { nombre, usuario, contrasena, avatar: registroAvatarBase64 });
        });
    }

    // 5. Cambiar foto desde perfil logueado
    const btnCambiarAvatar = document.getElementById('btnCambiarAvatar');
    const inputCambiarAvatar = document.getElementById('inputCambiarAvatar');
    if (btnCambiarAvatar && inputCambiarAvatar) {
        btnCambiarAvatar.addEventListener('click', () => inputCambiarAvatar.click());
        inputCambiarAvatar.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const playerId = localStorage.getItem(PLAYER_ID_KEY);
            if (!playerId) return;
            try {
                const avatar = await comprimirImagenAvatar(file);
                socket.emit('actualizarAvatar', { playerId, avatar });
            } catch {
                alert('No se pudo procesar la imagen.');
            }
        });
    }

    // 6. Modal Perfil y Logros
    const btnVerPerfilLogros = document.getElementById('btnVerPerfilLogros');
    const modalPerfilLogros = document.getElementById('modalPerfilLogros');
    const btnCerrarPerfilLogros = document.getElementById('btnCerrarPerfilLogros');
    if (btnVerPerfilLogros && modalPerfilLogros) {
        btnVerPerfilLogros.addEventListener('click', () => {
            const p = miPerfilUsuario || { nombre: miNombre, nivel: 1, xp: 0, victorias: 0, partidasJugadas: 0, saldo: 0, logros: [] };
            const mAvatar = document.getElementById('modalPerfilAvatar');
            const mFb = document.getElementById('modalPerfilAvatarFallback');
            if (mAvatar && mFb) {
                if (p.avatar) {
                    mAvatar.src = p.avatar;
                    mAvatar.classList.remove('oculto');
                    mFb.classList.add('oculto');
                } else {
                    mAvatar.classList.add('oculto');
                    mFb.classList.remove('oculto');
                }
            }
            const mNombre = document.getElementById('modalPerfilNombre');
            const mNivel = document.getElementById('modalPerfilNivel');
            const mStats = document.getElementById('modalPerfilStats');
            const mLogros = document.getElementById('modalListaLogros');
            if (mNombre) mNombre.textContent = p.nombre || miNombre || 'Jugador';
            if (mNivel) mNivel.textContent = `Nivel ${p.nivel || 1} · ${p.xp || 0} XP`;
            if (mStats) {
                mStats.innerHTML = `
                    <div><strong>${p.partidasJugadas || 0}</strong><br>Partidas</div>
                    <div><strong>${p.victorias || 0}</strong><br>Victorias</div>
                    <div><strong>S/. ${Number(p.saldo || 0).toFixed(2)}</strong><br>Saldo</div>
                `;
            }
            if (mLogros) {
                const desbloqueados = p.logros || [];
                const todos = Object.values(catalogoLogros);
                mLogros.innerHTML = todos.length === 0
                    ? '<div style="grid-column:1/-1; color:#888;">Juega una partida para ver tus logros.</div>'
                    : todos.map(l => {
                        const ok = desbloqueados.includes(l.id);
                        return `<div class="logro-item ${ok ? 'desbloqueado' : ''}">
                            <strong>${l.icono} ${l.nombre}</strong><br>
                            <span>${l.desc}</span>
                        </div>`;
                    }).join('');
            }
            modalPerfilLogros.classList.add('visible');
        });
    }
    if (btnCerrarPerfilLogros && modalPerfilLogros) {
        btnCerrarPerfilLogros.addEventListener('click', () => modalPerfilLogros.classList.remove('visible'));
    }
}

// Llamar a la función de configuración de listeners
setupLoginListeners();


// client.js - LÓGICA DE CERRAR SESIÓN
if (btnLogout) {
    btnLogout.addEventListener('click', () => {
        // 1. Limpiar variables de sesión y memoria local
        usuarioLogueadoNombre = "";
        miNombre = "";
        localStorage.removeItem('bingoUsuarioNombre'); // <--- BORRAR LA SESIÓN
        // Opcional: localStorage.removeItem(PLAYER_ID_KEY); 

        // 2. Ocultar elementos de usuario logueado
        if (mensajeBienvenida) mensajeBienvenida.classList.add('oculto');
        btnLogout.classList.add('oculto');

        // 3. Restaurar la vista de pestañas
        if (tabsContainer) tabsContainer.classList.remove('oculto');

        // 4. Forzar vista de invitado
        cambiarModoLogin('invitado');
    });
}


// --- LIMPIEZA Y RESET ---
btnVolverAlLobby.addEventListener('click', () => {
    modalFinJuego.classList.remove('visible');
    datosGanadorTemp = null;
    limpiarJuegoLocal();
    cambiarPantalla('pantalla-lobby');
});

// 1. Evento Click del Anfitrión
if (btnNuevaRondaHost) {
    btnNuevaRondaHost.addEventListener('click', () => {
        // Deshabilitar para evitar doble clic
        btnNuevaRondaHost.disabled = true;
        btnNuevaRondaHost.textContent = "Reiniciando...";
        // Mandar orden al servidor
        socket.emit('forzarReinicioLobby');
    });
}

// 2. Respuesta Global (Todos obedecen esta orden)
socket.on('reiniciarLobby', () => {
    // Cerrar modal
    modalFinJuego.classList.remove('visible');

    // Restaurar botón del host para la próxima
    if (btnNuevaRondaHost) {
        btnNuevaRondaHost.disabled = false;
        btnNuevaRondaHost.textContent = "👑 Nueva Ronda (Todos)";
    }

    // Limpieza y cambio de pantalla
    datosGanadorTemp = null;
    limpiarJuegoLocal();

    // Si soy anfitrión, restauro mi vista
    if (soyAnfitrion) {
        lobbyVistaAnfitrion.style.display = 'flex';
        lobbyVistaJugador.style.display = 'none';
    } else {
        // Jugador
        lobbyVistaAnfitrion.style.display = 'none';
        lobbyVistaJugador.style.display = 'block';
    }

    cambiarPantalla('pantalla-lobby');
    hablar("Volviendo al lobby.");
});


// NUEVO: Manejo de Login / Registro Exitoso
socket.on('loginExitoso', (datos) => {
    if (btnLoginUsuario) {
        btnLoginUsuario.disabled = false;
        btnLoginUsuario.textContent = 'Iniciar Sesión';
    }
    if (btnRegistrarUsuario) {
        btnRegistrarUsuario.disabled = false;
        btnRegistrarUsuario.textContent = 'Crear Cuenta';
    }

    miNombre = datos.nombre;
    usuarioLogueadoNombre = datos.nombre;
    if (datos.catalogo) catalogoLogros = datos.catalogo;

    localStorage.setItem('bingoUsuarioNombre', datos.nombre);
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);

    transformarAPostLogin(datos.nombre);
    aplicarPerfilEnUI(datos);
});

socket.on('registroError', (mensaje) => {
    if (btnRegistrarUsuario) {
        btnRegistrarUsuario.disabled = false;
        btnRegistrarUsuario.textContent = 'Crear Cuenta';
    }
    if (errorFlotanteRegistro) mostrarErrorFlotante(errorFlotanteRegistro, mensaje);
});

socket.on('perfilActualizado', (datos) => {
    if (datos && datos.catalogo) catalogoLogros = datos.catalogo;
    if (datos && datos.profile) aplicarPerfilEnUI(datos.profile);
});

socket.on('avatarError', (msg) => {
    alert(msg);
});

// NUEVO: Manejo de Error de Login
socket.on('loginError', (mensaje) => {
    // A. Restaurar botón
    btnLoginUsuario.disabled = false;
    btnLoginUsuario.textContent = 'Iniciar Sesión';

    // B. Mostrar error
    mostrarErrorFlotante(errorFlotanteUsuario, mensaje);
});

function limpiarJuegoLocal(borrarMemoria = true) {
    // Limpiar visuales
    if (cartillaJugador) cartillaJugador.innerHTML = '';
    if (cartillaHostContainer) cartillaHostContainer.innerHTML = '';
    if (tableroControlAnfitrion) tableroControlAnfitrion.innerHTML = '';
    if (historialContenedor) historialContenedor.innerHTML = '<span>Esperando...</span>';

    // --- NUEVO: LIMPIAR LOGS DE CHAT ---
    if (chatLogLobby) chatLogLobby.innerHTML = '';
    if (chatLogJugador) chatLogJugador.innerHTML = '';
    if (chatLogHost) chatLogHost.innerHTML = '';

    // Memorias y Timers
    if (borrarMemoria) {
        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) localStorage.removeItem(`bingoMarks-${playerId}`);
        misMarcas = [];
    }
    if (typeof detenerCronometro === 'function') detenerCronometro();
    if (temporizadorSorteo) { clearInterval(temporizadorSorteo); temporizadorSorteo = null; }
    if (checkAutomatico) checkAutomatico.checked = false;
    if (inputIntervalo) inputIntervalo.disabled = false;

    // Restaurar botones
    if (btnCantarBingo) {
        btnCantarBingo.disabled = false;
        btnCantarBingo.textContent = '¡CANTAR BINGO!';
        btnCantarBingo.style.backgroundColor = ''; // Limpiar amarillo de "Registrado"
        btnCantarBingo.style.color = '';
        btnCantarBingo.classList.remove('bingo-falso');
    }
    if (btnCantarBingoHost) {
        btnCantarBingoHost.disabled = false;
        btnCantarBingoHost.textContent = '¡CANTAR BINGO!';
        btnCantarBingoHost.style.backgroundColor = '';
        btnCantarBingoHost.style.color = '';
        btnCantarBingoHost.classList.remove('bingo-falso');
    }
    if (btnSortearFicha) btnSortearFicha.disabled = false;

    // Resetear Panel Host
    if (panelCartillaHost) panelCartillaHost.classList.remove('abierto');

    if (typeof HostUI !== 'undefined' && HostUI.resetearInterfaz) {
        HostUI.resetearInterfaz();
    }
}


// =========================================================
//                 SOCKET.IO EVENTS
// =========================================================

// client.js - CONEXIÓN INICIAL Y RECONEXIÓN
const bannerConexion = document.getElementById('bannerConexion');

socket.on('disconnect', () => {
    if (bannerConexion) bannerConexion.classList.remove('oculto');
});

socket.on('connect_error', () => {
    if (bannerConexion) bannerConexion.classList.remove('oculto');
});

socket.on('connect', () => {
    if (bannerConexion) bannerConexion.classList.add('oculto');
    // 1. SIEMPRE mostrar la pantalla de inicio lista para usar (Sin bloqueo)
    if (formInvitado) formInvitado.classList.remove('oculto');
    if (tabsContainer) tabsContainer.classList.remove('oculto');
    if (mensajeBienvenida) mensajeBienvenida.classList.add('oculto');

    // Restaurar nombre si existe (para UX)
    const nombreGuardado = localStorage.getItem('bingoUsuarioNombre');
    if (nombreGuardado) {
        transformarAPostLogin(nombreGuardado);
        miNombre = nombreGuardado;
        usuarioLogueadoNombre = nombreGuardado;
    }

    // 2. Intentar reconexión SILENCIOSA en segundo plano
    const playerId = localStorage.getItem(PLAYER_ID_KEY);

    if (playerId) {
        if (nombreGuardado) {
            socket.emit('obtenerPerfil', { playerId: playerId });
        }
        console.log(`[Silent Refrech] Verificando sesión previa para ID: ${playerId}...`);
        isReconnecting = true; // Flag global para evitar "race condition"
        socket.emit('quieroReconectar', { playerId: playerId });

        // Timeout de seguridad: Si el server no responde en 2s, asumimos que no hay partida
        // y liberamos el flag para que el usuario pueda crear una nueva.
        setTimeout(() => {
            if (isReconnecting) {
                console.log("[Silent Refresh] Timeout. Liberando bloqueo de creación.");
                isReconnecting = false;
            }
        }, 2000);
    }
});

// --- NUEVO: RECIBIR MENSAJES Y EVENTOS DEL SISTEMA ---
socket.on('systemLog', (data) => {
    // Si es un evento de conexión (solo suena)
    if (data.type === 'evento' && typeof SoundFX !== 'undefined') {
        SoundFX.playChime();
    }

    // Dibujar en el Lobby (si estamos ahí)
    if (pantallaLobby.classList.contains('activa')) {
        mostrarMensajeChat(chatLogLobby, data);
        return;
    }

    // Dibujar en el Juego
    if (pantallaJuegoAnfitrion.classList.contains('activa')) {
        mostrarMensajeChat(chatLogHost, data);
    } else if (pantallaJuegoJugador.classList.contains('activa')) {
        mostrarMensajeChat(chatLogJugador, data);
    }
});

// --- CREACIÓN Y UNIÓN ---
socket.on('partidaCreada', (datos) => {
    soyAnfitrion = true;
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);
    lobbyClave.textContent = datos.clave;

    // Actualizar código en la nueva cabecera Host
    if (displayClaveAnfitrion) displayClaveAnfitrion.textContent = datos.clave;

    lobbyVistaAnfitrion.style.display = 'flex';
    lobbyVistaAnfitrion.style.flexDirection = 'column';
    lobbyVistaJugador.style.display = 'none';

    if (nombreAnfitrionDisplay) nombreAnfitrionDisplay.textContent = miNombre || "Anfitrión";
    cambiarPantalla('pantalla-lobby');
});

socket.on('unionExitosa', (datos) => {
    soyAnfitrion = false;
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);
    lobbyClave.textContent = datos.clave;

    // Configurar vista de Lobby para Jugador
    lobbyVistaAnfitrion.style.display = 'none';
    lobbyVistaJugador.style.display = 'block';
    cambiarPantalla('pantalla-lobby');

    // --- NUEVA LÓGICA DE CARGA INICIAL (COLECCIÓN) ---
    // Verificamos si el usuario dejó un cartón seleccionado previamente
    const idActivo = CardManager.obtenerIdActivo();

    if (idActivo) {
        // Buscamos el cartón en la colección usando el ID
        const coleccion = CardManager.obtenerColeccion();
        const cartonGuardado = coleccion.find(c => c.id === idActivo);

        if (cartonGuardado) {
            esperandoCargaFavorito = true;
            // Enviamos al servidor este cartón para que lo use en la partida
            socket.emit('usarCartonFavorito', cartonGuardado.cartilla);

            // Visualmente prendemos el toggle porque es un favorito guardado
            if (checkGuardarFavorito) checkGuardarFavorito.checked = true;
        } else {
            // El ID existía en memoria pero el cartón ya no está en la colección (quizás se borró).
            // Limpiamos el puntero para evitar errores futuros.
            CardManager.fijarIdActivo(null);
            if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        }
    } else {
        // No hay favorito activo seleccionado, el toggle empieza apagado.
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
    }
});

socket.on('errorUnion', (msg) => mensajeError.textContent = msg);

socket.on('actualizarLobby', (datos) => {
    if (datos.eventoInfo && datos.eventoInfo.tipo === 'ausente') {
        SoundFX.playPop();
    } else if (datos.eventoInfo && datos.eventoInfo.tipo === 'presente') {
        SoundFX.playPop();
    } else {
        SoundFX.playChime();
    }
    
    lobbyListaJugadores.innerHTML = '';

    datos.jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-ranking';

        // Icono (Avatar o Corona/Emoji) + Nombre + Nivel
        const avatarHtml = j.avatar ? `<img src="${j.avatar}" class="avatar-mini-lobby" alt="">` : '';
        const icono = j.esAnfitrion ? '👑' : (j.avatar ? '' : '🧑');
        const nivelBadge = `<span class="badge-nivel-mini">Nv.${j.nivel || 1}</span>`;
        const claseNombre = j.esAnfitrion ? 'color:#f1c40f;' : '';
        const claseEstado = j.estado === 'ausente' ? 'status-rojo' : 'status-verde';
        
        let botonExpulsar = '';
        if (soyAnfitrion && !j.esAnfitrion) {
            botonExpulsar = `<button class="btn-expulsar" onclick="window.expulsarJugador('${j.playerId}')" title="Expulsar jugador">❌</button>`;
        }

        // PROTECCIÓN: Usamos (j.saldo || 0) para evitar el crash si es undefined
        div.innerHTML = `
            <div class="rank-num">${index + 1}</div>
            <div class="rank-nombre" style="${claseNombre}">
                <div class="status-circle ${claseEstado}"></div>
                ${avatarHtml}${icono} ${j.nombre}${nivelBadge}
            </div>
            <div class="rank-wins">${j.victorias || 0}</div>
            <div class="rank-saldo">S/. ${(j.saldo || 0).toFixed(2)}</div>
            <div class="rank-kick">${botonExpulsar}</div>
        `;
        lobbyListaJugadores.appendChild(div);
    });

    // Actualizar también la lista del modal de gestión si existe
    if (typeof actualizarModalGestion === 'function') {
        actualizarModalGestion(datos.jugadores);
    }
});

// --- CAMBIO DE CARTÓN ---
socket.on('cartonCambiado', (nuevaCartilla) => {
    if (nuevaCartilla) miCartilla = nuevaCartilla;

    // Restaurar botones
    setTimeout(() => {
        if (btnCambiarCarton) {
            btnCambiarCarton.disabled = false;
            btnCambiarCarton.textContent = "🔄 Cambiar mi Cartón";
        }
        if (btnCambiarCartonHost) {
            btnCambiarCartonHost.disabled = false;
            btnCambiarCartonHost.textContent = "🔄 Cambiar mi Cartón";
        }
    }, 500); // Un poco más rápido

    // LÓGICA DE MENSAJES Y TOGGLE
    if (esperandoCargaFavorito) {
        // Caso: Venimos de seleccionar un favorito en el Modal
        if (mensajeCambioCarton) {
            mensajeCambioCarton.textContent = "¡Favorito cargado!";
            mensajeCambioCarton.style.opacity = 1;
            mensajeCambioCarton.style.color = "#2ecc71";
        }
        hablar("Cartón cargado.");
        esperandoCargaFavorito = false;
        // Aquí SI sincronizamos (se prenderá)
        sincronizarToggleFavorito();
    } else {
        // Caso: Venimos de "Cambiar Cartón" (Aleatorio)
        if (mensajeCambioCarton) {
            mensajeCambioCarton.textContent = "¡Nuevo cartón listo!";
            mensajeCambioCarton.style.opacity = 1;
            mensajeCambioCarton.style.color = "#f1c40f";
        }
        hablar("Cartón cambiado.");

        // FORZAR APAGADO DEL TOGGLE (Porque es nuevo y aleatorio)
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = false;
    }

    if (mensajeCambioCarton) setTimeout(() => mensajeCambioCarton.style.opacity = 0, 3000);
});


// --- INICIO DE JUEGO (HÍBRIDO) ---
socket.on('partidaIniciada', (datos) => {
    limpiarJuegoLocal();

    // CORRECCIÓN: Asegurar que el modal de ganadores se cierre si estaba abierto
    if (modalFinJuego) modalFinJuego.classList.remove('visible');

    // 1. Guardar datos comunes
    miCartilla = datos.cartilla;

    // 2. Actualizar VISUALMENTE el Saldo
    const saldoTexto = `S/. ${parseFloat(datos.saldoActual || 0).toFixed(2)}`;
    if (displaySaldoJugador) displaySaldoJugador.textContent = saldoTexto;
    if (displaySaldoAnfitrion) displaySaldoAnfitrion.textContent = saldoTexto;

    // 3. Configurar Pantalla según Rol
    if (soyAnfitrion) {
        // --- ANFITRION ---
        if (typeof HostUI !== 'undefined') HostUI.renderizarTableroVacio();
        if (hostPatronTexto) hostPatronTexto.textContent = "Jugando por: " + datos.patronTexto;

        if (miCartilla && typeof dibujarCartillaModerna === 'function') {
            dibujarCartillaModerna(miCartilla, cartillaHostContainer);
        }
        cambiarPantalla('pantalla-juego-anfitrion');

    } else {
        // --- JUGADOR NORMAL ---
        jugadorPatron.textContent = datos.patronTexto;
        if (nombreJugadorDisplay) nombreJugadorDisplay.textContent = miNombre || "Jugador";
        if (displayClaveJugador) displayClaveJugador.textContent = lobbyClave.textContent;

        if (typeof dibujarCartillaModerna === 'function') {
            dibujarCartillaModerna(miCartilla, cartillaJugador);
        }
        cambiarPantalla('pantalla-juego-jugador');
    }

    // 4. IMPORTANTE: Sincronizar el Toggle de Favorito
    // Esto asegura que si cargaste un cartón en el lobby, el switch aparezca prendido aquí.
    sincronizarToggleFavorito();

    // 5. Narración de inicio
    if (!datos.esUnionTardia) {
        setTimeout(() => hablar(`Iniciando juego. ${datos.patronTexto}`), 1000);
    }
});


// --- SORTEO DE FICHA (HÍBRIDO) ---
socket.on('fichaAnunciada', (datos) => {
    SoundFX.playNewBall(); // <--- AQUÍ, al principio
    const { ficha } = datos;

    // A. Común: Historial
    if (typeof agregarBolillaHistorial === 'function') {
        agregarBolillaHistorial(ficha, historialContenedor);
    }

    // B. Rol Anfitrión (Tablero control)
    if (soyAnfitrion) {
        const fichaActualTexto = fichaActual.textContent;
        let fichaPreviaObj = null;
        if (fichaActualTexto !== '--') {
            const numPrevio = parseInt(fichaActual.querySelector('.numero-grande')?.textContent || fichaActual.textContent);
            if (!isNaN(numPrevio)) {
                fichaPreviaObj = { numero: numPrevio, letra: getLetraDeNumero(numPrevio) };
            }
        }
        if (typeof HostUI !== 'undefined') {
            HostUI.marcarFicha(ficha, fichaPreviaObj);
        }
        btnSortearFicha.disabled = false;

        // VOZ: El anfitrión habla
        const letra = ficha.letra.split('').join(' ');
        hablar(`${letra} ${ficha.numero}`);

        // MARCA VISUAL EN CARTILLA HOST (Si la tiene abierta)
        const miCelda = cartillaHostContainer.querySelector(`.celda-3d[data-numero="${String(ficha.numero)}"]`);
        if (miCelda) {
            miCelda.classList.add('llamada');
            setTimeout(() => miCelda.classList.remove('llamada'), 3000);
        }

    } else {
        // C. Rol Jugador Normal
        const letra = ficha.letra.split('').join(' ');
        hablar(`${letra} ${ficha.numero}`);

        const miCelda = cartillaJugador.querySelector(`.celda-3d[data-numero="${String(ficha.numero)}"]`);
        if (miCelda) {
            miCelda.classList.add('llamada');
            if (navigator.vibrate) navigator.vibrate(200);
            setTimeout(() => miCelda.classList.remove('llamada'), 3000);
        }
    }
});

function getLetraDeNumero(num) {
    if (num <= 15) return 'B';
    if (num <= 30) return 'I';
    if (num <= 45) return 'N';
    if (num <= 60) return 'G';
    return 'O';
}


// --- ALERTAS Y ERRORES ---
socket.on('bingoFalso', () => {
    SoundFX.playError(); // <--- AQUÍ
    hablar('Bingo Falso');

    // Feedback en ambos botones por si acaso
    const botones = [btnCantarBingo, btnCantarBingoHost];
    botones.forEach(btn => {
        if (btn) {
            btn.classList.add('bingo-falso');
            btn.textContent = '¡BINGO FALSO!';
            setTimeout(() => {
                btn.classList.remove('bingo-falso');
                btn.disabled = false;
                btn.textContent = '¡CANTAR BINGO!';
            }, 1000);
        }
    });
});

socket.on('bingoCooldown', (datos) => {
    const segs = (datos && datos.segundos) ? datos.segundos : 5;
    const botones = [btnCantarBingo, btnCantarBingoHost];
    botones.forEach(btn => {
        if (btn) {
            btn.disabled = true;
            btn.textContent = `ESPERA ${segs}s`;
            setTimeout(() => {
                btn.disabled = false;
                btn.textContent = '¡CANTAR BINGO!';
            }, segs * 1000);
        }
    });
});

socket.on('errorJuego', (msg) => {
    // FIX: Ya no recargamos la página, solo avisamos.
    alert(msg);
    hablar(msg);
});

// --- RECONEXIÓN SILENCIOSA: RESPUESTAS ---
socket.on('forzarLimpieza', () => {
    isReconnecting = false; // Liberamos flag
    localStorage.removeItem(PLAYER_ID_KEY);
    console.log("[Silent Refresh] Sesión inválida. Limpieza silenciosa completada.");
    // YA NO RECARGAMOS LA PÁGINA. El usuario sigue en el login sin saber que esto pasó.
});


// client.js - Evento reconexionExitosa (MODIFICADO para sincronizar Toggle)

socket.on('reconexionExitosa', (datos) => {
    // 1. Restaurar datos básicos (Nombre y Rol)
    if (datos.nombre) {
        miNombre = datos.nombre;
        if (nombreJugadorDisplay) nombreJugadorDisplay.textContent = datos.nombre;
        if (nombreAnfitrionDisplay) nombreAnfitrionDisplay.textContent = datos.nombre;
    }
    soyAnfitrion = datos.esAnfitrion;

    // 2. Actualizar el Saldo recuperado
    const saldoTexto = `S/. ${parseFloat(datos.saldo || 0).toFixed(2)}`;
    if (displaySaldoJugador) displaySaldoJugador.textContent = saldoTexto;
    if (displaySaldoAnfitrion) displaySaldoAnfitrion.textContent = saldoTexto;

    // 3. Limpieza previa (sin borrar memoria de marcas)
    limpiarJuegoLocal(false);

    // 4. DECISIÓN CRÍTICA: ¿LOBBY O JUEGO?
    if (!datos.juegoIniciado) {
        // --- CASO A: Estamos en el Lobby (Aún no empieza) ---

        const codigoSala = datos.clave || "---";
        if (lobbyClave) lobbyClave.textContent = codigoSala;

        if (soyAnfitrion) {
            lobbyVistaAnfitrion.style.display = 'flex';
            lobbyVistaJugador.style.display = 'none';
        } else {
            lobbyVistaAnfitrion.style.display = 'none';
            lobbyVistaJugador.style.display = 'block';
        }

        // ¡IMPORTANTE! Sincronizar el toggle AQUI también para el lobby
        sincronizarToggleFavorito();

        cambiarPantalla('pantalla-lobby');
        // Asegurarse de cerrar modal si reconecta al lobby
        if (modalFinJuego) modalFinJuego.classList.remove('visible');
        return;
    }

    // --- CASO B: El juego YA EMPEZÓ (Restaurar estado de juego) ---
    if (lobbyClave) lobbyClave.textContent = datos.clave;
    if (typeof iniciarCronometro === 'function') iniciarCronometro();

    // Restaurar Historial Visual
    datos.fichasHistorial.forEach(ficha => {
        if (typeof agregarBolillaHistorial === 'function') {
            agregarBolillaHistorial(ficha, historialContenedor);
        }
    });

    // Recuperar Marcas Manuales
    const playerId = localStorage.getItem(PLAYER_ID_KEY);
    const savedMarks = JSON.parse(localStorage.getItem(`bingoMarks-${playerId}`) || '[]');
    misMarcas = savedMarks;

    // --- RESTAURAR CARTILLA Y ROL ---
    // La cartilla ahora está en datos.cartilla (se envía a todos)
    miCartilla = datos.cartilla;

    if (soyAnfitrion) {
        // --- RESTAURAR ANFITRION ---
        if (typeof HostUI !== 'undefined') {
            HostUI.renderizarTableroVacio();
            datos.fichasHistorial.forEach(ficha => HostUI.marcarFicha(ficha));

            if (datos.ultimaFicha) HostUI.actualizarBolaVisual(fichaActual, datos.ultimaFicha, false);
            if (datos.anteriorFicha) HostUI.actualizarBolaVisual(fichaAnterior, datos.anteriorFicha, false);
        }
        if (checkAutomatico) checkAutomatico.checked = false;
        if (displayClaveAnfitrion) displayClaveAnfitrion.textContent = datos.clave;

        if (datos.cartilla && typeof dibujarCartillaModerna === 'function') {
            dibujarCartillaModerna(miCartilla, cartillaHostContainer);
        }
        if (savedMarks.length > 0) {
            const celdas = cartillaHostContainer.querySelectorAll('.celda-3d');
            celdas.forEach(celda => {
                if (savedMarks.includes(parseInt(celda.dataset.numero))) celda.classList.add('marcada');
            });
        }
        cambiarPantalla('pantalla-juego-anfitrion');

    } else {
        // --- RESTAURAR JUGADOR ---
        jugadorPatron.textContent = datos.patronTexto;
        if (displayClaveJugador) displayClaveJugador.textContent = datos.clave;

        if (typeof dibujarCartillaModerna === 'function') {
            dibujarCartillaModerna(miCartilla, cartillaJugador);
        }
        if (savedMarks.length > 0) {
            const celdas = cartillaJugador.querySelectorAll('.celda-3d');
            celdas.forEach(celda => {
                if (savedMarks.includes(parseInt(celda.dataset.numero))) celda.classList.add('marcada');
            });
        }
        cambiarPantalla('pantalla-juego-jugador');
    }

    // 5. LLAMADA CRÍTICA: Sincronizar el estado del Toggle
    sincronizarToggleFavorito();

    setTimeout(() => hablar(`Bienvenido de vuelta ${miNombre}`), 1000);
});


// --- FIN DE JUEGO Y GANADORES ---

// A) AVISO DE CIERRE
socket.on('avisoCierreBingo', (datos) => {
    const soyElGanador = (miNombre === datos.primerGanador);
    avisoCuentaRegresiva.style.display = 'block';

    // CORRECCIÓN: Deshabilitar controles de sorteo para el Anfitrión
    if (checkAutomatico) {
        checkAutomatico.checked = false; // Desmarcar visualmente
    }
    if (temporizadorSorteo) {
        clearInterval(temporizadorSorteo); // Detener loop
        temporizadorSorteo = null;
    }
    // Deshabilitar botón de sacar ficha
    if (btnSortearFicha) btnSortearFicha.disabled = true;


    if (soyElGanador) {
        hablar("Bingo registrado. Esperando a otros jugadores.");
        avisoCuentaRegresiva.style.backgroundColor = "#f1c40f";
        avisoCuentaRegresiva.style.color = "#2d3436";
        avisoCuentaRegresiva.innerHTML = `¡BINGO REGISTRADO! ESPERANDO... <span id="segundosRestantes">${datos.segundos}</span>s`;
    } else {
        hablar(`¡Atención! ${datos.primerGanador} cantó Bingo. Tienes 10 segundos.`);
        avisoCuentaRegresiva.style.backgroundColor = "#e74c3c";
        avisoCuentaRegresiva.style.color = "white";
        avisoCuentaRegresiva.innerHTML = `¡${datos.primerGanador} GANÓ! CIERRE EN: <span id="segundosRestantes">${datos.segundos}</span>s`;
    }

    const spanContador = document.getElementById('segundosRestantes');
    let quedan = datos.segundos;

    if (intervaloCuenta) clearInterval(intervaloCuenta);
    intervaloCuenta = setInterval(() => {
        quedan--;
        if (spanContador) spanContador.textContent = quedan;
        if (quedan <= 0) {
            clearInterval(intervaloCuenta);
            avisoCuentaRegresiva.style.display = 'none';
        }
    }, 1000);
});

// B) CONFIRMACIÓN INDIVIDUAL
socket.on('bingoRegistrado', () => {
    const botones = [btnCantarBingo, btnCantarBingoHost];
    botones.forEach(btn => {
        if (btn) {
            btn.textContent = "¡REGISTRADO!";
            btn.style.backgroundColor = "#f1c40f";
            btn.disabled = true;
        }
    });
});

// C) JUEGO TERMINADO
socket.on('juegoTerminado', (datos) => {
    SoundFX.playWin(); // <--- AQUÍ
    // 1. Limpieza de timers y avisos
    if (intervaloCuenta) clearInterval(intervaloCuenta);
    avisoCuentaRegresiva.style.display = 'none';
    if (typeof detenerCronometro === 'function') detenerCronometro();

    // 2. Guardar datos recibidos
    listaGanadoresFinal = datos.listaGanadores;
    const numerosSorteados = datos.numerosSorteados;

    // 3. Limpiar y preparar la lista visual
    contenedorListaGanadores.innerHTML = '';

    // Título dinámico (Singular/Plural)
    const titulo = listaGanadoresFinal.length > 1 ? '¡GANADORES!' : '¡GANADOR!';
    const subtitulo = document.querySelector('.modal-subtitulo');
    if (subtitulo) subtitulo.textContent = titulo;

    // 4. Generar filas de ganadores
    listaGanadoresFinal.forEach((ganador, index) => {
        const fila = document.createElement('div');
        fila.className = 'fila-ganador';

        // Medalla estética
        const medalla = index === 0 ? '🥇' : (index === 1 ? '🥈' : '🏅');
        const iconoTipo = ganador.esAnfitrion ? '👑' : '👤';

        fila.innerHTML = `
            <div class="nombre-ganador-lista">
                <span class="medalla">${medalla}</span> 
                <span style="font-size:18px; margin-right:5px;">${iconoTipo}</span>
                ${ganador.nombre}
            </div>
            <button class="btn-ojo-mini" data-index="${index}">👁️</button>
        `;
        contenedorListaGanadores.appendChild(fila);
    });

    // 5. Lógica de botones "OJO" (Ver cartones de ganadores)
    contenedorListaGanadores.querySelectorAll('.btn-ojo-mini').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const botonClickeado = e.currentTarget;
            const estabaActivo = botonClickeado.classList.contains('activo');

            // Primero cerramos todo (incluyendo los de la otra lista si los hubiera)
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton')); // Limpiar fila verde
            contenedorCartillaGanadora.classList.add('oculto');

            // Si no estaba activo, abrimos este
            if (!estabaActivo) {
                botonClickeado.classList.add('activo');
                const index = botonClickeado.dataset.index;
                const datosEsteGanador = listaGanadoresFinal[index];

                // Mostrar y dibujar
                contenedorCartillaGanadora.classList.remove('oculto');
                dibujarCartillaGanadora(
                    datosEsteGanador.cartilla,
                    numerosSorteados,
                    datosEsteGanador.celdasGanadoras,
                    contenedorCartillaGanadora
                );
            }
        });
    });

    // ---------------------------------------------------------
    // 5-B. NUEVO: Lógica para "Otros Jugadores" (No Ganadores)
    // ---------------------------------------------------------
    const btnTabGanadores = document.getElementById('tabGanadores');
    const btnTabOtros = document.getElementById('tabOtros');
    const contenedorGanadores = document.getElementById('contenedorListaGanadores');
    const contenedorNoGanadores = document.getElementById('contenedorListaNoGanadores');

    // Reset Visual de Tabs
    if (btnTabGanadores) {
        btnTabGanadores.classList.add('activo');
        btnTabOtros.classList.remove('activo');
        contenedorGanadores.classList.remove('oculto');
        contenedorNoGanadores.classList.add('oculto');
        contenedorCartillaGanadora.classList.add('oculto'); // Ocultar cartilla
    }

    // Llenar lista de Otros
    contenedorNoGanadores.innerHTML = '';
    if (datos.listaNoGanadores && datos.listaNoGanadores.length > 0) {
        datos.listaNoGanadores.forEach((jugador) => {
            const div = document.createElement('div');
            div.className = 'fila-no-ganador';

            const iconoTipo = jugador.esAnfitrion ? '👑' : '👤';

            div.innerHTML = `
                <span class="nombre-no-ganador">
                    <span style="font-size:16px; margin-right:5px;">${iconoTipo}</span>
                    ${jugador.nombre}
                </span>
                <button class="btn-ojo-mini" title="Ver Cartón">👁️</button>
            `;

            // Evento Click en el Ojo de NO GANADOR
            const btnOjo = div.querySelector('.btn-ojo-mini');
            btnOjo.onclick = () => {
                const estabaActivo = btnOjo.classList.contains('activo');

                // Limpiar todo (ganadores y no ganadores)
                document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
                document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
                contenedorCartillaGanadora.classList.add('oculto');

                if (!estabaActivo) {
                    btnOjo.classList.add('activo');
                    div.classList.add('viendo-carton'); // Poner fila verde

                    // CORRECCIÓN: Asegurar que se quite 'oculto'
                    contenedorCartillaGanadora.classList.remove('oculto');

                    // console.log("Mostrando cartón de no ganador:", jugador.nombre);

                    // Usamos la función de dibujo. IMPORTANTE: 
                    // El 3er argumento es 'celdasGanadoras'. Si es null, no debe fallar.
                    dibujarCartillaGanadora(
                        jugador.cartilla,
                        numerosSorteados,
                        null,
                        contenedorCartillaGanadora
                    );

                    // Scroll para asegurar visibilidad si la pantalla es chica
                    contenedorCartillaGanadora.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            };
            contenedorNoGanadores.appendChild(div);
        });
    } else {
        contenedorNoGanadores.innerHTML = '<div style="padding:20px; color:#999;">Todos ganaron o no hay más jugadores.</div>';
    }

    // Eventos de los Tabs
    if (btnTabGanadores && btnTabOtros) {
        btnTabGanadores.onclick = () => {
            btnTabGanadores.classList.add('activo');
            btnTabOtros.classList.remove('activo');
            contenedorGanadores.classList.remove('oculto');
            contenedorNoGanadores.classList.add('oculto');
            contenedorCartillaGanadora.classList.add('oculto');
            // Limpiar selecciones
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
        };

        btnTabOtros.onclick = () => {
            btnTabOtros.classList.add('activo');
            btnTabGanadores.classList.remove('activo');
            contenedorNoGanadores.classList.remove('oculto');
            contenedorGanadores.classList.add('oculto');
            contenedorCartillaGanadora.classList.add('oculto');
            // Limpiar selecciones
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
        };
    }


    // 6. Narración de voz
    if (listaGanadoresFinal.length > 1) {
        hablar(`Juego terminado. Hubo ${listaGanadoresFinal.length} ganadores.`);
    } else if (listaGanadoresFinal[0]) {
        hablar(`¡Bingo! Ganador ${listaGanadoresFinal[0].nombre}`);
    }

    // 7. LÓGICA DEL BOTÓN "NUEVA RONDA" (Solo para Anfitrión)
    if (btnNuevaRondaHost) {
        if (soyAnfitrion) {
            btnNuevaRondaHost.style.display = 'block'; // El Host lo ve
        } else {
            btnNuevaRondaHost.style.display = 'none';  // Los jugadores no
        }
    }

    // 8. Mostrar Modal y bloquear botones de juego
    modalFinJuego.classList.add('visible');

    if (btnCantarBingo) btnCantarBingo.disabled = true;
    if (btnCantarBingoHost) btnCantarBingoHost.disabled = true;
});

// --- NUEVA LÓGICA DE VISIBILIDAD Y ESTADO ---
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        socket.emit('estadoAusente');
    } else {
        socket.emit('estadoPresente');
        if (!pantallaBienvenida.classList.contains('activa')) {
            solicitarWakeLock();
        }
    }
});

socket.on('fuisteExpulsado', () => {
    alert("Has sido expulsado de la sala por el anfitrión.");
    localStorage.removeItem(PLAYER_ID_KEY);
    location.reload();
});

window.expulsarJugador = function(playerId) {
    if (confirm("¿Estás seguro de expulsar a este jugador?")) {
        socket.emit('expulsarJugador', { playerId });
    }
};

// --- LÓGICA DEL MODAL DE GESTIÓN DE JUGADORES (Host) ---
const modalGestionJugadores = document.getElementById('modalGestionJugadores');
const btnCerrarGestionJugadores = document.getElementById('btnCerrarGestionJugadores');
const btnGestionarJugadoresHost = document.getElementById('btnGestionarJugadoresHost');
const listaGestionJugadores = document.getElementById('listaGestionJugadores');

if (btnGestionarJugadoresHost && modalGestionJugadores) {
    btnGestionarJugadoresHost.addEventListener('click', () => {
        // Cierra el menú de ajustes
        const menuAjustes = document.getElementById('menuAjustesAnfitrion');
        if (menuAjustes) menuAjustes.classList.remove('visible');
        
        modalGestionJugadores.classList.add('visible');
    });
}

if (btnCerrarGestionJugadores && modalGestionJugadores) {
    btnCerrarGestionJugadores.addEventListener('click', () => {
        modalGestionJugadores.classList.remove('visible');
    });
}

window.actualizarModalGestion = function(jugadores) {
    if (!listaGestionJugadores) return;
    listaGestionJugadores.innerHTML = '';
    
    jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-ranking-modal';
        
        const icono = j.esAnfitrion ? '👑' : '🧑';
        const claseNombre = j.esAnfitrion ? 'color:#f1c40f;' : '';
        const claseEstado = j.estado === 'ausente' ? 'status-rojo' : 'status-verde';
        
        let botonExpulsar = '';
        if (soyAnfitrion && !j.esAnfitrion) {
            botonExpulsar = `<button class="btn-expulsar" onclick="window.expulsarJugador('${j.playerId}')" title="Expulsar jugador">❌</button>`;
        }
        
        div.innerHTML = `
            <div class="rank-num">${index + 1}</div>
            <div class="rank-nombre" style="${claseNombre}; color: #2d3436; text-shadow: none;">
                <div class="status-circle ${claseEstado}"></div>
                ${icono} ${j.nombre}
            </div>
            <div class="rank-wins">${j.victorias || 0}</div>
            <div class="rank-saldo">S/. ${(j.saldo || 0).toFixed(2)}</div>
            <div class="rank-kick">${botonExpulsar}</div>
        `;
        listaGestionJugadores.appendChild(div);
    });
};

// --- ENLACE DE INVITACIÓN DIRECTA (?sala=XXXX) Y COPIAR LINK ---
(function initInviteLinks() {
    const params = new URLSearchParams(window.location.search);
    const salaParam = params.get('sala');
    if (salaParam && inputClave) {
        const clean = salaParam.trim().toUpperCase().slice(0, 4);
        if (clean.length === 4) {
            inputClave.value = clean;
        }
    }

    const btnCopiar = document.getElementById('btnCopiarInvitacion');
    if (btnCopiar) {
        btnCopiar.addEventListener('click', async () => {
            const clave = lobbyClave ? lobbyClave.textContent.trim() : '';
            if (!clave || clave === '---') return;
            const url = `${window.location.origin}/?sala=${encodeURIComponent(clave)}`;
            try {
                await navigator.clipboard.writeText(url);
                btnCopiar.textContent = '✅ Copiado';
                setTimeout(() => { btnCopiar.textContent = '📋 Copiar Link'; }, 2000);
            } catch (e) {
                prompt('Copia este enlace de invitación:', url);
            }
        });
    }
})();

// --- INDICADOR DE "GRABANDO AUDIO..." EN CHAT ---
let grabandoTimer = null;
socket.on('estadoGrabacion', (datos) => {
    const indicadores = document.querySelectorAll('.chat-grabando-indicator');
    indicadores.forEach(el => {
        if (datos && datos.grabando && datos.nombre) {
            el.textContent = `🎤 ${datos.nombre} está grabando un audio...`;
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