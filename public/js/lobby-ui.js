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

if (btnSalirLobby) btnSalirLobby.addEventListener('click', () => {
    salirDelJuegoTotalmente();
});
if (btnSalirPartidaJugador) {
    btnSalirPartidaJugador.addEventListener('click', () => {
        const modalAjustes = document.getElementById('modalAjustesArcade');
        if (modalAjustes) modalAjustes.classList.remove('visible');
        if (soyAnfitrion) {
            mostrarConfirmArcade(
                '¿Estás seguro de cerrar la sala?\n\nEsto terminará la partida para TODOS los jugadores.',
                () => {
                    if (typeof mostrarCargando === 'function') mostrarCargando('Cerrando sala...');
                    socket.emit('abandonarPartida');
                    if (!usuarioLogueadoNombre) localStorage.removeItem(PLAYER_ID_KEY);
                    location.reload();
                },
                { titulo: 'CERRAR SALA', textoOk: 'Sí, cerrar', claseOk: 'btn-arcade-rojo' }
            );
        } else {
            salirDelJuegoTotalmente();
        }
    });
}

// Selector Patrones (Modal Arcade)
const btnAbrirModalPatron = document.getElementById('btnAbrirModalPatron');
const modalPatronArcade = document.getElementById('modalPatronArcade');
const btnCerrarPatronModalX = document.getElementById('btnCerrarPatronModalX');
const textoPatronSeleccionado = document.getElementById('textoPatronSeleccionado');

if (btnAbrirModalPatron && modalPatronArcade) {
    btnAbrirModalPatron.addEventListener('click', () => modalPatronArcade.classList.add('visible'));
}
if (btnCerrarPatronModalX && modalPatronArcade) {
    btnCerrarPatronModalX.addEventListener('click', () => modalPatronArcade.classList.remove('visible'));
}
if (modalPatronArcade) {
    modalPatronArcade.addEventListener('click', e => {
        if (e.target === modalPatronArcade) modalPatronArcade.classList.remove('visible');
    });
    modalPatronArcade.querySelectorAll('.btn-patron-opcion').forEach(btn => {
        btn.addEventListener('click', () => {
            modalPatronArcade.querySelectorAll('.btn-patron-opcion').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            patronSeleccionado = btn.dataset.value;
            if (textoPatronSeleccionado) textoPatronSeleccionado.textContent = btn.dataset.label || btn.textContent;
            modalPatronArcade.classList.remove('visible');
        });
    });
}

// Selector Monto de Apuesta (Modal Arcade)
const btnAbrirModalApuesta = document.getElementById('btnAbrirModalApuesta');
const modalApuestaArcade = document.getElementById('modalApuestaArcade');
const btnCerrarApuestaModalX = document.getElementById('btnCerrarApuestaModalX');
const inputMontoApuestaModal = document.getElementById('inputMontoApuestaModal');
const btnGuardarApuestaModal = document.getElementById('btnGuardarApuestaModal');
const textoMontoApuesta = document.getElementById('textoMontoApuesta');

function aplicarMontoApuesta(valorRaw) {
    const num = Math.max(0, parseFloat(String(valorRaw).replace(',', '.')) || 0);
    const formatted = num.toFixed(2);
    if (inputMontoApuesta) inputMontoApuesta.value = formatted;
    if (textoMontoApuesta) textoMontoApuesta.textContent = formatted;
    if (inputMontoApuestaModal) inputMontoApuestaModal.value = formatted;
}

if (btnAbrirModalApuesta && modalApuestaArcade) {
    btnAbrirModalApuesta.addEventListener('click', () => {
        if (inputMontoApuestaModal && inputMontoApuesta) {
            inputMontoApuestaModal.value = inputMontoApuesta.value || '1.00';
        }
        modalApuestaArcade.classList.add('visible');
        setTimeout(() => {
            if (inputMontoApuestaModal) {
                inputMontoApuestaModal.focus();
                inputMontoApuestaModal.select();
            }
        }, 80);
    });
}
if (btnCerrarApuestaModalX && modalApuestaArcade) {
    btnCerrarApuestaModalX.addEventListener('click', () => modalApuestaArcade.classList.remove('visible'));
}
if (modalApuestaArcade) {
    modalApuestaArcade.addEventListener('click', e => {
        if (e.target === modalApuestaArcade) modalApuestaArcade.classList.remove('visible');
    });
    modalApuestaArcade.querySelectorAll('.btn-preset-apuesta').forEach(btn => {
        btn.addEventListener('click', () => {
            if (inputMontoApuestaModal) inputMontoApuestaModal.value = btn.dataset.val;
        });
    });
}
if (btnGuardarApuestaModal && modalApuestaArcade) {
    btnGuardarApuestaModal.addEventListener('click', () => {
        aplicarMontoApuesta(inputMontoApuestaModal ? inputMontoApuestaModal.value : 0);
        modalApuestaArcade.classList.remove('visible');
    });
}
if (inputMontoApuestaModal && modalApuestaArcade) {
    inputMontoApuestaModal.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            aplicarMontoApuesta(inputMontoApuestaModal.value);
            modalApuestaArcade.classList.remove('visible');
        }
    });
}

if (btnEmpezarPartida) {
    btnEmpezarPartida.addEventListener('click', () => {
        const monto = inputMontoApuesta ? inputMontoApuesta.value : 0;
        if (typeof mostrarCargando === 'function') mostrarCargando('Iniciando partida...');
        socket.emit('empezarPartida', { patron: patronSeleccionado, montoApuesta: monto });
    });
}

if (btnCambiarCarton) {
    btnCambiarCarton.addEventListener('click', () => {
        CardManager.fijarIdActivo(null);
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        btnCambiarCarton.disabled = true;
        btnCambiarCarton.innerHTML = '<span class="ic-svg ic-sm ic-swap"></span> Generando...';
        socket.emit('pedirNuevoCarton');
    });
}

if (btnCambiarCartonHost) {
    btnCambiarCartonHost.addEventListener('click', () => {
        CardManager.fijarIdActivo(null);
        if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = false;
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        btnCambiarCartonHost.disabled = true;
        btnCambiarCartonHost.innerHTML = '<span class="ic-svg ic-sm ic-swap"></span> Generando...';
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

const lobbySalaConfigHost = document.getElementById('lobbySalaConfigHost');
const lobbySalaInfoJugador = document.getElementById('lobbySalaInfoJugador');
const inputNombreSalaLobby = document.getElementById('inputNombreSalaLobby');
const btnGuardarNombreSala = document.getElementById('btnGuardarNombreSala');
const btnTogglePrivacidadSala = document.getElementById('btnTogglePrivacidadSala');
const lobbyPasswordBox = document.getElementById('lobbyPasswordBox');
const inputPasswordSalaLobby = document.getElementById('inputPasswordSalaLobby');
const btnGuardarPasswordSala = document.getElementById('btnGuardarPasswordSala');
let salaEsPublicaActual = false;

function flashCheckBtn(btn) {
    if (!btn) return;
    btn.classList.add('saved');
    setTimeout(() => btn.classList.remove('saved'), 900);
}

function actualizarUIInfoSala(datos) {
    if (!datos) return;
    if (typeof datos.esPublica === 'boolean') salaEsPublicaActual = datos.esPublica;
    if (typeof datos.permitirIngresoEnJuego === 'boolean') {
        const chkLate = document.getElementById('checkPermitirIngresoJuego');
        if (chkLate) chkLate.checked = datos.permitirIngresoEnJuego;
    }
    if (datos.maxJugadores) {
        window.salaMaxJugadoresActual = datos.maxJugadores;
        document.querySelectorAll('#selectorMaxJugadores .btn-max-jug').forEach(btn => {
            btn.classList.toggle('activo', parseInt(btn.dataset.max, 10) === Number(datos.maxJugadores));
        });
    }
    if (datos.numeroSala) {
        window.salaNumeroActual = datos.numeroSala;
        const numFmt = `#${formatearNumSala(datos.numeroSala)}`;
        const numDisp = document.getElementById('lobbyNumeroDisplay');
        if (numDisp) numDisp.textContent = numFmt;
        if (displayClaveAnfitrion) displayClaveAnfitrion.textContent = numFmt;
        if (displayClaveJugador) displayClaveJugador.textContent = numFmt;
    }
    if (datos.password) {
        window.salaPasswordActual = datos.password;
        if (inputPasswordSalaLobby && document.activeElement !== inputPasswordSalaLobby) {
            inputPasswordSalaLobby.value = datos.password;
        }
    }
    const nombreSala = datos.nombreSala || (datos.numeroSala ? `Sala #${formatearNumSala(datos.numeroSala)}` : 'Sala');
    window.salaNombreActual = nombreSala;

    if (soyAnfitrion) {
        if (lobbySalaConfigHost) lobbySalaConfigHost.classList.remove('oculto');
        if (lobbySalaInfoJugador) lobbySalaInfoJugador.classList.add('oculto');
        const bListo = document.getElementById('badgeListosLobbyHost');
        if (bListo) bListo.classList.remove('oculto');
        if (inputNombreSalaLobby && document.activeElement !== inputNombreSalaLobby) {
            inputNombreSalaLobby.value = nombreSala;
        }
        if (btnTogglePrivacidadSala) {
            btnTogglePrivacidadSala.classList.remove('oculto');
            btnTogglePrivacidadSala.innerHTML = salaEsPublicaActual
                ? '<span class="ic-svg ic-sm ic-globe"></span> Pública'
                : '<span class="ic-svg ic-sm ic-lock"></span> Privada';
            btnTogglePrivacidadSala.classList.toggle('es-publica', salaEsPublicaActual);
        }
        if (lobbyPasswordBox) {
            lobbyPasswordBox.classList.toggle('oculto', salaEsPublicaActual);
        }
        if (inputPasswordSalaLobby && !inputPasswordSalaLobby.value && window.salaPasswordActual) {
            inputPasswordSalaLobby.value = window.salaPasswordActual;
        }
    } else {
        if (lobbySalaConfigHost) lobbySalaConfigHost.classList.add('oculto');
        if (lobbyPasswordBox) lobbyPasswordBox.classList.add('oculto');
        if (btnTogglePrivacidadSala) btnTogglePrivacidadSala.classList.add('oculto');
        const bListo = document.getElementById('badgeListosLobbyHost');
        if (bListo) bListo.classList.add('oculto');
        if (lobbySalaInfoJugador) {
            lobbySalaInfoJugador.classList.remove('oculto');
            lobbySalaInfoJugador.innerHTML = salaEsPublicaActual
                ? `<span class="ic-svg ic-sm ic-globe"></span> ${nombreSala} · Pública (solo texto)`
                : `<span class="ic-svg ic-sm ic-lock"></span> ${nombreSala} · Privada`;
        }
    }
}

function guardarNombreSala() {
    if (!soyAnfitrion || !inputNombreSalaLobby) return;
    const val = inputNombreSalaLobby.value.trim();
    if (!val) return;
    socket.emit('actualizarConfigSala', { nombreSala: val });
    inputNombreSalaLobby.blur();
    flashCheckBtn(btnGuardarNombreSala);
}

if (inputNombreSalaLobby) {
    inputNombreSalaLobby.addEventListener('keydown', e => {
        if (e.key === 'Enter') guardarNombreSala();
    });
}
if (btnGuardarNombreSala) {
    btnGuardarNombreSala.addEventListener('click', guardarNombreSala);
}

function guardarPasswordSala() {
    if (!soyAnfitrion || !inputPasswordSalaLobby) return;
    const val = inputPasswordSalaLobby.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (val.length < 3) {
        mostrarAvisoArcade('La contraseña debe tener al menos 3 letras o números.');
        return;
    }
    inputPasswordSalaLobby.value = val;
    window.salaPasswordActual = val;
    socket.emit('actualizarConfigSala', { password: val });
    inputPasswordSalaLobby.blur();
    flashCheckBtn(btnGuardarPasswordSala);
}

if (inputPasswordSalaLobby) {
    inputPasswordSalaLobby.addEventListener('keydown', e => {
        if (e.key === 'Enter') guardarPasswordSala();
    });
}
if (btnGuardarPasswordSala) {
    btnGuardarPasswordSala.addEventListener('click', guardarPasswordSala);
}

if (btnTogglePrivacidadSala) {
    btnTogglePrivacidadSala.addEventListener('click', () => {
        if (!soyAnfitrion) return;
        salaEsPublicaActual = !salaEsPublicaActual;
        btnTogglePrivacidadSala.innerHTML = salaEsPublicaActual
            ? '<span class="ic-svg ic-sm ic-globe"></span> Pública'
            : '<span class="ic-svg ic-sm ic-lock"></span> Privada';
        btnTogglePrivacidadSala.classList.toggle('es-publica', salaEsPublicaActual);
        if (lobbyPasswordBox) lobbyPasswordBox.classList.toggle('oculto', salaEsPublicaActual);
        socket.emit('actualizarConfigSala', { esPublica: salaEsPublicaActual });
    });
}

document.querySelectorAll('#selectorMaxJugadores .btn-max-jug').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!soyAnfitrion) return;
        const maxVal = parseInt(btn.dataset.max, 10);
        if (!maxVal) return;
        document.querySelectorAll('#selectorMaxJugadores .btn-max-jug').forEach(b => b.classList.remove('activo'));
        btn.classList.add('activo');
        window.salaMaxJugadoresActual = maxVal;
        socket.emit('actualizarConfigSala', { maxJugadores: maxVal });
    });
});

const checkPermitirIngresoJuego = document.getElementById('checkPermitirIngresoJuego');
if (checkPermitirIngresoJuego) {
    checkPermitirIngresoJuego.addEventListener('change', () => {
        if (!soyAnfitrion) return;
        socket.emit('actualizarConfigSala', { permitirIngresoEnJuego: checkPermitirIngresoJuego.checked });
    });
}

socket.on('configSalaActualizada', datos => {
    actualizarUIInfoSala(datos);
});

socket.on('passwordSalaActualizada', datos => {
    if (datos && datos.password) {
        window.salaPasswordActual = datos.password;
        if (inputPasswordSalaLobby) inputPasswordSalaLobby.value = datos.password;
    }
});

// --- MODAL INFO DE SALA (al tocar #101 en la cabecera de juego) ---
const modalInfoSala = document.getElementById('modalInfoSala');
const btnCerrarInfoSalaX = document.getElementById('btnCerrarInfoSalaX');
const btnCopiarLinkDesdeModalInfo = document.getElementById('btnCopiarLinkDesdeModalInfo');

function abrirModalInfoSala() {
    if (!modalInfoSala) return;
    const nom = document.getElementById('infoSalaNombre');
    const num = document.getElementById('infoSalaNumero');
    const priv = document.getElementById('infoSalaPrivacidad');
    const passRow = document.getElementById('infoSalaPassRow');
    const passVal = document.getElementById('infoSalaPassword');

    if (nom) nom.textContent = window.salaNombreActual || 'Sala';
    if (num) num.textContent = window.salaNumeroActual ? `#${formatearNumSala(window.salaNumeroActual)}` : '#---';
    if (priv) priv.innerHTML = salaEsPublicaActual
        ? '<span class="ic-svg ic-sm ic-globe"></span> Pública'
        : '<span class="ic-svg ic-sm ic-lock"></span> Privada';

    const mostrarPass = soyAnfitrion && !salaEsPublicaActual && window.salaPasswordActual;
    if (passRow) passRow.classList.toggle('oculto', !mostrarPass);
    if (passVal && mostrarPass) passVal.textContent = window.salaPasswordActual;

    modalInfoSala.classList.add('visible');
}

document.querySelectorAll('.btn-info-sala-header').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        abrirModalInfoSala();
    });
});
if (btnCerrarInfoSalaX && modalInfoSala) {
    btnCerrarInfoSalaX.addEventListener('click', () => modalInfoSala.classList.remove('visible'));
}
if (modalInfoSala) {
    modalInfoSala.addEventListener('click', e => {
        if (e.target === modalInfoSala) modalInfoSala.classList.remove('visible');
    });
}
if (btnCopiarLinkDesdeModalInfo) {
    btnCopiarLinkDesdeModalInfo.addEventListener('click', () => {
        const btnOrig = document.getElementById('btnCopiarInvitacion');
        if (btnOrig) btnOrig.click();
        btnCopiarLinkDesdeModalInfo.innerHTML = '<span class="ic-svg ic-sm ic-check"></span> Copiado';
        setTimeout(() => { btnCopiarLinkDesdeModalInfo.innerHTML = '<span class="ic-svg ic-sm ic-copy"></span> Copiar Link'; }, 2000);
    });
}

socket.on('actualizarLobby', datos => {
    actualizarUIInfoSala(datos);
    if (typeof aplicarEstadoVozSala === 'function' && typeof datos.vozHabilitada === 'boolean') {
        aplicarEstadoVozSala(datos.vozHabilitada);
    }
    if (datos.eventoInfo) {
        if (datos.eventoInfo.tipo === 'join' || datos.eventoInfo.tipo === 'presente') {
            if (typeof SoundFX !== 'undefined' && SoundFX.playPlayerJoin) SoundFX.playPlayerJoin();
        } else if (datos.eventoInfo.tipo === 'leave' || datos.eventoInfo.tipo === 'ausente') {
            if (typeof SoundFX !== 'undefined' && SoundFX.playPlayerLeave) SoundFX.playPlayerLeave();
        }
    }

    lobbyListaJugadores.innerHTML = '';
    datos.jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-ranking';

        const avatarInner = j.avatar
            ? `<img src="${j.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="avatar-fallback-mini"><span class="ic-svg ic-user" style="width:18px;height:18px;"></span></span>`;
        const nivelBadge = `<span class="badge-nivel-mini">Nv.${j.nivel || 1}</span>`;
        const rangoObj = (typeof obtenerRangoNivel === 'function') ? obtenerRangoNivel(j.nivel || 1) : null;
        const rankHtml = rangoObj
            ? `<span class="rango-badge-svg" title="${rangoObj.nombre} (Nv.${j.nivel || 1})">${rangoObj.svg}</span>`
            : `<span class="rank-star-badge rank-star-n">★${index + 1}</span>`;
        const claseNombre = j.esAnfitrion ? 'color:#b9770e; font-weight:900;' : 'color:#4a2c0a;';
        const claseEstado = j.estado === 'ausente' ? 'status-rojo' : 'status-verde';

        let botonExpulsar = '';
        if (j.esAnfitrion) {
            botonExpulsar = `<span class="badge-host-crown" title="Anfitrión"><svg viewBox="0 0 24 24" width="20" height="20" fill="#f5b82e" stroke="#8c5206" stroke-width="1.6" stroke-linejoin="round"><path d="M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8z"/></svg></span>`;
        } else if (soyAnfitrion) {
            botonExpulsar = `<button class="btn-expulsar" onclick="window.expulsarJugador('${j.playerId}')" title="Expulsar jugador"><span class="ic-svg ic-sm ic-kick"></span></button>`;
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
            <div class="rank-saldo"><span class="coin-icon"></span> ${(j.saldo || 0).toFixed(2)}</div>
            <div class="rank-kick">${botonExpulsar}</div>
        `;
        lobbyListaJugadores.appendChild(div);
    });

    if (typeof actualizarModalGestion === 'function') {
        actualizarModalGestion(datos.jugadores, datos.expulsados || []);
    }

    if (window._pendingKickPlayerId && Array.isArray(datos.jugadores)) {
        const sigueEnSala = datos.jugadores.some(j => j.playerId === window._pendingKickPlayerId);
        if (!sigueEnSala && typeof _cerrarDialogoArcade === 'function') {
            _cerrarDialogoArcade(null);
        }
    }
});

window.expulsarJugador = function (playerId) {
    mostrarConfirmArcade(
        '¿Estás seguro de expulsar a este jugador?',
        () => {
            socket.emit('expulsarJugador', { playerId });
        },
        { titulo: 'EXPULSAR', textoOk: 'Sí, expulsar', claseOk: 'btn-arcade-rojo', esKickPlayerId: playerId }
    );
};

const btnListoLobbyJugador = document.getElementById('btnListoLobbyJugador');
const badgeListosLobbyHost = document.getElementById('badgeListosLobbyHost');
let estoyListoLobby = false;

function resetearEstadoListoLobby() {
    estoyListoLobby = false;
    if (btnListoLobbyJugador) {
        btnListoLobbyJugador.classList.remove('estoy-listo');
        btnListoLobbyJugador.textContent = '¡ESTOY LISTO!';
    }
}

if (btnListoLobbyJugador) {
    btnListoLobbyJugador.addEventListener('click', () => {
        if (soyAnfitrion) return;
        estoyListoLobby = !estoyListoLobby;
        btnListoLobbyJugador.classList.toggle('estoy-listo', estoyListoLobby);
        btnListoLobbyJugador.textContent = estoyListoLobby ? 'LISTO ✓' : '¡ESTOY LISTO!';
        socket.emit('jugadorListoLobby');
    });
}

socket.on('estadoListosLobby', datos => {
    if (!badgeListosLobbyHost || !datos) return;
    if (soyAnfitrion) {
        badgeListosLobbyHost.classList.remove('oculto');
        badgeListosLobbyHost.textContent = `✓ ${datos.listos}/${datos.total}`;
        badgeListosLobbyHost.classList.toggle('todos-listos', datos.total > 0 && datos.listos === datos.total);
    } else {
        badgeListosLobbyHost.classList.add('oculto');
    }
});

socket.on('reiniciarLobby', () => {
    resetearEstadoListoLobby();
});

socket.on('partidaIniciada', () => {
    resetearEstadoListoLobby();
});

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

window.desbloquearJugador = function (playerId) {
    socket.emit('desbloquearJugador', { playerId });
};

window.actualizarModalGestion = function (jugadores, expulsados = []) {
    if (!listaGestionJugadores) return;
    listaGestionJugadores.innerHTML = '';
    jugadores.forEach((j, index) => {
        const div = document.createElement('div');
        div.className = 'fila-gestion-card';

        const rankClass = index === 1 ? 'r2' : (index === 2 ? 'r3' : '');
        const avatarInner = j.avatar
            ? `<img src="${j.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="avatar-fallback-mini"><span class="ic-svg ic-user" style="width:18px;height:18px;"></span></span>`;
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
            <div class="gestion-saldo"><span class="coin-icon"></span> ${(j.saldo || 0).toFixed(2)}</div>
            <div style="text-align:center;">${botonExpulsar}</div>
        `;
        listaGestionJugadores.appendChild(div);
    });

    const secExp = document.getElementById('seccionExpulsados');
    const listaExp = document.getElementById('listaExpulsadosGestion');
    if (secExp && listaExp) {
        if (soyAnfitrion && Array.isArray(expulsados) && expulsados.length > 0) {
            secExp.classList.remove('oculto');
            listaExp.innerHTML = '';
            expulsados.forEach(e => {
                const row = document.createElement('div');
                row.className = 'fila-gestion-card';
                row.style.gridTemplateColumns = '1fr auto';
                const avatarInner = e.avatar
                    ? `<img src="${e.avatar}" class="avatar-mini-lobby" alt="">`
                    : `<span class="avatar-fallback-mini"><span class="ic-svg ic-user" style="width:18px;height:18px;"></span></span>`;
                row.innerHTML = `
                    <div class="gestion-player-info">
                        <div class="avatar-status-wrap">${avatarInner}</div>
                        <div class="gestion-name-stack">
                            <span class="gestion-name-text">${e.nombre}</span>
                        </div>
                    </div>
                    <button type="button" class="btn-arcade btn-arcade-verde" style="margin:0; padding:5px 10px; font-size:11.5px; width:auto;" onclick="window.desbloquearJugador('${e.playerId}')">Desbloquear</button>
                `;
                listaExp.appendChild(row);
            });
        } else {
            secExp.classList.add('oculto');
            listaExp.innerHTML = '';
        }
    }
};
