const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const score1El = document.getElementById('score1');
const score2El = document.getElementById('score2');
const timerEl = document.getElementById('timer');

const mainMenu = document.getElementById('main-menu');
const levelDesc = document.getElementById('level-desc');
const levelTitle = document.getElementById('level-title');
const btnPlay = document.getElementById('btn-play');
const btnSound = document.getElementById('btn-sound');

const gameUi = document.getElementById('game-ui');
const btnPause = document.getElementById('btn-pause');
const btnBackMenu = document.getElementById('btn-back-menu');

const teamMenu = document.getElementById('team-menu');
const teamListEl = document.getElementById('team-list');
const btnStartGame = document.getElementById('btn-start-game');
const btnBackFromTeam = document.getElementById('btn-back-from-team');

let soundEnabled = true;

const bgMusic = document.getElementById('bg-music');
// Crear contexto de audio global para efectos generados
let audioCtx;
function initAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

const kickSfx = {
    currentTime: 0,
    volume: 1.0,
    play: function() {
        if (!soundEnabled) return Promise.resolve();
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(this.volume, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.start(audioCtx.currentTime); osc.stop(audioCtx.currentTime + 0.1);
        return Promise.resolve();
    },
    pause: function() {}
};

const goalSfx = {
    currentTime: 0,
    volume: 1.0,
    play: function() {
        if (!soundEnabled) return Promise.resolve();
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2500, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(2600, audioCtx.currentTime + 0.2);
        osc.frequency.linearRampToValueAtTime(2500, audioCtx.currentTime + 0.4);
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(this.volume, audioCtx.currentTime + 0.1);
        gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 1.0);
        osc.start(audioCtx.currentTime); osc.stop(audioCtx.currentTime + 1.0);
        return Promise.resolve();
    },
    pause: function() {}
};

let crowdSource = null;
const crowdMusic = {
    currentTime: 0,
    volume: 1.0,
    play: function() {
        if (!soundEnabled) return Promise.resolve();
        initAudio();
        if (crowdSource) return Promise.resolve();
        const bufferSize = audioCtx.sampleRate * 2;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        crowdSource = audioCtx.createBufferSource();
        crowdSource.buffer = buffer; crowdSource.loop = true;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 400;
        const gain = audioCtx.createGain(); gain.gain.value = 0.2;
        crowdSource.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
        crowdSource.start();
        return Promise.resolve();
    },
    pause: function() {
        if (crowdSource) {
            crowdSource.stop(); crowdSource.disconnect(); crowdSource = null;
        }
    }
};

// Datos de equipos nacionales (Tecmo Style)
const TEAMS = [
    { id: 'arg', name: 'ARGENTINA', color: '#75AADB', secondary: '#ffffff', stats: { speed: 5.8, power: 14 } },
    { id: 'bra', name: 'BRAZIL', color: '#FEDF00', secondary: '#009739', stats: { speed: 6.2, power: 12 } },
    { id: 'ger', name: 'GERMANY', color: '#ffffff', secondary: '#000000', stats: { speed: 5.2, power: 15 } },
    { id: 'ita', name: 'ITALY', color: '#004D99', secondary: '#ffffff', stats: { speed: 5.0, power: 13 } },
    { id: 'eng', name: 'ENGLAND', color: '#ffffff', secondary: '#CE1126', stats: { speed: 5.4, power: 13 } },
    { id: 'sov', name: 'SOVIET UNION', color: '#ff0000', secondary: '#ffff00', stats: { speed: 5.1, power: 14 } },
    { id: 'usa', name: 'USA', color: '#ffffff', secondary: '#002868', stats: { speed: 5.5, power: 11 } },
    { id: 'jap', name: 'JAPAN', color: '#ffffff', secondary: '#BC002D', stats: { speed: 6.0, power: 10 } }
];

let selectedTeamP1 = TEAMS[0];
let selectedTeamCPU = TEAMS[2]; // Alemania por defecto para la CPU

// Configuración del juego
let isMenu = true;
let isPaused = false;
let particles = []; // Partículas de confeti
let goalFlashTimer = 0;
let goalFlashSide = '';
let screenShake = 0;

const canvasWidth = canvas.width;
const canvasHeight = canvas.height;
let score1 = 0;
let score2 = 0;
let timeRemaining = 180; // 3 minutos
let gameActive = false; // Empieza en falso hasta que el jugador inicie el nivel
let currentLevel = 1;
let goalsToWin = 3;
let ballPossessor = null; // Quien lleva el balón

let isCelebrating = false;
let celebrationTimer = 0;
let celebratingPlayer = null;

const REPLAY_LENGTH = 180; // 3 segundos de repetición a 60fps
let replayBuffer = [];
let isReplaying = false;
let replayFrameIndex = 0;

// Propiedades compartidas
const friction = 0.98;
const playerRadius = 20;
const ballRadius = 12;
const goalWidth = 140;

// Objetos del juego
const p1 = {
    x: canvasWidth / 4,
    y: canvasHeight / 2,
    vx: 0,
    vy: 0,
    speed: 5,
    color: '#4facfe',
    mass: 2,
    teamId: 'arg'
};

const p2 = {
    x: (canvasWidth / 4) * 3,
    y: canvasHeight / 2,
    vx: 0,
    vy: 0,
    speed: 5,
    color: '#f093fb',
    mass: 2,
    teamId: 'ger'
};

const ball = {
    x: canvasWidth / 2,
    y: canvasHeight / 2,
    vx: 0,
    vy: 0,
    color: '#ffffff',
    mass: 1,
    maxSpeed: 15,
    isSuper: false
};

// Controles
const keys = {
    w: false, a: false, s: false, d: false, e: false, f: false, c: false,
    ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false
};

window.addEventListener('keydown', (e) => {
    if (e.key === 'w' || e.key === 'W') keys.w = true;
    if (e.key === 'a' || e.key === 'A') keys.a = true;
    if (e.key === 's' || e.key === 'S') keys.s = true;
    if (e.key === 'd' || e.key === 'D') keys.d = true;
    if (e.key === 'e' || e.key === 'E') keys.e = true;
    if (e.key === 'f' || e.key === 'F') keys.f = true;
    if (e.key === 'c' || e.key === 'C') keys.c = true;
    
    if (e.key === 'ArrowUp') keys.ArrowUp = true;
    if (e.key === 'ArrowLeft') keys.ArrowLeft = true;
    if (e.key === 'ArrowDown') keys.ArrowDown = true;
    if (e.key === 'ArrowRight') keys.ArrowRight = true;
    if (e.key === ' ') keys[' '] = true;
});

window.addEventListener('keyup', (e) => {
    if (e.key === 'w' || e.key === 'W') keys.w = false;
    if (e.key === 'a' || e.key === 'A') keys.a = false;
    if (e.key === 's' || e.key === 'S') keys.s = false;
    if (e.key === 'd' || e.key === 'D') keys.d = false;
    if (e.key === 'e' || e.key === 'E') keys.e = false;
    if (e.key === 'f' || e.key === 'F') keys.f = false;
    if (e.key === 'c' || e.key === 'C') keys.c = false;
    
    if (e.key === 'ArrowUp') keys.ArrowUp = false;
    if (e.key === 'ArrowLeft') keys.ArrowLeft = false;
    if (e.key === 'ArrowDown') keys.ArrowDown = false;
    if (e.key === 'ArrowRight') keys.ArrowRight = false;
    if (e.key === ' ') {
        keys[' '] = false;
        executeSlideTackle(p1);
    }
});

// Mecánica de Disparo Dirigido con Mouse
canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && gameActive && !isPaused) {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        
        // Verificar si el jugador está cerca del balón para disparar
        const dist = Math.sqrt(Math.pow(ball.x - p1.x, 2) + Math.pow(ball.y - p1.y, 2));
        if (dist < playerRadius + ballRadius + 20) {
            const angle = Math.atan2(my - ball.y, mx - ball.x);
            const power = 18;
            ball.vx = Math.cos(angle) * power;
            ball.vy = Math.sin(angle) * power;
            ball.isSuper = true;
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.volume = 1.0;
                kickSfx.play().catch(e => {});
            }
            createConfetti(p1.x, p1.y); 
        }
    }
});

// Mecánica de entrada deslizante (Slide Tackle)
function executeSlideTackle(player) {
    if (player.isTackling) return;
    
    player.isTackling = true;
    const oldSpeed = player.speed;
    player.speed *= 2.8; // Más impulso para el tackle
    
    // Partículas de polvo al barrerse
    for (let i = 0; i < 10; i++) {
        particles.push({
            x: player.x, y: player.y + 15,
            vx: -player.vx * 0.5 + (Math.random() - 0.5) * 5,
            vy: (Math.random() - 0.5) * 2,
            color: '#ffffff',
            size: Math.random() * 5 + 2,
            rotation: 0, rotationSpeed: 0,
            life: 0.6, decay: 0.04
        });
    }

    if (soundEnabled) {
        kickSfx.currentTime = 0;
        kickSfx.volume = 0.5;
        kickSfx.play().catch(e => {});
    }
    
    setTimeout(() => {
        player.isTackling = false;
        player.speed = oldSpeed;
        if (ballPossessor === player) ballPossessor = null; // Soltar balón si se barre
    }, 400);
}

btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? 'Sonido: Activado' : 'Sonido: Desactivado';
    if (isMenu) {
        if (soundEnabled) bgMusic.play().catch(e => console.log('Interacción requerida', e));
        else bgMusic.pause();
    } else if (gameActive) {
        if (soundEnabled) crowdMusic.play().catch(e => console.log('Interacción requerida', e));
        else crowdMusic.pause();
    }
});

btnPlay.addEventListener('click', () => {
    mainMenu.style.display = 'none';
    teamMenu.style.display = 'flex';
    initTeamSelection();
});

function initTeamSelection() {
    teamListEl.innerHTML = '';
    TEAMS.forEach(team => {
        const btn = document.createElement('button');
        btn.className = 'team-btn';
        if (team.id === selectedTeamP1.id) btn.classList.add('selected');
        btn.textContent = team.name;
        btn.onclick = () => {
            document.querySelectorAll('.team-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedTeamP1 = team;
            // Elegir un rival aleatorio que no sea el mismo
            let rivals = TEAMS.filter(t => t.id !== team.id);
            selectedTeamCPU = rivals[Math.floor(Math.random() * rivals.length)];
        };
        teamListEl.appendChild(btn);
    });
}

btnStartGame.addEventListener('click', () => {
    teamMenu.style.display = 'none';
    gameUi.style.display = 'flex';
    if (soundEnabled) {
        bgMusic.pause();
        crowdMusic.currentTime = 0;
        crowdMusic.play().catch(e => {});
    }
    
    // Aplicar stats del equipo a P1
    p1.speed = selectedTeamP1.stats.speed;
    p1.color = selectedTeamP1.color;
    p1.secondaryColor = selectedTeamP1.secondary;
    p1.teamId = selectedTeamP1.id;
    
    // Aplicar stats a CPU (velocidad escalada de forma progresiva)
    p2.speed = selectedTeamCPU.stats.speed * (0.10 + (currentLevel * 0.15)); // N1=0.25x, N5=0.85x
    p2.color = selectedTeamCPU.color;
    p2.secondaryColor = selectedTeamCPU.secondary;
    p2.teamId = selectedTeamCPU.id;
    
    // Actualizar nombres en el marcador
    document.querySelector('.p1-score .name').textContent = selectedTeamP1.name;
    document.querySelector('.p2-score .name').textContent = selectedTeamCPU.name;

    ballPossessor = null;
    resetGame();
});

btnBackFromTeam.addEventListener('click', () => {
    teamMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

btnBackMenu.addEventListener('click', () => {
    gameActive = false;
    isMenu = true;
    gameUi.style.display = 'none';
    mainMenu.style.display = 'flex';
    
    // Detener sonidos del juego
    crowdMusic.pause();
    crowdMusic.currentTime = 0;
    matchMusic.pause();
    matchMusic.currentTime = 0;
    
    if (soundEnabled) {
        bgMusic.currentTime = 0;
        bgMusic.play().catch(e => console.log('Interacción requerida', e));
    }
});

btnPause.addEventListener('click', () => {
    if (!gameActive) return;
    
    isPaused = !isPaused;
    btnPause.textContent = isPaused ? 'Reanudar' : 'Pausar';
    
    if (isPaused) {
        crowdMusic.pause();
        matchMusic.pause();
    } else {
        if (soundEnabled) {
            crowdMusic.play().catch(e => {});
            matchMusic.play().catch(e => {});
        }
    }
});

// Auto-reproducir música al interactuar por primera vez (Requisito de navegadores)
document.addEventListener('click', () => {
    if (isMenu && soundEnabled && bgMusic.paused) {
        bgMusic.play().catch(e => console.log('Auto-play blocked', e));
    }
}, { once: true });

function createImpactParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
        particles.push({
            x: x, y: y,
            vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10,
            color: color || '#ffffff',
            size: Math.random() * 4 + 2,
            rotation: Math.random() * Math.PI * 2, rotationSpeed: (Math.random() - 0.5) * 0.2,
            life: 0.5, decay: Math.random() * 0.05 + 0.02
        });
    }
}

function createConfetti(x, y) {
    screenShake = 10;
    const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ffffff', '#e94560', '#4facfe'];
    for (let i = 0; i < 50; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 15,
            vy: (Math.random() - 0.5) * 15 - 5,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: Math.random() * 8 + 4,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 0.2,
            life: 1.0,
            decay: Math.random() * 0.02 + 0.01
        });
    }
}

function shoutGoal() {
    if (!soundEnabled) return;
    const utterance = new SpeechSynthesisUtterance("¡GOL!");
    utterance.lang = 'es-ES';
    utterance.pitch = 1.5;
    utterance.rate = 1.2;
    window.speechSynthesis.speak(utterance);
}

// Selector de niveles
const levelBtns = document.querySelectorAll('.level-btn');
levelBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        levelBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        currentLevel = parseInt(btn.dataset.level);
        goalsToWin = parseInt(btn.dataset.goals);
        
        document.getElementById('level-title').textContent = `GOLAZO '90 - NIVEL ${currentLevel}`;
        document.getElementById('level-desc').innerHTML = `¡Vence a los mejores equipos del mundo!<br>Siguiente objetivo: Marcar ${goalsToWin} goles.`;
    });
});

canvas.addEventListener('click', () => {
    if (!gameActive && !isMenu) {
        // Avanzar al siguiente nivel automáticamente si el jugador ganó
        const didWin = (score1 >= goalsToWin) || (timeRemaining <= 0 && score1 > score2);
        if (didWin && currentLevel < 5) {
            const nextBtn = document.querySelector(`.level-btn[data-level="${currentLevel + 1}"]`);
            if (nextBtn) nextBtn.click();
        }
        
        isMenu = true;
        gameUi.style.display = 'none';
        mainMenu.style.display = 'flex';
        // Detener sonido de estadio
        crowdMusic.pause();
        crowdMusic.currentTime = 0;
        // Volver a reproducir la música al ir al menú principal
        if (soundEnabled) {
            bgMusic.currentTime = 0;
            bgMusic.play().catch(e => console.log('Interacción requerida', e));
        }
    }
});

// Lógica del temporizador
const timerInterval = setInterval(() => {
    if (!gameActive || isPaused) return;
    timeRemaining--;
    
    if (timeRemaining <= 0) {
        gameActive = false;
        timeRemaining = 0;
        crowdMusic.pause();
    }
    
    const minutes = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
    const seconds = (timeRemaining % 60).toString().padStart(2, '0');
    timerEl.textContent = `${minutes}:${seconds}`;
}, 1000);

// Bucle principal del juego
function update() {
    if (!gameActive || isPaused) return;

    if (isReplaying) {
        if (replayFrameIndex < replayBuffer.length - 1) {
            replayFrameIndex += 1; // Velocidad de la repetición
            
            const state = replayBuffer[Math.floor(replayFrameIndex)];
            if (state) {
                p1.x = state.p1.x; p1.y = state.p1.y; p1.vx = state.p1.vx; p1.vy = state.p1.vy;
                p2.x = state.p2.x; p2.y = state.p2.y; p2.vx = state.p2.vx; p2.vy = state.p2.vy;
                ball.x = state.ball.x; ball.y = state.ball.y; ball.vx = state.ball.vx; ball.vy = state.ball.vy; ball.rotation = state.bRot;
            }
        } else {
            isReplaying = false;
            replayBuffer = []; // Limpiar búfer
            if (score1 >= goalsToWin || score2 >= goalsToWin) { 
                gameActive = false; 
                crowdMusic.pause(); 
            } else {
                resetPositions();
            }
        }
        return;
    }

    if (isCelebrating) {
        celebrationTimer--;
        
        // Animación de celebración (correr rápido hacia abajo)
        if (celebratingPlayer) {
            celebratingPlayer.vy = 2; // Corre hacia la cámara
            celebratingPlayer.y += celebratingPlayer.vy;
            // Pequeños saltos
            if (celebrationTimer % 20 > 10) {
                celebratingPlayer.y -= 4; // Efecto de salto
            }
        }

        // Fricción a la pelota
        ball.vx *= 0.95;
        ball.vy *= 0.95;
        ball.x += ball.vx;
        ball.y += ball.vy;

        if (celebrationTimer <= 0) {
            isCelebrating = false;
            celebratingPlayer = null;
            
            if (replayBuffer.length > 0) {
                isReplaying = true;
                replayFrameIndex = 0;
            } else {
                if (score1 >= goalsToWin || score2 >= goalsToWin) { 
                    gameActive = false; 
                    crowdMusic.pause(); 
                } else {
                    resetPositions();
                }
            }
        }
        return; // Salta el resto de la física
    }

    // Guardar estado actual para la repetición
    replayBuffer.push({
        p1: { x: p1.x, y: p1.y, vx: p1.vx, vy: p1.vy },
        p2: { x: p2.x, y: p2.y, vx: p2.vx, vy: p2.vy },
        ball: { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy },
        bRot: ball.rotation || 0
    });
    if (replayBuffer.length > REPLAY_LENGTH) {
        replayBuffer.shift();
    }

    // Movimiento P1
    let movedByKeys = false;
    // Movimiento P1
    if (keys.w || keys.ArrowUp) { p1.vy -= p1.speed * 0.4; movedByKeys = true; }
    if (keys.s || keys.ArrowDown) { p1.vy += p1.speed * 0.4; movedByKeys = true; }
    if (keys.a || keys.ArrowLeft) { p1.vx -= p1.speed * 0.4; movedByKeys = true; }
    if (keys.e || keys.ArrowRight) { p1.vx += p1.speed * 0.4; movedByKeys = true; }

    if (!movedByKeys && !p1.isTackling) {
        p1.vx *= 0.5;
        p1.vy *= 0.5;
    }

    // Disparo con tecla D hacia la portería contraria
    if (keys.d) {
        const dist = Math.sqrt(Math.pow(ball.x - p1.x, 2) + Math.pow(ball.y - p1.y, 2));
        if (ballPossessor === p1 || dist < playerRadius + ballRadius + 15) {
            // Disparar siempre hacia la derecha (portería contraria)
            ball.vx = 18;
            ball.vy = (ball.y - (canvasHeight / 2)) * 0.08;
            ball.isSuper = true;
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.volume = 1.0;
                kickSfx.play().catch(e => {});
            }
            createConfetti(p1.x, p1.y); 
            ballPossessor = null; 
            keys.d = false; 
        }
    }

    // Lógica de Auto-Defensa (Tecla E)
    if (keys.e) {
        let targetX = canvasWidth / 4; // Posicionarse en su zona defensiva
        let targetY = ball.y; // Seguir la pelota en Y
        
        if (p1.x > targetX + 5) p1.vx -= p1.speed * 0.2;
        if (p1.x < targetX - 5) p1.vx += p1.speed * 0.2;
        if (p1.y > targetY + 5) p1.vy -= p1.speed * 0.2;
        if (p1.y < targetY - 5) p1.vy += p1.speed * 0.2;
    }

    // Lógica de Súper-Chute (Tecla F o Espacio)
    if (keys.f || keys[' ']) {
        const dist = Math.sqrt(Math.pow(ball.x - p1.x, 2) + Math.pow(ball.y - p1.y, 2));
        if (dist < playerRadius + ballRadius + 10) {
            // Aplicar un impulso fuerte hacia el arco rival
            ball.vx = 18;
            ball.vy = (ball.y - (canvasHeight / 2)) * 0.08;
            ball.isSuper = true;
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.volume = 1.0;
                kickSfx.play().catch(e => {});
            }
            createConfetti(p1.x, p1.y); 
            ballPossessor = null; // Soltar al chutar
            keys.f = false; 
            keys[' '] = false;
        }
    }

    // Lógica de robo de balón (Tecla C)
    if (keys.c) {
        if (ballPossessor === p2 || ballPossessor === null) {
            const distToBall = Math.sqrt(Math.pow(ball.x - p1.x, 2) + Math.pow(ball.y - p1.y, 2));
            const distToP2 = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
            
            if (distToBall < playerRadius + ballRadius + 25 || (ballPossessor === p2 && distToP2 < playerRadius * 2 + 15)) {
                ballPossessor = p1;
                
                // Mover al jugador rival ligeramente para evitar que quite el balón en el mismo frame
                if (distToP2 < playerRadius * 2 + 20) {
                    const pushAngle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                    p2.vx = Math.cos(pushAngle) * 6;
                    p2.vy = Math.sin(pushAngle) * 6;
                }

                if (soundEnabled) {
                    kickSfx.currentTime = 0;
                    kickSfx.play().catch(e => {});
                }
                keys.c = false; // Requiere volver a pulsar
            }
        }
    }

    // Lógica de Dribbling (Posesión)
    if (ballPossessor) {
        const possessor = ballPossessor;
        const isMoving = Math.abs(possessor.vx) > 0.5 || Math.abs(possessor.vy) > 0.5;
        
        let angle;
        if (isMoving) {
            angle = Math.atan2(possessor.vy, possessor.vx);
        } else {
            // Si está quieto, que el balón quede adelante según su última dirección (por defecto derecha p1, izq p2)
            angle = possessor === p1 ? 0 : Math.PI;
        }
        
        // Mantener el balón PERFECTAMENTE pegado a los pies (Offset un poco mayor para que se vea adelante)
        const dist = playerRadius + ballRadius - 2;
        ball.x = possessor.x + Math.cos(angle) * dist;
        ball.y = possessor.y + Math.sin(angle) * dist;
        
        // Sincronizar velocidad absoluta
        ball.vx = possessor.vx;
        ball.vy = possessor.vy;
        ball.isSuper = false; // El balón no arde mientras se dribla
    }

    // Movimiento P2 (CPU AI)
    let p2TargetX = (canvasWidth / 4) * 3;
    let p2TargetY = canvasHeight / 2;

    if (ballPossessor === p2) {
        // CPU ataca: Correr hacia la portería de P1 (izquierda)
        p2TargetX = 0; 
        p2TargetY = canvasHeight / 2;
        
        // Disparar dependiendo del nivel (N1 muy cerca, N5 desde lejos)
        const shootDist = 50 + (currentLevel * 50); // L1=100, L5=300
        if (p2.x < shootDist) {
            ball.vx = -18;
            ball.vy = (ball.y - (canvasHeight / 2)) * 0.08;
            ball.isSuper = true;
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.volume = 1.0;
                kickSfx.play().catch(e => {});
            }
            createConfetti(p2.x, p2.y); 
            ballPossessor = null; 
        }
    } else if (ball.x > canvasWidth / 3) {
        // Atacar la pelota si está en su lado del campo (o un poco más allá)
        if (p2.x > ball.x) {
            // P2 está a la derecha de la pelota (posición ideal para atacar hacia la izquierda)
            p2TargetX = ball.x + 25; 
            p2TargetY = ball.y;
        } else {
            // P2 quedó a la izquierda de la pelota, necesita rodearla por detrás
            p2TargetX = ball.x + 40;
            p2TargetY = ball.y > p2.y ? ball.y - 40 : ball.y + 40;
        }
    } else {
        // Volver a posición defensiva
        p2TargetX = (canvasWidth / 4) * 3;
        // Seguir la pelota en el eje Y pero manteniéndose cerca del centro
        p2TargetY = Math.max(canvasHeight / 2 - 80, Math.min(canvasHeight / 2 + 80, ball.y));
    }

    // Aplicar fuerza hacia el objetivo (curva de aceleración progresiva)
    const accel = 0.005 + (currentLevel * 0.01); // L1=0.015, L5=0.055
    if (p2TargetY < p2.y - 5) p2.vy -= p2.speed * accel;
    if (p2TargetY > p2.y + 5) p2.vy += p2.speed * accel;
    if (p2TargetX < p2.x - 5) p2.vx -= p2.speed * accel;
    if (p2TargetX > p2.x + 5) p2.vx += p2.speed * accel;

    // Aplicar fricción a los jugadores
    p1.vx *= friction;
    p1.vy *= friction;
    p2.vx *= friction;
    p2.vy *= friction;

    // Restringir velocidad máxima de jugadores
    const limitSpeed = (p) => {
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (speed > p.speed) {
            p.vx = (p.vx / speed) * p.speed;
            p.vy = (p.vy / speed) * p.speed;
        }
    };
    limitSpeed(p1);
    limitSpeed(p2);

    // Actualizar posiciones
    p1.x += p1.vx;
    p1.y += p1.vy;
    p2.x += p2.vx;
    p2.y += p2.vy;
    
    // Aplicar fricción a la pelota y actualizar (Más arcade, menos fricción inicial pero frena rápido al final)
    ball.vx *= 0.985;
    ball.vy *= 0.985;
    
    // Limitar velocidad de la pelota
    const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (ballSpeed > ball.maxSpeed) {
         ball.vx = (ball.vx / ballSpeed) * ball.maxSpeed;
         ball.vy = (ball.vy / ballSpeed) * ball.maxSpeed;
    }
    
    if (ballSpeed < 0.2) { ball.vx = 0; ball.vy = 0; ball.isSuper = false; }
    
    // Partículas de fuego INTENSO si es un Súper Tiro
    if (ball.isSuper && ballSpeed > 8) {
        for (let i = 0; i < 4; i++) {
            particles.push({
                x: ball.x, y: ball.y,
                vx: -ball.vx * 0.3 + (Math.random() - 0.5) * 4,
                vy: -ball.vy * 0.3 + (Math.random() - 0.5) * 4,
                color: i % 2 === 0 ? '#ff0000' : '#ffff00',
                size: Math.random() * 10 + 5,
                rotation: Math.random() * Math.PI, rotationSpeed: 0.1,
                life: 1.0, decay: 0.08
            });
        }
    }

    ball.x += ball.vx;
    ball.y += ball.vy;

    // Colisiones con paredes
    const keepInBounds = (obj, radius) => {
        if (obj.x - radius < 0) { obj.x = radius; obj.vx *= -0.5; }
        if (obj.x + radius > canvasWidth) { obj.x = canvasWidth - radius; obj.vx *= -0.5; }
        if (obj.y - radius < 0) { obj.y = radius; obj.vy *= -0.5; }
        if (obj.y + radius > canvasHeight) { obj.y = canvasHeight - radius; obj.vy *= -0.5; }
    };
    keepInBounds(p1, playerRadius);
    keepInBounds(p2, playerRadius);

    // Colisión de pared - Pelota y Goles
    const goalTop = canvasHeight / 2 - goalWidth / 2;
    const goalBottom = canvasHeight / 2 + goalWidth / 2;

    if (ball.y < goalTop || ball.y > goalBottom) {
        if (ball.x - ballRadius < 0) { ball.x = ballRadius; ball.vx *= -0.8; }
        if (ball.x + ballRadius > canvasWidth) { ball.x = canvasWidth - ballRadius; ball.vx *= -0.8; }
    } else {
        // Goles
        if (ball.x + ballRadius < 0) {
            score2++;
            score2El.textContent = score2;
            if (soundEnabled) {
                goalSfx.currentTime = 0;
                goalSfx.play().catch(e => {});
            }
            createConfetti(20, ball.y); // Confeti en el arco izquierdo
            shoutGoal(); // ¡Gritar Gol!
            goalFlashTimer = 90;
            goalFlashSide = 'left';
            ballPossessor = null;
            isCelebrating = true;
            celebrationTimer = 180;
            celebratingPlayer = p2;
            return;
        }
        if (ball.x - ballRadius > canvasWidth) {
            score1++;
            score1El.textContent = score1;
            if (soundEnabled) {
                goalSfx.currentTime = 0;
                goalSfx.play().catch(e => {});
            }
            createConfetti(canvasWidth - 20, ball.y); // Confeti en el arco derecho
            shoutGoal(); // ¡Gritar Gol!
            goalFlashTimer = 90;
            goalFlashSide = 'right';
            ballPossessor = null;
            isCelebrating = true;
            celebrationTimer = 180;
            celebratingPlayer = p1;
            return;
        }
    }

    if (ball.y - ballRadius < 0) { ball.y = ballRadius; ball.vy *= -0.8; }
    if (ball.y + ballRadius > canvasHeight) { ball.y = canvasHeight - ballRadius; ball.vy *= -0.8; }

    // Colisiones
    checkCollision(p1, ball, playerRadius, ballRadius);
    checkCollision(p2, ball, playerRadius, ballRadius);
    
    // Lógica de robo por tackle
    if (p1.isTackling) {
        const dx = ball.x - p1.x;
        const dy = ball.y - p1.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < playerRadius + ballRadius + 5) {
            ball.vx = p1.vx * 1.2;
            ball.vy = p1.vy * 1.2;
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.play().catch(e=>{});
            }
        }
    }

    checkCollision(p1, p2, playerRadius, playerRadius);
}

function checkCollision(obj1, obj2, r1, r2) {
    const dx = obj2.x - obj1.x;
    const dy = obj2.y - obj1.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < r1 + r2) {
        
        // Chequear posesión si uno es jugador y otro pelota
        if ((obj1 === ball && (obj2 === p1 || obj2 === p2)) ||
            (obj2 === ball && (obj1 === p1 || obj1 === p2))) {
            const player = obj1 === ball ? obj2 : obj1;
            // Si el jugador se barre, golpea el balón pero no lo posee y roba el balón
            if (!player.isTackling) {
                // Torpeza de la CPU: En niveles bajos le cuesta mucho más "imantar" el balón si lo lleva P1
                if (player === p2 && ballPossessor === p1 && Math.random() < (0.9 - currentLevel * 0.15)) {
                    ballPossessor = null; // Falla el robo, la pelota queda suelta
                } else {
                    ballPossessor = player;
                }
            } else {
                ballPossessor = null; // Tackle exitoso, soltar balón
            }
        }
        
        const nx = dx / distance;
        const ny = dy / distance;
        
        // Solo calcular rebote físico si NO es el poseedor actual intentando driblar
        const isPossessorColliding = (obj1 === ball && ballPossessor === obj2) || (obj2 === ball && ballPossessor === obj1);
        
        if (!isPossessorColliding) {
            const p = 2 * (obj1.vx * nx + obj1.vy * ny - obj2.vx * nx - obj2.vy * ny) / (obj1.mass + obj2.mass);
            obj1.vx = obj1.vx - p * obj2.mass * nx;
            obj1.vy = obj1.vy - p * obj2.mass * ny;
            obj2.vx = obj2.vx + p * obj1.mass * nx;
            obj2.vy = obj2.vy + p * obj1.mass * ny;
        }

        const overlap = r1 + r2 - distance;
        obj1.x -= overlap * nx * (obj2.mass / (obj1.mass + obj2.mass));
        obj1.y -= overlap * ny * (obj2.mass / (obj1.mass + obj2.mass));
        obj2.x += overlap * nx * (obj1.mass / (obj1.mass + obj2.mass));
        obj2.y += overlap * ny * (obj1.mass / (obj1.mass + obj2.mass));
        
        const relVelX = obj1.vx - obj2.vx;
        const relVelY = obj1.vy - obj2.vy;
        const impactSpeed = Math.sqrt(relVelX * relVelX + relVelY * relVelY);
        const midX = obj1.x + (dx * (r1 / (r1 + r2)));
        const midY = obj1.y + (dy * (r1 / (r1 + r2)));
        
        if (impactSpeed > 2 && (obj1 === ball || obj2 === ball)) {
            // Efecto patada visual y sonido
            if (soundEnabled) {
                kickSfx.currentTime = 0;
                kickSfx.volume = 0.6;
                kickSfx.play().catch(e => {});
            }
            const player = obj1 === ball ? obj2 : obj1;
            createImpactParticles(midX, midY, player.color || '#fff');
            if (impactSpeed > 10) screenShake = 4; // Golpe extra fuerte
        } else if (impactSpeed > 4 && obj1 !== ball && obj2 !== ball) {
            // Choque entre jugadores
            createImpactParticles(midX, midY, '#cccccc');
            if (impactSpeed > 6) screenShake = 3; 
        }
    }
}

function resetGame() {
    score1 = 0;
    score2 = 0;
    score1El.textContent = score1;
    score2El.textContent = score2;
    timeRemaining = 180;
    timerEl.textContent = '03:00';
    gameActive = true;
    isMenu = false;
    isPaused = false;
    btnPause.textContent = 'Pausar';
    particles = [];
    goalFlashTimer = 0;
    isCelebrating = false;
    celebrationTimer = 0;
    celebratingPlayer = null;
    isReplaying = false;
    replayBuffer = [];
    replayFrameIndex = 0;
    resetPositions();
}

function resetPositions() {
    p1.x = canvasWidth / 4;
    p1.y = canvasHeight / 2;
    p1.vx = 0; p1.vy = 0;

    p2.x = (canvasWidth / 4) * 3;
    p2.y = canvasHeight / 2;
    p2.vx = 0; p2.vy = 0;

    ball.x = canvasWidth / 2;
    ball.y = canvasHeight / 2;
    ball.vx = 0; ball.vy = 0;
}

function drawPlayer(ctx, player) {
    const isMoving = Math.abs(player.vx) > 0.5 || Math.abs(player.vy) > 0.5;
    
    ctx.save();
    ctx.translate(player.x, player.y);
    
    let angle = Math.atan2(player.vy, player.vx);
    if (!isMoving) {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        angle = Math.atan2(dy, dx);
    }
    
    ctx.rotate(angle + Math.PI / 2);

    let walkCycle = 0;
    if (isMoving) {
        walkCycle = Math.sin(Date.now() / 100) * 8;
    }

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000';

    // Sombra (Arcade style)
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Piernas (Blocky)
    ctx.fillStyle = player.secondaryColor || '#1e3c72';
    ctx.fillRect(-10, 5 + walkCycle, 8, 14);
    ctx.fillRect(2, 5 - walkCycle, 8, 14);
    ctx.strokeRect(-10, 5 + walkCycle, 8, 14);
    ctx.strokeRect(2, 5 - walkCycle, 8, 14);

    // Cuerpo (Rectangular)
    ctx.fillStyle = player.color;
    ctx.fillRect(-14, -10, 28, 20);

    // Patrones específicos de equipo
    if (player.teamId === 'arg') {
        // Franjas celestes y blancas para Argentina
        ctx.fillStyle = player.secondaryColor;
        ctx.fillRect(-14, -10, 9, 20);
        ctx.fillRect(5, -10, 9, 20);
    } else if (player.teamId === 'bra') {
        // Cuello verde para Brasil
        ctx.fillStyle = player.secondaryColor;
        ctx.fillRect(-14, -10, 28, 4);
    } else if (player.teamId === 'ger' || player.teamId === 'eng' || player.teamId === 'usa') {
        // Detalles en el cuello o costados para equipos blancos
        ctx.fillStyle = player.secondaryColor;
        ctx.fillRect(-2, -10, 4, 20); // Raya central
    }

    ctx.strokeRect(-14, -10, 28, 20);

    // Brazos
    ctx.fillStyle = '#ffccaa';
    ctx.fillRect(-18, - walkCycle, 6, 10);
    ctx.fillRect(12, walkCycle, 6, 10);
    ctx.strokeRect(-18, - walkCycle, 6, 10);
    ctx.strokeRect(12, walkCycle, 6, 10);

    // Cabeza (Círculo pixelado o solo grande)
    ctx.fillStyle = '#ffccaa';
    ctx.beginPath();
    ctx.arc(0, -8, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pelo/Casco
    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.arc(0, -10, 12, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// Renderizado
function draw() {
    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake *= 0.8;
        if (screenShake < 0.5) screenShake = 0;
    }

    // Fondo verde base oscuro
    ctx.fillStyle = '#1b5e20'; 
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Dibujar franjas de césped (Tecmo Style)
    for (let i = 0; i < canvasWidth; i += 60) {
        ctx.fillStyle = (i / 60) % 2 === 0 ? '#1b5e20' : '#2e7d32';
        ctx.fillRect(i, 0, 60, canvasHeight);
    }

    // Líneas blancas con sombra suave para profundidad
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    
    // Borde exterior táctico (un poco alejado del borde real)
    ctx.strokeRect(20, 20, canvasWidth - 40, canvasHeight - 40);

    ctx.beginPath(); // Mitad
    ctx.moveTo(canvasWidth / 2, 20);
    ctx.lineTo(canvasWidth / 2, canvasHeight - 20);
    ctx.stroke();

    ctx.beginPath(); // Círculo central
    ctx.arc(canvasWidth / 2, canvasHeight / 2, 70, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath(); // Punto central
    ctx.arc(canvasWidth / 2, canvasHeight / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();

    // Áreas penales
    ctx.strokeRect(20, canvasHeight / 2 - 140, 110, 280); // Izq
    ctx.strokeRect(canvasWidth - 130, canvasHeight / 2 - 140, 110, 280); // Der
    
    // Semicírculos de área
    ctx.beginPath();
    ctx.arc(130, canvasHeight/2, 50, -Math.PI/2, Math.PI/2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(canvasWidth - 130, canvasHeight/2, 50, Math.PI/2, 3*Math.PI/2);
    ctx.stroke();

    // Función para dibujar arcos realistas (mejorados)
    const drawGoal = (x, y, w, h, isLeft) => {
        // Red (Malla interior semi-transparente)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.fillRect(x, y, w, h);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= w; i += 8) { ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + h); }
        for (let i = 0; i <= h; i += 8) { ctx.moveTo(x, y + i); ctx.lineTo(x + w, y + i); }
        ctx.stroke();

        // Postes del marco
        ctx.strokeStyle = '#dddddd';
        ctx.lineWidth = 5;
        ctx.lineCap = 'square';
        ctx.beginPath();
        if (isLeft) {
            ctx.moveTo(x, y); ctx.lineTo(x + w, y); // Poste superior
            ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); // Poste inferior
            ctx.moveTo(x, y); ctx.lineTo(x, y + h); // Poste trasero
            ctx.stroke();
            
            // Palo principal frontal por donde entra la pelota
            ctx.strokeStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(x + w, y - 2); ctx.lineTo(x + w, y + h + 2);
            ctx.stroke();
        } else {
            ctx.moveTo(x, y); ctx.lineTo(x + w, y); // Poste superior
            ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); // Poste inferior
            ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); // Poste trasero
            ctx.stroke();
            
            // Palo principal frontal por donde entra la pelota
            ctx.strokeStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(x, y - 2); ctx.lineTo(x, y + h + 2);
            ctx.stroke();
        }
        ctx.lineCap = 'butt'; // Restaurar estilo default
    };

    // Área penal izq
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, canvasHeight / 2 - 120, 120, 240);
    // Arco izq (dibujar bonito)
    drawGoal(0, canvasHeight / 2 - goalWidth / 2, 40, goalWidth, true);
    
    // Área penal der
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.strokeRect(canvasWidth - 120, canvasHeight / 2 - 120, 120, 240);
    // Arco der (dibujar bonito)
    drawGoal(canvasWidth - 40, canvasHeight / 2 - goalWidth / 2, 40, goalWidth, false);

    // Dibujar Jugadores
    drawPlayer(ctx, p1);
    drawPlayer(ctx, p2);

    // Actualizar rotación y calcular velocidad para la pelota 3D
    const bSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (typeof ball.rotation === 'undefined') ball.rotation = 0;
    ball.rotation += bSpeed * 0.05;

    // Sombra de la pelota separada para efecto de altura visual/dinamismo
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x - 3, ball.y + ballRadius - 2 + (bSpeed * 0.3), ballRadius * 0.8, ballRadius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dibujar Pelota (Estilo 3D / Arcade Clásico Telstar)
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.rotation);
    
    // Base con gradiente radial (Da la sensación esférica de luz y sombra)
    const grad = ctx.createRadialGradient(-ballRadius*0.3, -ballRadius*0.3, 2, 0, 0, ballRadius);
    grad.addColorStop(0, '#ffffff');       // Zona más iluminada
    grad.addColorStop(0.7, '#dddddd');     // Color base
    grad.addColorStop(1, '#888888');       // Sombra oscura en el borde opuesto
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    
    // Patrón clásico de balón de fútbol (Hexágonos/Pentágonos oscuros simplificados)
    ctx.fillStyle = '#111';
    
    // Pentágono Central
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(5, -1); ctx.lineTo(3, 4); ctx.lineTo(-3, 4); ctx.lineTo(-5, -1);
    ctx.fill();
    
    // Líneas y pentágonos del borde exterior
    for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 / 5) * i);
        // Línea que conecta el centro con el borde
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(0, -9);
        ctx.stroke();
        
        // Gajo (Medio pentágono) en el borde
        ctx.beginPath();
        ctx.moveTo(-4, -ballRadius);
        ctx.lineTo(4, -ballRadius);
        ctx.lineTo(0, -9);
        ctx.fill();
        ctx.restore();
    }
    
    ctx.restore(); // Restaurar rotación

    // Highlight estático en la superficie del balón (Reflejo del sol brillante que NO rota)
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-ballRadius*0.35, -ballRadius*0.35, ballRadius*0.4, ballRadius*0.2, -Math.PI/4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dibujar y actualizar confeti
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2; // Gravedad
        p.vx *= 0.98; // Fricción
        p.rotation += p.rotationSpeed;
        p.life -= p.decay;

        if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        // Dibujar un rectangulito (confeti)
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size / 2);
        ctx.restore();
    }
    ctx.globalAlpha = 1.0;

    // Celebración Texto
    if (isCelebrating) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        // Texto pulsante de GOOOOOL
        const scale = 1 + 0.2 * Math.sin(celebrationTimer * 0.2);
        ctx.translate(canvasWidth / 2, canvasHeight / 2 - 50);
        ctx.scale(scale, scale);
        
        ctx.font = '40px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Borde
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#000';
        ctx.strokeText('¡GOOOOOOOL!', 0, 0);
        
        // Color brillante
        ctx.fillStyle = '#FFD700'; // Dorado
        ctx.fillText('¡GOOOOOOOL!', 0, 0);

        ctx.restore();
    }

    if (isReplaying) {
        ctx.save();
        ctx.fillStyle = '#ff0000';
        ctx.font = '20px "Press Start 2P", monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        // Hacer que parpadee
        if (Math.floor(Date.now() / 500) % 2 === 0) {
            ctx.fillText('• REPETICIÓN', canvasWidth - 20, 20);
        }
        ctx.restore();
    }

    // Dibujar luces de gol
    if (goalFlashTimer > 0) {
        goalFlashTimer--;
        const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'];
        const color = colors[Math.floor(Date.now() / 100) % colors.length];
        
        ctx.save();
        ctx.lineWidth = 8;
        ctx.strokeStyle = color;
        ctx.shadowBlur = 20;
        ctx.shadowColor = color;
        
        if (goalFlashSide === 'left') {
            ctx.strokeRect(0, canvasHeight / 2 - goalWidth / 2 - 5, 45, goalWidth + 10);
        } else {
            ctx.strokeRect(canvasWidth - 45, canvasHeight / 2 - goalWidth / 2 - 5, 45, goalWidth + 10);
        }
        ctx.restore();
    }

    if (!gameActive && !isMenu) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = '#fff';
        ctx.font = '24px "Press Start 2P"';
        ctx.textAlign = 'center';
        let winnerText = '';
        
        if (score1 >= goalsToWin) {
            winnerText = '¡NIVEL SUPERADO!';
        } else if (score2 >= goalsToWin) {
            ctx.fillStyle = '#e94560';
            winnerText = `¡PERDISTE! CPU ANOTÓ ${goalsToWin} GOLES`;
        } else if (score1 > score2) {
            winnerText = '¡GANA JUGADOR 1 (TIEMPO)!';
        } else if (score2 > score1) {
            ctx.fillStyle = '#e94560';
            winnerText = '¡GANA LA CPU (TIEMPO)!';
        } else {
            winnerText = '¡EMPATE!';
        }
        
        ctx.fillText(winnerText, canvasWidth / 2, canvasHeight / 2 - 20);
        ctx.fillStyle = '#fff';
        ctx.font = '14px "Press Start 2P"';
        ctx.fillText('Click en la pantalla para ir al Menú', canvasWidth / 2, canvasHeight / 2 + 40);
    }
    ctx.restore();
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
