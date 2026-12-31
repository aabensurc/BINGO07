const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    maxHttpBufferSize: 2 * 1024 * 1024 // 2 MB para audios y avatares comprimidos
});

const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

function construirDatosPerfilJugador(playerId) {
    const perfil = db.getUserProfile(playerId);
    if (!perfil) {
        return {
            avatar: null,
            nivel: 1,
            xp: 0,
            victorias: 0,
            saldo: 0.00,
            logros: []
        };
    }
    return {
        avatar: perfil.avatar,
        nivel: perfil.nivel,
        xp: perfil.xp,
        victorias: perfil.victorias,
        saldo: perfil.saldo,
        logros: perfil.logros
    };
}

// --- LÓGICA DEL JUEGO ---

// Switch reversible: cambia a true cuando quieras habilitar chat de voz en salas públicas
const PERMITIR_AUDIO_EN_SALAS_PUBLICAS = false;
const MAX_JUGADORES_GLOBAL = 30;
const DEFAULT_MAX_JUGADORES = 20;
const INACTIVIDAD_AVISO_MS = 45000;   // Aviso a los 45 s
const INACTIVIDAD_AUTO_MS = 60000;    // Auto-sorteo a los 60 s

function obtenerSiguienteNumeroSala() {
    const usados = new Set(Object.values(partidas).map(p => Number(p.numeroSala)).filter(n => n > 0));
    let n = 1;
    while (usados.has(n)) n++;
    return n;
}

function formatearNumSala(n) {
    return String(n || 0).padStart(3, '0');
}

const partidas = {};
const spamControl = new Map(); // socket.id -> { lastMsgAt, msgTimes[], lastMsgText, lastAudioAt, badCodeTimes[] }
const activeSessionSockets = new Map(); // playerId -> socket.id

function registrarSesionUnica(socket, playerId) {
    if (!playerId || !socket) return;
    const oldSocketId = activeSessionSockets.get(playerId);
    if (oldSocketId && oldSocketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(oldSocketId);
        if (oldSocket && oldSocket.connected) {
            for (const r of Array.from(oldSocket.rooms)) {
                if (r !== oldSocket.id) oldSocket.leave(r);
            }
            oldSocket.emit('sesionDesplazada', 'Tu cuenta se abrió en otro dispositivo o pestaña.');
        }
    }
    activeSessionSockets.set(playerId, socket.id);
}

function obtenerEstadoSpam(socketId) {
    if (!spamControl.has(socketId)) {
        spamControl.set(socketId, { lastMsgAt: 0, msgTimes: [], lastMsgText: '', lastAudioAt: 0, badCodeTimes: [] });
    }
    return spamControl.get(socketId);
}

function construirListaSalas() {
    return Object.values(partidas).map(p => {
        const host = p.jugadores.find(j => j.esAnfitrion);
        return {
            numeroSala: p.numeroSala || 0,
            nombreSala: p.nombreSala || `Sala #${p.numeroSala || 0}`,
            anfitrion: host ? host.nombre : 'Anfitrión',
            jugadoresCount: p.jugadores.length,
            maxJugadores: p.maxJugadores || DEFAULT_MAX_JUGADORES,
            enJuego: !!p.juegoIniciado,
            permitirIngresoEnJuego: p.permitirIngresoEnJuego !== false,
            esPublica: !!p.esPublica,
            patronTexto: NOMBRES_PATRONES[p.patronJuego] || 'Línea Simple'
        };
    });
}

function resolverSalaDestino({ numeroSala, clave }) {
    if (numeroSala !== undefined && numeroSala !== null && numeroSala !== '') {
        const num = parseInt(numeroSala, 10);
        const foundKey = Object.keys(partidas).find(k => partidas[k].numeroSala === num);
        if (foundKey) return { clave: foundKey, partida: partidas[foundKey] };
    }
    const clean = clave ? String(clave).trim().toUpperCase() : '';
    if (clean && partidas[clean]) return { clave: clean, partida: partidas[clean] };
    if (clean) {
        const byNum = Object.keys(partidas).find(k => String(partidas[k].numeroSala) === clean);
        if (byNum) return { clave: byNum, partida: partidas[byNum] };
    }
    return { clave: null, partida: null };
}

function sacarJugadorDeOtrasSalas(socket, playerId, claveDestino) {
    let hubocambios = false;
    for (const k of Object.keys(partidas)) {
        if (k === claveDestino) continue;
        const p = partidas[k];
        const idx = p.jugadores.findIndex(j => j.id === socket.id || (playerId && j.playerId === playerId));
        if (idx === -1) continue;
        hubocambios = true;
        const j = p.jugadores[idx];
        socket.leave(k);
        if (j.esAnfitrion) {
            limpiarTimersAutoRespaldo(p);
            if (p.cierreTimer) { clearTimeout(p.cierreTimer); p.cierreTimer = null; }
            io.to(k).emit('errorJuego', `El anfitrión (${j.nombre}) ha cerrado la sala.`);
            delete partidas[k];
        } else {
            p.jugadores.splice(idx, 1);
            if (p.listosSet) p.listosSet.delete(j.playerId);
            if (p.listosLobbySet) p.listosLobbySet.delete(j.playerId);
            if (p.jugadores.length === 0) {
                limpiarTimersAutoRespaldo(p);
                if (p.cierreTimer) { clearTimeout(p.cierreTimer); p.cierreTimer = null; }
                delete partidas[k];
            } else {
                enviarMensajeSistema(k, `${j.nombre} salió de la sala.`, 'evento');
                actualizarLobby(k, { tipo: 'leave', jugador: j.nombre });
            }
        }
    }
    if (hubocambios) emitirListaSalas();
}

function emitirListaSalas() {
    io.emit('listaSalasActualizada', { salas: construirListaSalas() });
}

const NOMBRES_PATRONES = {
    linea: "Línea Simple",
    carton_lleno: "Cartón Lleno",
    cuadrado: "Cuadrado (Marco)",
    letra_l: "Letra L",
    l_invertida: "L Invertida",
    letra_x: "Letra X (Aspa)",
    cruz_mas: "Cruz (+)",
    letra_t: "Letra T",
    letra_u: "Letra U",
    letra_h: "Letra H",
    letra_z: "Letra Z",
    letra_c: "Letra C",
    letra_i: "Letra I",
    diamante: "Diamante",
    diagonal_backslash: "Diagonal (\\)",
    diagonal_slash: "Diagonal (/)",
    columna_b: "Columna B",
    columna_i: "Columna I",
    columna_n: "Columna N",
    columna_g: "Columna G",
    columna_o: "Columna O"
};

// --- Funciones de Partida ---

function generarClave() {
    let clave = '';
    const chars = 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789';
    do {
        clave = '';
        for (let i = 0; i < 4; i++) {
            clave += chars.charAt(Math.floor(Math.random() * chars.length));
        }
    } while (partidas[clave]);
    return clave;
}

// ¡NUEVO! Genera un "Pase VIP" (playerId)
function generarPlayerId() {
    return crypto.randomUUID();
}

function emitirEstadoListos(clave) {
    const partida = partidas[clave];
    if (!partida) return;
    if (!partida.listosSet) partida.listosSet = new Set();
    const noHost = partida.jugadores.filter(j => !j.esAnfitrion);
    const listosCount = noHost.filter(j => partida.listosSet.has(j.playerId)).length;
    const restantes = Math.max(0, noHost.length - listosCount);
    io.to(clave).emit('estadoListos', {
        restantes,
        total: noHost.length,
        listos: listosCount
    });
}

function emitirEstadoListosLobby(clave) {
    const partida = partidas[clave];
    if (!partida) return;
    if (!partida.listosLobbySet) partida.listosLobbySet = new Set();
    const noHost = partida.jugadores.filter(j => !j.esAnfitrion);
    const listosCount = noHost.filter(j => partida.listosLobbySet.has(j.playerId)).length;
    io.to(clave).emit('estadoListosLobby', {
        listos: listosCount,
        total: noHost.length
    });
}

function actualizarLobby(clave, eventoInfo = null) {
    if (partidas[clave]) {
        // Ordenamos por victorias (Descendente: el que más gana arriba)
        const jugadoresOrdenados = [...partidas[clave].jugadores].sort((a, b) => b.victorias - a.victorias);

        // Mapeamos incluyendo los nuevos campos
        const listaData = jugadoresOrdenados.map(j => ({
            nombre: j.nombre,
            esAnfitrion: j.esAnfitrion,
            victorias: j.victorias || 0, // Evita undefined
            saldo: j.saldo || 0.00,       // Evita undefined
            estado: j.estado,
            playerId: j.playerId,
            avatar: j.avatar || null,
            nivel: j.nivel || 1,
            logros: j.logros || []
        }));

        const expulsadosLista = partidas[clave].expulsados
            ? Array.from(partidas[clave].expulsados.entries()).map(([playerId, info]) => ({
                playerId,
                nombre: info.nombre || 'Jugador',
                avatar: info.avatar || null
            }))
            : [];

        io.to(clave).emit('actualizarLobby', {
            jugadores: listaData,
            expulsados: expulsadosLista,
            eventoInfo: eventoInfo,
            numeroSala: partidas[clave].numeroSala || 0,
            nombreSala: partidas[clave].nombreSala || `Sala #${partidas[clave].numeroSala || 0}`,
            esPublica: !!partidas[clave].esPublica,
            vozHabilitada: partidas[clave].vozHabilitada !== false,
            maxJugadores: partidas[clave].maxJugadores || DEFAULT_MAX_JUGADORES,
            permitirIngresoEnJuego: partidas[clave].permitirIngresoEnJuego !== false
        });
        if (partidas[clave].juegoIniciado) emitirEstadoListos(clave);
        else emitirEstadoListosLobby(clave);
        emitirListaSalas();
    }
}

function enviarMensajeSistema(clave, mensaje, tipo = 'sistema', nombreUsuario = null) {
    if (partidas[clave]) {
        io.to(clave).emit('systemLog', {
            msg: mensaje,
            type: tipo,
            nombre: nombreUsuario // Usado para mensajes de chat de usuario
        });
    }
}

function detenerShakeSala(clave) {
    const p = partidas[clave];
    if (!p) return;
    if (p.shakeSafetyTimer) {
        clearTimeout(p.shakeSafetyTimer);
        p.shakeSafetyTimer = null;
    }
    if (p.agitandoActivo) {
        p.agitandoActivo = false;
        io.to(clave).emit('agitandoBolillas', { activo: false });
    }
}

// --- AUTO-SORTEO DE RESPALDO POR INACTIVIDAD DEL ANFITRIÓN ---
function limpiarTimersAutoRespaldo(partida) {
    if (!partida) return;
    if (partida.avisoInactividadTimer) {
        clearTimeout(partida.avisoInactividadTimer);
        partida.avisoInactividadTimer = null;
    }
    if (partida.autoRespaldoTimer) {
        clearTimeout(partida.autoRespaldoTimer);
        partida.autoRespaldoTimer = null;
    }
    if (partida.autoRespaldoInterval) {
        clearInterval(partida.autoRespaldoInterval);
        partida.autoRespaldoInterval = null;
    }
    partida.avisoInactividadActivo = false;
    partida.autoRespaldoActivo = false;
}

function ejecutarSorteoBolilla(clave, desdeRespaldo = false) {
    const partida = partidas[clave];
    if (!partida || !partida.juegoIniciado || partida.cierreEnCurso) {
        if (partida) limpiarTimersAutoRespaldo(partida);
        return false;
    }
    if (partida.bombo.length === 0) {
        limpiarTimersAutoRespaldo(partida);
        if (!desdeRespaldo && partida.anfitrionId) {
            io.to(partida.anfitrionId).emit('errorJuego', '¡Se acabaron las fichas del bombo!');
        } else {
            enviarMensajeSistema(clave, '¡Se acabaron las fichas del bombo!', 'alerta');
        }
        return false;
    }

    const ficha = partida.bombo.pop();
    partida.fichasSorteadasSet.add(ficha.numero);
    partida.fichasHistorial.push(ficha);
    partida.ultimaActividad = Date.now();
    if (partida.listosSet) partida.listosSet.clear();
    else partida.listosSet = new Set();

    console.log(`Partida ${clave}: Salió ${ficha.ficha}${desdeRespaldo ? ' (auto-respaldo)' : ''}`);
    io.to(clave).emit('fichaAnunciada', { ficha: ficha });
    emitirEstadoListos(clave);
    return true;
}

function activarAutoRespaldo(clave) {
    const partida = partidas[clave];
    if (!partida || !partida.juegoIniciado || partida.cierreEnCurso || partida.bombo.length === 0) {
        if (partida) limpiarTimersAutoRespaldo(partida);
        return;
    }
    limpiarTimersAutoRespaldo(partida);
    partida.autoRespaldoActivo = true;
    const segs = Math.max(4, Math.min(30, parseInt(partida.intervaloAutoSeg, 10) || 7));
    enviarMensajeSistema(clave, `Auto-sorteo activado por ausencia del anfitrión (cada ${segs} s).`, 'alerta');
    console.log(`Partida ${clave}: Auto-sorteo de respaldo activado cada ${segs}s.`);
    if (partida.anfitrionId) {
        io.to(partida.anfitrionId).emit('autoRespaldoActivado');
    }

    ejecutarSorteoBolilla(clave, true);
    if (!partida.juegoIniciado || partida.cierreEnCurso || partida.bombo.length === 0) {
        limpiarTimersAutoRespaldo(partida);
        return;
    }
    partida.autoRespaldoInterval = setInterval(() => {
        if (!partidas[clave] || !partidas[clave].juegoIniciado || partidas[clave].cierreEnCurso) {
            limpiarTimersAutoRespaldo(partidas[clave]);
            return;
        }
        ejecutarSorteoBolilla(clave, true);
    }, segs * 1000);
}

function reiniciarWatchdogHost(clave) {
    const partida = partidas[clave];
    if (!partida) return;
    if (partida.avisoInactividadTimer) {
        clearTimeout(partida.avisoInactividadTimer);
        partida.avisoInactividadTimer = null;
    }
    if (partida.autoRespaldoTimer) {
        clearTimeout(partida.autoRespaldoTimer);
        partida.autoRespaldoTimer = null;
    }
    partida.avisoInactividadActivo = false;

    if (!partida.juegoIniciado || partida.cierreEnCurso || partida.bombo.length === 0 || partida.autoRespaldoActivo) {
        return;
    }

    partida.avisoInactividadTimer = setTimeout(() => {
        const p = partidas[clave];
        if (!p || !p.juegoIniciado || p.cierreEnCurso || p.bombo.length === 0 || p.autoRespaldoActivo) return;
        p.avisoInactividadActivo = true;
        enviarMensajeSistema(clave, 'Anfitrión inactivo… auto-sorteo en 15 s.', 'alerta');
        if (p.anfitrionId) {
            io.to(p.anfitrionId).emit('avisoInactividadHost', { segundos: 15 });
        }
    }, INACTIVIDAD_AVISO_MS);

    partida.autoRespaldoTimer = setTimeout(() => {
        activarAutoRespaldo(clave);
    }, INACTIVIDAD_AUTO_MS);
}

function generarNumeroColumna(columna, numerosUsados) {
    const rangos = [
        { min: 1, max: 15 },  // B
        { min: 16, max: 30 }, // I
        { min: 31, max: 45 }, // N
        { min: 46, max: 60 }, // G
        { min: 61, max: 75 }  // O
    ];
    const { min, max } = rangos[columna];
    let numero;
    do {
        numero = crypto.randomInt(min, max + 1);
    } while (numerosUsados.has(numero));
    numerosUsados.add(numero);
    return numero;
}

function generarCartilla() {
    let cartilla = Array(5).fill(null).map(() => Array(5).fill(0));
    let numerosUsados = new Set();

    for (let col = 0; col < 5; col++) {
        for (let fila = 0; fila < 5; fila++) {
            if (col === 2 && fila === 2) {
                cartilla[fila][col] = 'GRATIS';
                continue;
            }
            cartilla[fila][col] = generarNumeroColumna(col, numerosUsados);
        }
    }
    return cartilla;
}

function generarBombo() {
    let bombo = [];
    const letras = ['B', 'I', 'N', 'G', 'O'];
    const rangos = [
        { min: 1, max: 15 },
        { min: 16, max: 30 },
        { min: 31, max: 45 },
        { min: 46, max: 60 },
        { min: 61, max: 75 }
    ];

    letras.forEach((letra, index) => {
        const { min, max } = rangos[index];
        for (let i = min; i <= max; i++) {
            bombo.push({ letra: letra, numero: i, ficha: `${letra}${i}` });
        }
    });

    for (let i = bombo.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [bombo[i], bombo[j]] = [bombo[j], bombo[i]];
    }
    return bombo;
}

// ... (Funciones de verificación de Bingo - sin cambios) ...
function checkCelda(numeroDeCartilla, fichasSet) {
    if (numeroDeCartilla === 'GRATIS') return true;
    return fichasSet.has(numeroDeCartilla);
}

// --- VERIFICACIÓN DE BINGO MEJORADA (TODOS LOS PATRONES) ---
function verificarBingo(cartilla, patron, fichasSet) {

    // Helpers
    const getFilaCoords = (f) => Array.from({ length: 5 }, (_, c) => ({ r: f, c: c }));
    const getColCoords = (c) => Array.from({ length: 5 }, (_, r) => ({ r: r, c: c }));
    const checkCoords = (coords) => {
        const completo = coords.every(pos => {
            const val = cartilla[pos.r][pos.c];
            return val === 'GRATIS' || fichasSet.has(val);
        });
        return completo ? coords : null;
    };

    switch (patron) {
        // --- A. CLÁSICOS ---
        case 'linea':
            // Opción "Cualquier Línea": Gana con Horizontal, Vertical o Diagonal
            // 1. Chequear Filas (Horizontal)
            for (let f = 0; f < 5; f++) {
                const win = checkCoords(getFilaCoords(f));
                if (win) return win;
            }
            // 2. Chequear Columnas (Vertical)
            for (let c = 0; c < 5; c++) {
                const win = checkCoords(getColCoords(c));
                if (win) return win;
            }
            // 3. Chequear Diagonal 1 (\)
            const d1 = Array.from({ length: 5 }, (_, i) => ({ r: i, c: i }));
            const winD1 = checkCoords(d1);
            if (winD1) return winD1;
            // 4. Chequear Diagonal 2 (/)
            const d2 = Array.from({ length: 5 }, (_, i) => ({ r: i, c: 4 - i }));
            const winD2 = checkCoords(d2);
            if (winD2) return winD2;

            return null;

        case 'carton_lleno':
            const todas = [];
            for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) todas.push({ r, c });
            return checkCoords(todas);

        case 'cuadrado': // Borde exterior
            const coordsBordes = [];
            coordsBordes.push(...getFilaCoords(0)); // Fila arriba
            coordsBordes.push(...getFilaCoords(4)); // Fila abajo
            for (let i = 1; i < 4; i++) {
                coordsBordes.push({ r: i, c: 0 }); // Lado izq
                coordsBordes.push({ r: i, c: 4 }); // Lado der
            }
            return checkCoords(coordsBordes);

        // --- B. FORMAS Y LETRAS ---
        case 'letra_l': // Columna 0 + Fila 4 ( |_ )
            const l_col0 = getColCoords(0);
            const l_fila4 = getFilaCoords(4);
            // Unir y quitar duplicado esquina (4,0)
            const coordsL = [...l_col0, ...l_fila4.slice(1)];
            return checkCoords(coordsL);

        case 'l_invertida': // Columna 4 + Fila 4 ( _| )
            const li_col4 = getColCoords(4);
            const li_fila4 = getFilaCoords(4);
            // Unir y quitar duplicado esquina (4,4)
            const coordsLInv = [...li_col4, ...li_fila4.filter(p => p.c !== 4)];
            return checkCoords(coordsLInv);

        case 'letra_x': // Aspa ( X ) - Dos diagonales
            const d1_x = Array.from({ length: 5 }, (_, i) => ({ r: i, c: i }));
            const d2_x = Array.from({ length: 5 }, (_, i) => ({ r: i, c: 4 - i }));
            // Unir y quitar duplicado centro (2,2)
            const coordsX = [...d1_x, ...d2_x.filter(p => p.r !== 2)];
            return checkCoords(coordsX);

        case 'cruz_mas': // Cruz (+) - Columna N + Fila 3
            const col_central = getColCoords(2);
            const fila_central = getFilaCoords(2);
            // Unir y quitar duplicado centro (2,2)
            const coordsMas = [...col_central, ...fila_central.filter(p => p.c !== 2)];
            return checkCoords(coordsMas);

        case 'letra_t': // Fila superior + Columna N
            return checkCoords([...getFilaCoords(0), ...getColCoords(2).filter(p => p.r !== 0)]);

        case 'letra_u': // Columnas B y O + Fila inferior
            return checkCoords([
                ...getColCoords(0),
                ...getColCoords(4),
                ...getFilaCoords(4).filter(p => p.c !== 0 && p.c !== 4)
            ]);

        case 'letra_h': // Columnas B y O + Fila central
            return checkCoords([
                ...getColCoords(0),
                ...getColCoords(4),
                ...getFilaCoords(2).filter(p => p.c !== 0 && p.c !== 4)
            ]);

        case 'letra_z': // Fila superior + Diagonal (/) + Fila inferior
            return checkCoords([
                ...getFilaCoords(0),
                ...getFilaCoords(4),
                { r: 1, c: 3 }, { r: 2, c: 2 }, { r: 3, c: 1 }
            ]);

        case 'letra_c': // Fila superior + Columna B + Fila inferior
            return checkCoords([
                ...getFilaCoords(0),
                ...getFilaCoords(4),
                ...getColCoords(0).filter(p => p.r !== 0 && p.r !== 4)
            ]);

        case 'letra_i': // Fila superior + Columna N + Fila inferior
            return checkCoords([
                ...getFilaCoords(0),
                ...getFilaCoords(4),
                ...getColCoords(2).filter(p => p.r !== 0 && p.r !== 4)
            ]);

        case 'diamante': // Rombo exterior
            return checkCoords([
                { r: 0, c: 2 },
                { r: 1, c: 1 }, { r: 1, c: 3 },
                { r: 2, c: 0 }, { r: 2, c: 4 },
                { r: 3, c: 1 }, { r: 3, c: 3 },
                { r: 4, c: 2 }
            ]);

        // --- C. DIAGONALES ESPECÍFICAS ---
        case 'diagonal_backslash': // De Arriba-Izq a Abajo-Der (\)
            const dBack = Array.from({ length: 5 }, (_, i) => ({ r: i, c: i }));
            return checkCoords(dBack);

        case 'diagonal_slash': // De Abajo-Izq a Arriba-Der (/)
            const dSlash = Array.from({ length: 5 }, (_, i) => ({ r: i, c: 4 - i }));
            return checkCoords(dSlash);

        // --- D. VERTICALES ESPECÍFICAS ---
        case 'columna_b': return checkCoords(getColCoords(0));
        case 'columna_i': return checkCoords(getColCoords(1));
        case 'columna_n': return checkCoords(getColCoords(2));
        case 'columna_g': return checkCoords(getColCoords(3));
        case 'columna_o': return checkCoords(getColCoords(4));

        default:
            return null;
    }
}
// --- Fin de funciones de verificación ---


// server.js (Función MODIFICADA para descontar a perdedores)

function terminarJuego(clave) {
    const partida = partidas[clave];
    if (!partida || !partida.ganadoresTemp) return;

    if (partida.cierreTimer) {
        clearTimeout(partida.cierreTimer);
        partida.cierreTimer = null;
    }

    // 1. DATOS FINANCIEROS
    const cantidadJugadoresTotal = partida.jugadores.length; // Todos los que están en la sala
    const cantidadGanadores = partida.ganadoresTemp.length;
    const apuestaPorPersona = partida.montoApuesta || 0;

    // Pozo Bruto Total (Todo el dinero en la mesa)
    const pozoTotal = apuestaPorPersona * cantidadJugadoresTotal;

    // Lo que recibe cada ganador en total (Bruto)
    // Ej: Si hay 6 soles y 2 ganadores, cada uno recibe 3 soles.
    const premioBrutoPorGanador = cantidadGanadores > 0 ? (pozoTotal / cantidadGanadores) : 0;

    // 2. CALCULAR NETO (GANANCIA REAL O PÉRDIDA)
    // Ganador: Recibe su premio bruto MENOS lo que puso de su bolsillo.
    const gananciaNetaGanador = premioBrutoPorGanador - apuestaPorPersona;

    // Perdedor: Pierde exactamente lo que apostó.
    const perdidaPerdedor = apuestaPorPersona;

    // 3. APLICAR SALDOS A TODOS LOS JUGADORES (Ganadores y Perdedores)
    //    Y PREPARAR LISTAS PARA EL CLIENTE
    const listaNoGanadores = [];

    partida.jugadores.forEach(jugador => {
        // Verificamos si este jugador está en la lista de ganadores temporales
        const esGanador = partida.ganadoresTemp.some(g => g.id === jugador.id);

        if (esGanador) {
            // --- ES GANADOR ---
            jugador.victorias += 1;
            jugador.saldo += gananciaNetaGanador;
        } else {
            // --- ES PERDEDOR ---
            jugador.saldo -= perdidaPerdedor;

            // Agregamos a la lista de "No Ganadores" para enviar al cliente
            listaNoGanadores.push({
                nombre: jugador.nombre,
                cartilla: jugador.cartilla, // ENVIAMOS LA CARTILLA PARA QUE SE PUEDA VER
                esAnfitrion: jugador.esAnfitrion,
                avatar: jugador.avatar || null,
                nivel: jugador.nivel || 1
            });
        }

        const resDb = db.recordGameResult({
            playerId: jugador.playerId,
            won: esGanador,
            patron: partida.patronJuego
        });
        if (resDb && resDb.profile) {
            jugador.nivel = resDb.profile.nivel;
            jugador.xp = resDb.profile.xp;
            jugador.logros = resDb.profile.logros;
            jugador.victorias = resDb.profile.victorias;
            const s = io.sockets.sockets.get(jugador.id);
            if (s) {
                s.emit('perfilActualizado', {
                    profile: resDb.profile,
                    nuevosLogros: resDb.nuevosLogros,
                    catalogo: db.LOGROS_CATALOGO
                });
            }
            if (resDb.nuevosLogros && resDb.nuevosLogros.length > 0) {
                const nombres = resDb.nuevosLogros.map(l => `${l.icono} ${l.nombre}`).join(', ');
                enviarMensajeSistema(clave, `${jugador.nombre} desbloqueó: ${nombres}`, 'evento');
            }
        }
    });

    // 4. PREPARAR DATOS PARA EL CLIENTE
    const numerosSorteados = Array.from(partida.fichasSorteadasSet);

    // Enviamos resultados
    io.to(clave).emit('juegoTerminado', {
        listaGanadores: partida.ganadoresTemp,
        listaNoGanadores: listaNoGanadores, // NUEVO: Enviamos los que perdieron
        numerosSorteados: numerosSorteados,

        // Enviamos datos informativos para mostrar en el modal si quisieras
        premioGanado: gananciaNetaGanador,
        montoPerdido: perdidaPerdedor
    });

    // 5. RESET DE ESTADO DE LA PARTIDA
    limpiarTimersAutoRespaldo(partida);
    partida.juegoIniciado = false;
    partida.cierreEnCurso = false;
    partida.ganadoresTemp = null;
    partida.bombo = [];
    partida.fichasSorteadasSet.clear();
    partida.fichasHistorial = [];

    // Actualizamos el Lobby para que se vean los nuevos saldos y ranking
    actualizarLobby(clave);
}


// --- Lógica de Conexión ---
io.on('connection', (socket) => {
    console.log(`Nuevo cliente conectado: ${socket.id}`);

    // -- Evento: Login de Usuario --
    socket.on('loginUsuario', (datos) => {
        const { usuario, contrasena } = datos || {};
        const perfil = db.authenticateUser(usuario, contrasena);

        if (perfil) {
            registrarSesionUnica(socket, perfil.playerId);
            socket.emit('loginExitoso', {
                ...perfil,
                catalogo: db.LOGROS_CATALOGO
            });
            console.log(`[AUTH] Login exitoso para ${perfil.nombre} (${perfil.usuario})`);
        } else {
            socket.emit('loginError', 'Credenciales incorrectas. Inténtalo de nuevo.');
            console.log(`[AUTH] Intento de login fallido para usuario: ${usuario}`);
        }
    });

    // -- Evento: Registro de Nuevo Usuario --
    socket.on('registrarUsuario', (datos) => {
        const res = db.registerUser(datos || {});
        if (res.error) {
            socket.emit('registroError', res.error);
            return;
        }
        registrarSesionUnica(socket, res.user.playerId);
        socket.emit('loginExitoso', {
            ...res.user,
            catalogo: db.LOGROS_CATALOGO
        });
        console.log(`[AUTH] Nuevo usuario registrado: ${res.user.nombre} (${res.user.usuario})`);
    });

    // -- Evento: Obtener Perfil / Refrescar Stats --
    socket.on('obtenerPerfil', (datos) => {
        const { playerId } = datos || {};
        const perfil = db.getUserProfile(playerId);
        if (perfil) {
            socket.emit('perfilActualizado', {
                profile: perfil,
                nuevosLogros: [],
                catalogo: db.LOGROS_CATALOGO
            });
        }
    });

    // -- Evento: Actualizar Foto de Perfil (Avatar) --
    socket.on('actualizarAvatar', (datos) => {
        const { playerId, avatar } = datos || {};
        const res = db.updateUserAvatar(playerId, avatar);
        if (res.error) {
            socket.emit('avatarError', res.error);
            return;
        }
        socket.emit('perfilActualizado', {
            profile: res.user,
            nuevosLogros: [],
            catalogo: db.LOGROS_CATALOGO
        });
        // Actualizar avatar en cualquier partida activa donde esté este jugador
        for (const k in partidas) {
            const j = partidas[k].jugadores.find(p => p.playerId === playerId);
            if (j) {
                j.avatar = res.user.avatar;
                j.logros = res.user.logros;
                actualizarLobby(k);
            }
        }
    });

    // -- Evento: Crear Partida --
    socket.on('crearPartida', (datos) => {
        const nombreAnfitrion = datos.nombre;

        // 1. Verificamos si el cliente mandó una cartilla favorita (datos.cartilla)
        // Si es null, generamos una aleatoria.
        const cartillaInicial = datos.cartilla || generarCartilla();

        const clave = generarClave();
        const playerId = datos.playerId || generarPlayerId();
        registrarSesionUnica(socket, playerId);
        const statsPrevias = construirDatosPerfilJugador(playerId);

        const numeroSala = obtenerSiguienteNumeroSala();
        partidas[clave] = {
            clave: clave,
            password: clave,
            numeroSala: numeroSala,
            nombreSala: `Sala #${formatearNumSala(numeroSala)}`,
            esPublica: false,
            vozHabilitada: true,
            maxJugadores: DEFAULT_MAX_JUGADORES,
            permitirIngresoEnJuego: true,
            intervaloAutoSeg: 7,
            autoRespaldoActivo: false,
            avisoInactividadActivo: false,
            avisoInactividadTimer: null,
            autoRespaldoTimer: null,
            autoRespaldoInterval: null,
            anfitrionId: socket.id,
            jugadores: [],
            patronJuego: 'linea',
            juegoIniciado: false,
            bombo: [],
            fichasSorteadasSet: new Set(),
            fichasHistorial: [],
            montoApuesta: 0,
            expulsados: new Map(),
            cierreTimer: null,
            ultimaActividad: Date.now()
        };

        const anfitrion = {
            id: socket.id,
            playerId: playerId,
            nombre: nombreAnfitrion,
            esAnfitrion: true,
            // USAMOS LA CARTILLA QUE LLEGÓ (FAVORITA) O LA GENERADA
            cartilla: cartillaInicial,

            victorias: statsPrevias.victorias,
            saldo: 0.00,
            avatar: statsPrevias.avatar,
            nivel: statsPrevias.nivel,
            xp: statsPrevias.xp,
            logros: statsPrevias.logros,
            estado: 'presente',
            ultimoBingoFalsoAt: 0
        };
        partidas[clave].jugadores.push(anfitrion);

        socket.join(clave);
        socket.emit('partidaCreada', {
            clave: clave,
            password: partidas[clave].password,
            playerId: playerId,
            numeroSala: partidas[clave].numeroSala,
            nombreSala: partidas[clave].nombreSala,
            esPublica: partidas[clave].esPublica,
            vozHabilitada: partidas[clave].vozHabilitada,
            maxJugadores: partidas[clave].maxJugadores,
            permitirIngresoEnJuego: partidas[clave].permitirIngresoEnJuego !== false
        });
        actualizarLobby(clave);
        console.log(`Partida creada por ${nombreAnfitrion} (${socket.id}). Clave: ${clave}`);

        enviarMensajeSistema(clave, `${nombreAnfitrion} ha creado la partida. ¡Bienvenido!`, 'evento');
    });

    // -- Evento: Pedir lista de salas (Públicas + Privadas sin exponer contraseñas privadas) --
    socket.on('pedirListaSalas', () => {
        socket.emit('listaSalasActualizada', { salas: construirListaSalas() });
    });

    // -- Evento: Actualizar nombre / privacidad / contraseña / límite de sala (solo Anfitrión) --
    socket.on('actualizarConfigSala', (datos) => {
        const { nombreSala, esPublica, password, maxJugadores, permitirIngresoEnJuego } = datos || {};
        let clave = null;
        for (const k in partidas) {
            if (partidas[k].anfitrionId === socket.id) {
                clave = k;
                break;
            }
        }
        if (!clave || !partidas[clave]) return;
        const p = partidas[clave];
        if (typeof nombreSala === 'string') {
            const limpio = nombreSala.trim().slice(0, 24);
            if (limpio) p.nombreSala = limpio;
        }
        if (typeof esPublica === 'boolean') {
            p.esPublica = esPublica;
            p.vozHabilitada = esPublica ? PERMITIR_AUDIO_EN_SALAS_PUBLICAS : true;
        }
        if (typeof permitirIngresoEnJuego === 'boolean') {
            p.permitirIngresoEnJuego = permitirIngresoEnJuego;
        }
        if (maxJugadores !== undefined && maxJugadores !== null) {
            const parsedMax = parseInt(maxJugadores, 10);
            if (!isNaN(parsedMax)) {
                p.maxJugadores = Math.max(2, Math.min(MAX_JUGADORES_GLOBAL, parsedMax));
            }
        }
        if (typeof password === 'string') {
            const passLimpia = password.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
            if (passLimpia.length >= 3) {
                p.password = passLimpia;
                socket.emit('passwordSalaActualizada', { password: p.password });
            }
        }
        p.ultimaActividad = Date.now();
        io.to(clave).emit('configSalaActualizada', {
            numeroSala: p.numeroSala,
            nombreSala: p.nombreSala,
            esPublica: p.esPublica,
            vozHabilitada: p.vozHabilitada,
            maxJugadores: p.maxJugadores || DEFAULT_MAX_JUGADORES,
            permitirIngresoEnJuego: p.permitirIngresoEnJuego !== false
        });
        emitirListaSalas();
    });

    // -- Evento: Verificar si una sala invitada sigue existiendo y si el jugador ya está en otra --
    socket.on('verificarSalaActual', (datos) => {
        const { playerId, numeroSala, clave } = datos || {};
        const destino = resolverSalaDestino({ numeroSala, clave });

        let actualKey = null;
        let actualPlayer = null;
        if (playerId) {
            for (const k in partidas) {
                const found = partidas[k].jugadores.find(j => j.playerId === playerId);
                if (found) {
                    actualKey = k;
                    actualPlayer = found;
                    break;
                }
            }
        }

        const enOtraSala = !!(actualKey && destino.clave && actualKey !== destino.clave);
        const destMax = destino.partida ? Math.min(MAX_JUGADORES_GLOBAL, destino.partida.maxJugadores || DEFAULT_MAX_JUGADORES) : DEFAULT_MAX_JUGADORES;
        const destCount = destino.partida ? destino.partida.jugadores.length : 0;
        const yaEnDestino = !!(destino.partida && playerId && destino.partida.jugadores.some(j => j.playerId === playerId));
        const estaExpulsado = !!(destino.partida && playerId && destino.partida.expulsados && destino.partida.expulsados.has(playerId));
        const bloqueadoEnJuego = !!(destino.partida && destino.partida.juegoIniciado && destino.partida.permitirIngresoEnJuego === false && !yaEnDestino);
        socket.emit('resultadoVerificarSala', {
            destinoExiste: !!destino.partida,
            destinoNombre: destino.partida ? destino.partida.nombreSala : null,
            destinoNumero: destino.partida ? destino.partida.numeroSala : null,
            destinoEsPublica: destino.partida ? !!destino.partida.esPublica : false,
            destinoEnJuego: destino.partida ? !!destino.partida.juegoIniciado : false,
            destinoLlena: !!(destino.partida && !yaEnDestino && destCount >= destMax),
            destinoExpulsado: estaExpulsado,
            destinoBloqueadoEnJuego: bloqueadoEnJuego,
            destinoJugadores: destCount,
            destinoMaxJugadores: destMax,
            enOtraSala,
            salaActualNombre: enOtraSala ? partidas[actualKey].nombreSala : null,
            salaActualNumero: enOtraSala ? partidas[actualKey].numeroSala : null,
            esAnfitrionEnActual: enOtraSala ? !!actualPlayer.esAnfitrion : false,
            salaActualEnJuego: enOtraSala ? !!partidas[actualKey].juegoIniciado : false
        });
    });

    // -- Evento: Unirse a Partida (por numeroSala o clave + contraseña si es privada) --
    socket.on('unirsePartida', (datos) => {
        const { nombre, numeroSala, password } = datos || {};
        const st = obtenerEstadoSpam(socket.id);
        const now = Date.now();
        st.badCodeTimes = st.badCodeTimes.filter(t => (now - t) < 15000);
        if (st.badCodeTimes.length >= 5) {
            socket.emit('errorUnion', 'Demasiados intentos. Espera unos segundos.');
            return;
        }

        const res = resolverSalaDestino({ numeroSala, clave: datos && datos.clave });
        const clave = res.clave;
        const partida = res.partida;

        if (!partida || !clave) {
            st.badCodeTimes.push(now);
            socket.emit('errorUnion', 'Error: Esa sala ya no existe o se cerró.');
            return;
        }

        // Si es privada, verificar contraseña (o clave original) ANTES de sacarlo de otra sala
        if (!partida.esPublica) {
            const esperada = String(partida.password || partida.clave).toUpperCase();
            const recibida = String(password || (datos && datos.clave) || '').trim().toUpperCase();
            if (!recibida || recibida !== esperada) {
                st.badCodeTimes.push(now);
                socket.emit('errorUnion', 'Contraseña incorrecta para esta sala privada.');
                return;
            }
        }

        const playerId = (datos && datos.playerId) || generarPlayerId();
        // Bloquear reingreso de jugadores expulsados por el anfitrión (solo por playerId)
        if (partida.expulsados && partida.expulsados.has(playerId)) {
            socket.emit('errorUnion', 'Fuiste expulsado de esta sala y no puedes volver a entrar.');
            return;
        }
        const existente = partida.jugadores.find(j => j.playerId === playerId);
        // Si no permite nuevos jugadores en partida iniciada, bloquear antes de sacarlo de otra sala
        if (!existente && partida.juegoIniciado && partida.permitirIngresoEnJuego === false) {
            socket.emit('errorUnion', 'La partida ya comenzó y no acepta nuevos jugadores.');
            return;
        }
        // Validar cupo ANTES de sacarlo de su sala actual o desplazar sesión
        if (!existente) {
            const limiteSala = Math.min(MAX_JUGADORES_GLOBAL, partida.maxJugadores || DEFAULT_MAX_JUGADORES);
            if (partida.jugadores.length >= limiteSala) {
                socket.emit('errorUnion', `Esta sala está llena (${partida.jugadores.length}/${limiteSala} jugadores).`);
                return;
            }
        }

        registrarSesionUnica(socket, playerId);
        // Seguridad: sacarlo limpiamente de cualquier otra sala en la que estuviera
        sacarJugadorDeOtrasSalas(socket, playerId, clave);

        partida.ultimaActividad = Date.now();

        // Evitar duplicados si el mismo playerId ya está en la sala
        if (existente) {
            existente.id = socket.id;
            existente.nombre = nombre;
            existente.estado = 'presente';
            socket.join(clave);

            if (existente.esAnfitrion) {
                partida.anfitrionId = socket.id;
                const datosReconexionHost = {
                    esAnfitrion: true,
                    nombre: existente.nombre,
                    patronTexto: NOMBRES_PATRONES[partida.patronJuego],
                    fichasHistorial: partida.fichasHistorial,
                    juegoIniciado: partida.juegoIniciado,
                    clave: clave,
                    password: partida.password,
                    numeroSala: partida.numeroSala,
                    nombreSala: partida.nombreSala,
                    esPublica: !!partida.esPublica,
                    vozHabilitada: partida.vozHabilitada !== false,
                    maxJugadores: partida.maxJugadores || DEFAULT_MAX_JUGADORES,
                    permitirIngresoEnJuego: partida.permitirIngresoEnJuego !== false,
                    saldo: existente.saldo,
                    cartilla: existente.cartilla
                };
                if (partida.fichasHistorial.length > 0) {
                    datosReconexionHost.ultimaFicha = partida.fichasHistorial[partida.fichasHistorial.length - 1];
                    if (partida.fichasHistorial.length > 1) {
                        datosReconexionHost.anteriorFicha = partida.fichasHistorial[partida.fichasHistorial.length - 2];
                    }
                }
                socket.emit('reconexionExitosa', datosReconexionHost);
                actualizarLobby(clave);
                if (partida.autoRespaldoActivo && partida.juegoIniciado) {
                    socket.emit('autoRespaldoPregunta');
                }
                return;
            }

            socket.emit('unionExitosa', {
                clave: clave,
                playerId: existente.playerId,
                numeroSala: partida.numeroSala,
                nombreSala: partida.nombreSala,
                esPublica: !!partida.esPublica,
                vozHabilitada: partida.vozHabilitada !== false
            });
            actualizarLobby(clave);
            if (partida.juegoIniciado) {
                socket.emit('partidaIniciada', {
                    patronTexto: NOMBRES_PATRONES[partida.patronJuego],
                    cartilla: existente.cartilla,
                    saldoActual: existente.saldo,
                    esUnionTardia: true
                });
                partida.fichasHistorial.forEach(ficha => {
                    socket.emit('fichaAnunciada', { ficha: ficha });
                });
            }
            return;
        }

        const statsPrevias = construirDatosPerfilJugador(playerId);
        const nuevoJugador = {
            id: socket.id,
            playerId: playerId,
            nombre: nombre,
            esAnfitrion: false,
            cartilla: generarCartilla(),

            // ¡IMPORTANTE: INICIALIZAR ESTADÍSTICAS!
            victorias: statsPrevias.victorias,
            saldo: 0.00,
            avatar: statsPrevias.avatar,
            nivel: statsPrevias.nivel,
            xp: statsPrevias.xp,
            logros: statsPrevias.logros,
            estado: 'presente',
            ultimoBingoFalsoAt: 0
        };
        partida.jugadores.push(nuevoJugador);

        socket.join(clave);

        socket.emit('unionExitosa', {
            clave: clave,
            playerId: playerId,
            numeroSala: partida.numeroSala,
            nombreSala: partida.nombreSala,
            esPublica: !!partida.esPublica,
            vozHabilitada: partida.vozHabilitada !== false
        });
        actualizarLobby(clave, { tipo: 'join', jugador: nombre });
        console.log(`Jugador ${nombre} (${socket.id}) se unió a la partida ${clave}`);
        enviarMensajeSistema(clave, `${nombre} se unió a la sala.`, 'evento');

        if (partida.juegoIniciado) {
            console.log(`Jugador ${nombre} entró tarde. Sincronizando...`);

            socket.emit('partidaIniciada', {
                patronTexto: NOMBRES_PATRONES[partida.patronJuego],
                cartilla: nuevoJugador.cartilla,
                saldoActual: nuevoJugador.saldo, // Enviamos su saldo
                esUnionTardia: true
            });

            partida.fichasHistorial.forEach(ficha => {
                socket.emit('fichaAnunciada', { ficha: ficha });
            });
        }
    });


    // -- Evento: Jugador pide cambiar su cartilla (Reroll) --
    socket.on('pedirNuevoCarton', () => {
        let clavePartida = null;
        let jugador = null;

        // Buscar quién lo pide
        for (const k in partidas) {
            const j = partidas[k].jugadores.find(p => p.id === socket.id);
            if (j) {
                clavePartida = k;
                jugador = j;
                break;
            }
        }

        if (!jugador || !partidas[clavePartida]) return;

        // No permitir cambio si el juego ya corre
        if (partidas[clavePartida].juegoIniciado) {
            socket.emit('errorJuego', 'No puedes cambiar cartón con la partida iniciada.');
            return;
        }

        // Generar nueva
        jugador.cartilla = generarCartilla();
        console.log(`Jugador ${jugador.nombre} ha cambiado su cartón.`);

        // Enviar la nueva cartilla al cliente para que actualice su UI
        socket.emit('cartonCambiado', jugador.cartilla);
    });

    // -- NUEVO EVENTO: Jugador carga su cartón favorito --
    socket.on('usarCartonFavorito', (cartillaCliente) => {
        // 1. Buscar jugador
        let clavePartida = null;
        let jugador = null;
        for (const k in partidas) {
            const j = partidas[k].jugadores.find(p => p.id === socket.id);
            if (j) { clavePartida = k; jugador = j; break; }
        }

        // 2. Validaciones
        if (!jugador || !partidas[clavePartida]) return;
        if (partidas[clavePartida].juegoIniciado) return; // No se puede cambiar si ya empezó

        // 3. Asignar la cartilla que nos mandó el cliente
        jugador.cartilla = cartillaCliente;

        console.log(`Jugador ${jugador.nombre} cargó su cartón favorito.`);

        // 4. Confirmamos y devolvemos la cartilla para sincronizar
        socket.emit('cartonCambiado', jugador.cartilla);
    });

    // -- Evento: Reconexión (Host y Jugador) --
    socket.on('quieroReconectar', (datos) => {
        const { playerId } = datos;
        if (!playerId) return;

        console.log(`Socket ${socket.id} intenta reconectar con playerId ${playerId}`);

        let partidaEncontrada = null;
        let jugadorEncontrado = null;
        let claveEncontrada = null;

        // Buscar al jugador en TODAS las partidas
        for (const clave in partidas) {
            const partida = partidas[clave];
            const jugador = partida.jugadores.find(j => j.playerId === playerId);
            if (jugador) {
                partidaEncontrada = partida;
                jugadorEncontrado = jugador;
                claveEncontrada = clave;
                break;
            }
        }

        if (jugadorEncontrado) {
            console.log(`Jugador ${jugadorEncontrado.nombre} reconectado.`);
            registrarSesionUnica(socket, playerId);

            // 1. Actualizar ID de socket y estado
            jugadorEncontrado.id = socket.id;
            jugadorEncontrado.estado = 'presente';

            // 2. Si es Anfitrión, devolverle el mando
            if (jugadorEncontrado.esAnfitrion) {
                partidaEncontrada.anfitrionId = socket.id;
                console.log(`Control de anfitrión restaurado para ${jugadorEncontrado.nombre}`);
            }

            socket.join(claveEncontrada);
            enviarMensajeSistema(claveEncontrada, `${jugadorEncontrado.nombre} ha vuelto a la partida.`, 'evento');

            // 3. Preparar paquete de datos
            const datosReconexion = {
                esAnfitrion: jugadorEncontrado.esAnfitrion,
                nombre: jugadorEncontrado.nombre,
                patronTexto: NOMBRES_PATRONES[partidaEncontrada.patronJuego],
                fichasHistorial: partidaEncontrada.fichasHistorial,
                juegoIniciado: partidaEncontrada.juegoIniciado,
                clave: claveEncontrada,
                saldo: jugadorEncontrado.saldo,

                // ¡AQUÍ ESTÁ LA CORRECCIÓN!
                // Enviamos la cartilla A TODOS (incluido el host para que pueda ver "Mi Cartón")
                cartilla: jugadorEncontrado.cartilla
            };

            // Datos extra exclusivos para Anfitrión (Bolas previas para el tablero visual)
            if (jugadorEncontrado.esAnfitrion) {
                if (partidaEncontrada.fichasHistorial.length > 0) {
                    datosReconexion.ultimaFicha = partidaEncontrada.fichasHistorial[partidaEncontrada.fichasHistorial.length - 1];
                    if (partidaEncontrada.fichasHistorial.length > 1) {
                        datosReconexion.anteriorFicha = partidaEncontrada.fichasHistorial[partidaEncontrada.fichasHistorial.length - 2];
                    }
                }
            }

            socket.emit('reconexionExitosa', datosReconexion);
            actualizarLobby(claveEncontrada);
            if (jugadorEncontrado.esAnfitrion && partidaEncontrada.autoRespaldoActivo && partidaEncontrada.juegoIniciado) {
                socket.emit('autoRespaldoPregunta');
            }

        } else {
            // Si no se encuentra (ej: reinicio de servidor), limpiar cliente
            console.log(`PlayerId ${playerId} no encontrado. Forzando limpieza.`);
            socket.emit('forzarLimpieza');
        }
    });

    // -- Evento: Empezar Partida (CON APUESTA) --
    socket.on('empezarPartida', (datos) => {
        const { patron, montoApuesta } = datos; // Recibimos el monto
        const clave = Array.from(socket.rooms)[1];

        if (!partidas[clave] || partidas[clave].anfitrionId !== socket.id) return;

        // Guardamos la apuesta en la partida
        const apuesta = parseFloat(montoApuesta) || 0;
        partidas[clave].montoApuesta = apuesta;

        console.log(`Partida ${clave} inicia. Patrón: ${patron}. Apuesta: ${apuesta.toFixed(2)}`);
        enviarMensajeSistema(clave, `Juego iniciado. Patrón: ${NOMBRES_PATRONES[patron]}. Pozo por jugador: ${apuesta.toFixed(2)} fichas`, 'evento');

        const partida = partidas[clave];
        partida.juegoIniciado = true;
        partida.patronJuego = patron;
        partida.bombo = generarBombo();
        partida.fichasSorteadasSet.clear();
        partida.fichasHistorial = [];
        partida.listosSet = new Set();
        if (partida.listosLobbySet) partida.listosLobbySet.clear();

        partida.jugadores.forEach(jugador => {
            const socketJugador = io.sockets.sockets.get(jugador.id);
            if (!socketJugador) return;

            let datosPartida = {
                patronTexto: NOMBRES_PATRONES[patron] || "Línea Simple",
                cartilla: jugador.cartilla,
                saldoActual: jugador.saldo // Enviamos saldo actualizado
            };

            socketJugador.emit('partidaIniciada', datosPartida);
        });
        emitirEstadoListos(clave);
        emitirListaSalas();
        limpiarTimersAutoRespaldo(partida);
        reiniciarWatchdogHost(clave);
    });

    // -- Evento: Anfitrión agita la bolsa de bolillas (mantener presionado) --
    socket.on('agitandoBolillas', (datos) => {
        const activo = !!(datos && datos.activo);
        let clave = null;
        for (const k in partidas) {
            if (partidas[k].anfitrionId === socket.id) {
                clave = k;
                break;
            }
        }
        if (!clave || !partidas[clave]) return;
        const p = partidas[clave];
        if (activo) {
            if (!p.juegoIniciado || p.cierreEnCurso || p.bombo.length === 0) return;
            p.agitandoActivo = true;
            if (p.shakeSafetyTimer) clearTimeout(p.shakeSafetyTimer);
            // Tope de seguridad de 8s si el host pierde señal mientras mantenía presionado
            p.shakeSafetyTimer = setTimeout(() => {
                detenerShakeSala(clave);
            }, 8000);
            socket.to(clave).emit('agitandoBolillas', { activo: true });
        } else {
            detenerShakeSala(clave);
        }
    });

    // -- Evento: Sortear Ficha --
    socket.on('sortearFicha', () => {
        const clave = Array.from(socket.rooms)[1];
        const partida = partidas[clave];

        if (!partida || partida.anfitrionId !== socket.id || !partida.juegoIniciado) return;

        // PROTECCIÓN: Si ya hay un Bingo (cierreEnCurso), NO dejar sacar más fichas.
        if (partida.cierreEnCurso) return;

        detenerShakeSala(clave);

        // Si el anfitrión sortea manualmente mientras el respaldo estaba activo, retoma el control
        if (partida.autoRespaldoActivo) {
            limpiarTimersAutoRespaldo(partida);
            enviarMensajeSistema(clave, 'El anfitrión retomó el control del sorteo.', 'evento');
        }

        if (ejecutarSorteoBolilla(clave, false)) {
            reiniciarWatchdogHost(clave);
        }
    });

    // -- Evento: Host sincroniza intervalo de Auto-sorteo --
    socket.on('actualizarIntervaloAuto', (datos) => {
        const segs = parseInt((datos && datos.segundos), 10);
        if (isNaN(segs)) return;
        for (const k in partidas) {
            if (partidas[k].anfitrionId === socket.id) {
                partidas[k].intervaloAutoSeg = Math.max(4, Math.min(30, segs));
                break;
            }
        }
    });

    // -- Evento: Host responde al aviso de inactividad o al modal de auto-respaldo --
    socket.on('retomarControlHost', (datos) => {
        const mantenerAuto = !!(datos && datos.mantenerAuto);
        for (const k in partidas) {
            const p = partidas[k];
            if (p.anfitrionId === socket.id) {
                if (mantenerAuto) {
                    // Sigue en auto-respaldo sin interrumpir
                    p.avisoInactividadActivo = false;
                } else {
                    const estabaEnRespaldo = !!p.autoRespaldoActivo;
                    limpiarTimersAutoRespaldo(p);
                    if (estabaEnRespaldo) {
                        enviarMensajeSistema(k, 'El anfitrión retomó el control del sorteo.', 'evento');
                    }
                    reiniciarWatchdogHost(k);
                }
                break;
            }
        }
    });

    // -- Evento: Jugador marca/desmarca "Estoy listo" en el lobby (informativo para host) --
    socket.on('jugadorListoLobby', () => {
        let clave = null;
        let jugador = null;
        for (const k in partidas) {
            const found = partidas[k].jugadores.find(j => j.id === socket.id);
            if (found) {
                clave = k;
                jugador = found;
                break;
            }
        }
        if (!clave || !jugador || jugador.esAnfitrion) return;
        const partida = partidas[clave];
        if (partida.juegoIniciado) return;
        if (!partida.listosLobbySet) partida.listosLobbySet = new Set();
        if (partida.listosLobbySet.has(jugador.playerId)) {
            partida.listosLobbySet.delete(jugador.playerId);
        } else {
            partida.listosLobbySet.add(jugador.playerId);
        }
        emitirEstadoListosLobby(clave);
    });

    // -- Evento: Jugador confirma "Listo" para la siguiente bolilla (informativo para host) --
    socket.on('jugadorListoSiguiente', () => {
        let clave = null;
        let jugador = null;
        for (const k in partidas) {
            const found = partidas[k].jugadores.find(j => j.id === socket.id);
            if (found) {
                clave = k;
                jugador = found;
                break;
            }
        }
        if (!clave || !jugador || jugador.esAnfitrion) return;
        const partida = partidas[clave];
        if (!partida.juegoIniciado) return;
        if (!partida.listosSet) partida.listosSet = new Set();
        partida.listosSet.add(jugador.playerId);
        emitirEstadoListos(clave);
    });

    // -- Evento: Ranking Global Top 10 --
    socket.on('pedirRankingGlobal', () => {
        try {
            const top = db.getTopPlayers(10);
            socket.emit('rankingGlobalActualizado', { top });
        } catch (e) {
            socket.emit('rankingGlobalActualizado', { top: [] });
        }
    });

    // -- Evento: Reacciones rápidas flotantes (estilo Ludo World) --
    socket.on('reaccionRapida', (datos) => {
        const tipo = datos && typeof datos.tipo === 'string' ? datos.tipo.trim() : '';
        const PERMITIDAS = ['risa', 'llanto', 'sorpresa', 'ira', 'feliz', 'tension', 'sarcasmo'];
        if (!PERMITIDAS.includes(tipo)) return;

        const st = obtenerEstadoSpam(socket.id);
        const now = Date.now();
        if (st.lastReactionAt && (now - st.lastReactionAt) < 1500) return;
        st.lastReactionAt = now;

        for (const clave in partidas) {
            const j = partidas[clave].jugadores.find(p => p.id === socket.id);
            if (j) {
                io.to(clave).emit('reaccionRapida', {
                    tipo,
                    nombre: j.nombre,
                    avatar: j.avatar || null
                });
                break;
            }
        }
    });

    // -- Evento: Cantar Bingo (Con corrección de seguridad) --
    socket.on('cantarBingo', (datos) => {
        // 1. Buscar partida y jugador (Igual que antes)
        let clave = null;
        for (const k in partidas) {
            if (partidas[k].jugadores.find(j => j.id === socket.id)) {
                clave = k;
                break;
            }
        }

        if (!clave) return socket.emit('bingoFalso');
        const partida = partidas[clave];
        const jugador = partida.jugadores.find(j => j.id === socket.id);

        // 2. Validaciones básicas
        if (!jugador || !partida.juegoIniciado) return socket.emit('bingoFalso');

        // Anti-spam: cooldown de 10 segundos tras un Bingo Falso
        const ahora = Date.now();
        if (jugador.ultimoBingoFalsoAt && (ahora - jugador.ultimoBingoFalsoAt) < 10000) {
            const restantes = Math.ceil((10000 - (ahora - jugador.ultimoBingoFalsoAt)) / 1000);
            socket.emit('bingoCooldown', { segundos: restantes });
            return;
        }

        // Evitar que el mismo jugador cante dos veces
        if (partida.ganadoresTemp && partida.ganadoresTemp.find(g => g.id === jugador.id)) {
            return; // Ya estás en la lista, tranquilo.
        }

        console.log(`Jugador ${jugador.nombre} canta BINGO. Verificando...`);

        // 3. Verificar Cartón (salidas en bombo)
        const celdasSorteadas = verificarBingo(jugador.cartilla, partida.patronJuego, partida.fichasSorteadasSet);

        if (!celdasSorteadas) {
            jugador.ultimoBingoFalsoAt = Date.now();
            socket.emit('bingoFalso');
            enviarMensajeSistema(clave, `Bingo Falso de ${jugador.nombre}.`, 'alerta');
            return;
        }

        // 4. Verificar que las casillas ganadoras estén realmente MARCADAS por el jugador
        const marcasArray = (datos && Array.isArray(datos.marcas)) ? datos.marcas : [];
        const marcasValidasSet = new Set(
            marcasArray
                .map(n => parseInt(n, 10))
                .filter(n => !isNaN(n) && partida.fichasSorteadasSet.has(n))
        );
        const celdasGanadoras = verificarBingo(jugador.cartilla, partida.patronJuego, marcasValidasSet);

        if (!celdasGanadoras) {
            socket.emit('bingoSinMarcar', '¡Primero marca tus números ganadores en el cartón!');
            return;
        }

        if (celdasGanadoras) {
            enviarMensajeSistema(clave, `¡ALERTA! ${jugador.nombre} cantó BINGO. Verificando...`, 'alerta');
            console.log(`¡BINGO VÁLIDO para ${jugador.nombre}!`);

            // --- LÓGICA DE VENTANA DE 10 SEGUNDOS ---

            // Si es el PRIMER ganador detectado
            if (!partida.cierreEnCurso) {
                partida.cierreEnCurso = true; // Activamos modo "Cierre"
                detenerShakeSala(clave);
                limpiarTimersAutoRespaldo(partida);
                partida.ganadoresTemp = [];   // Iniciamos lista vacía

                // Avisamos a todos que empezó la cuenta regresiva
                io.to(clave).emit('avisoCierreBingo', {
                    primerGanador: jugador.nombre,
                    segundos: 10
                });

                // Iniciamos el Temporizador del Servidor (10 seg)
                if (partida.cierreTimer) clearTimeout(partida.cierreTimer);
                partida.cierreTimer = setTimeout(() => {
                    terminarJuego(clave); // Función que definiremos abajo
                }, 10000);
            }

            // Agregamos a ESTE ganador a la lista temporal
            partida.ganadoresTemp.push({
                nombre: jugador.nombre,
                id: jugador.id, // Guardamos ID para evitar duplicados
                cartilla: jugador.cartilla,
                celdasGanadoras: celdasGanadoras, // Sus coordenadas ganadoras
                esAnfitrion: partida.anfitrionId === socket.id, // Flag de Anfitrión
                avatar: jugador.avatar || null
            });

            // Le avisamos solo a él que su Bingo fue registrado
            socket.emit('bingoRegistrado', {
                nombre: jugador.nombre,
                esYo: true
            });

        } else {
            jugador.ultimoBingoFalsoAt = Date.now();
            socket.emit('bingoFalso');
            enviarMensajeSistema(clave, `Bingo Falso de ${jugador.nombre}.`, 'alerta');
        }
    });


    // -- NUEVO: Salir voluntariamente (Botón Salir) --
    socket.on('abandonarPartida', () => {
        // Buscamos dónde está el jugador
        for (const clave in partidas) {
            const partida = partidas[clave];
            const indice = partida.jugadores.findIndex(j => j.id === socket.id);

            if (indice !== -1) {
                const jugador = partida.jugadores[indice];

                // Si es anfitrión, cerramos la sala (igual que antes)
                if (jugador.esAnfitrion) {
                    limpiarTimersAutoRespaldo(partida);
                    if (partida.cierreTimer) {
                        clearTimeout(partida.cierreTimer);
                        partida.cierreTimer = null;
                    }
                    enviarMensajeSistema(clave, `¡El anfitrión (${jugador.nombre}) ha cerrado la sala!`, 'alerta');
                    io.to(clave).emit('errorJuego', 'El anfitrión ha cerrado la sala.');
                    delete partidas[clave];
                    emitirListaSalas();
                } else {
                    enviarMensajeSistema(clave, `${jugador.nombre} abandonó la sala.`, 'evento');
                    // Si es jugador normal, LO BORRAMOS DE VERDAD
                    partida.jugadores.splice(indice, 1);
                    if (partida.listosLobbySet) partida.listosLobbySet.delete(jugador.playerId);
                    console.log(`Jugador ${jugador.nombre} abandonó voluntariamente la sala ${clave}`);
                    actualizarLobby(clave, { tipo: 'leave', jugador: jugador.nombre });
                }
                break;
            }
        }
    });

    // -- NUEVO: Anfitrión fuerza el regreso al Lobby (Reset Grupal) --
    socket.on('forzarReinicioLobby', () => {
        // 1. Identificar la sala del anfitrión
        let clave = null;
        for (const k in partidas) {
            if (partidas[k].anfitrionId === socket.id) {
                clave = k;
                break;
            }
        }

        if (clave) {
            console.log(`Anfitrión reinicia sala ${clave} al lobby.`);

            // 2. Asegurar que el estado de juego sea falso y cancelar cierres pendientes
            if (partidas[clave]) {
                limpiarTimersAutoRespaldo(partidas[clave]);
                if (partidas[clave].cierreTimer) {
                    clearTimeout(partidas[clave].cierreTimer);
                    partidas[clave].cierreTimer = null;
                }
                partidas[clave].juegoIniciado = false;
                partidas[clave].cierreEnCurso = false;
                partidas[clave].ganadoresTemp = null;
                partidas[clave].ultimaActividad = Date.now();
                if (partidas[clave].listosLobbySet) partidas[clave].listosLobbySet.clear();
                emitirEstadoListosLobby(clave);
            }

            // 3. Ordenar a TODOS (incluido host) volver al lobby
            io.to(clave).emit('reiniciarLobby');
        }
    });

    // server.js (Evento disconnect MODIFICADO para persistencia del Host)

    socket.on('disconnect', () => {
        spamControl.delete(socket.id);
        for (const [pId, sId] of activeSessionSockets.entries()) {
            if (sId === socket.id) activeSessionSockets.delete(pId);
        }
        console.log(`Cliente desconectado (pérdida de señal/minimizado): ${socket.id}`);

        for (const clave in partidas) {
            const partida = partidas[clave];
            const jugador = partida.jugadores.find(j => j.id === socket.id);

            if (jugador) {
                jugador.estado = 'ausente';
                
                // CASO A: Es Anfitrión
                if (jugador.esAnfitrion) {
                    detenerShakeSala(clave);
                    console.log(`Anfitrión desconectado momentáneamente de sala ${clave}. Esperando reconexión...`);

                    // AVISO SUAVE: No cerramos la sala, solo avisamos.
                    // No enviamos 'errorJuego' porque eso recarga la página de los jugadores.
                    enviarMensajeSistema(clave, `El anfitrión perdió conexión. Esperando a que vuelva...`, 'alerta');
                }
                // CASO B: Es Jugador Normal
                else {
                    enviarMensajeSistema(clave, `${jugador.nombre} perdió la conexión.`, 'alerta');
                }
                actualizarLobby(clave);
                break;
            }
        }
    });

    // -- Evento: Mensaje de Usuario (Chat con Anti-Spam) --
    socket.on('sendMessage', (datos) => {
        const { mensaje, clave, nombre } = datos || {};
        if (!partidas[clave]) return;

        const texto = String(mensaje || '').trim().slice(0, 160);
        if (!texto) return;

        const st = obtenerEstadoSpam(socket.id);
        const now = Date.now();
        st.msgTimes = st.msgTimes.filter(t => (now - t) < 10000);

        if ((now - st.lastMsgAt) < 1200) {
            socket.emit('errorChat', 'Espera un momento antes de enviar otro mensaje.');
            return;
        }
        if (st.msgTimes.length >= 5) {
            socket.emit('errorChat', 'Has enviado muchos mensajes seguidos. Espera unos segundos.');
            return;
        }
        if (texto.toLowerCase() === st.lastMsgText && (now - st.lastMsgAt) < 4000) {
            socket.emit('errorChat', 'No envíes el mismo mensaje repetido.');
            return;
        }

        st.lastMsgAt = now;
        st.lastMsgText = texto.toLowerCase();
        st.msgTimes.push(now);

        const jSender = partidas[clave].jugadores.find(j => j.id === socket.id || j.nombre === nombre);
        partidas[clave].ultimaActividad = now;
        io.to(clave).emit('systemLog', {
            msg: texto,
            type: 'usuario',
            nombre: nombre,
            avatar: (jSender && jSender.avatar) ? jSender.avatar : null
        });
    });

    // -- Evento: Audio de Usuario (Chat de Voz con bloqueo reversible en públicas + Anti-Spam) --
    socket.on('sendAudio', (datos) => {
        const { audioData, clave, nombre, duracion } = datos || {};
        if (!partidas[clave]) return;

        if (partidas[clave].vozHabilitada === false) {
            socket.emit('errorChat', 'El chat de voz está desactivado en salas públicas.');
            return;
        }

        const st = obtenerEstadoSpam(socket.id);
        const now = Date.now();
        if ((now - st.lastAudioAt) < 4000) {
            socket.emit('errorChat', 'Espera unos segundos antes de enviar otro audio.');
            return;
        }
        st.lastAudioAt = now;

        const jSender = partidas[clave].jugadores.find(j => j.id === socket.id || j.nombre === nombre);
        partidas[clave].ultimaActividad = now;
        io.to(clave).emit('systemLog', {
            audioData: audioData,
            duracion: duracion || null,
            type: 'audio',
            nombre: nombre,
            avatar: (jSender && jSender.avatar) ? jSender.avatar : null
        });
    });

    // -- Evento: Indicador de "grabando audio..." --
    socket.on('grabandoAudio', (datos) => {
        const { clave, nombre, grabando } = datos || {};
        if (partidas[clave] && partidas[clave].vozHabilitada !== false) {
            socket.to(clave).emit('estadoGrabacion', { nombre, grabando: !!grabando });
        }
    });

    // -- NUEVOS EVENTOS DE ESTADO Y EXPULSIÓN --
    socket.on('estadoAusente', () => {
        for (const clave in partidas) {
            const partida = partidas[clave];
            const jugador = partida.jugadores.find(j => j.id === socket.id);
            if (jugador && jugador.estado !== 'ausente') {
                jugador.estado = 'ausente';
                enviarMensajeSistema(clave, `${jugador.nombre} perdió conexión o minimizó el juego.`, 'alerta');
                actualizarLobby(clave, { tipo: 'ausente', jugador: jugador.nombre });
                break;
            }
        }
    });

    socket.on('estadoPresente', () => {
        for (const clave in partidas) {
            const partida = partidas[clave];
            const jugador = partida.jugadores.find(j => j.id === socket.id);
            if (jugador && jugador.estado !== 'presente') {
                jugador.estado = 'presente';
                enviarMensajeSistema(clave, `${jugador.nombre} ha vuelto a la partida.`, 'alerta');
                actualizarLobby(clave, { tipo: 'presente', jugador: jugador.nombre });
                if (jugador.esAnfitrion && partida.autoRespaldoActivo && partida.juegoIniciado) {
                    socket.emit('autoRespaldoPregunta');
                }
                break;
            }
        }
    });

    socket.on('expulsarJugador', (datos) => {
        const { playerId } = datos || {};
        for (const clave in partidas) {
            const partida = partidas[clave];
            if (partida.anfitrionId === socket.id) {
                const indice = partida.jugadores.findIndex(j => j.playerId === playerId && !j.esAnfitrion);
                if (indice !== -1) {
                    const jugadorExpulsado = partida.jugadores[indice];
                    if (!partida.expulsados) partida.expulsados = new Map();
                    partida.expulsados.set(jugadorExpulsado.playerId, {
                        nombre: jugadorExpulsado.nombre,
                        avatar: jugadorExpulsado.avatar || null
                    });
                    partida.jugadores.splice(indice, 1);
                    if (partida.listosLobbySet) partida.listosLobbySet.delete(jugadorExpulsado.playerId);
                    enviarMensajeSistema(clave, `${jugadorExpulsado.nombre} fue expulsado de la sala.`, 'alerta');
                    io.to(jugadorExpulsado.id).emit('fuisteExpulsado');
                    actualizarLobby(clave, { tipo: 'leave', jugador: jugadorExpulsado.nombre });
                }
                break;
            }
        }
    });

    socket.on('desbloquearJugador', (datos) => {
        const { playerId } = datos || {};
        if (!playerId) return;
        for (const clave in partidas) {
            const partida = partidas[clave];
            if (partida.anfitrionId === socket.id) {
                if (partida.expulsados && partida.expulsados.has(playerId)) {
                    const info = partida.expulsados.get(playerId);
                    partida.expulsados.delete(playerId);
                    enviarMensajeSistema(clave, `${info.nombre || 'Jugador'} fue desbloqueado y puede volver a entrar.`, 'evento');
                    actualizarLobby(clave);
                }
                break;
            }
        }
    });

});

// Limpieza automática de salas inactivas (todos ausentes por más de 30 min)
setInterval(() => {
    const ahora = Date.now();
    for (const clave in partidas) {
        const p = partidas[clave];
        const todosAusentes = p.jugadores.length === 0 || p.jugadores.every(j => j.estado === 'ausente');
        const inactivaMs = ahora - (p.ultimaActividad || ahora);
        if (todosAusentes && inactivaMs > 30 * 60 * 1000) {
            limpiarTimersAutoRespaldo(p);
            if (p.cierreTimer) clearTimeout(p.cierreTimer);
            delete partidas[clave];
            emitirListaSalas();
            console.log(`[CLEANUP] Sala inactiva ${clave} eliminada automáticamente.`);
        }
    }
}, 5 * 60 * 1000);



// Iniciar el servidor
server.listen(PORT, () => {
    console.log(`--- Servidor de Bingo ---`);
    console.log(`Servidor corriendo en el puerto ${PORT}`);
    console.log(`Abre esta dirección en los navegadores de tu red local:`);
    console.log(`http://[TU_IP_LOCAL]:${PORT}`);
});