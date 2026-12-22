// =========================================================
// LOBBY UI: Sala de espera, Ranking (sin columna de victorias) y Cartones
// =========================================================
const btnCargarCartonHost = document.getElementById('btnCargarCartonHost');
const btnCargarCartonJugador = document.getElementById('btnCargarCartonJugador');
const btnCerrarGestor = document.getElementById('btnCerrarGestor');

if (btnCargarCartonHost) btnCargarCartonHost.addEventListener('click', () => CardManager.abrirModal());
if (btnCargarCartonJugador) btnCargarCartonJugador.addEventListener('click', () => CardManager.abrirModal());
if (btnCerrarGestor) btnCerrarGestor.addEventListener('click', () => CardManager.cerrarModal());

function recibirCartonDesdeGestor(nuevaCartilla) {
    miCartilla = nuevaCartilla;
    socket.emit('usarCartonFavorito', nuevaCartilla);
    if (checkGuardarFavorito) checkGuardarFavorito.checked = true;
    hablar("Cartón cargado exitosamente.");
}

function sincronizarToggleFavorito() {
    if (!miCartilla) return;
    const idActivo = CardManager.obtenerIdActivo();
    const debeEstarPrendido = !!idActivo;
    if (checkGuardarFavorito) checkGuardarFavorito.checked = debeEstarPrendido;
    if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = debeEstarPrendido;
}

if (btnSalirLobby) btnSalirLobby.addEventListener('click', salirDelJuegoTotalmente);
if (btnSalirPartidaJugador) {
    btnSalirPartidaJugador.addEventListener('click', () => {
        const modalAjustes = document.getElementById('modalAjustesArcade');
        if (modalAjustes) modalAjustes.classList.remove('visible');
        if (soyAnfitrion) {
            if (confirm("⚠️ ¿Estás seguro de cerrar la sala?\n\nEsto terminará la partida para TODOS los jugadores.")) {
                socket.emit('abandonarPartida');
                if (!usuarioLogueadoNombre) localStorage.removeItem(PLAYER_ID_KEY);
                location.reload();
            }
        } else {
            salirDelJuegoTotalmente();
        }
    });
}

// Selector Patrones
const dropdown = document.getElementById('dropdownPatrones');
if (dropdown) {
    const trigger = dropdown.querySelector('.select-trigger');
    const textoTrigger = document.getElementById('textoPatronSeleccionado');
    const opciones = dropdown.querySelectorAll('.option');

    trigger.addEventListener('click', e => { e.stopPropagation(); dropdown.classList.toggle('open'); });
    opciones.forEach(opcion => {
        opcion.addEventListener('click', () => {
            opciones.forEach(op => op.classList.remove('selected'));
            opcion.classList.add('selected');
            patronSeleccionado = opcion.dataset.value;
            if (textoTrigger) textoTrigger.textContent = opcion.textContent;
            dropdown.classList.remove('open');
        });
    });
    document.addEventListener('click', e => {
        if (!dropdown.contains(e.target)) dropdown.classList.remove('open');
    });
}

if (btnEmpezarPartida) {
    btnEmpezarPartida.addEventListener('click', () => {
        const monto = inputMontoApuesta ? inputMontoApuesta.value : 0;
        socket.emit('empezarPartida', { patron: patronSeleccionado, montoApuesta: monto });
    });
}

if (btnCambiarCarton) {
    btnCambiarCarton.addEventListener('click', () => {
        CardManager.fijarIdActivo(null);
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        btnCambiarCarton.disabled = true;
        btnCambiarCarton.textContent = "🔄 Generando...";
        socket.emit('pedirNuevoCarton');
    });
}

if (btnCambiarCartonHost) {
    btnCambiarCartonHost.addEventListener('click', () => {
        CardManager.fijarIdActivo(null);
        if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = false;
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        btnCambiarCartonHost.disabled = true;
        btnCambiarCartonHost.textContent = "🔄 Generando...";
        socket.emit('pedirNuevoCarton');
    });
}

if (checkGuardarFavorito) {
    checkGuardarFavorito.addEventListener('change', () => {
        if (checkGuardarFavorito.checked) {
            if (miCartilla) {
                CardManager.guardarFavorito(miCartilla);
                hablar("Cartón guardado en colección.");
            }
        } else {
            CardManager.eliminarActivoDeColeccion();
            hablar("Cartón ya no es favorito.");
        }
        sincronizarToggleFavorito();
    });
}

if (checkGuardarFavoritoHost) {
    checkGuardarFavoritoHost.addEventListener('change', () => {
        if (checkGuardarFavoritoHost.checked) {
            if (miCartilla) {
                CardManager.guardarFavorito(miCartilla);
                hablar("Cartón guardado en colección.");
            }
        } else {
            CardManager.eliminarActivoDeColeccion();
            hablar("Cartón ya no es favorito.");
        }
        sincronizarToggleFavorito();
    });
}

socket.on('actualizarLobby', datos => {
    if (datos.eventoInfo && (datos.eventoInfo.tipo === 'ausente' || datos.eventoInfo.tipo === 'presente')) {
        SoundFX.playPop();
    } else {
        SoundFX.playChime();
    }

    lobbyListaJugadores.innerHTML = '';
    datos.jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-ranking';

        const avatarInner = j.avatar
            ? `<img src="${j.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="avatar-fallback-mini">👤</span>`;
        const nivelBadge = `<span class="badge-nivel-mini">Nv.${j.nivel || 1}</span>`;
        const rankClass = index === 0 ? 'rank-star-1' : (index === 1 ? 'rank-star-2' : (index === 2 ? 'rank-star-3' : 'rank-star-n'));
        const rankHtml = `<span class="rank-star-badge ${rankClass}">★${index + 1}</span>`;
        const claseNombre = j.esAnfitrion ? 'color:#b9770e; font-weight:900;' : 'color:#4a2c0a;';
        const claseEstado = j.estado === 'ausente' ? 'status-rojo' : 'status-verde';

        let botonExpulsar = '';
        if (soyAnfitrion && !j.esAnfitrion) {
            botonExpulsar = `<button class="btn-expulsar" onclick="window.expulsarJugador('${j.playerId}')" title="Expulsar jugador">❌</button>`;
        }

        div.innerHTML = `
            <div class="rank-num">${rankHtml}</div>
            <div class="rank-nombre" style="${claseNombre}">
                <div class="avatar-status-wrap">
                    ${avatarInner}
                    <div class="status-circle ${claseEstado}"></div>
                </div>
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${j.nombre}</span>${nivelBadge}
            </div>
            <div class="rank-saldo">S/. ${(j.saldo || 0).toFixed(2)}</div>
            <div class="rank-kick">${botonExpulsar}</div>
        `;
        lobbyListaJugadores.appendChild(div);
    });

    if (typeof actualizarModalGestion === 'function') {
        actualizarModalGestion(datos.jugadores);
    }
});

window.expulsarJugador = function (playerId) {
    if (confirm("¿Estás seguro de expulsar a este jugador?")) {
        socket.emit('expulsarJugador', { playerId });
    }
};

const modalGestionJugadores = document.getElementById('modalGestionJugadores');
const btnCerrarGestionJugadores = document.getElementById('btnCerrarGestionJugadores');
const btnGestionarJugadoresHost = document.getElementById('btnGestionarJugadoresHost');
const listaGestionJugadores = document.getElementById('listaGestionJugadores');

if (btnGestionarJugadoresHost && modalGestionJugadores) {
    btnGestionarJugadoresHost.addEventListener('click', () => {
        const modalAjustes = document.getElementById('modalAjustesArcade');
        if (modalAjustes) modalAjustes.classList.remove('visible');
        modalGestionJugadores.classList.add('visible');
    });
}
const btnCerrarGestionJugadoresX = document.getElementById('btnCerrarGestionJugadoresX');
if (btnCerrarGestionJugadores && modalGestionJugadores) {
    btnCerrarGestionJugadores.addEventListener('click', () => modalGestionJugadores.classList.remove('visible'));
}
if (btnCerrarGestionJugadoresX && modalGestionJugadores) {
    btnCerrarGestionJugadoresX.addEventListener('click', () => modalGestionJugadores.classList.remove('visible'));
}

window.actualizarModalGestion = function (jugadores) {
    if (!listaGestionJugadores) return;
    listaGestionJugadores.innerHTML = '';
    jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-gestion-card';

        const rankClass = index === 1 ? 'r2' : (index === 2 ? 'r3' : '');
        const avatarInner = j.avatar
            ? `<img src="${j.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="avatar-fallback-mini">👤</span>`;
        const claseEstado = j.estado === 'ausente' ? 'status-rojo' : 'status-verde';
        const hostBadge = j.esAnfitrion ? `<span class="gestion-host-badge">Anfitrión</span>` : '';

        let botonExpulsar = '';
        if (soyAnfitrion && !j.esAnfitrion) {
            botonExpulsar = `<button type="button" class="btn-kick-circle" onclick="window.expulsarJugador('${j.playerId}')" title="Expulsar jugador">✕</button>`;
        }

        div.innerHTML = `
            <div class="gestion-rank ${rankClass}">#${index + 1}</div>
            <div class="gestion-player-info">
                <div class="avatar-status-wrap">
                    ${avatarInner}
                    <div class="status-circle ${claseEstado}"></div>
                </div>
                <div class="gestion-name-stack">
                    <span class="gestion-name-text">${j.nombre}</span>
                    ${hostBadge}
                </div>
            </div>
            <div class="gestion-saldo">S/. ${(j.saldo || 0).toFixed(2)}</div>
            <div style="text-align:center;">${botonExpulsar}</div>
        `;
        listaGestionJugadores.appendChild(div);
    });
};
