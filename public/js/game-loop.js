// =========================================================
// GAME LOOP: Partida, Sorteo, Cartilla, Bingo y Reconexión
// =========================================================

if (btnToggleCartillaHost && panelCartillaHost) {
    btnToggleCartillaHost.addEventListener('click', () => {
        panelCartillaHost.classList.toggle('abierto');
    });
}

if (btnCantarBingoHost) {
    btnCantarBingoHost.addEventListener('click', () => {
        socket.emit('cantarBingo', { marcas: misMarcas });
        btnCantarBingoHost.disabled = true;
        btnCantarBingoHost.textContent = 'VERIFICANDO...';
    });
}

if (btnSortearFicha) {
    let _shakePressTimer = null;
    let _shakeActivoLocal = false;
    let _pointerDownActivo = false;

    // Switch reversible: pon false para revertir al instante la animación de la bolsita
    window.USAR_BOLSA_ANIMADA = true;
    let _bagPourTimer = null;

    const getBags = () => document.querySelectorAll('.bingo-bag-overlay');

    const setBolillaShaking = (on) => {
        if (window.USAR_BOLSA_ANIMADA) {
            // Quitar el temblor de la bolilla actual para no marear
            if (fichaActual) fichaActual.classList.remove('is-shaking');
            const jAct = document.getElementById('jugadorFichaActual');
            if (jAct) jAct.classList.remove('is-shaking');

            if (_bagPourTimer) { clearTimeout(_bagPourTimer); _bagPourTimer = null; }
            getBags().forEach(bag => {
                if (on) {
                    bag.classList.remove('is-bag-pour');
                    void bag.offsetWidth;
                    bag.classList.add('is-bag-shaking');
                } else if (bag.classList.contains('is-bag-shaking')) {
                    bag.classList.remove('is-bag-shaking');
                    void bag.offsetWidth;
                    bag.classList.add('is-bag-pour');
                }
            });
            if (!on) {
                _bagPourTimer = setTimeout(() => {
                    getBags().forEach(b => b.classList.remove('is-bag-pour'));
                    _bagPourTimer = null;
                }, 620);
            }
        } else {
            if (fichaActual) fichaActual.classList.toggle('is-shaking', !!on);
            const jAct = document.getElementById('jugadorFichaActual');
            if (jAct) jAct.classList.toggle('is-shaking', !!on);
        }
    };

    const finalizarPresionSortear = (sacarBola) => {
        if (!_pointerDownActivo) return;
        _pointerDownActivo = false;
        if (_shakePressTimer) { clearTimeout(_shakePressTimer); _shakePressTimer = null; }
        if (_shakeActivoLocal) {
            _shakeActivoLocal = false;
            setBolillaShaking(false);
            if (typeof SoundFX !== 'undefined' && SoundFX.stopShake) SoundFX.stopShake();
            socket.emit('agitandoBolillas', { activo: false });
        }
        if (sacarBola && (!checkAutomatico || !checkAutomatico.checked) && !btnSortearFicha.disabled && !cierreBingoActivo) {
            btnSortearFicha.disabled = true;
            socket.emit('sortearFicha');
        }
    };

    btnSortearFicha.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if ((checkAutomatico && checkAutomatico.checked) || btnSortearFicha.disabled || cierreBingoActivo) return;
        _pointerDownActivo = true;
        // Si mantiene presionado > 150 ms, agita la bolsita para todos
        _shakePressTimer = setTimeout(() => {
            if (!_pointerDownActivo || btnSortearFicha.disabled || cierreBingoActivo) return;
            _shakeActivoLocal = true;
            setBolillaShaking(true);
            if (typeof SoundFX !== 'undefined' && SoundFX.startShake) SoundFX.startShake();
            socket.emit('agitandoBolillas', { activo: true });
        }, 150);
    });

    btnSortearFicha.addEventListener('pointerup', () => finalizarPresionSortear(true));
    btnSortearFicha.addEventListener('pointercancel', () => finalizarPresionSortear(false));
    btnSortearFicha.addEventListener('pointerleave', () => finalizarPresionSortear(false));
    btnSortearFicha.addEventListener('contextmenu', (e) => e.preventDefault());

    // Accesibilidad teclado (Enter/Espacio)
    btnSortearFicha.addEventListener('click', (e) => {
        if (e.detail === 0) {
            if ((checkAutomatico && checkAutomatico.checked) || btnSortearFicha.disabled || cierreBingoActivo) return;
            btnSortearFicha.disabled = true;
            socket.emit('sortearFicha');
        }
    });

    socket.on('agitandoBolillas', (datos) => {
        const on = !!(datos && datos.activo);
        setBolillaShaking(on);
        if (on) {
            if (typeof SoundFX !== 'undefined' && SoundFX.startShake) SoundFX.startShake();
        } else {
            if (typeof SoundFX !== 'undefined' && SoundFX.stopShake) SoundFX.stopShake();
        }
    });
}

if (checkAutomatico) {
    checkAutomatico.addEventListener('change', () => {
        if (checkAutomatico.checked) {
            let intervalo = parseInt(inputIntervalo.value, 10);
            if (isNaN(intervalo) || intervalo < 3) intervalo = 5;
            inputIntervalo.value = intervalo;
            inputIntervalo.disabled = true;

            const cicloAutomatico = () => {
                if (!cierreBingoActivo && checkAutomatico.checked) {
                    if (btnSortearFicha) btnSortearFicha.disabled = true;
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
}

function manejarClickCartilla(e) {
    const celda = e.target.closest('.celda-3d');
    if (celda && celda.dataset.numero) {
        if (celda.dataset.numero === 'GRATIS') return;
        celda.classList.toggle('marcada');

        const numero = parseInt(celda.dataset.numero);
        if (celda.classList.contains('marcada')) {
            SoundFX.playPop();
            if (!misMarcas.includes(numero)) misMarcas.push(numero);
        } else {
            misMarcas = misMarcas.filter(n => n !== numero);
        }

        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) localStorage.setItem(`bingoMarks-${playerId}`, JSON.stringify(misMarcas));
    }
}

if (cartillaJugador) cartillaJugador.addEventListener('click', manejarClickCartilla);
if (cartillaHostContainer) cartillaHostContainer.addEventListener('click', manejarClickCartilla);

if (btnCantarBingo) {
    btnCantarBingo.addEventListener('click', () => {
        socket.emit('cantarBingo', { marcas: misMarcas });
        btnCantarBingo.disabled = true;
        btnCantarBingo.textContent = 'VERIFICANDO...';
    });
}

if (btnVolverAlLobby) {
    btnVolverAlLobby.addEventListener('click', () => {
        modalFinJuego.classList.remove('visible');
        datosGanadorTemp = null;
        limpiarJuegoLocal();
        cambiarPantalla('pantalla-lobby');
    });
}

if (btnNuevaRondaHost) {
    btnNuevaRondaHost.addEventListener('click', () => {
        btnNuevaRondaHost.disabled = true;
        btnNuevaRondaHost.textContent = "Reiniciando...";
        if (typeof mostrarCargando === 'function') mostrarCargando('Volviendo al lobby...');
        socket.emit('forzarReinicioLobby');
    });
}

socket.on('reiniciarLobby', () => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    modalFinJuego.classList.remove('visible');
    if (btnNuevaRondaHost) {
        btnNuevaRondaHost.disabled = false;
        btnNuevaRondaHost.innerHTML = '<span class="ic-svg ic-sm ic-crown"></span> NUEVA RONDA';
    }
    datosGanadorTemp = null;
    limpiarJuegoLocal();

    if (soyAnfitrion) {
        lobbyVistaAnfitrion.style.display = 'flex';
        lobbyVistaJugador.style.display = 'none';
    } else {
        lobbyVistaAnfitrion.style.display = 'none';
        lobbyVistaJugador.style.display = 'block';
    }
    cambiarPantalla('pantalla-lobby');
    hablar("Volviendo al lobby.");
});

socket.on('partidaCreada', datos => {
    soyAnfitrion = true;
    if (typeof SoundFX !== 'undefined' && SoundFX.playRoomCreated) SoundFX.playRoomCreated();
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);
    lobbyClave.textContent = datos.clave;
    if (displayClaveAnfitrion) displayClaveAnfitrion.textContent = datos.numeroSala ? `#${formatearNumSala(datos.numeroSala)}` : `#${datos.clave}`;

    lobbyVistaAnfitrion.style.display = 'flex';
    lobbyVistaAnfitrion.style.flexDirection = 'column';
    lobbyVistaJugador.style.display = 'none';

    if (nombreAnfitrionDisplay) nombreAnfitrionDisplay.textContent = miNombre || "Anfitrión";
    window.salaNumeroActual = datos.numeroSala || 0;
    window.salaPasswordActual = datos.password || datos.clave || '';
    const numDisp = document.getElementById('lobbyNumeroDisplay');
    if (numDisp) numDisp.textContent = datos.numeroSala ? `#${formatearNumSala(datos.numeroSala)}` : `#${datos.clave}`;
    if (typeof aplicarEstadoVozSala === 'function') aplicarEstadoVozSala(datos.vozHabilitada);
    if (typeof actualizarUIInfoSala === 'function') actualizarUIInfoSala(datos);
    cambiarPantalla('pantalla-lobby');
});

socket.on('unionExitosa', datos => {
    soyAnfitrion = false;
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);
    lobbyClave.textContent = datos.clave;
    window.salaNumeroActual = datos.numeroSala || 0;
    const numDisp = document.getElementById('lobbyNumeroDisplay');
    if (numDisp) numDisp.textContent = datos.numeroSala ? `#${formatearNumSala(datos.numeroSala)}` : `#${datos.clave}`;
    const modalUnirse = document.getElementById('modalUnirseSala');
    if (modalUnirse) modalUnirse.classList.remove('visible');

    lobbyVistaAnfitrion.style.display = 'none';
    lobbyVistaJugador.style.display = 'block';
    if (typeof aplicarEstadoVozSala === 'function') aplicarEstadoVozSala(datos.vozHabilitada);
    if (typeof actualizarUIInfoSala === 'function') actualizarUIInfoSala(datos);
    cambiarPantalla('pantalla-lobby');
    if (window.entrandoDirectoAJuego && typeof mostrarCargando === 'function') {
        mostrarCargando('Entrando a la partida...');
    }

    const idActivo = CardManager.obtenerIdActivo();
    if (idActivo) {
        const cartonGuardado = CardManager.obtenerColeccion().find(c => c.id === idActivo);
        if (cartonGuardado) {
            esperandoCargaFavorito = true;
            socket.emit('usarCartonFavorito', cartonGuardado.cartilla);
            if (checkGuardarFavorito) checkGuardarFavorito.checked = true;
        } else {
            CardManager.fijarIdActivo(null);
            if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        }
    } else if (checkGuardarFavorito) {
        checkGuardarFavorito.checked = false;
    }
});

socket.on('errorUnion', msg => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    const modalUnirse = document.getElementById('modalUnirseSala');
    const errModal = document.getElementById('errorUnirseModal');
    const btnU = document.getElementById('btnUnirsePartida');
    const inpC = document.getElementById('inputClave');
    if (btnU) btnU.disabled = false;
    if (inpC) inpC.disabled = false;
    const modalVisible = modalUnirse && modalUnirse.classList.contains('visible');
    if (modalVisible && errModal) {
        mostrarErrorFlotante(errModal, msg);
    } else if (typeof mostrarAvisoArcade === 'function') {
        mostrarAvisoArcade(msg, null, 'NO SE PUDO ENTRAR');
    } else if (errModal) {
        mostrarErrorFlotante(errModal, msg);
    }
});

socket.on('cartonCambiado', nuevaCartilla => {
    if (nuevaCartilla) miCartilla = nuevaCartilla;
    setTimeout(() => {
        if (btnCambiarCarton) { btnCambiarCarton.disabled = false; btnCambiarCarton.innerHTML = '<span class="ic-svg ic-sm ic-swap"></span> Cambiar Cartón'; }
        if (btnCambiarCartonHost) { btnCambiarCartonHost.disabled = false; btnCambiarCartonHost.innerHTML = '<span class="ic-svg ic-sm ic-swap"></span> Cambiar Cartón'; }
    }, 500);

    if (esperandoCargaFavorito) {
        if (mensajeCambioCarton) {
            mensajeCambioCarton.textContent = "¡Favorito cargado!";
            mensajeCambioCarton.style.opacity = 1;
            mensajeCambioCarton.style.color = "#2ecc71";
        }
        hablar("Cartón cargado.");
        esperandoCargaFavorito = false;
        sincronizarToggleFavorito();
    } else {
        if (mensajeCambioCarton) {
            mensajeCambioCarton.textContent = "¡Nuevo cartón listo!";
            mensajeCambioCarton.style.opacity = 1;
            mensajeCambioCarton.style.color = "#f1c40f";
        }
        hablar("Cartón cambiado.");
        if (checkGuardarFavorito) checkGuardarFavorito.checked = false;
        if (checkGuardarFavoritoHost) checkGuardarFavoritoHost.checked = false;
    }
    if (mensajeCambioCarton) setTimeout(() => { mensajeCambioCarton.style.opacity = 0; }, 3000);
});

function dispararAnimacionBolilla(stageId, actualEl, prevEl) {
    const stage = document.getElementById(stageId);
    if (stage) {
        stage.classList.remove('is-drawing');
        void stage.offsetWidth;
        stage.classList.add('is-drawing');
    }
    if (actualEl) {
        actualEl.classList.remove('anim-bola-drop', 'anim-bola-pop');
        void actualEl.offsetWidth;
        actualEl.classList.add('anim-bola-drop');
    }
    if (prevEl) {
        prevEl.classList.remove('anim-bola-prev-slide');
        void prevEl.offsetWidth;
        prevEl.classList.add('anim-bola-prev-slide');
    }
}

function actualizarBolasJugador(ficha, animar = true) {
    const elAct = document.getElementById('jugadorFichaActual');
    const elPrev = document.getElementById('jugadorFichaAnterior');
    if (!elAct) return;
    if (elPrev && elAct.dataset.ficha) {
        elPrev.innerHTML = elAct.innerHTML;
        elPrev.dataset.ficha = elAct.dataset.ficha;
        if (elAct.dataset.letra) elPrev.dataset.letra = elAct.dataset.letra;
    }
    elAct.innerHTML = `<span class="letra-mini">${ficha.letra}</span><span class="num-grande">${ficha.numero}</span>`;
    elAct.dataset.ficha = `${ficha.letra}${ficha.numero}`;
    elAct.dataset.letra = ficha.letra;
    if (animar) {
        dispararAnimacionBolilla('spotlightStageJugador', elAct, elPrev);
    }
}

function resetBolasJugador() {
    const elAct = document.getElementById('jugadorFichaActual');
    const elPrev = document.getElementById('jugadorFichaAnterior');
    if (elAct) { elAct.textContent = '--'; delete elAct.dataset.ficha; delete elAct.dataset.letra; elAct.classList.remove('anim-bola-drop'); }
    if (elPrev) { elPrev.textContent = '--'; delete elPrev.dataset.ficha; delete elPrev.dataset.letra; elPrev.classList.remove('anim-bola-prev-slide'); }
}

socket.on('partidaIniciada', datos => {
    window.entrandoDirectoAJuego = false;
    if (typeof SoundFX !== 'undefined' && SoundFX.playGameStart) SoundFX.playGameStart();
    limpiarJuegoLocal();
    resetBolasJugador();
    if (modalFinJuego) modalFinJuego.classList.remove('visible');
    miCartilla = datos.cartilla;

    const saldoSolo = parseFloat(datos.saldoActual || 0).toFixed(2);
    if (displaySaldoJugador) displaySaldoJugador.textContent = saldoSolo;
    if (displaySaldoAnfitrion) displaySaldoAnfitrion.textContent = saldoSolo;

    if (typeof HostUI !== 'undefined') HostUI.renderizarTableroVacio();

    if (soyAnfitrion) {
        if (hostPatronTexto) hostPatronTexto.textContent = "Jugando por: " + datos.patronTexto;
        if (miCartilla && typeof dibujarCartillaModerna === 'function') dibujarCartillaModerna(miCartilla, cartillaHostContainer);
        cambiarPantalla('pantalla-juego-anfitrion');
    } else {
        jugadorPatron.textContent = datos.patronTexto;
        if (nombreJugadorDisplay) nombreJugadorDisplay.textContent = miNombre || "Jugador";
        if (displayClaveJugador) displayClaveJugador.textContent = window.salaNumeroActual ? `#${window.salaNumeroActual}` : `#${lobbyClave.textContent}`;
        if (typeof dibujarCartillaModerna === 'function') dibujarCartillaModerna(miCartilla, cartillaJugador);
        cambiarPantalla('pantalla-juego-jugador');
    }

    sincronizarToggleFavorito();
    cierreBingoActivo = false;
    if (sortearEnableTimer) { clearTimeout(sortearEnableTimer); sortearEnableTimer = null; }
    ocultarBtnListoJugador();
    ocultarBadgeRestantesHost();
    if (!datos.esUnionTardia) {
        setTimeout(() => hablar(`Iniciando juego. ${datos.patronTexto}`), 1000);
    }
});

const btnListoJugador = document.getElementById('btnListoJugador');
const badgeRestantesHost = document.getElementById('badgeRestantesHost');
let listoRevealTimer = null;
let hostRestantesRevealTimer = null;
let sortearEnableTimer = null;
let cierreBingoActivo = false;

function ocultarBtnListoJugador() {
    if (listoRevealTimer) { clearTimeout(listoRevealTimer); listoRevealTimer = null; }
    if (!btnListoJugador) return;
    btnListoJugador.classList.add('oculto');
    btnListoJugador.disabled = false;
    btnListoJugador.classList.remove('confirmado');
    btnListoJugador.textContent = '¿Listo?';
}

function programarMostrarBtnListoJugador() {
    ocultarBtnListoJugador();
    if (!btnListoJugador) return;
    // Mostrar recién al terminar la animación de caída de la bolilla (0.85s)
    listoRevealTimer = setTimeout(() => {
        btnListoJugador.classList.remove('oculto');
    }, 900);
}

function ocultarBadgeRestantesHost() {
    if (hostRestantesRevealTimer) { clearTimeout(hostRestantesRevealTimer); hostRestantesRevealTimer = null; }
    if (!badgeRestantesHost) return;
    badgeRestantesHost.classList.add('oculto');
}

function programarMostrarBadgeRestantesHost() {
    ocultarBadgeRestantesHost();
    if (!badgeRestantesHost) return;
    hostRestantesRevealTimer = setTimeout(() => {
        badgeRestantesHost.classList.remove('oculto');
    }, 900);
}

if (btnListoJugador) {
    btnListoJugador.addEventListener('click', () => {
        if (btnListoJugador.disabled) return;
        btnListoJugador.disabled = true;
        btnListoJugador.classList.add('oculto');
        socket.emit('jugadorListoSiguiente');
    });
}

socket.on('estadoListos', datos => {
    if (!badgeRestantesHost || !datos) return;
    const { restantes, total } = datos;
    if (total === 0) {
        badgeRestantesHost.textContent = '0 rest.';
        badgeRestantesHost.classList.remove('todos-listos');
    } else if (restantes === 0) {
        badgeRestantesHost.textContent = 'Listo';
        badgeRestantesHost.classList.add('todos-listos');
    } else {
        badgeRestantesHost.textContent = `${restantes} rest.`;
        badgeRestantesHost.classList.remove('todos-listos');
    }
});

function getLetraDeNumero(num) {
    if (num <= 15) return 'B';
    if (num <= 30) return 'I';
    if (num <= 45) return 'N';
    if (num <= 60) return 'G';
    return 'O';
}

function cantarBolillaVariada(ficha) {
    const l = ficha.letra;
    const n = ficha.numero;
    const frases = [
        `${l} ${n}`,
        `Salió la ${l}, ${n}`,
        `Atención, ${l} ${n}`,
        `Siguiente bolilla: ${l} ${n}`,
        `Y ahora, ${l} ${n}`
    ];
    const elegida = frases[Math.floor(Math.random() * frases.length)];
    hablar(elegida);
}

socket.on('bingoSinMarcar', msg => {
    if (typeof SoundFX !== 'undefined' && SoundFX.playError) SoundFX.playError();
    [btnCantarBingo, btnCantarBingoHost].forEach(btn => {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '¡CANTAR BINGO!';
        }
    });
    if (typeof mostrarAvisoArcade === 'function') {
        mostrarAvisoArcade(msg || '¡Primero marca tus números ganadores en el cartón!', null, '¡MÁRCALAS PRIMERO!');
    }
});

// --- REACCIONES RÁPIDAS FLOTANTES (SVG animados + espacio de audio) ---
const REACCIONES_SVG = {
    risa: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#ffd84d" stroke="#8c5206" stroke-width="3"/><path d="M18 24c2-4 7-4 9 0M37 24c2-4 7-4 9 0" fill="none" stroke="#5c3300" stroke-width="4" stroke-linecap="round"/><path d="M16 34c3 12 29 12 32 0z" fill="#78281f" stroke="#5c3300" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 35h20v4H22z" fill="#fffaf0"/><ellipse cx="13" cy="33" rx="4.5" ry="7" transform="rotate(-25 13 33)" fill="#5dade2"/><ellipse cx="51" cy="33" rx="4.5" ry="7" transform="rotate(25 51 33)" fill="#5dade2"/></svg>`,
    llanto: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#ffd84d" stroke="#8c5206" stroke-width="3"/><path d="M18 26h9M37 26h9" stroke="#5c3300" stroke-width="4" stroke-linecap="round"/><rect x="19" y="28" width="7" height="22" rx="3.5" fill="#5dade2" opacity="0.9"/><rect x="38" y="28" width="7" height="22" rx="3.5" fill="#5dade2" opacity="0.9"/><path d="M22 47c4-6 16-6 20 0" fill="none" stroke="#5c3300" stroke-width="3.8" stroke-linecap="round"/></svg>`,
    aplausos: `<svg viewBox="0 0 64 64"><path d="M22 10l-2-5M32 8V3M42 10l2-5" stroke="#f39c12" stroke-width="3.2" stroke-linecap="round"/><path d="M18 39l8-18c1.2-2.6 4.5-1.5 3.8 1.2l-3 10 9-13c1.6-2.2 4.8-.3 3.4 2L33 31l7-8c1.8-2 4.6.2 3.1 2.4l-9 13c-1.8 2.6-2 6-1 9-3 5-12 6-15 1-2-3.5-2-7 0-9.4z" fill="#ffe0a3" stroke="#8c5206" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 46l8-17c1.2-2.6 4.4-1.4 3.7 1.3l-2.5 9.5 8-12c1.5-2.2 4.5-.3 3.1 2L39 40l6.5-7c1.8-2 4.5.2 3 2.4L39 48c-2 3-10 4-14-2z" fill="#ffc966" stroke="#8c5206" stroke-width="2.3" stroke-linejoin="round"/></svg>`,
    fuego: `<svg viewBox="0 0 64 64"><path d="M32 4c5 8 18 14 18 31a18 18 0 0 1-36 0c0-8 4-14 8-19 .5 5 3 8 3 8S26 12 32 4z" fill="#f39c12" stroke="#935116" stroke-width="2.8" stroke-linejoin="round"/><path d="M32 28c3 4 9 7 9 14a9 9 0 0 1-18 0c0-4 3-9 9-14z" fill="#ffe066"/><circle cx="29" cy="44" r="2.2" fill="#fffaf0" opacity="0.8"/></svg>`
};

function lanzarReaccionFlotante(tipo, nombre) {
    const svg = REACCIONES_SVG[tipo];
    if (!svg) return;
    if (typeof SoundFX !== 'undefined' && SoundFX.playReaction) SoundFX.playReaction(tipo);
    const wrap = document.createElement('div');
    wrap.className = `floating-reaction-wrap rx-${tipo}`;
    const leftPct = 18 + Math.random() * 64;
    wrap.style.left = `${leftPct}%`;
    wrap.innerHTML = `<div class="floating-reaction-icon">${svg}</div>${nombre ? `<span class="floating-reaction-name">${String(nombre).slice(0, 12)}</span>` : ''}`;
    document.body.appendChild(wrap);
    setTimeout(() => { if (wrap.parentNode) wrap.remove(); }, 2100);
}

socket.on('reaccionRapida', datos => {
    if (!datos || !datos.tipo) return;
    if (typeof SoundFX !== 'undefined' && SoundFX.playReaction) SoundFX.playReaction(datos.tipo);
    if (typeof pushFloatingBubble === 'function') {
        pushFloatingBubble({
            type: 'reaction',
            tipo: datos.tipo,
            nombre: datos.nombre || '',
            avatar: datos.avatar || null
        });
    }
});

socket.on('fichaAnunciada', datos => {
    SoundFX.playNewBall();
    const { ficha } = datos;
    if (typeof agregarBolillaHistorial === 'function') agregarBolillaHistorial(ficha, historialContenedor);

    if (soyAnfitrion) {
        const fichaActualTexto = fichaActual.textContent;
        let fichaPreviaObj = null;
        if (fichaActualTexto !== '--') {
            const numPrevio = parseInt(fichaActual.querySelector('.numero-grande')?.textContent || fichaActual.textContent);
            if (!isNaN(numPrevio)) fichaPreviaObj = { numero: numPrevio, letra: getLetraDeNumero(numPrevio) };
        }
        if (typeof HostUI !== 'undefined') HostUI.marcarFicha(ficha, fichaPreviaObj);
        if (fichaActual && ficha.letra) fichaActual.dataset.letra = ficha.letra;
        if (fichaAnterior && fichaPreviaObj && fichaPreviaObj.letra) fichaAnterior.dataset.letra = fichaPreviaObj.letra;
        dispararAnimacionBolilla('spotlightStageHost', fichaActual, fichaAnterior);
        programarMostrarBadgeRestantesHost();
        if (sortearEnableTimer) clearTimeout(sortearEnableTimer);
        if (!cierreBingoActivo) {
            sortearEnableTimer = setTimeout(() => {
                sortearEnableTimer = null;
                if (!cierreBingoActivo && btnSortearFicha && (!checkAutomatico || !checkAutomatico.checked)) {
                    btnSortearFicha.disabled = false;
                }
            }, 900);
        }
        cantarBolillaVariada(ficha);

        const miCelda = cartillaHostContainer.querySelector(`.celda-3d[data-numero="${String(ficha.numero)}"]`);
        if (miCelda) {
            miCelda.classList.add('llamada');
            setTimeout(() => miCelda.classList.remove('llamada'), 3000);
        }
    } else {
        if (typeof HostUI !== 'undefined') HostUI.marcarFicha(ficha, null);
        actualizarBolasJugador(ficha, true);
        programarMostrarBtnListoJugador();
        cantarBolillaVariada(ficha);
        const miCelda = cartillaJugador.querySelector(`.celda-3d[data-numero="${String(ficha.numero)}"]`);
        if (miCelda) {
            miCelda.classList.add('llamada');
            if (navigator.vibrate) navigator.vibrate(200);
            setTimeout(() => miCelda.classList.remove('llamada'), 3000);
        }
    }
});

socket.on('bingoFalso', () => {
    SoundFX.playError();
    hablar('Bingo Falso');
    [btnCantarBingo, btnCantarBingoHost].forEach(btn => {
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

socket.on('bingoCooldown', datos => {
    const segs = (datos && datos.segundos) ? datos.segundos : 5;
    [btnCantarBingo, btnCantarBingoHost].forEach(btn => {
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

socket.on('errorJuego', msg => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    hablar(msg);
    if (msg && String(msg).toLowerCase().includes('cerrado la sala')) {
        if (typeof intervaloAuto !== 'undefined' && intervaloAuto) {
            clearInterval(intervaloAuto);
            intervaloAuto = null;
        }
        if (sortearEnableTimer) { clearTimeout(sortearEnableTimer); sortearEnableTimer = null; }
        cierreBingoActivo = false;
        soyAnfitrion = false;
        window.salaNumeroActual = null;
        window.salaPasswordActual = '';
        window.salaNombreActual = '';
        if (modalFinJuego) modalFinJuego.classList.remove('visible');
        if (typeof ocultarBtnListoJugador === 'function') ocultarBtnListoJugador();
        if (typeof ocultarBadgeRestantesHost === 'function') ocultarBadgeRestantesHost();
        if (typeof limpiarJuegoLocal === 'function') limpiarJuegoLocal();
        if (typeof resetBolasJugador === 'function') resetBolasJugador();
        if (lobbyClave) lobbyClave.textContent = '---';
        cambiarPantalla('pantalla-bienvenida');
    }
    mostrarAvisoArcade(msg);
});

socket.on('forzarLimpieza', () => {
    isReconnecting = false;
    localStorage.removeItem(PLAYER_ID_KEY);
});

socket.on('reconexionExitosa', datos => {
    if (datos.nombre) {
        miNombre = datos.nombre;
        if (nombreJugadorDisplay) nombreJugadorDisplay.textContent = datos.nombre;
        if (nombreAnfitrionDisplay) nombreAnfitrionDisplay.textContent = datos.nombre;
    }
    soyAnfitrion = datos.esAnfitrion;

    const saldoSolo = parseFloat(datos.saldo || 0).toFixed(2);
    if (displaySaldoJugador) displaySaldoJugador.textContent = saldoSolo;
    if (displaySaldoAnfitrion) displaySaldoAnfitrion.textContent = saldoSolo;

    limpiarJuegoLocal(false);
    if (typeof actualizarUIInfoSala === 'function') actualizarUIInfoSala(datos);

    if (!datos.juegoIniciado) {
        const codigoSala = datos.clave || "---";
        if (lobbyClave) lobbyClave.textContent = codigoSala;
        if (soyAnfitrion) {
            lobbyVistaAnfitrion.style.display = 'flex';
            lobbyVistaJugador.style.display = 'none';
        } else {
            lobbyVistaAnfitrion.style.display = 'none';
            lobbyVistaJugador.style.display = 'block';
        }
        sincronizarToggleFavorito();
        cambiarPantalla('pantalla-lobby');
        if (modalFinJuego) modalFinJuego.classList.remove('visible');
        return;
    }

    if (lobbyClave) lobbyClave.textContent = datos.clave;
    if (typeof iniciarCronometro === 'function') iniciarCronometro();
    datos.fichasHistorial.forEach(ficha => {
        if (typeof agregarBolillaHistorial === 'function') agregarBolillaHistorial(ficha, historialContenedor);
    });

    const playerId = localStorage.getItem(PLAYER_ID_KEY);
    const savedMarks = JSON.parse(localStorage.getItem(`bingoMarks-${playerId}`) || '[]');
    misMarcas = savedMarks;
    miCartilla = datos.cartilla;

    if (soyAnfitrion) {
        if (typeof HostUI !== 'undefined') {
            HostUI.renderizarTableroVacio();
            datos.fichasHistorial.forEach(ficha => HostUI.marcarFicha(ficha));
            if (datos.ultimaFicha) {
                HostUI.actualizarBolaVisual(fichaActual, datos.ultimaFicha, false);
                if (fichaActual) fichaActual.dataset.letra = datos.ultimaFicha.letra;
            }
            if (datos.anteriorFicha) {
                HostUI.actualizarBolaVisual(fichaAnterior, datos.anteriorFicha, false);
                if (fichaAnterior) fichaAnterior.dataset.letra = datos.anteriorFicha.letra;
            }
        }
        if (checkAutomatico) checkAutomatico.checked = false;
        if (hostPatronTexto && datos.patronTexto) hostPatronTexto.textContent = "Jugando por: " + datos.patronTexto;
        if (displayClaveAnfitrion) displayClaveAnfitrion.textContent = window.salaNumeroActual ? `#${window.salaNumeroActual}` : `#${datos.clave}`;
        if (datos.cartilla && typeof dibujarCartillaModerna === 'function') dibujarCartillaModerna(miCartilla, cartillaHostContainer);
        if (savedMarks.length > 0) {
            cartillaHostContainer.querySelectorAll('.celda-3d').forEach(celda => {
                if (savedMarks.includes(parseInt(celda.dataset.numero))) celda.classList.add('marcada');
            });
        }
        cambiarPantalla('pantalla-juego-anfitrion');
    } else {
        if (typeof HostUI !== 'undefined') {
            HostUI.renderizarTableroVacio();
            datos.fichasHistorial.forEach(ficha => HostUI.marcarFicha(ficha));
        }
        resetBolasJugador();
        datos.fichasHistorial.forEach(ficha => actualizarBolasJugador(ficha, false));
        jugadorPatron.textContent = datos.patronTexto;
        if (displayClaveJugador) displayClaveJugador.textContent = window.salaNumeroActual ? `#${window.salaNumeroActual}` : `#${datos.clave}`;
        if (typeof dibujarCartillaModerna === 'function') dibujarCartillaModerna(miCartilla, cartillaJugador);
        if (savedMarks.length > 0) {
            cartillaJugador.querySelectorAll('.celda-3d').forEach(celda => {
                if (savedMarks.includes(parseInt(celda.dataset.numero))) celda.classList.add('marcada');
            });
        }
        cambiarPantalla('pantalla-juego-jugador');
    }

    sincronizarToggleFavorito();
    setTimeout(() => hablar(`Bienvenido de vuelta ${miNombre}`), 1000);
});

socket.on('avisoCierreBingo', datos => {
    cierreBingoActivo = true;
    if (typeof SoundFX !== 'undefined') {
        if (SoundFX.stopShake) SoundFX.stopShake();
        if (SoundFX.startDrumroll) SoundFX.startDrumroll();
    }
    if (fichaActual) fichaActual.classList.remove('is-shaking');
    const jAct = document.getElementById('jugadorFichaActual');
    if (jAct) jAct.classList.remove('is-shaking');
    document.querySelectorAll('.bingo-bag-overlay').forEach(b => b.classList.remove('is-bag-shaking', 'is-bag-pour'));
    if (sortearEnableTimer) { clearTimeout(sortearEnableTimer); sortearEnableTimer = null; }
    const soyElGanador = (miNombre === datos.primerGanador);
    avisoCuentaRegresiva.style.display = 'block';
    if (checkAutomatico) checkAutomatico.checked = false;
    if (temporizadorSorteo) { clearInterval(temporizadorSorteo); temporizadorSorteo = null; }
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

socket.on('bingoRegistrado', () => {
    [btnCantarBingo, btnCantarBingoHost].forEach(btn => {
        if (btn) {
            btn.textContent = "¡REGISTRADO!";
            btn.style.backgroundColor = "#f1c40f";
            btn.disabled = true;
        }
    });
});

function lanzarConfetiGanador() {
    const prev = document.getElementById('confettiGanadorLayer');
    if (prev) prev.remove();
    const layer = document.createElement('div');
    layer.id = 'confettiGanadorLayer';
    layer.className = 'confetti-layer';
    const colores = ['#ffd84d', '#e74c3c', '#2ecc71', '#3498db', '#f39c12', '#fff7b2', '#9b59b6'];
    for (let i = 0; i < 36; i++) {
        const piece = document.createElement('span');
        piece.className = 'confetti-piece';
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.background = colores[i % colores.length];
        piece.style.setProperty('--dur', `${1.3 + Math.random() * 0.7}s`);
        piece.style.setProperty('--delay', `${Math.random() * 0.25}s`);
        piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 90}px`);
        layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    setTimeout(() => { if (layer.parentNode) layer.remove(); }, 2200);
}

socket.on('juegoTerminado', datos => {
    if (typeof SoundFX !== 'undefined' && SoundFX.stopDrumroll) SoundFX.stopDrumroll();
    if (typeof SoundFX !== 'undefined' && SoundFX.stopShake) SoundFX.stopShake();
    if (intervaloCuenta) clearInterval(intervaloCuenta);
    avisoCuentaRegresiva.style.display = 'none';
    if (typeof detenerCronometro === 'function') detenerCronometro();

    listaGanadoresFinal = datos.listaGanadores;
    const soyGanador = Array.isArray(listaGanadoresFinal) && listaGanadoresFinal.some(g => g.id === socket.id || (g.nombre && g.nombre === miNombre));
    if (soyGanador) {
        if (typeof SoundFX !== 'undefined' && SoundFX.playWinner) SoundFX.playWinner();
        else SoundFX.playWin();
        lanzarConfetiGanador();
    } else {
        if (typeof SoundFX !== 'undefined' && SoundFX.playGameOver) SoundFX.playGameOver();
    }
    const numerosSorteados = datos.numerosSorteados;
    contenedorListaGanadores.innerHTML = '';

    const titulo = listaGanadoresFinal.length > 1 ? '¡GANADORES!' : '¡GANADOR!';
    const subtitulo = document.querySelector('.modal-subtitulo');
    if (subtitulo) subtitulo.textContent = titulo;

    listaGanadoresFinal.forEach((ganador, index) => {
        const fila = document.createElement('div');
        fila.className = 'fila-ganador fila-gestion-card';
        const medCls = index === 0 ? 'ic-medal-1' : (index === 1 ? 'ic-medal-2' : 'ic-medal-3');
        const medalla = `<span class="ic-svg ${medCls}" style="width:24px;height:24px;"></span>`;
        const avatarInner = ganador.avatar
            ? `<img src="${ganador.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="ic-svg ic-user" style="width:20px;height:20px;"></span>`;
        const corona = ganador.esAnfitrion ? ' <span class="ic-svg ic-sm ic-crown"></span>' : '';
        fila.innerHTML = `
            <div style="text-align:center;display:flex;justify-content:center;">${medalla}</div>
            <div class="gestion-player-info">
                <div class="avatar-status-wrap">${avatarInner}</div>
                <span class="gestion-name-text">${ganador.nombre}${corona}</span>
            </div>
            <div></div>
            <button type="button" class="btn-ojo-mini btn-ojo-arcade" data-index="${index}" title="Ver cartón"><span class="ic-svg ic-sm ic-eye"></span></button>
        `;
        contenedorListaGanadores.appendChild(fila);
    });

    contenedorListaGanadores.querySelectorAll('.btn-ojo-mini').forEach(btn => {
        btn.addEventListener('click', e => {
            const botonClickeado = e.currentTarget;
            const estabaActivo = botonClickeado.classList.contains('activo');
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
            contenedorCartillaGanadora.classList.add('oculto');

            if (!estabaActivo) {
                botonClickeado.classList.add('activo');
                const datosEsteGanador = listaGanadoresFinal[botonClickeado.dataset.index];
                contenedorCartillaGanadora.classList.remove('oculto');
                dibujarCartillaGanadora(datosEsteGanador.cartilla, numerosSorteados, datosEsteGanador.celdasGanadoras, contenedorCartillaGanadora);
            }
        });
    });

    const btnTabGanadores = document.getElementById('tabGanadores');
    const btnTabOtros = document.getElementById('tabOtros');
    const contenedorGanadores = document.getElementById('contenedorListaGanadores');
    const contenedorNoGanadores = document.getElementById('contenedorListaNoGanadores');

    if (btnTabGanadores) {
        btnTabGanadores.classList.add('activo');
        btnTabOtros.classList.remove('activo');
        contenedorGanadores.classList.remove('oculto');
        contenedorNoGanadores.classList.add('oculto');
        contenedorCartillaGanadora.classList.add('oculto');
    }

    contenedorNoGanadores.innerHTML = '';
    if (datos.listaNoGanadores && datos.listaNoGanadores.length > 0) {
        datos.listaNoGanadores.forEach(jugador => {
            const div = document.createElement('div');
            div.className = 'fila-no-ganador';
            const iconoTipo = jugador.esAnfitrion ? '<span class="ic-svg ic-sm ic-crown"></span>' : '<span class="ic-svg ic-sm ic-user"></span>';
            div.innerHTML = `
                <span class="nombre-no-ganador">
                    <span style="display:inline-flex; margin-right:5px; vertical-align:-2px;">${iconoTipo}</span>
                    ${jugador.nombre}
                </span>
                <button class="btn-ojo-mini" title="Ver Cartón"><span class="ic-svg ic-sm ic-eye"></span></button>
            `;
            const btnOjo = div.querySelector('.btn-ojo-mini');
            btnOjo.onclick = () => {
                const estabaActivo = btnOjo.classList.contains('activo');
                document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
                document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
                contenedorCartillaGanadora.classList.add('oculto');
                if (!estabaActivo) {
                    btnOjo.classList.add('activo');
                    div.classList.add('viendo-carton');
                    contenedorCartillaGanadora.classList.remove('oculto');
                    dibujarCartillaGanadora(jugador.cartilla, numerosSorteados, null, contenedorCartillaGanadora);
                    contenedorCartillaGanadora.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            };
            contenedorNoGanadores.appendChild(div);
        });
    } else {
        contenedorNoGanadores.innerHTML = '<div style="padding:20px; color:#999;">Todos ganaron o no hay más jugadores.</div>';
    }

    if (btnTabGanadores && btnTabOtros) {
        btnTabGanadores.onclick = () => {
            btnTabGanadores.classList.add('activo');
            btnTabOtros.classList.remove('activo');
            contenedorGanadores.classList.remove('oculto');
            contenedorNoGanadores.classList.add('oculto');
            contenedorCartillaGanadora.classList.add('oculto');
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
        };
        btnTabOtros.onclick = () => {
            btnTabOtros.classList.add('activo');
            btnTabGanadores.classList.remove('activo');
            contenedorNoGanadores.classList.remove('oculto');
            contenedorGanadores.classList.add('oculto');
            contenedorCartillaGanadora.classList.add('oculto');
            document.querySelectorAll('.btn-ojo-mini').forEach(b => b.classList.remove('activo'));
            document.querySelectorAll('.fila-no-ganador').forEach(f => f.classList.remove('viendo-carton'));
        };
    }

    if (listaGanadoresFinal.length > 1) {
        hablar(`Juego terminado. Hubo ${listaGanadoresFinal.length} ganadores.`);
    } else if (listaGanadoresFinal[0]) {
        hablar(`¡Bingo! Ganador ${listaGanadoresFinal[0].nombre}`);
    }

    if (btnNuevaRondaHost) {
        btnNuevaRondaHost.style.display = soyAnfitrion ? 'block' : 'none';
    }

    if (typeof cerrarModalesSecundarios === 'function') cerrarModalesSecundarios();
    modalFinJuego.classList.add('visible');
    if (btnCantarBingo) btnCantarBingo.disabled = true;
    if (btnCantarBingoHost) btnCantarBingoHost.disabled = true;
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        socket.emit('estadoAusente');
    } else {
        socket.emit('estadoPresente');
        if (!pantallaBienvenida.classList.contains('activa')) solicitarWakeLock();
    }
});

socket.on('fuisteExpulsado', () => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    if (typeof intervaloAuto !== 'undefined' && intervaloAuto) {
        clearInterval(intervaloAuto);
        intervaloAuto = null;
    }
    soyAnfitrion = false;
    window.salaNumeroActual = null;
    window.salaPasswordActual = '';
    window.salaNombreActual = '';
    if (modalFinJuego) modalFinJuego.classList.remove('visible');
    if (typeof ocultarBtnListoJugador === 'function') ocultarBtnListoJugador();
    if (typeof ocultarBadgeRestantesHost === 'function') ocultarBadgeRestantesHost();
    if (typeof limpiarJuegoLocal === 'function') limpiarJuegoLocal();
    if (typeof resetBolasJugador === 'function') resetBolasJugador();
    if (lobbyClave) lobbyClave.textContent = '---';
    if (!usuarioLogueadoNombre) localStorage.removeItem(PLAYER_ID_KEY);
    cambiarPantalla('pantalla-bienvenida');
    mostrarAvisoArcade('Has sido expulsado de la sala por el anfitrión.', null, 'EXPULSADO');
});

socket.on('sesionDesplazada', msg => {
    if (typeof intervaloAuto !== 'undefined' && intervaloAuto) {
        clearInterval(intervaloAuto);
        intervaloAuto = null;
    }
    if (checkAutomatico) checkAutomatico.checked = false;
    soyAnfitrion = false;
    if (typeof ocultarBtnListoJugador === 'function') ocultarBtnListoJugador();
    if (typeof ocultarBadgeRestantesHost === 'function') ocultarBadgeRestantesHost();
    cambiarPantalla('pantalla-bienvenida');
    mostrarAvisoArcade(msg || 'Tu cuenta se abrió en otro dispositivo o pestaña.', null, 'SESIÓN ABIERTA');
});

// --- AUTO-SORTEO DE RESPALDO (Anfitrión inactivo) ---
if (inputIntervalo) {
    const enviarIntervaloAuto = () => {
        if (!soyAnfitrion) return;
        const segs = Math.max(4, Math.min(30, parseInt(inputIntervalo.value, 10) || 7));
        socket.emit('actualizarIntervaloAuto', { segundos: segs });
    };
    inputIntervalo.addEventListener('change', enviarIntervaloAuto);
    inputIntervalo.addEventListener('blur', enviarIntervaloAuto);
}

socket.on('avisoInactividadHost', datos => {
    if (!soyAnfitrion || cierreBingoActivo) return;
    const segs = (datos && datos.segundos) ? datos.segundos : 15;
    mostrarConfirmArcade(
        `No has sacado bolilla hace un momento.\nEl auto-sorteo iniciará en ${segs} s.`,
        () => {
            socket.emit('retomarControlHost', { mantenerAuto: false });
        },
        {
            titulo: 'INACTIVIDAD',
            textoOk: 'Cancelar aviso',
            textoCancelar: 'Dejar correr',
            claseOk: 'btn-arcade-verde',
            onCancel: () => {
                socket.emit('retomarControlHost', { mantenerAuto: true });
            }
        }
    );
});

function mostrarModalRetomarAutoRespaldo() {
    if (!soyAnfitrion || cierreBingoActivo) return;
    mostrarConfirmArcade(
        'El auto-sorteo automático está activo por inactividad.\n¿Quieres retomar el control manual?',
        () => {
            socket.emit('retomarControlHost', { mantenerAuto: false });
        },
        {
            titulo: 'AUTO-SORTEO',
            textoOk: 'Retomar control',
            textoCancelar: 'Seguir en Auto',
            claseOk: 'btn-arcade-verde',
            onCancel: () => {
                socket.emit('retomarControlHost', { mantenerAuto: true });
            }
        }
    );
}

socket.on('autoRespaldoActivado', mostrarModalRetomarAutoRespaldo);
socket.on('autoRespaldoPregunta', mostrarModalRetomarAutoRespaldo);

// Modal Tablero 1–75 (Anfitrión y Jugador)
const modalTablero75 = document.getElementById('modalTablero75');
const btnCerrarTablero75 = document.getElementById('btnCerrarTablero75');
const btnCerrarTablero75X = document.getElementById('btnCerrarTablero75X');
document.querySelectorAll('.btn-ver-tablero-75').forEach(btn => {
    btn.addEventListener('click', () => {
        if (modalTablero75) modalTablero75.classList.add('visible');
    });
});
if (btnCerrarTablero75 && modalTablero75) {
    btnCerrarTablero75.addEventListener('click', () => modalTablero75.classList.remove('visible'));
}
if (btnCerrarTablero75X && modalTablero75) {
    btnCerrarTablero75X.addEventListener('click', () => modalTablero75.classList.remove('visible'));
}
if (modalTablero75) {
    modalTablero75.addEventListener('click', e => {
        if (e.target === modalTablero75) modalTablero75.classList.remove('visible');
    });
}
