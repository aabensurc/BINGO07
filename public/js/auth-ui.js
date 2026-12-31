// =========================================================
// AUTH & HOME UI: Inicio, Modales (Unirse / Cuenta / Perfil)
// =========================================================
const modalUnirseSala = document.getElementById('modalUnirseSala');
const btnAbrirUnirse = document.getElementById('btnAbrirUnirse');
const btnCerrarUnirse = document.getElementById('btnCerrarUnirse');

const modalCuenta = document.getElementById('modalCuenta');
const btnAbrirCuenta = document.getElementById('btnAbrirCuenta');
const btnCerrarCuenta = document.getElementById('btnCerrarCuenta');

const tabInvitado = document.getElementById('tabInvitado');
const tabUsuario = document.getElementById('tabUsuario');
const tabRegistro = document.getElementById('tabRegistro');
const formInvitado = document.getElementById('formInvitado');
const formUsuario = document.getElementById('formUsuario');
const formRegistro = document.getElementById('formRegistro');

const inputNombre = document.getElementById('inputNombre');
const btnGuardarInvitado = document.getElementById('btnGuardarInvitado');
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
const errorUnirseModal = document.getElementById('errorUnirseModal');

const inputClave = document.getElementById('inputClave');
const btnUnirsePartida = document.getElementById('btnUnirsePartida');
const btnCrearPartida = document.getElementById('btnCrearPartida');
const btnConexionFavorito = document.getElementById('btnConexionFavorito');
const btnLogout = document.getElementById('btnLogout');
const mensajeError = document.getElementById('mensajeError');

let registroAvatarBase64 = null;

function comprimirImagenAvatar(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => {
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
                resolve(canvas.toDataURL('image/jpeg', 0.78));
            };
            img.onerror = reject;
            img.src = ev.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function actualizarTarjetaHome() {
    const nombreEl = document.getElementById('bienvenidaNombre');
    const subEl = document.getElementById('perfilSubtexto');
    const img = document.getElementById('perfilAvatarImg');
    const fb = document.getElementById('perfilAvatarFallback');
    const lvl = document.getElementById('perfilNivelBadge');
    const xpLabel = document.getElementById('perfilXpTexto');
    const xpFill = document.getElementById('perfilXpFill');
    const acciones = document.getElementById('perfilAccionesLogin');

    const nombreVisible = usuarioLogueadoNombre || miNombre || (inputNombre ? inputNombre.value.trim() : '');
    if (nombreEl) {
        if (usuarioLogueadoNombre && miPerfilUsuario && typeof obtenerRangoNivel === 'function') {
            const rango = obtenerRangoNivel(miPerfilUsuario.nivel || 1);
            nombreEl.innerHTML = `<span class="rango-badge-svg rango-home-svg" title="${rango.nombre}">${rango.svg}</span><span>${escaparSalaHtml(nombreVisible || 'Jugador')}</span>`;
        } else {
            nombreEl.textContent = nombreVisible || 'Invitado';
        }
    }

    const avatarClick = document.getElementById('avatarPerfilClick');
    if (usuarioLogueadoNombre && miPerfilUsuario) {
        if (subEl) subEl.textContent = `@${miPerfilUsuario.usuario} · Cuenta verificada`;
        if (acciones) acciones.classList.remove('oculto');
        if (avatarClick) avatarClick.style.cursor = 'pointer';
        if (btnLogout) btnLogout.classList.remove('oculto');
        const xp = miPerfilUsuario.xp || 0;
        const nivel = miPerfilUsuario.nivel || 1;
        const nextLevelXp = (nivel * nivel) * 50;
        const prevLevelXp = ((nivel - 1) * (nivel - 1)) * 50;
        const pct = Math.min(100, Math.max(8, Math.round(((xp - prevLevelXp) / Math.max(1, nextLevelXp - prevLevelXp)) * 100)));
        if (lvl) lvl.textContent = `Nv. ${nivel}`;
        if (xpLabel) xpLabel.textContent = `XP ${xp}/${nextLevelXp}`;
        if (xpFill) xpFill.style.width = `${pct}%`;

        if (img && fb) {
            if (miPerfilUsuario.avatar) {
                img.src = miPerfilUsuario.avatar;
                img.classList.remove('oculto');
                fb.classList.add('oculto');
            } else {
                img.classList.add('oculto');
                fb.classList.remove('oculto');
            }
        }
        document.querySelectorAll('.avatar-img').forEach(el => {
            if (miPerfilUsuario.avatar) {
                el.style.backgroundImage = `url("${miPerfilUsuario.avatar}")`;
                el.style.backgroundSize = 'cover';
                el.style.backgroundPosition = 'center';
            }
        });
    } else {
        if (subEl) subEl.textContent = nombreVisible ? 'Jugando como Invitado' : 'Toca "Cuenta" para elegir tu nombre';
        if (acciones) acciones.classList.add('oculto');
        if (avatarClick) avatarClick.style.cursor = 'default';
        if (btnLogout) btnLogout.classList.add('oculto');
        if (lvl) lvl.textContent = 'Nv. 1';
        if (xpLabel) xpLabel.textContent = 'Invitado';
        if (xpFill) xpFill.style.width = '15%';
        if (img && fb) {
            img.classList.add('oculto');
            fb.classList.remove('oculto');
        }
    }
}

function aplicarPerfilEnUI(perfil) {
    if (!perfil) return;
    miPerfilUsuario = perfil;
    actualizarTarjetaHome();
}

function cambiarModoLogin(modo) {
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
    } else if (modo === 'registro') {
        if (formRegistro) formRegistro.classList.remove('oculto');
        if (tabRegistro) tabRegistro.classList.add('activo');
    } else {
        if (formUsuario) formUsuario.classList.remove('oculto');
        if (tabUsuario) tabUsuario.classList.add('activo');
    }
}

function abrirModalPerfilLogros() {
    const modalPerfilLogros = document.getElementById('modalPerfilLogros');
    if (!modalPerfilLogros) return;
    const p = miPerfilUsuario || { nombre: miNombre || 'Invitado', nivel: 1, xp: 0, victorias: 0, partidasJugadas: 0, saldo: 0, logros: [] };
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
    if (mNivel) {
        const nv = p.nivel || 1;
        const rango = (typeof obtenerRangoNivel === 'function') ? obtenerRangoNivel(nv) : null;
        if (rango) {
            mNivel.innerHTML = `<span class="rango-perfil-pill"><span class="rango-badge-svg">${rango.svg}</span>${rango.nombre}</span> · Nivel ${nv} · ${p.xp || 0} XP`;
        } else {
            mNivel.textContent = `Nivel ${nv} · ${p.xp || 0} XP`;
        }
    }
    if (mStats) {
        const part = p.partidasJugadas || 0;
        const vict = p.victorias || 0;
        const pctExito = part > 0 ? Math.round((vict / part) * 100) : 0;
        mStats.innerHTML = `
            <div><strong>${part}</strong><br>Partidas</div>
            <div><strong>${vict}</strong><br>Victorias</div>
            <div><strong>${pctExito}%</strong><br>% Éxito</div>
        `;
    }
    if (mLogros) {
        const desbloqueados = p.logros || [];
        const todos = Object.values(catalogoLogros);
        if (todos.length === 0) {
            mLogros.innerHTML = '<div style="grid-column:1/-1; color:#888;">Inicia sesión y juega una partida para ver tus logros.</div>';
        } else {
            const visibles = [];
            const chains = {};
            todos.forEach(l => {
                if (!l.chain) {
                    visibles.push(l);
                } else {
                    if (!chains[l.chain]) chains[l.chain] = [];
                    chains[l.chain].push(l);
                }
            });
            Object.values(chains).forEach(lista => {
                lista.sort((a, b) => (a.meta || 0) - (b.meta || 0));
                const pendiente = lista.find(item => !desbloqueados.includes(item.id));
                visibles.push(pendiente || lista[lista.length - 1]);
            });

            const valorActual = (chain) => {
                if (chain === 'victorias') return p.victorias || 0;
                if (chain === 'partidas') return p.partidasJugadas || 0;
                if (chain === 'nivel') return p.nivel || 1;
                return 0;
            };

            const iconoLogroSvg = (raw) => {
                const map = {
                    '🏆': 'ic-trophy',
                    '👑': 'ic-crown',
                    '📸': 'ic-camera',
                    '🔥': 'ic-fire',
                    '🎖️': 'ic-medal',
                    '🎖': 'ic-medal',
                    '⭐': 'ic-star'
                };
                const cls = map[raw];
                return cls ? `<span class="ic-svg ic-sm ${cls}"></span>` : (raw || '');
            };

            mLogros.innerHTML = visibles.map(l => {
                const ok = desbloqueados.includes(l.id);
                const xpBadge = l.xp ? `<small class="logro-xp-badge">+${l.xp} XP</small>` : '';
                let progHtml = '';
                if (l.chain && l.meta) {
                    const actual = valorActual(l.chain);
                    const pct = Math.min(100, Math.round((actual / l.meta) * 100));
                    const txt = l.chain === 'nivel' ? `Nv. ${Math.min(actual, l.meta)}/${l.meta}` : `${Math.min(actual, l.meta)}/${l.meta}`;
                    progHtml = `<div class="logro-prog-wrap"><div class="logro-prog-fill" style="width:${pct}%"></div><span>${txt}</span></div>`;
                }
                return `<div class="logro-item ${ok ? 'desbloqueado' : ''}">
                    <div class="logro-top-row"><strong>${iconoLogroSvg(l.icono)} ${l.nombre}</strong>${xpBadge}</div>
                    <span>${l.desc}</span>
                    ${progHtml}
                </div>`;
            }).join('');
        }
    }
    const gridTemas = document.getElementById('selectorTemasCarton');
    if (gridTemas && typeof TEMAS_CARTON !== 'undefined') {
        const miNivel = p.nivel || 1;
        const temaActivo = localStorage.getItem('bingoTemaCarton') || 'clasico';
        gridTemas.innerHTML = TEMAS_CARTON.map(t => {
            const unlocked = miNivel >= t.nivel;
            const active = temaActivo === t.id && unlocked;
            return `<button type="button" class="tema-carton-chip ${active ? 'activo' : ''} ${unlocked ? '' : 'bloqueado'}" data-tema="${t.id}" ${unlocked ? '' : 'disabled'}>
                <span class="tema-swatch" style="background:${t.swatch};"></span>
                <span class="tema-nombre">${t.nombre}</span>
                ${unlocked ? '' : `<small><span class="ic-svg ic-sm ic-lock" style="width:11px;height:11px;"></span> Nv.${t.nivel}</small>`}
            </button>`;
        }).join('');
        gridTemas.querySelectorAll('.tema-carton-chip:not(.bloqueado)').forEach(btn => {
            btn.addEventListener('click', () => {
                if (typeof aplicarTemaCarton === 'function') aplicarTemaCarton(btn.dataset.tema);
                gridTemas.querySelectorAll('.tema-carton-chip').forEach(b => b.classList.remove('activo'));
                btn.classList.add('activo');
            });
        });
    }
    modalPerfilLogros.classList.add('visible');
}

// Modales de Inicio (Públicas | Privadas)
const tabUnirsePublicas = document.getElementById('tabUnirsePublicas');
const tabUnirsePrivadas = document.getElementById('tabUnirsePrivadas');
const panelUnirsePublicas = document.getElementById('panelUnirsePublicas');
const panelUnirsePrivadas = document.getElementById('panelUnirsePrivadas');
const listaSalasPublicas = document.getElementById('listaSalasPublicas');
const listaSalasPrivadas = document.getElementById('listaSalasPrivadas');
const panelPasswordPrivada = document.getElementById('panelPasswordPrivada');
const hintUnirsePrivada = document.getElementById('hintUnirsePrivada');
const btnVolverListaPrivadas = document.getElementById('btnVolverListaPrivadas');
const errorUnirseSalas = document.getElementById('errorUnirseSalas');
let salaPrivadaSeleccionada = null;

function mostrarListaPrivadas() {
    salaPrivadaSeleccionada = null;
    if (listaSalasPrivadas) listaSalasPrivadas.classList.remove('oculto');
    if (panelPasswordPrivada) panelPasswordPrivada.classList.add('oculto');
    if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, '', true);
}

function cambiarTabUnirse(modo) {
    const esPublicas = modo === 'publicas';
    if (tabUnirsePublicas) tabUnirsePublicas.classList.toggle('activo', esPublicas);
    if (tabUnirsePrivadas) tabUnirsePrivadas.classList.toggle('activo', !esPublicas);
    if (panelUnirsePublicas) panelUnirsePublicas.classList.toggle('oculto', !esPublicas);
    if (panelUnirsePrivadas) panelUnirsePrivadas.classList.toggle('oculto', esPublicas);
    if (!esPublicas) mostrarListaPrivadas();
    socket.emit('pedirListaSalas');
}

if (tabUnirsePublicas) tabUnirsePublicas.addEventListener('click', () => cambiarTabUnirse('publicas'));
if (tabUnirsePrivadas) tabUnirsePrivadas.addEventListener('click', () => cambiarTabUnirse('privadas'));
if (btnVolverListaPrivadas) btnVolverListaPrivadas.addEventListener('click', mostrarListaPrivadas);

function escaparSalaHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function crearFilaSala(s, esPublica) {
    const row = document.createElement('div');
    row.className = 'sala-row-arcade';
    const icono = esPublica ? '<span class="ic-svg ic-sm ic-globe"></span>' : '<span class="ic-svg ic-sm ic-lock"></span>';
    const estadoTxt = s.enJuego ? 'En juego' : 'Esperando';
    const extra = esPublica ? 'Solo texto' : 'Con clave';
    const maxJ = s.maxJugadores || 20;
    const estaLlena = s.jugadoresCount >= maxJ;
    const cerradaPorJuego = !!(s.enJuego && s.permitirIngresoEnJuego === false);
    const deshabilitada = estaLlena || cerradaPorJuego;
    const btnCls = deshabilitada ? 'btn-arcade-naranja' : (esPublica ? 'btn-arcade-verde' : 'btn-arcade-naranja');
    const btnTxt = estaLlena ? 'LLENA' : (cerradaPorJuego ? 'EN JUEGO' : (esPublica ? 'ENTRAR' : '<span class="ic-svg ic-sm ic-key"></span> ENTRAR'));

    row.innerHTML = `
        <div class="sala-row-info">
            <div class="sala-row-titulo">${icono} ${escaparSalaHtml(s.nombreSala)} <small style="opacity:0.7;">#${formatearNumSala(s.numeroSala)}</small></div>
            <div class="sala-row-sub">${escaparSalaHtml(s.anfitrion)} · ${s.jugadoresCount}/${maxJ} jug. · ${estadoTxt} · ${extra}</div>
        </div>
        <button type="button" class="btn-arcade ${btnCls} btn-entrar-sala-lista" ${deshabilitada ? 'disabled style="opacity:0.6;"' : ''}>${btnTxt}</button>
    `;
    const btn = row.querySelector('button');
    if (deshabilitada) return row;
    btn.addEventListener('click', () => {
        if (esPublica) {
            const nombre = usuarioLogueadoNombre || miNombre || (inputNombre ? inputNombre.value.trim() : '');
            if (nombre.length < 2) {
                if (errorUnirseSalas) mostrarErrorFlotante(errorUnirseSalas, 'Primero elige tu nombre en "Cuenta / Logros".');
                return;
            }
            miNombre = nombre;
            let playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
            if (!playerId) {
                playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
            }
            localStorage.setItem(PLAYER_ID_KEY, playerId);
            if (errorUnirseSalas) mostrarErrorFlotante(errorUnirseSalas, '', true);
            if (typeof mostrarCargando === 'function') mostrarCargando('Entrando a la sala...');
            socket.emit('unirsePartida', { nombre: miNombre, numeroSala: s.numeroSala, playerId });
        } else {
            salaPrivadaSeleccionada = s.numeroSala;
            if (listaSalasPrivadas) listaSalasPrivadas.classList.add('oculto');
            if (panelPasswordPrivada) panelPasswordPrivada.classList.remove('oculto');
            if (hintUnirsePrivada) hintUnirsePrivada.innerHTML = `<span class="ic-svg ic-sm ic-lock"></span> "${escaparSalaHtml(s.nombreSala)}" (#${formatearNumSala(s.numeroSala)}) — Ingresa la contraseña:`;
            if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, '', true);
            if (btnUnirsePartida) btnUnirsePartida.disabled = false;
            if (inputClave) {
                inputClave.disabled = false;
                inputClave.value = '';
                inputClave.focus();
            }
        }
    });
    return row;
}

function renderizarListaSalas(salas) {
    const arr = Array.isArray(salas) ? salas : [];
    const publicas = arr.filter(s => s.esPublica);
    const privadas = arr.filter(s => !s.esPublica);

    if (listaSalasPublicas) {
        if (publicas.length === 0) {
            listaSalasPublicas.innerHTML = '<div class="salas-vacio">No hay salas públicas abiertas.<br>¡Crea una y ponla en <span class="ic-svg ic-sm ic-globe"></span> Pública!</div>';
        } else {
            listaSalasPublicas.innerHTML = '';
            publicas.forEach(s => listaSalasPublicas.appendChild(crearFilaSala(s, true)));
        }
    }
    if (listaSalasPrivadas) {
        if (privadas.length === 0) {
            listaSalasPrivadas.innerHTML = '<div class="salas-vacio">No hay salas privadas activas.</div>';
        } else {
            listaSalasPrivadas.innerHTML = '';
            privadas.forEach(s => listaSalasPrivadas.appendChild(crearFilaSala(s, false)));
        }
    }
}

socket.on('listaSalasActualizada', datos => {
    if (datos && Array.isArray(datos.salas)) {
        renderizarListaSalas(datos.salas);
    }
});

if (btnAbrirUnirse && modalUnirseSala) {
    btnAbrirUnirse.addEventListener('click', () => {
        if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, '', true);
        if (errorUnirseSalas) mostrarErrorFlotante(errorUnirseSalas, '', true);
        if (btnUnirsePartida) btnUnirsePartida.disabled = false;
        if (inputClave) inputClave.disabled = false;
        cambiarTabUnirse('publicas');
        modalUnirseSala.classList.add('visible');
    });
}
if (btnCerrarUnirse && modalUnirseSala) {
    btnCerrarUnirse.addEventListener('click', () => modalUnirseSala.classList.remove('visible'));
}

if (btnAbrirCuenta) {
    btnAbrirCuenta.addEventListener('click', () => {
        if (usuarioLogueadoNombre && miPerfilUsuario) {
            abrirModalPerfilLogros();
        } else if (modalCuenta) {
            if (usuarioLogueadoNombre) cambiarModoLogin('usuario');
            modalCuenta.classList.add('visible');
        }
    });
}
if (btnCerrarCuenta && modalCuenta) {
    btnCerrarCuenta.addEventListener('click', () => modalCuenta.classList.remove('visible'));
}

// Botones rápidos barra inferior
const btnQuickSonido = document.getElementById('btnQuickSonido');
if (btnQuickSonido) {
    const syncSoundIcon = () => {
        const mut = (typeof SoundFX !== 'undefined') ? SoundFX.musicMuted : (localStorage.getItem('bingoMusicaMute') === 'true');
        const cls = mut ? 'ic-sound-off' : 'ic-sound';
        btnQuickSonido.innerHTML = `<span class="ic-svg ${cls} ic-lg"></span>`;
        btnQuickSonido.title = mut ? 'Activar música de inicio' : 'Silenciar música de inicio';
    };
    syncSoundIcon();
    btnQuickSonido.addEventListener('click', () => {
        const mutActual = (typeof SoundFX !== 'undefined') ? SoundFX.musicMuted : (localStorage.getItem('bingoMusicaMute') === 'true');
        if (typeof SoundFX !== 'undefined' && SoundFX.setMusicMute) {
            SoundFX.setMusicMute(!mutActual);
        } else {
            localStorage.setItem('bingoMusicaMute', !mutActual ? 'true' : 'false');
        }
        syncSoundIcon();
    });
}

const btnQuickLogros = document.getElementById('btnQuickLogros');
if (btnQuickLogros) {
    btnQuickLogros.addEventListener('click', abrirModalPerfilLogros);
}

// Mini Ranking Global Top 10
const btnQuickRanking = document.getElementById('btnQuickRanking');
const modalRankingGlobal = document.getElementById('modalRankingGlobal');
const listaRankingGlobal = document.getElementById('listaRankingGlobal');
const btnCerrarRankingGlobal = document.getElementById('btnCerrarRankingGlobal');
const btnCerrarRankingGlobalX = document.getElementById('btnCerrarRankingGlobalX');

if (btnQuickRanking && modalRankingGlobal) {
    btnQuickRanking.addEventListener('click', () => {
        if (listaRankingGlobal) listaRankingGlobal.innerHTML = '<div style="padding:18px; color:#7a5228; font-weight:700; font-size:13px;">Cargando ranking...</div>';
        modalRankingGlobal.classList.add('visible');
        socket.emit('pedirRankingGlobal');
    });
}
if (btnCerrarRankingGlobal && modalRankingGlobal) btnCerrarRankingGlobal.addEventListener('click', () => modalRankingGlobal.classList.remove('visible'));
if (btnCerrarRankingGlobalX && modalRankingGlobal) btnCerrarRankingGlobalX.addEventListener('click', () => modalRankingGlobal.classList.remove('visible'));
if (modalRankingGlobal) modalRankingGlobal.addEventListener('click', e => { if (e.target === modalRankingGlobal) modalRankingGlobal.classList.remove('visible'); });

socket.on('rankingGlobalActualizado', datos => {
    if (!listaRankingGlobal) return;
    const top = (datos && Array.isArray(datos.top)) ? datos.top : [];
    if (top.length === 0) {
        listaRankingGlobal.innerHTML = '<div style="padding:18px; color:#7a5228; font-weight:700; font-size:13px;">Aún no hay jugadores registrados.</div>';
        return;
    }
    listaRankingGlobal.innerHTML = top.map((u, idx) => {
        const rango = (typeof obtenerRangoNivel === 'function') ? obtenerRangoNivel(u.nivel || 1) : null;
        const avatarInner = u.avatar
            ? `<img src="${u.avatar}" class="avatar-mini-lobby" alt="">`
            : `<span class="avatar-fallback-mini"><span class="ic-svg ic-user" style="width:18px;height:18px;"></span></span>`;
        const rankCls = idx === 0 ? '' : (idx === 1 ? 'r2' : (idx === 2 ? 'r3' : ''));
        return `<div class="fila-gestion-card">
            <div class="gestion-rank ${rankCls}">#${idx + 1}</div>
            <div class="gestion-player-info">
                <div class="avatar-status-wrap">${avatarInner}</div>
                <div class="gestion-name-stack">
                    <span class="gestion-name-text">${escaparSalaHtml(u.nombre)}</span>
                    <small style="color:#7d5a34; font-weight:700; display:inline-flex; align-items:center; gap:4px;">${rango ? `<span class="rango-badge-svg" style="width:14px;height:14px;">${rango.svg}</span>${rango.nombre}` : ''} · Nv.${u.nivel || 1}</small>
                </div>
            </div>
            <div class="gestion-saldo" style="font-size:12px;">${u.victorias || 0} vict.</div>
            <div></div>
        </div>`;
    }).join('');
});

// Crear Partida
if (btnCrearPartida) {
    btnCrearPartida.addEventListener('click', () => {
        if (isReconnecting) {
            mostrarAvisoArcade('Verificando sesión anterior... espera un momento.');
            return;
        }
        const nombreAUsar = usuarioLogueadoNombre || miNombre || (inputNombre ? inputNombre.value.trim() : '');
        if (nombreAUsar.length < 2) {
            if (modalCuenta) {
                cambiarModoLogin('invitado');
                modalCuenta.classList.add('visible');
                if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, 'Ingresa tu nombre primero para crear la sala.');
            }
            return;
        }
        miNombre = nombreAUsar;

        let cartillaParaEnviar = null;
        const idActivo = CardManager.obtenerIdActivo();
        if (idActivo) {
            const cartonGuardado = CardManager.obtenerColeccion().find(c => c.id === idActivo);
            if (cartonGuardado) cartillaParaEnviar = cartonGuardado.cartilla;
        }

        let playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (!playerId) {
            playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
        }
        localStorage.setItem(PLAYER_ID_KEY, playerId);

        if (typeof mostrarCargando === 'function') mostrarCargando('Creando sala...');
        socket.emit('crearPartida', {
            nombre: miNombre,
            playerId: playerId,
            cartilla: cartillaParaEnviar
        });
    });
}

// Unirse a Partida
if (btnUnirsePartida) {
    btnUnirsePartida.addEventListener('click', () => {
        if (isReconnecting) {
            if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, 'Verificando sesión anterior...');
            return;
        }
        const nombreAUsar = usuarioLogueadoNombre || miNombre || (inputNombre ? inputNombre.value.trim() : '');
        const clave = inputClave ? inputClave.value.trim().toUpperCase() : '';
        if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, '', true);

        if (nombreAUsar.length < 2) {
            if (modalUnirseSala) modalUnirseSala.classList.remove('visible');
            if (modalCuenta) {
                cambiarModoLogin('invitado');
                modalCuenta.classList.add('visible');
                if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, 'Ingresa tu nombre primero para unirte.');
            }
            return;
        }
        if (clave.length < 3) {
            if (errorUnirseModal) mostrarErrorFlotante(errorUnirseModal, 'Ingresa la contraseña de la sala (mín. 3 caracteres).');
            return;
        }

        miNombre = nombreAUsar;
        let playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (!playerId) {
            playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
        }
        localStorage.setItem(PLAYER_ID_KEY, playerId);

        const payload = { nombre: miNombre, password: clave, playerId: playerId };
        if (salaPrivadaSeleccionada !== null) {
            payload.numeroSala = salaPrivadaSeleccionada;
        } else {
            payload.clave = clave;
        }
        if (typeof mostrarCargando === 'function') mostrarCargando('Entrando a la sala...');
        socket.emit('unirsePartida', payload);
        btnUnirsePartida.disabled = true;
        if (inputClave) inputClave.disabled = true;
    });
}

// Listeners de Login / Registro / Perfil
if (tabInvitado) tabInvitado.addEventListener('click', () => cambiarModoLogin('invitado'));
if (tabUsuario) tabUsuario.addEventListener('click', () => cambiarModoLogin('usuario'));
if (tabRegistro) tabRegistro.addEventListener('click', () => cambiarModoLogin('registro'));

if (btnGuardarInvitado) {
    btnGuardarInvitado.addEventListener('click', () => {
        const nom = inputNombre ? inputNombre.value.trim() : '';
        if (nom.length < 2) {
            mostrarErrorFlotante(errorFlotanteInvitado, 'Ingresa un nombre válido (mín. 2 letras).');
            return;
        }
        miNombre = nom;
        localStorage.setItem('bingoInvitadoNombre', nom);
        actualizarTarjetaHome();
        if (modalCuenta) modalCuenta.classList.remove('visible');
        if (typeof procesarInvitacionPendiente === 'function') procesarInvitacionPendiente(true);
    });
}

if (btnLoginUsuario) {
    btnLoginUsuario.addEventListener('click', () => {
        const usuario = inputUsuario.value.trim();
        const contrasena = inputContrasena.value.trim();
        mostrarErrorFlotante(errorFlotanteUsuario, '', true);
        if (usuario === '' || contrasena === '') {
            mostrarErrorFlotante(errorFlotanteUsuario, 'Debes ingresar usuario y contraseña.');
            return;
        }
        if (typeof mostrarCargando === 'function') mostrarCargando('Iniciando sesión...');
        socket.emit('loginUsuario', { usuario, contrasena });
        btnLoginUsuario.disabled = true;
        btnLoginUsuario.textContent = 'Iniciando...';
    });
}

if (regAvatarInput) {
    regAvatarInput.addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
            registroAvatarBase64 = await comprimirImagenAvatar(file);
            if (regAvatarPreview) {
                regAvatarPreview.src = registroAvatarBase64;
                regAvatarPreview.classList.remove('oculto');
            }
            if (regAvatarPlaceholder) regAvatarPlaceholder.innerHTML = '<span class="ic-svg ic-sm ic-check"></span> Foto lista';
        } catch {
            registroAvatarBase64 = null;
        }
    });
}

if (btnRegistrarUsuario) {
    btnRegistrarUsuario.addEventListener('click', () => {
        const nombre = regNombre ? regNombre.value.trim() : '';
        const usuario = regUsuario ? regUsuario.value.trim() : '';
        const contrasena = regContrasena ? regContrasena.value.trim() : '';
        mostrarErrorFlotante(errorFlotanteRegistro, '', true);
        if (nombre.length < 2 || usuario.length < 3 || contrasena.length < 4) {
            mostrarErrorFlotante(errorFlotanteRegistro, 'Completa nombre (2+), usuario (3+) y contraseña (4+).');
            return;
        }
        btnRegistrarUsuario.disabled = true;
        btnRegistrarUsuario.textContent = 'Creando...';
        if (typeof mostrarCargando === 'function') mostrarCargando('Creando cuenta...');
        socket.emit('registrarUsuario', { nombre, usuario, contrasena, avatar: registroAvatarBase64 });
    });
}

const avatarPerfilClick = document.getElementById('avatarPerfilClick');
const avatarModalPerfilClick = document.getElementById('avatarModalPerfilClick');
const inputCambiarAvatar = document.getElementById('inputCambiarAvatar');
if (avatarModalPerfilClick && inputCambiarAvatar) {
    avatarModalPerfilClick.addEventListener('click', () => {
        if (!usuarioLogueadoNombre) return;
        inputCambiarAvatar.click();
    });
}
if (avatarPerfilClick && inputCambiarAvatar) {
    avatarPerfilClick.addEventListener('click', () => {
        if (!usuarioLogueadoNombre) return;
        inputCambiarAvatar.click();
    });
    inputCambiarAvatar.addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (!playerId) return;
        try {
            const avatar = await comprimirImagenAvatar(file);
            socket.emit('actualizarAvatar', { playerId, avatar });
        } catch {
            mostrarAvisoArcade('No se pudo procesar la imagen.');
        }
    });
}

const btnVerPerfilLogros = document.getElementById('btnVerPerfilLogros');
const modalPerfilLogros = document.getElementById('modalPerfilLogros');
const btnCerrarPerfilLogros = document.getElementById('btnCerrarPerfilLogros');
if (btnVerPerfilLogros) btnVerPerfilLogros.addEventListener('click', abrirModalPerfilLogros);
if (btnCerrarPerfilLogros && modalPerfilLogros) {
    btnCerrarPerfilLogros.addEventListener('click', () => modalPerfilLogros.classList.remove('visible'));
}

if (btnConexionFavorito) {
    btnConexionFavorito.addEventListener('click', () => {
        const playerId = localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) {
            socket.emit('quieroReconectar', { playerId: playerId });
        } else {
            mostrarAvisoArcade('No hay datos de partida guardados en tu navegador.');
        }
    });
}

if (btnLogout) {
    btnLogout.addEventListener('click', () => {
        mostrarConfirmArcade(
            '¿Seguro que quieres cerrar tu sesión?',
            () => {
                usuarioLogueadoNombre = "";
                miNombre = "";
                miPerfilUsuario = null;
                localStorage.removeItem('bingoUsuarioNombre');
                localStorage.removeItem('bingoAuthPlayerId');
                actualizarTarjetaHome();
            },
            { titulo: 'CERRAR SESIÓN', textoOk: 'Sí, salir', claseOk: 'btn-arcade-rojo' }
        );
    });
}

// Eventos Socket Auth
socket.on('loginExitoso', datos => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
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
    localStorage.setItem('bingoAuthPlayerId', datos.playerId);
    localStorage.setItem(PLAYER_ID_KEY, datos.playerId);

    aplicarPerfilEnUI(datos);
    if (modalCuenta) modalCuenta.classList.remove('visible');
    if (typeof procesarInvitacionPendiente === 'function') procesarInvitacionPendiente();
});

socket.on('loginError', mensaje => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    if (btnLoginUsuario) {
        btnLoginUsuario.disabled = false;
        btnLoginUsuario.textContent = 'Iniciar Sesión';
    }
    mostrarErrorFlotante(errorFlotanteUsuario, mensaje);
});

socket.on('registroError', mensaje => {
    if (typeof ocultarCargando === 'function') ocultarCargando();
    if (btnRegistrarUsuario) {
        btnRegistrarUsuario.disabled = false;
        btnRegistrarUsuario.textContent = 'Crear Cuenta';
    }
    mostrarErrorFlotante(errorFlotanteRegistro, mensaje);
});

socket.on('perfilActualizado', datos => {
    if (datos && datos.catalogo) catalogoLogros = datos.catalogo;
    if (datos && datos.profile) aplicarPerfilEnUI(datos.profile);
});

socket.on('avatarError', msg => mostrarAvisoArcade(msg));

socket.on('connect', () => {
    const nombreGuardado = localStorage.getItem('bingoUsuarioNombre');
    const invitadoGuardado = localStorage.getItem('bingoInvitadoNombre');
    if (nombreGuardado) {
        miNombre = nombreGuardado;
        usuarioLogueadoNombre = nombreGuardado;
    } else if (invitadoGuardado) {
        miNombre = invitadoGuardado;
        if (inputNombre) inputNombre.value = invitadoGuardado;
    }
    actualizarTarjetaHome();

    const authPlayerId = localStorage.getItem('bingoAuthPlayerId');
    const playerId = authPlayerId || localStorage.getItem(PLAYER_ID_KEY);
    if (authPlayerId) {
        localStorage.setItem(PLAYER_ID_KEY, authPlayerId);
        socket.emit('obtenerPerfil', { playerId: authPlayerId });
    } else if (playerId && nombreGuardado) {
        socket.emit('obtenerPerfil', { playerId: playerId });
    }
    const tieneParamSala = new URLSearchParams(window.location.search).has('sala');
    if (tieneParamSala && window.invitacionPendiente) {
        procesarInvitacionPendiente();
    } else if (playerId && !tieneParamSala) {
        isReconnecting = true;
        socket.emit('quieroReconectar', { playerId: playerId });
        setTimeout(() => {
            if (isReconnecting) isReconnecting = false;
        }, 2000);
    }
});

// Enlace directo ?sala=101 o ?sala=101&clave=2BLF (con validación de existencia y cambio de sala)
window.invitacionPendiente = null;

function limpiarParametrosUrlSala() {
    if (window.history && window.history.replaceState && window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
    }
}

function procesarInvitacionPendiente(desdeConfirmacionCuenta = false) {
    const inv = window.invitacionPendiente;
    if (!inv) return;
    // Leer siempre localStorage directo para no depender del orden de carga o de socket.on('connect')
    const savedUser = localStorage.getItem('bingoUsuarioNombre');
    const savedGuest = localStorage.getItem('bingoInvitadoNombre');
    if (savedUser && !usuarioLogueadoNombre) usuarioLogueadoNombre = savedUser;
    const esCuentaVerificada = !!(usuarioLogueadoNombre || savedUser);
    const nombreAUsar = usuarioLogueadoNombre || savedUser || miNombre || savedGuest || (inputNombre ? inputNombre.value.trim() : '');

    // Si es invitado (o no tiene nombre) y aún no confirmó el modal, mostrar Cuenta con su nombre precargado
    if (!esCuentaVerificada && !desdeConfirmacionCuenta) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        if (inputNombre && savedGuest) inputNombre.value = savedGuest;
        if (modalCuenta) {
            cambiarModoLogin('invitado');
            modalCuenta.classList.add('visible');
            if (errorFlotanteInvitado) {
                mostrarErrorFlotante(
                    errorFlotanteInvitado,
                    savedGuest ? 'Confirma o cambia tu nombre para entrar a la sala.' : 'Ingresa tu nombre para entrar a la sala invitada.'
                );
            }
        }
        return;
    }

    if (nombreAUsar.length < 2) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        if (modalCuenta) {
            cambiarModoLogin('invitado');
            modalCuenta.classList.add('visible');
            if (errorFlotanteInvitado) mostrarErrorFlotante(errorFlotanteInvitado, 'Ingresa tu nombre para entrar a la sala invitada.');
        }
        return;
    }
    if (!socket || !socket.connected) {
        if (typeof mostrarCargando === 'function') mostrarCargando('Conectando a la sala...');
        return;
    }
    miNombre = nombreAUsar;
    let playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
    if (!playerId) {
        playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
        localStorage.setItem(PLAYER_ID_KEY, playerId);
    }
    if (typeof mostrarCargando === 'function') mostrarCargando('Verificando sala...');
    socket.emit('verificarSalaActual', {
        playerId,
        numeroSala: inv.numeroSala,
        clave: inv.clave
    });
}

function ejecutarJoinInvitacion(inv) {
    if (!inv) return;
    const nombreAUsar = usuarioLogueadoNombre || miNombre || (inputNombre ? inputNombre.value.trim() : '');
    let playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
    if (!playerId) playerId = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
    localStorage.setItem(PLAYER_ID_KEY, playerId);
    const payload = { nombre: nombreAUsar, playerId };
    if (inv.numeroSala !== undefined && inv.numeroSala !== null) payload.numeroSala = inv.numeroSala;
    if (inv.clave) payload.clave = inv.clave;
    if (inv.password) payload.password = inv.password;
    socket.emit('unirsePartida', payload);
    window.invitacionPendiente = null;
    limpiarParametrosUrlSala();
}

const modalCambiarSala = document.getElementById('modalCambiarSala');
const textoModalCambiarSala = document.getElementById('textoModalCambiarSala');
const btnCancelarCambioSala = document.getElementById('btnCancelarCambioSala');
const btnConfirmarCambioSala = document.getElementById('btnConfirmarCambioSala');

socket.on('resultadoVerificarSala', datos => {
    const inv = window.invitacionPendiente;
    if (!inv) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        return;
    }

    if (!datos || !datos.destinoExiste) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        window.invitacionPendiente = null;
        limpiarParametrosUrlSala();
        mostrarAvisoArcade('La sala a la que fuiste invitado ya no existe o se cerró.');
        const playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) socket.emit('quieroReconectar', { playerId });
        return;
    }

    if (datos.destinoExpulsado) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        window.invitacionPendiente = null;
        limpiarParametrosUrlSala();
        mostrarAvisoArcade(
            'Fuiste expulsado de esta sala y no puedes volver a entrar.',
            null,
            'ACCESO BLOQUEADO'
        );
        const playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) socket.emit('quieroReconectar', { playerId });
        return;
    }

    if (datos.destinoBloqueadoEnJuego) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        window.invitacionPendiente = null;
        limpiarParametrosUrlSala();
        mostrarAvisoArcade(
            'La partida ya comenzó y no acepta nuevos jugadores.',
            null,
            'PARTIDA EN CURSO'
        );
        const playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) socket.emit('quieroReconectar', { playerId });
        return;
    }

    if (datos.destinoLlena) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        window.invitacionPendiente = null;
        limpiarParametrosUrlSala();
        mostrarAvisoArcade(
            `La sala ${datos.destinoNombre || ''} está llena (${datos.destinoJugadores}/${datos.destinoMaxJugadores} jugadores).`,
            null,
            'SALA LLENA'
        );
        const playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) socket.emit('quieroReconectar', { playerId });
        return;
    }

    if (datos.enOtraSala && modalCambiarSala && textoModalCambiarSala) {
        if (typeof ocultarCargando === 'function') ocultarCargando();
        window.entrandoDirectoAJuego = false;
        const avisoHost = datos.esAnfitrionEnActual
            ? '<br><span style="color:#c0392b;"><span class="ic-svg ic-sm ic-warn"></span> Eres anfitrión: salir cerrará tu sala actual para todos.</span>'
            : '';
        textoModalCambiarSala.innerHTML =
            `Estás en <strong>${escaparSalaHtml(datos.salaActualNombre || 'otra sala')}</strong>.<br>` +
            `¿Deseas salir para entrar a <strong>${escaparSalaHtml(datos.destinoNombre || 'la nueva sala')}</strong>?` +
            avisoHost;
        modalCambiarSala.classList.add('visible');
        return;
    }

    if (datos.destinoEnJuego) {
        window.entrandoDirectoAJuego = true;
        if (typeof mostrarCargando === 'function') mostrarCargando('Entrando a la partida...');
    } else if (typeof mostrarCargando === 'function') {
        mostrarCargando('Entrando a la sala...');
    }
    ejecutarJoinInvitacion(inv);
});

if (btnCancelarCambioSala) {
    btnCancelarCambioSala.addEventListener('click', () => {
        if (modalCambiarSala) modalCambiarSala.classList.remove('visible');
        window.invitacionPendiente = null;
        limpiarParametrosUrlSala();
        const playerId = localStorage.getItem('bingoAuthPlayerId') || localStorage.getItem(PLAYER_ID_KEY);
        if (playerId) socket.emit('quieroReconectar', { playerId });
    });
}

if (btnConfirmarCambioSala) {
    btnConfirmarCambioSala.addEventListener('click', () => {
        if (modalCambiarSala) modalCambiarSala.classList.remove('visible');
        ejecutarJoinInvitacion(window.invitacionPendiente);
    });
}

(function initInviteLinks() {
    const params = new URLSearchParams(window.location.search);
    const salaParam = params.get('sala');
    const claveParam = params.get('clave');
    if (salaParam) {
        if (typeof mostrarCargando === 'function') mostrarCargando('Entrando a la sala...');
        const cleanSala = salaParam.trim();
        const cleanClave = claveParam ? claveParam.trim().toUpperCase() : '';
        window.invitacionPendiente = {
            numeroSala: /^\d+$/.test(cleanSala) ? parseInt(cleanSala, 10) : null,
            clave: /^\d+$/.test(cleanSala) ? null : cleanSala.toUpperCase(),
            password: cleanClave || null
        };
        if (inputClave && cleanClave) inputClave.value = cleanClave;
        if (socket && socket.connected) {
            procesarInvitacionPendiente();
        }
    }

    const btnCopiar = document.getElementById('btnCopiarInvitacion');
    if (btnCopiar) {
        btnCopiar.addEventListener('click', async () => {
            const numSala = window.salaNumeroActual;
            const claveFallback = lobbyClave ? lobbyClave.textContent.trim() : '';
            const pass = window.salaPasswordActual || claveFallback;
            let url = '';
            if (numSala) {
                url = `${window.location.origin}/?sala=${encodeURIComponent(numSala)}`;
                if (!salaEsPublicaActual && pass && pass !== '---') {
                    url += `&clave=${encodeURIComponent(pass)}`;
                }
            } else if (claveFallback && claveFallback !== '---') {
                url = `${window.location.origin}/?sala=${encodeURIComponent(claveFallback)}`;
            } else {
                return;
            }
            try {
                await navigator.clipboard.writeText(url);
                btnCopiar.innerHTML = '<span class="ic-svg ic-sm ic-check"></span> Copiado';
                setTimeout(() => { btnCopiar.innerHTML = '<span class="ic-svg ic-sm ic-copy"></span> Copiar Link'; }, 2000);
            } catch {
                prompt('Copia este enlace de invitación:', url);
            }
        });
    }
})();
