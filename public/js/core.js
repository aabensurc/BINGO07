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

function cerrarModalesSecundarios() {
    window._pendingKickPlayerId = null;
    window._dialogoArcadeCallbacks = null;
    ['modalChatArcade', 'modalAjustesArcade', 'modalTablero75', 'modalGestionJugadores', 'modalGestorCartones', 'modalPatronArcade', 'modalApuestaArcade', 'modalFrasesRapidas', 'modalCambiarSala', 'modalInfoSala', 'modalDialogoArcade'].forEach(id => {
        const m = document.getElementById(id);
        if (m) m.classList.remove('visible');
    });
}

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
    } else {
        solicitarWakeLock();
    }
}

// --- VOZ TTS ---
function cargarVoz() {
    if (!synth) return;
    const voces = synth.getVoices();
    vozSeleccionada = voces.find(v => v.lang === 'es-US' || v.lang === 'es_US');
    if (!vozSeleccionada) vozSeleccionada = voces.find(v => v.lang === 'es-ES' || v.lang === 'es_ES');
    if (!vozSeleccionada) vozSeleccionada = voces.find(v => v.lang.startsWith('es'));
}

cargarVoz();
if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = cargarVoz;

function hablar(texto) {
    if (vozMuteada || !synth || (typeof isPlayingQueue !== 'undefined' && isPlayingQueue)) return;
    synth.cancel();
    const anuncio = new SpeechSynthesisUtterance(texto);
    if (vozSeleccionada) {
        anuncio.voice = vozSeleccionada;
        anuncio.lang = vozSeleccionada.lang;
    } else {
        anuncio.lang = 'es-ES';
    }
    anuncio.rate = 0.95;
    synth.speak(anuncio);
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
