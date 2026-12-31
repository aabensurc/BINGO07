const Database = require('better-sqlite3');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'bingo.db');
const USERS_SEED_PATH = path.join(__dirname, 'users.json');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario TEXT UNIQUE NOT NULL,
        contrasena TEXT NOT NULL,
        nombre TEXT NOT NULL,
        player_id TEXT UNIQUE NOT NULL,
        avatar TEXT DEFAULT NULL,
        xp INTEGER DEFAULT 0,
        nivel INTEGER DEFAULT 1,
        victorias INTEGER DEFAULT 0,
        partidas_jugadas INTEGER DEFAULT 0,
        saldo REAL DEFAULT 0.0,
        logros TEXT DEFAULT '[]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
`);

const LOGROS_CATALOGO = {
    primera_victoria: { id: 'primera_victoria', icono: '🏆', nombre: 'Primera Victoria', desc: 'Gana tu primera partida', xp: 40 },
    apagon: { id: 'apagon', icono: '👑', nombre: 'Rey del Apagón', desc: 'Gana con Cartón Lleno', xp: 80 },
    con_foto: { id: 'con_foto', icono: '📸', nombre: 'Con Estilo', desc: 'Sube tu foto de perfil', xp: 25 },

    // Cadena: Victorias
    racha_3: { id: 'racha_3', chain: 'victorias', meta: 3, icono: '🔥', nombre: 'Imparable I', desc: 'Gana 3 partidas en total', xp: 60 },
    racha_10: { id: 'racha_10', chain: 'victorias', meta: 10, icono: '🔥', nombre: 'Imparable II', desc: 'Gana 10 partidas en total', xp: 150 },
    racha_25: { id: 'racha_25', chain: 'victorias', meta: 25, icono: '🔥', nombre: 'Imparable III', desc: 'Gana 25 partidas en total', xp: 300 },
    racha_50: { id: 'racha_50', chain: 'victorias', meta: 50, icono: '🔥', nombre: 'Leyenda', desc: 'Gana 50 partidas en total', xp: 500 },

    // Cadena: Partidas jugadas
    veterano: { id: 'veterano', chain: 'partidas', meta: 10, icono: '🎖️', nombre: 'Veterano I', desc: 'Juega 10 partidas', xp: 50 },
    veterano_2: { id: 'veterano_2', chain: 'partidas', meta: 25, icono: '🎖️', nombre: 'Veterano II', desc: 'Juega 25 partidas', xp: 100 },
    veterano_3: { id: 'veterano_3', chain: 'partidas', meta: 50, icono: '🎖️', nombre: 'Veterano III', desc: 'Juega 50 partidas', xp: 200 },
    veterano_4: { id: 'veterano_4', chain: 'partidas', meta: 100, icono: '🎖️', nombre: 'Maestro', desc: 'Juega 100 partidas', xp: 400 },

    // Cadena: Nivel alcanzado (reemplaza Pozo Grande para que el saldo sea solo por sala/sesión)
    constante_1: { id: 'constante_1', chain: 'nivel', meta: 5, icono: '⭐', nombre: 'Constante I', desc: 'Alcanza el nivel 5', xp: 60 },
    constante_2: { id: 'constante_2', chain: 'nivel', meta: 10, icono: '⭐', nombre: 'Constante II', desc: 'Alcanza el nivel 10', xp: 120 },
    constante_3: { id: 'constante_3', chain: 'nivel', meta: 20, icono: '⭐', nombre: 'Constante III', desc: 'Alcanza el nivel 20', xp: 250 },
    constante_4: { id: 'constante_4', chain: 'nivel', meta: 35, icono: '👑', nombre: 'Ídolo del Bingo', desc: 'Alcanza el nivel 35', xp: 500 }
};

function calcularNivel(xp) {
    return Math.floor(Math.sqrt((xp || 0) / 50)) + 1;
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
    if (!stored || typeof password !== 'string') return false;
    if (stored.startsWith('scrypt:')) {
        const parts = stored.split(':');
        if (parts.length !== 3) return false;
        const [, salt, keyHex] = parts;
        const keyBuf = Buffer.from(keyHex, 'hex');
        const derivedBuf = crypto.scryptSync(password, salt, 64);
        if (keyBuf.length !== derivedBuf.length) return false;
        return crypto.timingSafeEqual(keyBuf, derivedBuf);
    }
    return stored === password;
}

function sanitizeAvatar(avatar) {
    if (!avatar || typeof avatar !== 'string') return null;
    if (!avatar.startsWith('data:image/')) return null;
    if (avatar.length > 120000) return null; // ~90KB max
    return avatar;
}

function parseLogros(raw) {
    try {
        const arr = JSON.parse(raw || '[]');
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
}

function formatUserProfile(row) {
    if (!row) return null;
    return {
        usuario: row.usuario,
        nombre: row.nombre,
        playerId: row.player_id,
        avatar: row.avatar || null,
        xp: row.xp || 0,
        nivel: row.nivel || 1,
        victorias: row.victorias || 0,
        partidasJugadas: row.partidas_jugadas || 0,
        saldo: Number(row.saldo || 0),
        logros: parseLogros(row.logros)
    };
}

// Seed initial users from users.json if present
function seedUsersFromJson() {
    try {
        if (!fs.existsSync(USERS_SEED_PATH)) return;
        const list = JSON.parse(fs.readFileSync(USERS_SEED_PATH, 'utf8'));
        const insert = db.prepare(`
            INSERT OR IGNORE INTO users (usuario, contrasena, nombre, player_id)
            VALUES (?, ?, ?, ?)
        `);
        for (const u of list) {
            if (u.usuario && u.contrasena && u.nombre && u.playerId) {
                const pass = u.contrasena.startsWith('scrypt:') ? u.contrasena : hashPassword(u.contrasena);
                insert.run(u.usuario.trim().toLowerCase(), pass, u.nombre.trim(), u.playerId);
            }
        }
        console.log(`[DB] SQLite listo (${DB_PATH}). Usuarios en tabla: ${db.prepare('SELECT COUNT(*) AS c FROM users').get().c}`);
    } catch (e) {
        console.warn('[DB] Error cargando users.json:', e.message);
    }
}
seedUsersFromJson();

function authenticateUser(usuario, contrasena) {
    if (!usuario || !contrasena) return null;
    const row = db.prepare('SELECT * FROM users WHERE usuario = ?').get(usuario.trim().toLowerCase());
    if (!row) return null;
    if (!verifyPassword(contrasena, row.contrasena)) return null;
    return formatUserProfile(row);
}

function registerUser({ usuario, contrasena, nombre, avatar }) {
    const cleanUser = (usuario || '').trim().toLowerCase();
    const cleanName = (nombre || '').trim();
    if (cleanUser.length < 3 || cleanUser.length > 20) {
        return { error: 'El usuario debe tener entre 3 y 20 caracteres.' };
    }
    if (!/^[a-z0-9_.-]+$/.test(cleanUser)) {
        return { error: 'El usuario solo puede usar letras, números, punto o guion.' };
    }
    if (!contrasena || contrasena.length < 4) {
        return { error: 'La contraseña debe tener al menos 4 caracteres.' };
    }
    if (cleanName.length < 2 || cleanName.length > 20) {
        return { error: 'El nombre visible debe tener entre 2 y 20 caracteres.' };
    }

    const exists = db.prepare('SELECT id FROM users WHERE usuario = ?').get(cleanUser);
    if (exists) {
        return { error: 'Ese usuario ya existe. Elige otro.' };
    }

    const playerId = 'u_' + crypto.randomUUID().slice(0, 12);
    const cleanAvatar = sanitizeAvatar(avatar);
    const logros = cleanAvatar ? ['con_foto'] : [];
    const initXp = cleanAvatar ? (LOGROS_CATALOGO.con_foto.xp || 0) : 0;
    const initNivel = calcularNivel(initXp);

    db.prepare(`
        INSERT INTO users (usuario, contrasena, nombre, player_id, avatar, logros, xp, nivel)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(cleanUser, hashPassword(contrasena), cleanName, playerId, cleanAvatar, JSON.stringify(logros), initXp, initNivel);

    const created = db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId);
    return { user: formatUserProfile(created) };
}

function updateUserAvatar(playerId, avatar) {
    if (!playerId) return { error: 'Sesión inválida.' };
    const cleanAvatar = sanitizeAvatar(avatar);
    if (!cleanAvatar) return { error: 'Imagen inválida o demasiado pesada.' };

    const row = db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId);
    if (!row) return { error: 'Solo los usuarios registrados pueden guardar foto de perfil.' };

    const logros = parseLogros(row.logros);
    let xpGain = 0;
    if (!logros.includes('con_foto')) {
        logros.push('con_foto');
        xpGain += LOGROS_CATALOGO.con_foto.xp || 0;
    }

    const newXp = (row.xp || 0) + xpGain;
    const newNivel = calcularNivel(newXp);
    db.prepare('UPDATE users SET avatar = ?, logros = ?, xp = ?, nivel = ? WHERE player_id = ?')
        .run(cleanAvatar, JSON.stringify(logros), newXp, newNivel, playerId);

    return { user: formatUserProfile(db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId)) };
}

function getUserProfile(playerId) {
    if (!playerId) return null;
    const row = db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId);
    return formatUserProfile(row);
}

const XP_PARTICIPACION = 10;
const XP_VICTORIA_POR_PATRON = {
    linea: 25,
    diagonal_backslash: 35,
    diagonal_slash: 35,
    columna_b: 35,
    columna_i: 35,
    columna_n: 35,
    columna_g: 35,
    columna_o: 35,
    diamante: 45,
    letra_l: 55,
    l_invertida: 55,
    cruz_mas: 55,
    letra_x: 55,
    letra_t: 55,
    letra_c: 75,
    letra_u: 75,
    letra_h: 75,
    letra_z: 75,
    letra_i: 75,
    cuadrado: 95,
    carton_lleno: 150
};

function recordGameResult({ playerId, won, patron, saldoDelta }) {
    if (!playerId) return null;
    const row = db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId);
    if (!row) return null;

    let xpGain = XP_PARTICIPACION;
    if (won) {
        xpGain += XP_VICTORIA_POR_PATRON[patron] || 35;
    }

    const newVictorias = (row.victorias || 0) + (won ? 1 : 0);
    const newPartidas = (row.partidas_jugadas || 0) + 1;

    const logros = parseLogros(row.logros);
    const nuevosLogros = [];
    const grant = (id) => {
        if (LOGROS_CATALOGO[id] && !logros.includes(id)) {
            logros.push(id);
            nuevosLogros.push(LOGROS_CATALOGO[id]);
            xpGain += LOGROS_CATALOGO[id].xp || 0;
        }
    };

    if (newVictorias >= 1) grant('primera_victoria');
    if (won && patron === 'carton_lleno') grant('apagon');

    if (newVictorias >= 3) grant('racha_3');
    if (newVictorias >= 10) grant('racha_10');
    if (newVictorias >= 25) grant('racha_25');
    if (newVictorias >= 50) grant('racha_50');

    if (newPartidas >= 10) grant('veterano');
    if (newPartidas >= 25) grant('veterano_2');
    if (newPartidas >= 50) grant('veterano_3');
    if (newPartidas >= 100) grant('veterano_4');

    let newXp = (row.xp || 0) + xpGain;
    let newNivel = calcularNivel(newXp);

    // Evaluar cadena de nivel (y recalcular nivel si desbloqueó XP extra)
    if (newNivel >= 5) grant('constante_1');
    if (newNivel >= 10) grant('constante_2');
    if (newNivel >= 20) grant('constante_3');
    if (newNivel >= 35) grant('constante_4');

    newXp = (row.xp || 0) + xpGain;
    newNivel = calcularNivel(newXp);

    db.prepare(`
        UPDATE users
        SET xp = ?, nivel = ?, victorias = ?, partidas_jugadas = ?, logros = ?
        WHERE player_id = ?
    `).run(newXp, newNivel, newVictorias, newPartidas, JSON.stringify(logros), playerId);

    return {
        profile: formatUserProfile(db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId)),
        nuevosLogros
    };
}

function getTopPlayers(limit = 10) {
    const n = Math.max(1, Math.min(25, parseInt(limit, 10) || 10));
    const rows = db.prepare(`
        SELECT nombre, avatar, nivel, xp, victorias, partidas_jugadas
        FROM users
        ORDER BY nivel DESC, xp DESC, victorias DESC
        LIMIT ?
    `).all(n);
    return rows.map(r => ({
        nombre: r.nombre,
        avatar: r.avatar || null,
        nivel: r.nivel || 1,
        xp: r.xp || 0,
        victorias: r.victorias || 0,
        partidasJugadas: r.partidas_jugadas || 0
    }));
}

module.exports = {
    LOGROS_CATALOGO,
    authenticateUser,
    registerUser,
    updateUserAvatar,
    getUserProfile,
    getTopPlayers,
    recordGameResult
};
