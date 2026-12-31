// =========================================================
// CORE: Socket, Estado Global, Voz, WakeLock y Preferencias
// =========================================================
const socket = io();

// Variables globales de estado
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
let usuarioLogueadoNombre = "";
let miPerfilUsuario = null;
let catalogoLogros = {};
const PLAYER_ID_KEY = 'bingoPlayerId';
let isReconnecting = false;

// Voz y Sonido
let vozMuteada = false;
let efectosMuteados = false;
let autoPlayAudio = true;
let vozSeleccionada = null;
const synth = window.speechSynthesis;

// Referencias DOM compartidas
const pantallaBienvenida = document.getElementById('pantalla-bienvenida');
const pantallaLobby = document.getElementById('pantalla-lobby');
const pantallaJuegoAnfitrion = document.getElementById('pantalla-juego-anfitrion');
const pantallaJuegoJugador = document.getElementById('pantalla-juego-jugador');

const lobbyClave = document.getElementById('lobbyClave');
const lobbyListaJugadores = document.getElementById('lobbyListaJugadores');
const lobbyVistaAnfitrion = document.getElementById('lobby-vista-anfitrion');
const lobbyVistaJugador = document.getElementById('lobby-vista-jugador');
const btnEmpezarPartida = document.getElementById('btnEmpezarPartida');

const btnSalirPartidaHost = document.getElementById('btnSalirPartidaHost');
const btnSortearFicha = document.getElementById('btnSortearFicha');
const fichaActual = document.getElementById('fichaActual');
const fichaAnterior = document.getElementById('fichaAnterior');
const tableroControlAnfitrion = document.getElementById('grid75');
const nombreAnfitrionDisplay = document.getElementById('nombreAnfitrionDisplay');
const displayClaveAnfitrion = document.getElementById('displayClaveAnfitrion');
const displayClaveJugador = document.getElementById('displayClaveJugador');
const checkAutomatico = document.getElementById('checkAutomatico');
const inputIntervalo = document.getElementById('inputIntervalo');
const btnNuevaRondaHost = document.getElementById('btnNuevaRondaHost');

const btnToggleCartillaHost = document.getElementById('btnToggleCartillaHost');
const panelCartillaHost = document.getElementById('panelCartillaHost');
const cartillaHostContainer = document.getElementById('cartillaHostContainer');
const btnCantarBingoHost = document.getElementById('btnCantarBingoHost');
const hostPatronTexto = document.getElementById('hostPatronTexto');

const nombreJugadorDisplay = document.getElementById('nombreJugadorDisplay');
const jugadorPatron = document.getElementById('jugadorPatron');
const cartillaJugador = document.getElementById('cartillaJugador');
const btnCantarBingo = document.getElementById('btnCantarBingo');
const historialContenedor = document.getElementById('historialContenedor');
const btnCambiarCarton = document.getElementById('btnCambiarCarton');
const btnCambiarCartonHost = document.getElementById('btnCambiarCartonHost');
const mensajeCambioCarton = document.getElementById('mensajeCambioCarton');
const checkGuardarFavorito = document.getElementById('checkGuardarFavorito');
const checkGuardarFavoritoHost = document.getElementById('checkGuardarFavoritoHost');

const modalFinJuego = document.getElementById('modalFinJuego');
const btnVolverAlLobby = document.getElementById('btnVolverAlLobby');
const btnSalirLobby = document.getElementById('btnSalirLobby');
const btnSalirPartidaJugador = document.getElementById('btnSalirPartidaJugador');
const contenedorCartillaGanadora = document.getElementById('contenedorCartillaGanadora');
const contenedorListaGanadores = document.getElementById('contenedorListaGanadores');
const avisoCuentaRegresiva = document.getElementById('avisoCuentaRegresiva');

const inputMontoApuesta = document.getElementById('inputMontoApuesta');
const displaySaldoJugador = document.getElementById('displaySaldoJugador');
const displaySaldoAnfitrion = document.getElementById('displaySaldoAnfitrion');

const checkVozJugador = document.getElementById('checkVozJugador');
const checkEfectosJugador = document.getElementById('checkEfectosJugador');
const checkAutoPlayJugador = document.getElementById('checkAutoPlayJugador');
const checkVozAnfitrion = document.getElementById('checkVozAnfitrion');
const checkEfectosAnfitrion = document.getElementById('checkEfectosAnfitrion');
const checkAutoPlayAnfitrion = document.getElementById('checkAutoPlayAnfitrion');

// Evitar zoom accidental por pellizco o doble toque en móviles (Android + iOS)
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false });
document.addEventListener('gestureend', e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => {
    if (e.touches && e.touches.length > 1) e.preventDefault();
}, { passive: false });

// --- SCREEN WAKE LOCK ---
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

let overlayCargandoTimer = null;

function mostrarCargando(texto = 'Cargando...', timeoutMs = 7000) {
    const ov = document.getElementById('overlayCargando');
    const txt = document.getElementById('textoOverlayCargando');
    if (txt) txt.textContent = texto;
    if (ov) ov.classList.remove('oculto');
    if (overlayCargandoTimer) clearTimeout(overlayCargandoTimer);
    overlayCargandoTimer = setTimeout(() => {
        ocultarCargando();
    }, timeoutMs);
}

function ocultarCargando() {
    document.documentElement.classList.remove('entrando-por-link');
    if (overlayCargandoTimer) {
        clearTimeout(overlayCargandoTimer);
        overlayCargandoTimer = null;
    }
    const ov = document.getElementById('overlayCargando');
    if (ov) ov.classList.add('oculto');
}

function formatearNumSala(n) {
    return String(n || 0).padStart(3, '0');
}

function cerrarModalesSecundarios() {
    window._pendingKickPlayerId = null;
    window._dialogoArcadeCallbacks = null;
    ['modalChatArcade', 'modalAjustesArcade', 'modalTablero75', 'modalGestionJugadores', 'modalGestorCartones', 'modalPatronArcade', 'modalApuestaArcade', 'modalFrasesRapidas', 'modalCambiarSala', 'modalInfoSala', 'modalDialogoArcade', 'modalPrivacidad', 'modalRankingGlobal'].forEach(id => {
        const m = document.getElementById(id);
        if (m) m.classList.remove('visible');
    });
}

// --- RANGOS DE NIVEL (10 insignias SVG flat estilo Arcade) ---
function obtenerRangoNivel(nivel) {
    const n = Math.max(1, parseInt(nivel, 10) || 1);
    if (n <= 2) return { nombre: 'Bronce', svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#cd7f32" stroke="#6e3f10" stroke-width="1.8"/><circle cx="12" cy="12" r="5.5" fill="#e6a766" stroke="#8a4f16" stroke-width="1.2"/></svg>` };
    if (n <= 4) return { nombre: 'Cobre', svg: `<svg viewBox="0 0 24 24"><path d="M12 2.5L20 6v6c0 4.8-3.4 8.3-8 9.8C7.4 20.3 4 16.8 4 12V6z" fill="#e07a3c" stroke="#78350f" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11.5" r="3" fill="#ffd2a6"/></svg>` };
    if (n <= 7) return { nombre: 'Plata', svg: `<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17l-5.8 3.1 1.1-6.5L2.6 9l6.5-.9z" fill="#dce3ea" stroke="#5a6b7c" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 5.4l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 13.6z" fill="#ffffff" fill-opacity="0.7"/></svg>` };
    if (n <= 10) return { nombre: 'Oro', svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#ffd84d" stroke="#9c640c" stroke-width="1.8"/><circle cx="12" cy="12" r="5.8" fill="#fffaf0" stroke="#c98714" stroke-width="1.2"/><text x="12" y="15" text-anchor="middle" font-family="Arial" font-weight="900" font-size="8.5" fill="#7d4c0e">B</text></svg>` };
    if (n <= 14) return { nombre: 'Rubí', svg: `<svg viewBox="0 0 24 24"><path d="M7.5 3.5h9l5 6L12 21 2.5 9.5z" fill="#e74c3c" stroke="#78281f" stroke-width="1.7" stroke-linejoin="round"/><path d="M7.5 3.5L12 9.5l4.5-6M2.5 9.5h19" fill="none" stroke="#ff9e92" stroke-width="1.2"/></svg>` };
    if (n <= 19) return { nombre: 'Zafiro', svg: `<svg viewBox="0 0 24 24"><path d="M12 2.2L20.2 6v6.2c0 5-3.5 8.5-8.2 10-4.7-1.5-8.2-5-8.2-10V6z" fill="#2e86de" stroke="#154360" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6l4.2 5.5L12 17l-4.2-5.5z" fill="#74b9ff" stroke="#154360" stroke-width="1.1"/></svg>` };
    if (n <= 25) return { nombre: 'Esmeralda', svg: `<svg viewBox="0 0 24 24"><path d="M12 2L20.5 12 12 22 3.5 12z" fill="#2ecc71" stroke="#145a32" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 5.5L17 12l-5 6.5L7 12z" fill="#a3f7bf" fill-opacity="0.7"/></svg>` };
    if (n <= 32) return { nombre: 'Amatista', svg: `<svg viewBox="0 0 24 24"><path d="M12 2.5l3 3.5-3 3.5-3-3.5z" fill="#9b59b6" stroke="#4a235a" stroke-width="1.4"/><path d="M12 9.5v11.5M9 12.5h6M9.5 21h5" stroke="#d4943a" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="6" r="1.3" fill="#e8daef"/></svg>` };
    if (n <= 40) return { nombre: 'Legendario', svg: `<svg viewBox="0 0 24 24"><path d="M3 18h18l-1.8-9.5L15 12.5 12 5.5l-3 7-4.2-4z" fill="#ffd84d" stroke="#8c5206" stroke-width="1.6" stroke-linejoin="round"/><rect x="4" y="18" width="16" height="3" rx="1.2" fill="#e39a16" stroke="#8c5206" stroke-width="1.3"/><circle cx="12" cy="14" r="1.4" fill="#e74c3c"/></svg>` };
    return { nombre: 'Mítico', svg: `<svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="#ffd84d" stroke="#8c5206" stroke-width="1.6"/><path d="M7 6H4.5a2 2 0 0 0 2 3.5H7M17 6h2.5a2 2 0 0 1-2 3.5H17" fill="none" stroke="#c98714" stroke-width="1.6"/><path d="M12 14v4M8.5 20.5h7" stroke="#8c5206" stroke-width="2" stroke-linecap="round"/><path d="M12 6.2l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z" fill="#fffaf0"/></svg>` };
}

(function inicializarModalPrivacidad() {
    const modal = document.getElementById('modalPrivacidad');
    const btnAbrir = document.getElementById('btnAbrirPrivacidad');
    const btnCerrar = document.getElementById('btnCerrarPrivacidad');
    const btnCerrarX = document.getElementById('btnCerrarPrivacidadX');
    if (btnAbrir && modal) btnAbrir.addEventListener('click', () => modal.classList.add('visible'));
    if (btnCerrar && modal) btnCerrar.addEventListener('click', () => modal.classList.remove('visible'));
    if (btnCerrarX && modal) btnCerrarX.addEventListener('click', () => modal.classList.remove('visible'));
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('visible'); });
})();

// --- DIÁLOGO REUTILIZABLE ARCADE (reemplaza alert() y confirm() nativos) ---
window._dialogoArcadeCallbacks = null;
window._pendingKickPlayerId = null;

function _cerrarDialogoArcade(ejecutarTipo = null) {
    const modal = document.getElementById('modalDialogoArcade');
    const cbs = window._dialogoArcadeCallbacks;
    window._dialogoArcadeCallbacks = null;
    window._pendingKickPlayerId = null;
    if (modal) modal.classList.remove('visible');
    if (cbs) {
        if (ejecutarTipo === 'ok' && typeof cbs.onOk === 'function') cbs.onOk();
        if (ejecutarTipo === 'cancel' && typeof cbs.onCancel === 'function') cbs.onCancel();
    }
}

function mostrarAvisoArcade(mensaje, onOk = null, titulo = 'AVISO') {
    const modal = document.getElementById('modalDialogoArcade');
    const elTitulo = document.getElementById('tituloDialogoArcade');
    const elTexto = document.getElementById('textoDialogoArcade');
    const btnCancel = document.getElementById('btnDialogoCancelar');
    const btnOk = document.getElementById('btnDialogoAceptar');
    if (!modal || !elTexto || !btnOk) {
        if (typeof onOk === 'function') onOk();
        return;
    }
    if (elTitulo) elTitulo.textContent = titulo;
    elTexto.textContent = String(mensaje || '');
    if (btnCancel) btnCancel.classList.add('oculto');
    btnOk.textContent = 'Aceptar';
    btnOk.className = 'btn-arcade btn-arcade-verde';
    window._pendingKickPlayerId = null;
    window._dialogoArcadeCallbacks = { onOk, onCancel: null, esConfirm: false };
    modal.classList.add('visible');
}

function mostrarConfirmArcade(mensaje, onConfirm, opciones = {}) {
    const modal = document.getElementById('modalDialogoArcade');
    const elTitulo = document.getElementById('tituloDialogoArcade');
    const elTexto = document.getElementById('textoDialogoArcade');
    const btnCancel = document.getElementById('btnDialogoCancelar');
    const btnOk = document.getElementById('btnDialogoAceptar');
    if (!modal || !elTexto || !btnOk) return;

    if (elTitulo) elTitulo.textContent = opciones.titulo || 'CONFIRMAR';
    elTexto.textContent = String(mensaje || '');
    if (btnCancel) {
        btnCancel.textContent = opciones.textoCancelar || 'Cancelar';
        btnCancel.classList.remove('oculto');
    }
    btnOk.textContent = opciones.textoOk || 'Confirmar';
    btnOk.className = `btn-arcade ${opciones.claseOk || 'btn-arcade-rojo'}`;
    window._pendingKickPlayerId = opciones.esKickPlayerId || null;
    window._dialogoArcadeCallbacks = {
        onOk: onConfirm,
        onCancel: opciones.onCancel || null,
        esConfirm: true
    };
    modal.classList.add('visible');
}

(function inicializarDialogoArcade() {
    const modal = document.getElementById('modalDialogoArcade');
    const btnCancel = document.getElementById('btnDialogoCancelar');
    const btnOk = document.getElementById('btnDialogoAceptar');
    if (btnOk) btnOk.addEventListener('click', () => _cerrarDialogoArcade('ok'));
    if (btnCancel) btnCancel.addEventListener('click', () => _cerrarDialogoArcade('cancel'));
    if (modal) {
        modal.addEventListener('click', e => {
            if (e.target === modal) {
                const esConfirm = window._dialogoArcadeCallbacks && window._dialogoArcadeCallbacks.esConfirm;
                _cerrarDialogoArcade(esConfirm ? 'cancel' : 'ok');
            }
        });
    }
})();

function cambiarPantalla(idSiguientePantalla) {
    ocultarCargando();
    cerrarModalesSecundarios();
    document.querySelectorAll('.pantalla').forEach(p => {
        p.classList.remove('activa');
    });
    const el = document.getElementById(idSiguientePantalla);
    if (el) el.classList.add('activa');

    if (idSiguientePantalla === 'pantalla-bienvenida') {
        liberarWakeLock();
        if (typeof SoundFX !== 'undefined' && SoundFX.startHomeMusic) SoundFX.startHomeMusic();
    } else {
        solicitarWakeLock();
        if (typeof SoundFX !== 'undefined' && SoundFX.stopHomeMusic) SoundFX.stopHomeMusic(0);
    }
}

// --- TEMAS / MARCOS DE CARTÓN DESBLOQUEABLES POR NIVEL ---
const TEMAS_CARTON = [
    { id: 'clasico',   nombre: 'Clásico',   nivel: 1,  swatch: 'linear-gradient(135deg,#f5b82e,#fff3cc)' },
    { id: 'cielo',     nombre: 'Cielo',     nivel: 5,  swatch: 'linear-gradient(135deg,#38bdf8,#e0f2fe)' },
    { id: 'lavanda',   nombre: 'Lavanda',   nivel: 10, swatch: 'linear-gradient(135deg,#a78bfa,#f3e8ff)' },
    { id: 'esmeralda', nombre: 'Esmeralda', nivel: 15, swatch: 'linear-gradient(135deg,#10b981,#d1fae5)' },
    { id: 'oro',       nombre: 'Oro Real',  nivel: 25, swatch: 'linear-gradient(135deg,#f59e0b,#fef3c7)' }
];

function aplicarTemaCarton(temaId) {
    const id = TEMAS_CARTON.some(t => t.id === temaId) ? temaId : 'clasico';
    localStorage.setItem('bingoTemaCarton', id);
    TEMAS_CARTON.forEach(t => document.body.classList.remove(`tema-carton-${t.id}`));
    document.body.classList.add(`tema-carton-${id}`);
}
aplicarTemaCarton(localStorage.getItem('bingoTemaCarton') || 'clasico');

// --- VOZ TTS (con desbloqueo y fix para Safari iPhone) ---
let ttsTimer = null;
let ttsUnlocked = false;

function cargarVoz() {
    if (!synth) return;
    const voces = synth.getVoices();
    if (!voces || voces.length === 0) return;
    vozSeleccionada = voces.find(v => v.lang === 'es-MX' || v.lang === 'es_MX')
        || voces.find(v => v.lang === 'es-US' || v.lang === 'es_US')
        || voces.find(v => v.lang === 'es-ES' || v.lang === 'es_ES')
        || voces.find(v => (v.lang || '').toLowerCase().startsWith('es'));
}

cargarVoz();
if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = cargarVoz;

// Desbloqueo real de speechSynthesis en iOS Safari con el primer toque del dedo
document.addEventListener('pointerdown', () => {
    if (ttsUnlocked || !synth) return;
    ttsUnlocked = true;
    try {
        cargarVoz();
        const sil = new SpeechSynthesisUtterance(' ');
        sil.volume = 0;
        sil.rate = 2;
        if (vozSeleccionada) sil.voice = vozSeleccionada;
        synth.speak(sil);
    } catch (e) {}
}, { passive: true, once: true });

function hablar(texto) {
    if (vozMuteada || !synth || (typeof isPlayingQueue !== 'undefined' && isPlayingQueue)) return;
    try {
        if (!vozSeleccionada) cargarVoz();
        if (synth.paused) synth.resume();
        if (ttsTimer) { clearTimeout(ttsTimer); ttsTimer = null; }
        if (synth.speaking || synth.pending) {
            synth.cancel();
        }
        // Delay breve evita el bug de iOS WebKit donde cancel() borra el speak() inmediato
        ttsTimer = setTimeout(() => {
            ttsTimer = null;
            if (vozMuteada) return;
            try {
                const anuncio = new SpeechSynthesisUtterance(String(texto));
                if (vozSeleccionada) {
                    anuncio.voice = vozSeleccionada;
                    anuncio.lang = vozSeleccionada.lang;
                } else {
                    anuncio.lang = 'es-MX';
                }
                anuncio.rate = 0.96;
                synth.speak(anuncio);
            } catch (e) {}
        }, 55);
    } catch (e) {}
}

if (typeof configurarBotonesAjustes === 'function') configurarBotonesAjustes();

function cargarPreferenciasSonido() {
    const savedVoz = localStorage.getItem('bingoVozMute');
    const savedFX = localStorage.getItem('bingoFXMute');
    vozMuteada = (savedVoz === 'true');
    efectosMuteados = (savedFX === 'true');

    if (typeof SoundFX !== 'undefined') SoundFX.setMute(efectosMuteados);

    const vozActivada = !vozMuteada;
    const fxActivado = !efectosMuteados;
    if (checkVozJugador) checkVozJugador.checked = vozActivada;
    if (checkEfectosJugador) checkEfectosJugador.checked = fxActivado;
    if (checkAutoPlayJugador) checkAutoPlayJugador.checked = autoPlayAudio;
    if (checkVozAnfitrion) checkVozAnfitrion.checked = vozActivada;
    if (checkEfectosAnfitrion) checkEfectosAnfitrion.checked = fxActivado;
    if (checkAutoPlayAnfitrion) checkAutoPlayAnfitrion.checked = autoPlayAudio;
}

function actualizarPreferencias(tipo, estadoActivado) {
    if (tipo === 'voz') {
        vozMuteada = !estadoActivado;
        localStorage.setItem('bingoVozMute', vozMuteada);
        if (checkVozJugador) checkVozJugador.checked = estadoActivado;
        if (checkVozAnfitrion) checkVozAnfitrion.checked = estadoActivado;
        if (vozMuteada && synth) synth.cancel();
    } else if (tipo === 'fx') {
        efectosMuteados = !estadoActivado;
        localStorage.setItem('bingoFXMute', efectosMuteados);
        if (typeof SoundFX !== 'undefined') SoundFX.setMute(efectosMuteados);
        if (checkEfectosJugador) checkEfectosJugador.checked = estadoActivado;
        if (checkEfectosAnfitrion) checkEfectosAnfitrion.checked = estadoActivado;
    } else if (tipo === 'autoplay') {
        autoPlayAudio = estadoActivado;
        if (checkAutoPlayJugador) checkAutoPlayJugador.checked = autoPlayAudio;
        if (checkAutoPlayAnfitrion) checkAutoPlayAnfitrion.checked = autoPlayAudio;
    }
}

cargarPreferenciasSonido();

if (checkVozJugador) checkVozJugador.addEventListener('change', e => actualizarPreferencias('voz', e.target.checked));
if (checkEfectosJugador) checkEfectosJugador.addEventListener('change', e => actualizarPreferencias('fx', e.target.checked));
if (checkVozAnfitrion) checkVozAnfitrion.addEventListener('change', e => actualizarPreferencias('voz', e.target.checked));
if (checkEfectosAnfitrion) checkEfectosAnfitrion.addEventListener('change', e => actualizarPreferencias('fx', e.target.checked));
if (checkAutoPlayJugador) checkAutoPlayJugador.addEventListener('change', e => actualizarPreferencias('autoplay', e.target.checked));
if (checkAutoPlayAnfitrion) checkAutoPlayAnfitrion.addEventListener('change', e => actualizarPreferencias('autoplay', e.target.checked));

function mostrarErrorFlotante(elementoError, mensaje, limpiar = false) {
    if (!elementoError) return;
    if (limpiar || mensaje === '') {
        elementoError.textContent = '';
        elementoError.classList.add('oculto');
        return;
    }
    elementoError.textContent = mensaje;
    elementoError.classList.remove('oculto');
    setTimeout(() => mostrarErrorFlotante(elementoError, '', true), 5000);
}

function salirDelJuegoTotalmente() {
    mostrarConfirmArcade(
        '¿Seguro que quieres salir de la sala?',
        () => {
            if (typeof mostrarCargando === 'function') mostrarCargando('Saliendo...');
            socket.emit('abandonarPartida');
            // Si es invitado, limpiar su ID temporal; si está logueado, conservar su sesión y perfil
            if (!usuarioLogueadoNombre) {
                localStorage.removeItem(PLAYER_ID_KEY);
            }
            location.reload();
        },
        { titulo: 'SALIR', textoOk: 'Sí, salir', claseOk: 'btn-arcade-rojo' }
    );
}

function limpiarJuegoLocal(borrarMemoria = true) {
    if (typeof SoundFX !== 'undefined' && SoundFX.stopAllLoops) SoundFX.stopAllLoops(0.1);
    if (cartillaJugador) cartillaJugador.innerHTML = '';
    if (cartillaHostContainer) cartillaHostContainer.innerHTML = '';
    if (tableroControlAnfitrion) tableroControlAnfitrion.innerHTML = '';
    if (historialContenedor) historialContenedor.innerHTML = '<span>Esperando...</span>';

    const chatLogLobby = document.getElementById('chatLogLobby');
    const chatLogJugador = document.getElementById('chatLogJugador');
    const chatLogHost = document.getElementById('chatLogHost');
    if (chatLogLobby) chatLogLobby.innerHTML = '';
    if (chatLogJugador) chatLogJugador.innerHTML = '';
    if (chatLogHost) chatLogHost.innerHTML = '';

    if (borrarMemoria) {
        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) localStorage.removeItem(`bingoMarks-${playerId}`);
        misMarcas = [];
    }
    if (typeof detenerCronometro === 'function') detenerCronometro();
    if (temporizadorSorteo) { clearInterval(temporizadorSorteo); temporizadorSorteo = null; }
    if (checkAutomatico) checkAutomatico.checked = false;
    if (inputIntervalo) inputIntervalo.disabled = false;

    [btnCantarBingo, btnCantarBingoHost].forEach(btn => {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '¡CANTAR BINGO!';
            btn.style.backgroundColor = '';
            btn.style.color = '';
            btn.classList.remove('bingo-falso');
        }
    });
    if (btnSortearFicha) btnSortearFicha.disabled = false;
    if (panelCartillaHost) panelCartillaHost.classList.remove('abierto');
    if (typeof HostUI !== 'undefined' && HostUI.resetearInterfaz) HostUI.resetearInterfaz();
}

// Banner de reconexión global
const bannerConexion = document.getElementById('bannerConexion');
socket.on('disconnect', () => {
    if (bannerConexion) bannerConexion.classList.remove('oculto');
});
socket.on('connect_error', () => {
    if (bannerConexion) bannerConexion.classList.remove('oculto');
});
socket.on('connect', () => {
    if (bannerConexion) bannerConexion.classList.add('oculto');
});
