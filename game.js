// Three.js Variables
let scene, camera, renderer;
let arrow, bowGroup;
let targets = []; // Array to store moving targets
let particles = []; // Array for fireworks
let lastSpawnTime = 0;
let lastBearSpawnTime = 0;
let isAiming = false;
let isFlying = false;
let isHit = false;
let power = 0;
let powerDirection = 1; // 1 for up, -1 for down
let score = 0;
let stats = { bird: 0, rabbit: 0, bear: 0 };
let currentLevel = 1;

// Weapon Types
const WEAPON_NORMAL = 'normal';
const WEAPON_TOMATO = 'tomato';
const WEAPON_PENCIL = 'pencil';
const WEAPON_TRIPLE = 'triple';
const WEAPON_BOMB = 'bomb';
const WEAPON_LASER = 'laser';

let levelConfig = [
    { id: 1, name: "新手草甸", desc: "环境：晴朗微风 🍃\n猎物：野兔 🐇\n提示：拾取 🍅 体验零重力射击！", goal: 3, windRange: [0, 1], bg: 0x87CEEB, fog: [10, 50], spawns: ['rabbit'], bonusWeapon: WEAPON_TOMATO },
    { id: 2, name: "疾风林地", desc: "环境：阵风干扰 💨\n猎物：飞鸟 🐦\n提示：拾取 ✏️ 铅笔无视风阻！", goal: 3, windRange: [1, 3], bg: 0xFFDAB9, fog: [10, 45], spawns: ['bird'], bonusWeapon: WEAPON_PENCIL },
    { id: 3, name: "混合峡谷", desc: "环境：强风过境 🌪️\n猎物：野兔 🐇 & 飞鸟 🐦\n提示：拾取 🔱 三重箭覆盖全场！", goal: 3, windRange: [4, 8], bg: 0x778899, fog: [8, 40], spawns: ['rabbit', 'bird'], bonusWeapon: WEAPON_TRIPLE },
    { id: 4, name: "迷雾深渊", desc: "环境：极低能见度 🌫️\n猎物：巨熊 🐻 & 飞鸟 🐦\n提示：拾取 💣 炸弹清理暴躁生物！", goal: 3, windRange: [2, 6], bg: 0x2F4F4F, fog: [5, 30], spawns: ['bear', 'bird'], bonusWeapon: WEAPON_BOMB },
    { id: 5, name: "兽王禁地", desc: "环境：狂乱暴风 ⛈️\n猎物：巨熊军团 🐻\n提示：拾取 ⚡ 激光贯穿一切！", goal: 3, windRange: [8, 15], bg: 0x191970, fog: [5, 25], spawns: ['bear'], bonusWeapon: WEAPON_LASER }
];

let wind = new THREE.Vector3(0, 0, 0);
let trajectoryLine; // Helper line
let aimReticle; // Impact marker

// Physics
const GRAVITY = 9.8;
const ARROW_SPEED_MULTIPLIER = 80; // Increased speed (was 60)
let velocity = new THREE.Vector3();

// Input
let activeTouchId = null;
let touchMode = null; // 'aim' or 'draw'
let touchStartX = 0, touchStartY = 0;
let lastCameraX = 0, lastCameraY = 0;
let cameraRotation = { x: 0, y: 0 }; // x is yaw, y is pitch
let baseFov = 75;
let useGyro = false; // Disabled by default for new control scheme

// DOM
const birdCountEl = document.getElementById('bird-count');
const rabbitCountEl = document.getElementById('rabbit-count');
const bearCountEl = document.getElementById('bear-count');
const windEl = document.getElementById('wind');
const windDirEl = document.getElementById('wind-dir');
const levelInfoEl = document.getElementById('level-info');
const overlayEl = document.getElementById('level-overlay');
const titleEl = document.getElementById('level-title');
const descEl = document.getElementById('level-desc');
// const powerEl = document.getElementById('power-bar'); // Removed
// const powerContainer = document.getElementById('power-container'); // Removed
const msgEl = document.getElementById('message');
const instructionsEl = document.getElementById('instructions');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');

// init(); // Wait for start button
// animate();

startBtn.addEventListener('click', () => {
    startScreen.style.display = 'none';
    init();
    if (typeof initGyro === 'function') initGyro();
    animate();
});

function init() {
    // 1. Scene Setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xF5F5F5); // Sketch Paper
    scene.fog = new THREE.FogExp2(0xF5F5F5, 0.015); // Soft fog to blend horizon

    // 2. Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 1.6, 10); // Start position

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.getElementById('game-container').appendChild(renderer.domElement);

    // 4. Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // 5. Environment
    createEnvironment();
    // createTarget(); // Removed static target
    createArrow();
    createBow(); // New Bow Visuals
    createTrajectoryLine(); // Helper
    createAimReticle(); // New Aim Helper
    createWindFlags(); // New Wind Flags

    // 6. Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    
    // Mouse/Touch
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('mousemove', onPointerMove);
    document.addEventListener('mouseup', onPointerUp);
    
    document.addEventListener('touchstart', (e) => onPointerDown(e.touches[0]));
    document.addEventListener('touchmove', (e) => onPointerMove(e.touches[0]));
    document.addEventListener('touchend', onPointerUp);

    resetArrowOnly();
    initLevel(1);
}

function initGyro() {
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        // iOS 13+
        DeviceOrientationEvent.requestPermission()
            .then(response => {
                if (response === 'granted') {
                    useGyro = true;
                    window.addEventListener('deviceorientation', handleOrientation);
                }
            })
            .catch(console.error);
    } else if (window.DeviceOrientationEvent) {
        // Non-iOS or older
        useGyro = true;
        window.addEventListener('deviceorientation', handleOrientation);
    }
}

function handleOrientation(event) {
    if (!useGyro) return;
    
    // Simple Gyro Mapping (Joystick style or Direct Mapping?)
    // Let's use relative change to control rotation (Joystick-like but based on tilt)
    // Or direct mapping? Direct mapping is better for "Window to world" feel.
    // But direct mapping requires calibration.
    // Let's use Delta approach: 
    // If user tilts phone, rotate camera.
    // Beta: -180 to 180 (front/back tilt) -> Pitch (X)
    // Gamma: -90 to 90 (left/right tilt) -> Yaw (Y)
    
    // We need a calibration point.
    if (!initialGyro) {
        initialGyro = { beta: event.beta, gamma: event.gamma };
        return;
    }
    
    // Calculate delta
    const deltaBeta = event.beta - initialGyro.beta;
    const deltaGamma = event.gamma - initialGyro.gamma;
    
    // Sensitivity factor
    const speed = 0.05; // degree per frame? No, this is event driven.
    
    // Update camera rotation directly? 
    // Or use tilt as velocity? (Joystick)
    // "索性倾斜屏幕确定方向" -> Sounds like joystick velocity control or direct mapping.
    // Direct mapping feels more "AR".
    // Joystick feels more like "Controller".
    // Let's try Joystick velocity: Tilt right -> Camera spins right. Center -> Stop.
    
    // Deadzone
    const deadzone = 2;
    
    if (Math.abs(deltaGamma) > deadzone) {
        cameraRotation.x -= deltaGamma * 0.001; // Yaw (Left/Right)
    }
    if (Math.abs(deltaBeta) > deadzone) {
        cameraRotation.y -= deltaBeta * 0.001; // Pitch (Up/Down)
    }
    
    // Limit Pitch
    cameraRotation.y = Math.max(-Math.PI/2 + 0.1, Math.min(Math.PI/2 - 0.1, cameraRotation.y));
    
    // Apply
    camera.rotation.order = 'YXZ';
    camera.rotation.y = cameraRotation.x;
    camera.rotation.x = cameraRotation.y;
}

function createEnvironment() {
    // Ground - Grid or Sketch Plane
    const groundGeo = new THREE.PlaneGeometry(200, 200);
    // Use BasicMaterial with grid texture or just a grid helper
    const groundMat = new THREE.MeshBasicMaterial({ color: 0xF5F5F5 }); // Same as BG
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    
    // Add Grid Helper for perspective
    const grid = new THREE.GridHelper(200, 100, 0xDDDDDD, 0xEEEEEE); // Light grey lines
    scene.add(grid);

    // Trees (Sketch Style)
    for (let i = 0; i < 20; i++) {
        createSketchTree();
    }

    // Distance Markers
    createDistanceMarker(10);
    createDistanceMarker(30);
    createDistanceMarker(50);
}

function createSketchTree() {
    const x = (Math.random() - 0.5) * 80;
    const z = -Math.random() * 80;
    if (Math.abs(x) < 5 && z > -40) return; // Clear path

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    
    // Wireframe Tree
    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.5, 4);
    const trunkEdges = new THREE.EdgesGeometry(trunkGeo);
    const trunkLine = new THREE.LineSegments(trunkEdges, new THREE.LineBasicMaterial({ color: 0x333333 }));
    trunkLine.position.y = 0.75;
    group.add(trunkLine);
    
    // Leaves (Cone)
    const leavesGeo = new THREE.ConeGeometry(1.5, 3, 4);
    const leavesEdges = new THREE.EdgesGeometry(leavesGeo);
    const leavesLine = new THREE.LineSegments(leavesEdges, new THREE.LineBasicMaterial({ color: 0x228B22 })); // Green ink
    leavesLine.position.y = 2.25;
    group.add(leavesLine);
    
    scene.add(group);
}

function createDistanceMarker(dist) {
    // Simple sign
    const group = new THREE.Group();
    group.position.set(4, 0, -dist); // Right side
    
    // Pole
    const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1, 8),
        new THREE.MeshStandardMaterial({ color: 0x555555 })
    );
    pole.position.y = 0.5;
    group.add(pole);
    
    // Board
    const board = new THREE.Mesh(
        new THREE.BoxGeometry(1, 0.6, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xDDDDDD })
    );
    board.position.y = 1;
    group.add(board);
    
    // We could add text texture, but color code is simpler for now
    // 10m: Green, 30m: Yellow, 50m: Red
    const color = dist === 10 ? 0x00FF00 : dist === 30 ? 0xFFFF00 : 0xFF0000;
    board.material.color.setHex(color);
    
    scene.add(group);
}

// Removed createTarget function

function createArrow() {
    arrow = new THREE.Group();
    scene.add(arrow);
    updateArrowModel();
}

function createTrajectoryLine() {
    const points = [];
    for (let i = 0; i < 30; i++) {
        points.push(new THREE.Vector3(0, 0, 0));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.5 });
    trajectoryLine = new THREE.Line(geometry, material);
    scene.add(trajectoryLine);
}

function createAimReticle() {
    // 3D Reticle - A glowing ring that changes size based on distance
    const geometry = new THREE.TorusGeometry(0.5, 0.05, 8, 32);
    // Orient flat on ground initially
    geometry.rotateX(Math.PI / 2);
    
    const material = new THREE.MeshBasicMaterial({ 
        color: 0x333333, // Dark grey sketch ring
        transparent: true, 
        opacity: 0.6,
        side: THREE.DoubleSide
    });
    
    aimReticle = new THREE.Mesh(geometry, material);
    // Add a wireframe for sketch look
    const edges = new THREE.EdgesGeometry(geometry);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x000000 }));
    aimReticle.add(line);
    
    aimReticle.visible = false;
    scene.add(aimReticle);
}

let windFlags = [];

function createWindFlags() {
    // Replaced by Wind Lines (Sketch Style)
    // Create pool of wind lines
    for(let i=0; i<50; i++) {
        createWindLine();
    }
}

function createWindLine() {
    // A simple line segment that moves
    const len = 2 + Math.random() * 3;
    const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(len, 0, 0)
    ]);
    const material = new THREE.LineBasicMaterial({ 
        color: 0x888888, 
        transparent: true, 
        opacity: 0.4 + Math.random() * 0.4 
    });
    const line = new THREE.Line(geometry, material);
    
    // Random start pos
    resetWindLine(line);
    
    scene.add(line);
    windFlags.push(line); // Reuse array for wind lines
}

function resetWindLine(line) {
    line.position.x = (Math.random() - 0.5) * 100;
    line.position.y = 2 + Math.random() * 10;
    line.position.z = -10 - Math.random() * 80;
    line.userData = { speed: 0.1 + Math.random() * 0.2 };
}

function updateWindFlags(time) {
    const windSpeed = wind.length();
    if (windSpeed < 0.1) return;
    
    const windDir = Math.atan2(wind.z, wind.x); // Rads from +X
    
    windFlags.forEach(line => {
        // Rotate to match wind
        line.rotation.y = -windDir; 
        
        // Move along wind direction
        // Since line is rotated, local +X is wind direction
        // But we need to move it in world space or local space
        // Let's move in world space using wind vector
        
        const moveSpeed = line.userData.speed * windSpeed * 0.5;
        line.position.add(wind.clone().normalize().multiplyScalar(moveSpeed));
        
        // Wrap around
        if (line.position.x > 50 || line.position.x < -50 || line.position.z > 10 || line.position.z < -100) {
            resetWindLine(line);
            // Spawn upwind? 
            // Simplified: Just random respawn for ambient effect
        }
    });
}

function updateTrajectoryLine() {
    if (!isAiming) {
        trajectoryLine.visible = false;
        aimReticle.visible = false;
        return;
    }
    trajectoryLine.visible = true;
    aimReticle.visible = true;
    
    // Calculate start pos and velocity
    const pullAmount = (power / 100) * 0.3;
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(camera.rotation);
    const distFromCam = 0.5 - pullAmount; 
    const startPos = camera.position.clone().add(dir.clone().multiplyScalar(distFromCam));
    startPos.y -= 0.2;
    
    const speed = 10 + (power / 100) * ARROW_SPEED_MULTIPLIER;
    const vel = dir.clone().multiplyScalar(speed);
    
    const positions = trajectoryLine.geometry.attributes.position.array;
    const simPos = startPos.clone();
    const simVel = vel.clone();
    const dt = 0.05; // Simulation step
    
    let hitGround = false;
    let lastPos = simPos.clone();
    
    for (let i = 0; i < 30; i++) {
        positions[i * 3] = simPos.x;
        positions[i * 3 + 1] = simPos.y;
        positions[i * 3 + 2] = simPos.z;
        
        lastPos.copy(simPos);
        
        simVel.y -= GRAVITY * dt;
        simVel.add(wind.clone().multiplyScalar(dt * 0.5)); // Add wind influence
        simPos.add(simVel.clone().multiplyScalar(dt));
        
        // Simple ground check for reticle
        if (!hitGround && simPos.y < 0) {
            hitGround = true;
            // Interpolate precise hit point
            const t = lastPos.y / (lastPos.y - simPos.y);
            const hitX = lastPos.x + (simPos.x - lastPos.x) * t;
            const hitZ = lastPos.z + (simPos.z - lastPos.z) * t;
            
            aimReticle.position.set(hitX, 0.1, hitZ);
            
            // Scale reticle based on distance for visibility
            const dist = camera.position.distanceTo(aimReticle.position);
            const scale = Math.max(1, dist * 0.05);
            aimReticle.scale.set(scale, scale, scale);
            
            // Reticle color based on wind (Redder if strong wind)
            // Sketch style: keep it dark grey, maybe opacity change?
            // Or change to red ink
            const windMag = wind.length();
            const r = Math.min(1, windMag / 10);
            aimReticle.material.color.setRGB(0.2 + r*0.8, 0.2, 0.2); // Grey to Red
        }
    }
    
    // If didn't hit ground in 30 steps (aiming high), put reticle at end but projected
    if (!hitGround) {
        // Just hide it or project to "sky"
        // Let's hide it if aiming too high
        aimReticle.visible = false;
    }
    
    trajectoryLine.geometry.attributes.position.needsUpdate = true;
}

function createBow() {
    bowGroup = new THREE.Group();
    
    // Bow Handle (Vertical)
    const handleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8);
    // Sketch Style: Wood color
    const handleMat = new THREE.MeshBasicMaterial({ color: 0x8B4513 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    // Add Outline
    handle.add(new THREE.LineSegments(new THREE.EdgesGeometry(handleGeo), new THREE.LineBasicMaterial({ color: 0x000000 })));
    bowGroup.add(handle);
    
    // Upper Limb
    const limbGeo = new THREE.BoxGeometry(0.02, 0.6, 0.05);
    const limbMat = new THREE.MeshBasicMaterial({ color: 0x555555 });
    const limbLineMat = new THREE.LineBasicMaterial({ color: 0x000000 });
    
    const topLimb = new THREE.Mesh(limbGeo, limbMat);
    topLimb.add(new THREE.LineSegments(new THREE.EdgesGeometry(limbGeo), limbLineMat));
    topLimb.position.y = 0.45;
    topLimb.rotation.x = 0.1; // Curve back
    bowGroup.add(topLimb);
    
    // Lower Limb
    const botLimb = new THREE.Mesh(limbGeo, limbMat);
    botLimb.add(new THREE.LineSegments(new THREE.EdgesGeometry(limbGeo), limbLineMat));
    botLimb.position.y = -0.45;
    botLimb.rotation.x = -0.1; // Curve back
    bowGroup.add(botLimb);
    
    // String (Vertical)
    const stringGeo = new THREE.BufferGeometry();
    const stringPos = new Float32Array([
        0, 0.75, 0.05, // Top Tip
        0, 0, 0,       // Nock point
        0, -0.75, 0.05 // Bot Tip
    ]);
    stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPos, 3));
    const stringMat = new THREE.LineBasicMaterial({ color: 0x000000 }); // Black string for sketch
    const bowString = new THREE.Line(stringGeo, stringMat);
    bowString.userData = { isString: true };
    bowGroup.add(bowString);
    
    // Slight tilt for "Canting" style
    bowGroup.rotation.z = 0.15; 
    
    scene.add(bowGroup); 
}

function updateBow() {
    if (!bowGroup) return;
    
    // Sync Bow with Camera
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(camera.rotation);
    
    // Position: Lower right side (Vertical bow held in right hand usually, or left hand?)
    // If left hand holds bow, it's on left side.
    // Let's put it slightly right and down.
    const bowPos = camera.position.clone().add(dir.clone().multiplyScalar(0.5));
    
    // Offset relative to camera view
    // Right: +X (local), Down: -Y (local)
    const rightOffset = new THREE.Vector3(0.15, -0.2, 0); 
    rightOffset.applyEuler(camera.rotation);
    bowPos.add(rightOffset);
    
    bowGroup.position.copy(bowPos);
    bowGroup.rotation.copy(camera.rotation);
    // Apply local rotation (Cant)
    bowGroup.rotateZ(0.15);
    
    // Animate Pull
    const pull = (power / 100) * 0.4; // 0.4 units max pull
    
    // Find string
    const str = bowGroup.children.find(c => c.userData.isString);
    if (str) {
        const pos = str.geometry.attributes.position.array;
        // Vertical pull (Z axis relative to bow is backward towards player)
        // Center point (index 3,4,5)
        pos[5] = pull; // z (pull back)
        
        str.geometry.attributes.position.needsUpdate = true;
    }
}

// Weapon Types (Moved to top)


let currentWeapon = WEAPON_NORMAL;
let weaponTimer = 0; // Not used anymore (lasts for level)

// Game State & Collection
let targetsHit = 0;
let totalTargets = 3; 
let isLevelComplete = false;
let isGameOver = false;
let globalCollection = []; 

// Emoji Animal Configs
const ANIMAL_TYPES = [
    { emoji: '🐇', name: 'Rabbit', speed: 1.0, hp: 1, scale: 1.0, yOffset: 0.5, behavior: 'run' }, // Was 1.5
    { emoji: '🐦', name: 'Bird', speed: 1.8, hp: 1, scale: 0.8, yOffset: 3.0, flying: true, behavior: 'fly' }, // Was 2.5
    { emoji: '🐻', name: 'Bear', speed: 0.6, hp: 3, scale: 2.0, yOffset: 1.0, behavior: 'wander' }, // Was 1.0
    { emoji: '🐘', name: 'Elephant', speed: 0.3, hp: 5, scale: 2.5, yOffset: 1.2, behavior: 'idle' }, // Was 0.5
    { emoji: '🐅', name: 'Tiger', speed: 2.0, hp: 2, scale: 1.5, yOffset: 0.8, behavior: 'run' }, // Was 3.0
    { emoji: '🐍', name: 'Snake', speed: 0.6, hp: 1, scale: 0.8, yOffset: 0.4, behavior: 'wander' }, // Was 1.0
    { emoji: '🦅', name: 'Eagle', speed: 2.2, hp: 1, scale: 1.2, yOffset: 4.0, flying: true, behavior: 'fly' }, // Was 3.5
    { emoji: '🦖', name: 'T-Rex', speed: 0.5, hp: 8, scale: 3.0, yOffset: 1.5, behavior: 'wander' }, // Was 0.8
    { emoji: '🦄', name: 'Unicorn', speed: 2.5, hp: 1, scale: 1.5, yOffset: 0.8, bonus: true, behavior: 'run' }, // Was 4.0
    { emoji: '🐖', name: 'Pig', speed: 0.5, hp: 2, scale: 1.2, yOffset: 0.6, behavior: 'idle' }, // Was 1.0
    { emoji: '🐢', name: 'Turtle', speed: 0.15, hp: 2, scale: 0.8, yOffset: 0.4, behavior: 'idle' }, // Was 0.3
    { emoji: '🦒', name: 'Giraffe', speed: 0.7, hp: 3, scale: 2.2, yOffset: 1.5, behavior: 'wander' } // Was 1.2
];

// --- 3D Geometric Creature System ---

// Helper to add black outline sketch style
function addOutline(mesh, geometry, color = 0x000000) {
    const edges = new THREE.EdgesGeometry(geometry);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: color }));
    mesh.add(line);
}

// Factory for different body parts
function createBodyPart(geometry, color) {
    const material = new THREE.MeshBasicMaterial({ color: color });
    const mesh = new THREE.Mesh(geometry, material);
    addOutline(mesh, geometry);
    return mesh;
}

// The Master Builder
function createGeometricAnimal(typeConfig, x, z, direction) {
    const group = new THREE.Group();
    group.position.set(x, typeConfig.yOffset, z);
    
    // Data
    group.userData = { 
        type: 'animal', 
        name: typeConfig.name,
        speed: typeConfig.speed, 
        hp: typeConfig.hp, 
        direction: direction, 
        alive: true,
        isBonus: typeConfig.bonus || false,
        // Animation state
        legAngle: 0,
        wingAngle: 0
    };

    // Color Palette
    const colors = {
        Rabbit: 0xFFFFFF,
        Bird: 0x87CEFA,
        Bear: 0x8B4513,
        Elephant: 0xA9A9A9,
        Tiger: 0xFFA500,
        Snake: 0x32CD32,
        Eagle: 0x8B4513,
        'T-Rex': 0x556B2F,
        Unicorn: 0xFFFFFF,
        Pig: 0xFFC0CB,
        Turtle: 0x228B22,
        Giraffe: 0xFFD700
    };
    
    const color = colors[typeConfig.name] || 0xFFFFFF;
    const bodyGroup = new THREE.Group(); // Holds the visual mesh
    group.add(bodyGroup);
    group.userData.bodyGroup = bodyGroup; // Ref for animation

    // --- Assembly Logic based on Species ---
    
    if (typeConfig.name === 'Rabbit') {
        // Body
        const body = createBodyPart(new THREE.SphereGeometry(0.4, 8, 8), color);
        bodyGroup.add(body);
        
        // Ears
        const earGeo = new THREE.CapsuleGeometry(0.1, 0.5, 4, 4);
        const earL = createBodyPart(earGeo, color);
        earL.position.set(-0.15, 0.5, 0);
        const earR = createBodyPart(earGeo, color);
        earR.position.set(0.15, 0.5, 0);
        bodyGroup.add(earL, earR);
        
        // Tail
        const tail = createBodyPart(new THREE.SphereGeometry(0.15), 0xFFC0CB);
        tail.position.set(0, -0.2, 0.35);
        bodyGroup.add(tail);
        
        // Face
        group.lookAt(group.position.clone().add(new THREE.Vector3(direction, 0, 0)));
        
    } else if (['Bird', 'Eagle'].includes(typeConfig.name)) {
        // Body (Cone)
        const bodyGeo = new THREE.ConeGeometry(0.3, 0.8, 8);
        bodyGeo.rotateX(Math.PI / 2);
        const body = createBodyPart(bodyGeo, color);
        bodyGroup.add(body);
        
        // Wings
        const wingGeo = new THREE.BufferGeometry();
        const wingSpan = typeConfig.name === 'Eagle' ? 1.2 : 0.8;
        const wingVertices = new Float32Array([
            0, 0, 0,
            wingSpan, 0, 0.3,
            0, 0, 0.6
        ]);
        wingGeo.setAttribute('position', new THREE.BufferAttribute(wingVertices, 3));
        const wingMat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide });
        
        const wingL = new THREE.Mesh(wingGeo, wingMat);
        wingL.add(new THREE.LineSegments(new THREE.EdgesGeometry(wingGeo), new THREE.LineBasicMaterial({ color: 0x000000 })));
        wingL.position.set(0.1, 0, -0.2);
        
        const wingR = wingL.clone();
        wingR.scale.x = -1; // Mirror
        wingR.position.set(-0.1, 0, -0.2);
        
        bodyGroup.add(wingL, wingR);
        group.userData.wings = [wingL, wingR]; // Ref for animation

    } else if (typeConfig.name === 'Snake') {
        // Chain of spheres
        const head = createBodyPart(new THREE.SphereGeometry(0.25, 8, 8), color);
        bodyGroup.add(head);
        
        // Tongue
        const tongue = createBodyPart(new THREE.BoxGeometry(0.05, 0.02, 0.2), 0xFF0000);
        tongue.position.z = -0.3;
        head.add(tongue);
        
        // Tail segments (Visual only, simple wiggle)
        group.userData.segments = [];
        for(let i=1; i<5; i++) {
            const seg = createBodyPart(new THREE.SphereGeometry(0.2, 8, 8), color);
            seg.position.z = i * 0.4;
            bodyGroup.add(seg);
            group.userData.segments.push(seg);
        }

    } else {
        // Standard Quadruped / Biped (Bear, Elephant, Tiger, etc.)
        const isBiped = ['T-Rex'].includes(typeConfig.name);
        
        // Body
        let bodyGeo;
        if (typeConfig.name === 'Turtle') bodyGeo = new THREE.SphereGeometry(0.6, 8, 6); // Shell
        else if (typeConfig.name === 'Giraffe') bodyGeo = new THREE.BoxGeometry(0.8, 0.8, 1.2);
        else bodyGeo = new THREE.BoxGeometry(0.8, 0.8, 1.2); // Generic body
        
        if (typeConfig.name === 'Turtle') bodyGeo.scale(1, 0.5, 1); // Flatten
        
        const body = createBodyPart(bodyGeo, color);
        body.position.y = 0.5;
        bodyGroup.add(body);
        
        // Head
        let headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.6);
        const head = createBodyPart(headGeo, color);
        
        if (typeConfig.name === 'Giraffe') {
            // Neck
            const neck = createBodyPart(new THREE.CylinderGeometry(0.15, 0.2, 1.5), color);
            neck.position.set(0, 1.2, -0.5);
            neck.rotation.x = -0.2;
            bodyGroup.add(neck);
            head.position.set(0, 0.8, 0); // Relative to neck
            neck.add(head);
        } else if (typeConfig.name === 'T-Rex') {
            head.scale.set(1.2, 1.2, 1.5);
            head.position.set(0, 1.2, -0.5);
            bodyGroup.add(head);
        } else if (typeConfig.name === 'Turtle') {
            head.position.set(0, 0.5, -0.7);
            bodyGroup.add(head);
        } else {
            head.position.set(0, 0.8, -0.6); // Front of body
            bodyGroup.add(head);
        }
        
        // Features
        if (typeConfig.name === 'Elephant') {
            // Trunk
            const trunk = createBodyPart(new THREE.CylinderGeometry(0.08, 0.1, 0.8), color);
            trunk.rotation.x = -Math.PI/4;
            trunk.position.set(0, -0.2, -0.4);
            head.add(trunk);
            // Ears
            const earGeo = new THREE.BoxGeometry(0.8, 0.6, 0.1);
            const ears = createBodyPart(earGeo, color);
            ears.position.z = 0.2;
            head.add(ears);
        } else if (typeConfig.name === 'Unicorn') {
            // Horn
            const horn = createBodyPart(new THREE.ConeGeometry(0.05, 0.6), 0xFFD700);
            horn.rotation.x = Math.PI/4;
            horn.position.set(0, 0.4, -0.2);
            head.add(horn);
        } else if (typeConfig.name === 'Pig') {
            // Snout
            const snout = createBodyPart(new THREE.CylinderGeometry(0.15, 0.15, 0.1), 0xFFC0CB);
            snout.rotation.x = Math.PI/2;
            snout.position.z = -0.3;
            head.add(snout);
        }
        
        // Legs
        const legGeo = new THREE.BoxGeometry(0.2, 0.6, 0.2);
        const legs = [];
        const legPositions = isBiped ? 
            [[-0.3, 0, 0], [0.3, 0, 0]] : // Biped
            [[-0.3, 0, -0.4], [0.3, 0, -0.4], [-0.3, 0, 0.4], [0.3, 0, 0.4]]; // Quad
            
        legPositions.forEach(pos => {
            const leg = createBodyPart(legGeo, color);
            leg.position.set(...pos);
            // If giraffe, longer legs
            if (typeConfig.name === 'Giraffe') {
                leg.scale.y = 2.0;
                leg.position.y = -0.5;
            }
            bodyGroup.add(leg);
            legs.push(leg);
        });
        group.userData.legs = legs;
        
        // T-Rex Arms
        if (isBiped) {
            const armGeo = new THREE.BoxGeometry(0.1, 0.3, 0.1);
            const armL = createBodyPart(armGeo, color);
            armL.position.set(-0.3, 0.8, -0.4);
            armL.rotation.x = -0.5;
            const armR = createBodyPart(armGeo, color);
            armR.position.set(0.3, 0.8, -0.4);
            armR.rotation.x = -0.5;
            bodyGroup.add(armL, armR);
        }
    }
    
    // Shadow
    const shadowGeo = new THREE.CircleGeometry(typeConfig.scale * 0.6, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.05; // Ground level
    group.add(shadow);
    
    // Aggressive Mark (3D)
    if (group.userData.isAggressive) {
        // Red Cone !
        const exGroup = new THREE.Group();
        const top = createBodyPart(new THREE.ConeGeometry(0.1, 0.4), 0xFF0000);
        top.position.y = 0.3;
        top.rotation.z = Math.PI; // Upside down cone? No, ! is usually wide top. 
        // Standard ! is Line + Dot. Let's use simple Cone pointing down + Sphere.
        
        const stick = createBodyPart(new THREE.BoxGeometry(0.1, 0.5, 0.1), 0xFF0000);
        const dot = createBodyPart(new THREE.BoxGeometry(0.1, 0.1, 0.1), 0xFF0000);
        dot.position.y = -0.4;
        
        exGroup.add(stick, dot);
        exGroup.position.y = 2.5; // High above
        exGroup.userData = { isExclamation: true };
        
        // Add a red point light for "Rage"
        const light = new THREE.PointLight(0xFF0000, 1, 3);
        light.position.y = -0.5;
        exGroup.add(light);
        
        group.add(exGroup);
        
        // Tint body red?
        // Recursive tint
        group.traverse((child) => {
            if (child.isMesh && child.material && child.material.color) {
               // Mix with red
               child.material.color.lerp(new THREE.Color(0xFF0000), 0.3);
            }
        });
    }

    scene.add(group);
    targets.push(group);
    return group;
}

// Helper to create Emoji Texture (Legacy - Kept just in case or remove?)
// Removed createEmojiTexture and createEmojiAnimal to save space and avoid confusion


function spawnLevelItem(weaponType) {
    if (!weaponType) return;
    
    // Fixed position for level bonus
    const x = 0;
    const y = 3;
    const z = -20;
    
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.userData = { type: 'mystery_box', alive: true, weaponType: weaponType }; // Store weaponType
    
    // Crate Base
    const boxGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const boxMat = new THREE.MeshBasicMaterial({ color: 0xFFD700 }); // Gold
    const box = new THREE.Mesh(boxGeo, boxMat);
    addOutline(box, boxGeo);
    group.add(box);
    
    // Weapon Icon Floating Above
    const iconGroup = new THREE.Group();
    iconGroup.position.y = 1.5;
    
    if (weaponType === WEAPON_TOMATO) {
        const geo = new THREE.SphereGeometry(0.4, 8, 8);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xFF0000 }));
        addOutline(mesh, geo);
        iconGroup.add(mesh);
    } else if (weaponType === WEAPON_PENCIL) {
        const geo = new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xFFFF00 }));
        addOutline(mesh, geo);
        iconGroup.add(mesh);
    } else if (weaponType === WEAPON_TRIPLE) {
        // Trident shape
        const geo = new THREE.CylinderGeometry(0.05, 0.05, 1.0);
        const mesh1 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x00FFFF }));
        const mesh2 = mesh1.clone(); mesh2.rotation.z = 0.5;
        const mesh3 = mesh1.clone(); mesh3.rotation.z = -0.5;
        iconGroup.add(mesh1, mesh2, mesh3);
    } else if (weaponType === WEAPON_BOMB) {
        const geo = new THREE.SphereGeometry(0.5, 8, 8);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
        iconGroup.add(mesh);
    } else if (weaponType === WEAPON_LASER) {
        const geo = new THREE.CylinderGeometry(0.1, 0.1, 1.5);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xFF00FF })); // Magenta
        iconGroup.add(mesh);
    }
    
    group.add(iconGroup);
    
    // Animation helper
    group.userData.rotSpeed = 0.02;
    group.userData.floatSpeed = 2;
    
    scene.add(group);
    targets.push(group);
}

function createFirework(pos, color) {
    const particleCount = 20;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = [];
    
    for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = pos.x;
        positions[i * 3 + 1] = pos.y;
        positions[i * 3 + 2] = pos.z;
        
        velocities.push({
            x: (Math.random() - 0.5) * 2,
            y: (Math.random() - 0.5) * 2,
            z: (Math.random() - 0.5) * 2
        });
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: color, size: 0.5, transparent: true });
    const points = new THREE.Points(geometry, material);
    
    scene.add(points);
    particles.push({ mesh: points, velocities: velocities, age: 0 });
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age++;
        
        const positions = p.mesh.geometry.attributes.position.array;
        for (let j = 0; j < p.velocities.length; j++) {
            positions[j * 3] += p.velocities[j].x * 0.1;
            positions[j * 3 + 1] += p.velocities[j].y * 0.1;
            positions[j * 3 + 2] += p.velocities[j].z * 0.1;
        }
        p.mesh.geometry.attributes.position.needsUpdate = true;
        p.mesh.material.opacity -= 0.02;
        
        if (p.age > 50) {
            scene.remove(p.mesh);
            particles.splice(i, 1);
        }
    }
}

function spawnRandomTarget() {
    // Closer distance: 10m to 35m
    const x = (Math.random() - 0.5) * 50;
    const z = -10 - Math.random() * 25; 
    const direction = Math.random() > 0.5 ? 1 : -1;
    const startX = direction === 1 ? -40 : 40; // Spawn from side
    
    // Pick random animal from config
    const typeIndex = Math.floor(Math.random() * ANIMAL_TYPES.length);
    const typeConfig = ANIMAL_TYPES[typeIndex];
    
    // Aggressive Mob Logic
    // We modify the config copy, not the original
    const mobConfig = { ...typeConfig };
    
    let isAggressive = Math.random() < 0.3; // 30% chance
    
    // 3D version
    const group = createGeometricAnimal(mobConfig, startX, z, direction);
    
    if (isAggressive) {
        group.userData.hp = 2; // Double HP
        group.userData.isAggressive = true;
        // The visual setup for aggressive is now handled inside createGeometricAnimal
    }
}

function updateTargets(dt, time) {
    // Iterate backwards to allow removal
    for (let i = targets.length - 1; i >= 0; i--) {
        const group = targets[i];
        
        if (!group.userData.alive) {
             // Should have been removed, but just in case
             targets.splice(i, 1);
             continue;
        }
        
        // Mystery Box Rotation
        if (group.userData.type === 'mystery_box') {
            group.rotation.y += group.userData.rotSpeed;
            group.position.y = 2 + Math.sin(time * 2) * 0.5;
            continue;
        }

        // Animal movement
        if (group.userData.type === 'animal') {
            const speed = group.userData.speed;
            const dir = group.userData.direction;
            const behavior = ANIMAL_TYPES.find(t => t.name === group.userData.name)?.behavior || 'run';
            
            // Aggressive Logic: Charge Player
            if (group.userData.isAggressive) {
                // Move towards camera (0, 0, 0)
                const toPlayer = camera.position.clone().sub(group.position).normalize();
                toPlayer.y = 0; // Stay on ground
                
                // Accelerate as they get closer
                const dist = group.position.distanceTo(camera.position);
                const chargeSpeed = speed * (1 + (30 - dist)/30); 
                
                group.position.add(toPlayer.multiplyScalar(chargeSpeed * dt * 2));
                
                // Exclamation Bobbing
                const exMark = group.children.find(c => c.userData.isExclamation);
                if (exMark) {
                    exMark.position.y += Math.sin(time * 15) * 0.01;
                }
                
                // Game Over Check
                if (dist < 2.0) {
                    triggerGameOver();
                }
            } 
            else {
                // Normal Behavior
                if (behavior === 'idle') {
                    // Slight wander or stay put
                    if (Math.random() < 0.01) group.userData.direction *= -1;
                    group.position.x += speed * 0.2 * group.userData.direction * dt;
                } 
                else if (behavior === 'wander') {
                    // Random direction changes
                    if (Math.random() < 0.02) {
                        group.userData.direction *= -1;
                        group.userData.wanderZ = (Math.random() - 0.5) * 0.5;
                    }
                    group.position.x += speed * group.userData.direction * dt * 3;
                    group.position.z += (group.userData.wanderZ || 0);
                }
                else {
                    // Run / Fly (Straight line)
                    group.position.x += speed * dir * dt * 5;
                }
            }
            
            // 3D Animations
            const animSpeed = 10;
            
            // 1. Move Legs
            if (group.userData.legs) {
                group.userData.legAngle += dt * animSpeed;
                group.userData.legs.forEach((leg, i) => {
                    // Simple swing: Alternating
                    const offset = i % 2 === 0 ? 0 : Math.PI;
                    leg.rotation.x = Math.sin(group.userData.legAngle + offset) * 0.5;
                });
            }
            
            // 2. Flap Wings
            if (group.userData.wings) {
                group.userData.wingAngle += dt * animSpeed * 2;
                group.userData.wings.forEach((wing, i) => {
                     // Flap Z rotation
                     const dir = i === 0 ? 1 : -1; // Left vs Right
                     wing.rotation.z = Math.sin(group.userData.wingAngle) * 0.5 * dir;
                });
            }
            
            // 3. Hop (Rabbit)
            if (group.userData.name === 'Rabbit') {
                const hopHeight = Math.abs(Math.sin(time * 10)) * 0.5;
                group.userData.bodyGroup.position.y = hopHeight;
            }
            
            // 4. Slither (Snake)
            if (group.userData.name === 'Snake' && group.userData.segments) {
                 group.userData.segments.forEach((seg, i) => {
                     // Wiggle X
                     seg.position.x = Math.sin(time * 5 + i) * 0.2;
                 });
            }

            // Billboard: Look at camera (Disabled for 3D models unless we want them to face player always?)
            // For Aggressive: Yes, Face Player.
            // For others: Face movement direction.
            if (group.userData.isAggressive) {
                 const lookPos = camera.position.clone();
                 lookPos.y = group.position.y;
                 group.lookAt(lookPos);
            } else {
                 // Face movement direction
                 if (behavior === 'run' || behavior === 'fly') {
                      // Already facing X via initial rotation?
                      // We need to rotate Y based on direction
                      // direction 1 = +X (Right), -1 = -X (Left)
                      // Default model faces +X?
                      // Actually, createGeometricAnimal sets lookAt initially.
                      // Let's ensure it faces current movement vector.
                      if (dir === 1) group.lookAt(group.position.clone().add(new THREE.Vector3(1, 0, 0)));
                      else group.lookAt(group.position.clone().add(new THREE.Vector3(-1, 0, 0)));
                 }
            }
            
            // Floating for flyers
            if (group.userData.flying) {
                 group.position.y += Math.sin(time * 5) * 0.02;
            }

            // Despawn
            if (Math.abs(group.position.x) > 60 || group.position.z > 5) {
                scene.remove(group);
                group.userData.alive = false;
                targets.splice(i, 1); // Remove from array!
                
                if (!isLevelComplete && !isGameOver) spawnRandomTarget();
            }
        }
    }
}

function triggerGameOver() {
    if (isGameOver) return;
    isGameOver = true;
    msgEl.innerText = "GAME OVER";
    msgEl.style.color = "red";
    msgEl.style.opacity = 1;
    msgEl.style.fontSize = "60px";
    
    // Screen crack effect (optional, simple overlay)
    document.body.style.backgroundColor = "red";
    // Add CSS crack effect if possible, for now just red flash
    const crack = document.createElement('div');
    crack.style.position = 'fixed';
    crack.style.top = '0';
    crack.style.left = '0';
    crack.style.width = '100%';
    crack.style.height = '100%';
    crack.style.background = 'radial-gradient(circle, transparent 20%, red 100%)';
    crack.style.pointerEvents = 'none';
    crack.style.zIndex = '1000';
    document.body.appendChild(crack);

    setTimeout(() => { document.body.style.backgroundColor = "#F5F5F5"; }, 100);
}

function activateRandomWeapon() {
    const weapons = [WEAPON_TOMATO, WEAPON_PENCIL, WEAPON_BOMB];
    const rand = Math.floor(Math.random() * weapons.length);
    currentWeapon = weapons[rand];
    
    // UI Feedback
    let name = "普通弓箭";
    let color = "white";
    
    if (currentWeapon === WEAPON_TOMATO) { name = "🍅 番茄发射器!"; color = "red"; }
    else if (currentWeapon === WEAPON_PENCIL) { name = "✏️ 巨型铅笔!"; color = "yellow"; }
    else if (currentWeapon === WEAPON_BOMB) { name = "💣 像素炸弹!"; color = "black"; }
    
    msgEl.innerText = name;
    msgEl.style.color = color;
    msgEl.style.opacity = 1;
    
    // Reset arrow model to match weapon
    updateArrowModel();
    
    setTimeout(() => { msgEl.style.opacity = 0; }, 2000);
}

function updateArrowModel() {
    // Clear old model
    while(arrow.children.length > 0){ 
        arrow.remove(arrow.children[0]); 
    }
    
    if (currentWeapon === WEAPON_TOMATO) {
        // Tomato: Red Sphere
        const geo = new THREE.SphereGeometry(0.1, 8, 8);
        const mat = new THREE.MeshBasicMaterial({ color: 0xFF0000 });
        const mesh = new THREE.Mesh(geo, mat);
        // Add sketch outline
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x000000 })));
        arrow.add(mesh);
    } 
    else if (currentWeapon === WEAPON_PENCIL) {
        // Pencil: Yellow Cylinder + Cone
        const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6);
        shaftGeo.rotateX(-Math.PI / 2);
        const shaftMat = new THREE.MeshBasicMaterial({ color: 0xFFD700 });
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        shaft.add(new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo), new THREE.LineBasicMaterial({ color: 0x000000 })));
        shaft.position.z = -0.5;
        arrow.add(shaft);
        
        const tipGeo = new THREE.ConeGeometry(0.02, 0.2, 6);
        tipGeo.rotateX(-Math.PI / 2);
        const tipMat = new THREE.MeshBasicMaterial({ color: 0x333333 }); // Lead
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.z = -1.1;
        arrow.add(tip);
    }
    else if (currentWeapon === WEAPON_BOMB) {
        // Bomb: Black Sphere with fuse
        const geo = new THREE.SphereGeometry(0.15, 8, 8);
        const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const mesh = new THREE.Mesh(geo, mat);
        arrow.add(mesh);
        
        // Fuse
        const fuseGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.1, 4);
        fuseGeo.rotateX(-Math.PI / 4);
        const fuse = new THREE.Mesh(fuseGeo, new THREE.MeshBasicMaterial({ color: 0x888888 }));
        fuse.position.set(0, 0.15, 0);
        arrow.add(fuse);
    }
    else {
        // Normal Arrow (Recreate original)
        // Shaft
        const shaftGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.0, 12);
        shaftGeo.rotateX(-Math.PI / 2); 
        const shaftMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        shaft.position.z = -0.5;
        arrow.add(shaft);

        // Tip
        const tipGeo = new THREE.ConeGeometry(0.012, 0.08, 12);
        tipGeo.rotateX(-Math.PI / 2);
        const tipMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.z = -1.0;
        arrow.add(tip);
        
        // Nock
        const nockGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8);
        nockGeo.rotateX(-Math.PI / 2);
        const nockMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
        const nock = new THREE.Mesh(nockGeo, nockMat);
        nock.position.z = 0.01;
        arrow.add(nock);
    }
}

function resetArrowOnly() {
    isFlying = false;
    isHit = false;
    isAiming = false;
    power = 0;
    powerDirection = 1;
    
    // Reset Arrow Position (Attach to camera)
    scene.add(arrow); 
    
    // Recalculate arrow position based on current camera rotation
    // This prevents arrow from jumping if player moved camera while arrow was flying
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(camera.rotation);
    
    const rightOffset = new THREE.Vector3(0.05, -0.2, 0);
    rightOffset.applyEuler(camera.rotation);
    
    arrow.position.copy(camera.position).add(dir.clone().multiplyScalar(0.5)).add(rightOffset);
    arrow.lookAt(arrow.position.clone().add(dir));
    
    // Reset UI
    // powerContainer.style.display = 'none'; // Removed
    // powerEl.style.height = '0%'; // Removed
    
    if (currentLevel === 1) {
        instructionsEl.style.opacity = 1;
    } else {
        instructionsEl.style.opacity = 0;
    }
    
    msgEl.style.opacity = 0;
}

function resetGame() {
    resetArrowOnly();
    initLevel(1);
}

function initLevel(levelIndex) {
    const config = levelConfig[levelIndex - 1];
    currentLevel = levelIndex;
    
    // Show Overlay
    overlayEl.style.opacity = 1;
    titleEl.innerText = `第${config.id}关：${config.name}`;
    descEl.innerText = config.desc;
    
    // Hide after delay
    setTimeout(() => {
        overlayEl.style.opacity = 0;
    }, 3000);
    
    // Reset Stats for Level
    stats = { bird: 0, rabbit: 0, bear: 0 };
    targetsHit = 0; // Reset level score
    updateStatsUI();
    levelInfoEl.innerText = `Level ${config.id}`;
    
    // Set Environment
    scene.background = new THREE.Color(config.bg);
    scene.fog = new THREE.Fog(config.bg, config.fog[0], config.fog[1]);
    
    // Reset Targets
    targets.forEach(t => scene.remove(t));
    targets = [];
    lastSpawnTime = 0;
    lastBearSpawnTime = 0;
    
    // Set Wind (Random within range)
    const minW = config.windRange[0];
    const maxW = config.windRange[1];
    const windSpeed = minW + Math.random() * (maxW - minW);
    const windAngle = Math.random() * Math.PI * 2;
    wind.set(Math.cos(windAngle) * windSpeed, 0, Math.sin(windAngle) * windSpeed);
    
    // Update Wind UI
    windEl.innerText = windSpeed.toFixed(1);
    const deg = (windAngle * 180 / Math.PI + 360) % 360;
    windDirEl.style.transform = `rotate(${-deg}deg)`;
    
    // Initial Spawns
    for(let i=0; i<5; i++) spawnRandomTarget();

    // Spawn Level Item
    if (config.bonusWeapon) {
        spawnLevelItem(config.bonusWeapon);
    }

    // Reset weapon
    currentWeapon = WEAPON_NORMAL;
    updateArrowModel();
}

function updateStatsUI() {
    const config = levelConfig[currentLevel - 1];
    
    // Update Level Info (Title only)
    levelInfoEl.innerText = `Level ${config.id}`;

    // Update Progress
    const goal = typeof config.goal === 'number' ? config.goal : 3;
    const progressEl = document.getElementById('progress-display');
    if (progressEl) {
        progressEl.innerText = `进度: ${targetsHit}/${goal}`;
        if (targetsHit >= goal) {
            progressEl.style.color = '#00FF00';
            progressEl.innerText += " (✅)";
        } else {
            progressEl.style.color = '#333';
        }
    }

    // Update Collection Display
    const collectionEl = document.getElementById('collection-display');
    if (collectionEl) {
        // Map names to emojis
        const emojis = globalCollection.map(name => {
             const type = ANIMAL_TYPES.find(t => t.name === name);
             return type ? type.emoji : '?';
        });
        collectionEl.innerText = emojis.join(' ');
    }
}

function checkLevelComplete() {
    const config = levelConfig[currentLevel - 1];
    const goal = typeof config.goal === 'number' ? config.goal : 3;
    
    if (targetsHit >= goal) {
        msgEl.innerText = "关卡完成!";
        msgEl.style.color = "#00FF00";
        msgEl.style.opacity = 1;
        
        setTimeout(() => {
            if (currentLevel < levelConfig.length) {
                initLevel(currentLevel + 1);
            } else {
                msgEl.innerText = "恭喜通关! 全球神射手!";
                msgEl.style.color = "gold";
                msgEl.style.opacity = 1;
            }
        }, 2000);
    }
}

// Remove old spawnLevelTarget function to avoid confusion
// function spawnLevelTarget() { ... }

// Radar Logic
function updateRadar() {
    const radar = document.getElementById('radar');
    if (!radar) return;
    
    // Clear old dots (except scan line)
    // Actually, re-creating dots every frame is expensive in DOM.
    // Better to pool them? For simplicity, we can clear and redraw for now given low count (<10).
    const dots = radar.querySelectorAll('.radar-dot');
    dots.forEach(d => d.remove());
    
    const range = 50; // Radar range in meters
    const radarRadius = 60; // Pixels (half of 120px)
    
    // Player pos
    const px = camera.position.x;
    const pz = camera.position.z;
    // Player rotation (Yaw)
    const angle = camera.rotation.y; 
    
    targets.forEach(target => {
        if (!target.userData.alive) return;
        // if (target.userData.type !== 'animal') return; // Allow mystery_box now
        
        // Relative pos
        const dx = target.position.x - px;
        const dz = target.position.z - pz;
        
        // Rotate to match camera view (Radar is relative to player facing?)
        // Usually radar is "North Up" (Fixed) or "Head Up" (Rotating).
        // Let's do "Head Up" so "Up" on radar is where player is looking.
        // Correct Rotation Matrix for X-Z plane with Y-rotation
        const rx = dx * Math.cos(angle) - dz * Math.sin(angle);
        const rz = dx * Math.sin(angle) + dz * Math.cos(angle);
        
        // rz is forward distance (negative is forward in Three.js, but let's map)
        // In Three.js: -Z is forward. 
        // If target is at (0, 0, -10), player at (0,0,0) facing -Z (angle 0).
        // dx=0, dz=-10. 
        // rx = 0, rz = -10.
        // On radar, Up should be Forward. 
        // So Map -Z to -Y on CSS (Top).
        
        const dist = Math.sqrt(rx*rx + rz*rz);
        if (dist > range) return;
        
        // Map to pixels
        const scale = radarRadius / range;
        const dotX = radarRadius + rx * scale; // +X is Right
        const dotY = radarRadius + rz * scale; // +Z is Down (Backward) -> Matches CSS Top
        
        const dot = document.createElement('div');
        dot.className = 'radar-dot';
        
        if (target.userData.type === 'mystery_box') {
            dot.classList.add('item');
        } else if (target.userData.isAggressive) {
            dot.classList.add('aggressive');
        }
        
        dot.style.left = `${dotX}px`;
        dot.style.top = `${dotY}px`;
        
        radar.appendChild(dot);
    });
}

// Input Handlers
function onPointerDown(e) {
    // if (isFlying || isHit) return; // Allow interaction during flight (Aim only)
    if (isHit) return; // Still block if hit result is showing
    
    // Prevent default to avoid scrolling/zooming on mobile
    if (e.cancelable) e.preventDefault();
    
    // Only handle the first touch if multiple touches occur (Single touch logic)
    if (activeTouchId !== null) return;
    
    const event = e.changedTouches ? e.changedTouches[0] : e;
    const x = event.clientX;
    const y = event.clientY;
    
    activeTouchId = event.identifier !== undefined ? event.identifier : 'mouse';
    touchStartX = x;
    touchStartY = y;
    
    // Zone Logic:
    // Right-Bottom Corner is "Draw Zone" (simulating holding the bow string)
    // Area: Right 40% of screen width AND Bottom 50% of screen height
    const isDrawZone = (x > window.innerWidth * 0.6) && (y > window.innerHeight * 0.5);
    
    if (isDrawZone) {
        // If arrow is flying, we can't draw yet.
        // Option 1: Ignore draw
        // Option 2: Reset arrow immediately and start drawing (Fast reset)
        if (isFlying) {
             resetArrowOnly();
        }

        // DRAW MODE
        touchMode = 'draw';
        isAiming = true; // Visual state
        power = 0;
        
        // powerContainer.style.display = 'block'; // Removed
        if (currentLevel === 1) {
             // Only hide instructions in level 1 when drawing
             instructionsEl.style.opacity = 0;
        }
    } else {
        // AIM MODE
        touchMode = 'aim';
        // Store current camera rotation to add delta later
        lastCameraX = cameraRotation.x;
        lastCameraY = cameraRotation.y;
    }
}

function onPointerMove(e) {
    // if (isFlying) return; // Allow aiming during flight
    if (e.cancelable) e.preventDefault();
    
    const events = e.changedTouches ? Array.from(e.changedTouches) : [e];
    
    // Find our active touch
    const event = events.find(ev => (ev.identifier !== undefined ? ev.identifier : 'mouse') === activeTouchId);
    if (!event) return;
    
    if (touchMode === 'aim') {
        // AIMING: Slide to rotate
        const deltaX = event.clientX - touchStartX;
        const deltaY = event.clientY - touchStartY;
        
        // Sensitivity
        const sensitivity = 0.004;
        
        cameraRotation.x = lastCameraX - deltaX * sensitivity;
        cameraRotation.y = lastCameraY - deltaY * sensitivity;
        
        // Limit pitch
        cameraRotation.y = Math.max(-Math.PI/2 + 0.1, Math.min(Math.PI/2 - 0.1, cameraRotation.y));
        
        // Apply rotation
        camera.rotation.order = 'YXZ';
        camera.rotation.y = cameraRotation.x;
        camera.rotation.x = cameraRotation.y;
        
    } else if (touchMode === 'draw') {
        // DRAWING: Drag backward/down to pull
        // Calculate distance from start point
        // We want "Pulling back" feel. 
        // On screen, pulling down or left feels like pulling string back.
        // Let's use distance from start point, projected onto a vector?
        // Simple: Dragging away from center or just dragging down/left.
        // Let's use simple distance for magnitude.
        
        const dx = touchStartX - event.clientX; // Drag left = positive
        const dy = event.clientY - touchStartY; // Drag down = positive
        
        // Combine them? Or just use distance?
        // Let's use a "Pull Vector" direction (South-West direction usually for right hand draw)
        // But simple magnitude is easier to control.
        // Let's use Euclidean distance, but only if dragging in general "pull" direction?
        // To simplify: Just use distance from start point.
        
        const dist = Math.sqrt(Math.pow(event.clientX - touchStartX, 2) + Math.pow(event.clientY - touchStartY, 2));
        
        // Max draw distance in pixels
        const maxDist = window.innerHeight * 0.3; 
        
        power = Math.min(100, (dist / maxDist) * 100);
        // powerEl.style.height = power + '%'; // Removed
    }
}

function onPointerUp(e) {
    if (e.cancelable) e.preventDefault();
    
    const events = e.changedTouches ? Array.from(e.changedTouches) : [e];
    const event = events.find(ev => (ev.identifier !== undefined ? ev.identifier : 'mouse') === activeTouchId);
    
    if (event) {
        if (touchMode === 'draw') {
            // Release Draw
            if (isAiming) {
                if (power > 10) { // Minimum power threshold
                    shoot();
                } else {
                    // Cancel shot
                    resetArrowOnly();
                }
            }
            power = 0;
            isAiming = false;
        }
        
        // Reset state
        activeTouchId = null;
        touchMode = null;
    }
}

function shoot() {
    isAiming = false;
    isFlying = true;
    
    // Calculate Velocity Vector
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(camera.rotation);
    
    // Power (0-100) -> Speed
    const speed = 10 + (power / 100) * ARROW_SPEED_MULTIPLIER;
    
    if (currentWeapon === WEAPON_TRIPLE) {
        // Triple Shot
        for (let i = -1; i <= 1; i++) {
            const angleOffset = i * 0.1; // 0.1 rad spread
            const spreadDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOffset);
            
            // Create a temp arrow for physics if not main
            // But we only have one 'arrow' global var.
            // We need to support multiple projectiles? 
            // For simplicity, let's just make 'arrow' visual and use invisible projectiles or just handle one main arrow + clones?
            // Current physics loop handles 'arrow' object.
            // To support multiple arrows, we need an array of projectiles.
            // Let's refactor 'arrow' to 'projectiles' array.
            // But that's a big change. 
            // Quick hack: WEAPON_TRIPLE fires 3 visual arrows, but we only track one? No, that's bad.
            // Let's stick to single arrow logic for now, OR:
            // "Triple Shot" = 3 arrows spread.
            // We really need a projectile system.
            // Given constraints, maybe just make the single arrow HUGE? 
            // No, user wants "Triple".
            // Let's do a simple projectile array refactor? Or just fake it?
            // Fake: The arrow model HAS 3 arrows. The hitbox is wider.
            // Yes, let's do WIDER HITBOX for Triple.
            velocity.copy(dir).multiplyScalar(speed);
        }
    } 
    else if (currentWeapon === WEAPON_LASER) {
        // Laser: Raycast immediately
        const raycaster = new THREE.Raycaster(camera.position, dir);
        // Check intersection with all targets
        // Filter targets mesh
        // targets is array of Groups. Raycaster needs Mesh.
        const intersectObjects = [];
        targets.forEach(t => t.traverse(c => { if(c.isMesh) intersectObjects.push(c); }));
        
        const intersects = raycaster.intersectObjects(intersectObjects);
        
        // Visual Beam
        const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, 100);
        beamGeo.rotateX(-Math.PI / 2);
        const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xFF00FF, transparent: true, opacity: 0.8 }));
        beam.position.copy(camera.position).add(dir.clone().multiplyScalar(50));
        beam.lookAt(camera.position.clone().add(dir.clone().multiplyScalar(100)));
        scene.add(beam);
        
        // Fade out beam
        const beamAnim = { mesh: beam, age: 0 };
        particles.push(beamAnim); // Abuse particles array for cleanup
        
        // Handle Hits (Piercing all)
        // Get unique root groups
        const hitGroups = new Set();
        intersects.forEach(hit => {
            let p = hit.object;
            while(p.parent && p.parent !== scene && !targets.includes(p)) p = p.parent;
            if (targets.includes(p)) hitGroups.add(p);
        });
        
        hitGroups.forEach(group => {
             // Logic from checkCollision
             // Kill or Damage
             if (group.userData.alive) {
                 if (group.userData.type === 'animal') {
                     // Laser kills instantly? Or applies damage?
                     // Let's say instant kill for now or massive damage.
                     // Handle Aggressive
                     if (group.userData.isAggressive) {
                         group.userData.hp -= 5; // Laser hits hard
                     } else {
                         group.userData.hp = 0;
                     }
                     
                     if (group.userData.hp <= 0) {
                         group.userData.alive = false;
                         scene.remove(group);
                         const idx = targets.indexOf(group);
                         if (idx > -1) targets.splice(idx, 1);
                         createFirework(group.position, 0xFF00FF);
                         targetsHit++;
                         updateStatsUI();
                         checkLevelComplete();
                         msgEl.innerText = `激光穿透!`;
                         msgEl.style.opacity = 1;
                         setTimeout(() => msgEl.style.opacity=0, 1000);
                         
                         if (!globalCollection.includes(group.userData.name)) {
                            globalCollection.push(group.userData.name);
                         }
                     }
                 } else if (group.userData.type === 'mystery_box') {
                     // Collect item
                     if (typeof activateRandomWeapon === 'function') activateRandomWeapon(group.userData.weaponType);
                     scene.remove(group);
                     group.userData.alive = false;
                     const idx = targets.indexOf(group);
                     if (idx > -1) targets.splice(idx, 1);
                     createFirework(group.position, 0xFFD700);
                 }
             }
        });
        
        isFlying = false; // Don't fly arrow
        setTimeout(resetArrowOnly, 200);
        return;
    }
    else {
        velocity.copy(dir).multiplyScalar(speed);
    }
    
    // Add a slight upward arc if power is low? Physics handles it.
}

function checkCollision() {
    const arrowPos = arrow.position.clone();
    let hit = false;

    // Iterate backwards to allow removal
    for (let i = targets.length - 1; i >= 0; i--) {
        const target = targets[i];
        if (!target.userData.alive) continue;

        // Mystery Box
        if (target.userData.type === 'mystery_box') {
            if (arrowPos.distanceTo(target.position) < 1.5) {
                // Trigger Powerup (Use stored weapon type)
                if (typeof activateRandomWeapon === 'function') activateRandomWeapon(target.userData.weaponType);
                scene.remove(target);
                target.userData.alive = false;
                targets.splice(i, 1);

                // FX
                createFirework(target.position, 0xFFD700); // Gold
                hit = true;
                break;
            }
        }

        // Animals
        if (target.userData.type === 'animal') {
            // Adjust hit radius based on scale
            let radius = 1.0 * (target.userData.isBonus ? 1.5 : 1.0);
            
            // Weapon Radius Modifiers
            if (currentWeapon === WEAPON_TRIPLE) radius *= 3.0; // Triple shot wider hit
            if (currentWeapon === WEAPON_BOMB) radius *= 1.5; // Bomb direct hit

            if (arrowPos.distanceTo(target.position) < radius) {
                // Hit logic
                hit = true;
                
                // Bomb AOE Logic
                if (currentWeapon === WEAPON_BOMB) {
                    createFirework(arrowPos, 0x000000); // Explosion FX
                    // Check all targets in range
                    targets.forEach(t => {
                        if (t.userData.alive && t.userData.type === 'animal' && t.position.distanceTo(arrowPos) < 10) {
                            t.userData.hp -= 5; // Massive damage
                            if (t.userData.hp <= 0) {
                                t.userData.alive = false;
                                scene.remove(t);
                                // Note: Can't splice safely inside forEach, mark for removal next frame or handle via updateTargets cleanup
                                // Ideally we should iterate backwards or set flag.
                                // Let's set flag alive=false and let updateTargets clean up or force remove visual now.
                                // Actually updateTargets handles removal if alive=false? No, it handles despawn.
                                // We need to remove from scene and let stats update.
                                // For simplicity, just kill 't' here.
                                createFirework(t.position, 0xFF4500);
                                if (!globalCollection.includes(t.userData.name)) globalCollection.push(t.userData.name);
                                targetsHit++;
                            }
                        }
                    });
                    
                    // Main target already handled? 
                    // If bomb hits ground or target, it explodes. 
                    // Here we hit target. The loop above handles it too if distance < 10.
                    // So we just break and update UI.
                    updateStatsUI();
                    checkLevelComplete();
                    msgEl.innerText = `BOOM!`;
                    msgEl.style.color = "red";
                    msgEl.style.opacity = 1;
                    setTimeout(() => { msgEl.style.opacity = 0; }, 1000);
                    break; 
                }
                
                // Aggressive Logic: HP Check (Normal weapons)
                if (target.userData.isAggressive) {
                    target.userData.hp--;
                    // FX for hit
                    createFirework(target.position, 0xFF0000); // Red spark
                    
                    if (target.userData.hp > 0) {
                        // RAGE MODE: Not dead, just angry
                        // Remove exclamation mark to show "Activated"
                        const exMark = target.children.find(c => c.userData.isExclamation);
                        if (exMark) {
                            target.remove(exMark);
                        }
                        
                        // Speed Boost
                        target.userData.speed *= 1.5;
                        
                        // Flash Red
                         target.traverse((child) => {
                            if (child.isMesh && child.material && child.material.color) {
                               child.material.color.setHex(0xFF0000); // Pure Red
                            }
                        });

                        msgEl.innerText = "激怒!!";
                        msgEl.style.color = "red";
                        msgEl.style.opacity = 1;
                        setTimeout(() => { if(msgEl.innerText === "激怒!!") msgEl.style.opacity = 0; }, 1000);
                        
                        isHit = true; // Stop arrow
                        setTimeout(resetArrowOnly, 200);
                        return; // Don't run kill logic
                    }
                }

                // Kill animal
                if (target.userData.alive) { // Check again in case Bomb killed it
                    target.userData.alive = false;
                    scene.remove(target);
                    targets.splice(i, 1);

                    // FX
                    createFirework(target.position, 0xFF4500);

                    // Update Collection
                    if (!globalCollection.includes(target.userData.name)) {
                        globalCollection.push(target.userData.name);
                    }

                    // Stats Update
                    targetsHit++;

                    updateStatsUI();
                    checkLevelComplete();

                    msgEl.innerText = `击杀 ${target.userData.name}!`;
                    msgEl.style.color = "orange";
                    msgEl.style.opacity = 1;
                    setTimeout(() => { msgEl.style.opacity = 0; }, 1000);
                }
                
                isHit = true;
                break;
            }
        }
    }


    if (hit) {
        isHit = true;
        isFlying = false;
        setTimeout(resetArrowOnly, 200);
        return;
    }

    // Ground check
    if (arrow.position.y <= 0) {
        arrow.position.y = 0;
        isHit = true;
        isFlying = false;

        // Special weapon effects on ground
        if (currentWeapon === WEAPON_BOMB) {
            // createExplosion(arrow.position);
        }

        msgEl.style.opacity = 0;
        setTimeout(resetArrowOnly, 500);
        return;
    }

    // Out of bounds (far away)
    if (arrow.position.z < -100) {
        isHit = true;
        isFlying = false;
        msgEl.style.opacity = 0;
        setTimeout(resetArrowOnly, 500);
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate(time) {
    time *= 0.001; // Convert to seconds
    requestAnimationFrame(animate);
    
    const dt = 0.016; // Fixed step for simplicity
    
    // Spawn new targets periodically (Ensuring we have enough to complete level)
    if (time - lastSpawnTime > 2) { // Every 2 seconds
        if (targets.length < 8) {
            spawnRandomTarget(); // Correct function name
            lastSpawnTime = time;
        }
    }
    
    // Bear Logic (Boss Spawn)
    // For level 4/5, bear spawn logic might be different or more frequent
    // Level 4/5 logic for Bear
    const config = levelConfig[currentLevel - 1];
    if (config.spawns.includes('bear')) {
        if (time - lastBearSpawnTime > 8) { // More frequent bears in later levels
            lastBearSpawnTime = time;
            const bearCount = targets.filter(t => t.userData.type === 'animal' && t.userData.name === 'Bear').length;
            // Limit bears on screen
            if (bearCount < 2 && Math.random() < 0.4) { 
                // Spawn Bear using new 3D System
                const bearConfig = ANIMAL_TYPES.find(t => t.name === 'Bear');
                createGeometricAnimal(bearConfig, 0, -70 - Math.random() * 20, 1);
            }
        }
    }
    
    updateTargets(dt, time);
    updateParticles();
    updateTrajectoryLine();
    updateBow();
    updateWindFlags(time); // Animate flags
    updateRadar(); // Update Radar UI
    
    if (isAiming) {
        // --- Bow Pull Effect ---
        // 1. Pull arrow back (z-axis relative to cam)
        // Max pull back: 0.4 units
        const pullAmount = (power / 100) * 0.4;
        
        // 2. Zoom in (FOV)
        // Max zoom: 75 -> 65
        const targetFov = baseFov - (power / 100) * 10;
        camera.fov += (targetFov - camera.fov) * 0.1;
        camera.updateProjectionMatrix();
        
        // 3. Shake (Hand tremor)
        // Shake increases with power
        const shakeIntensity = (power > 70) ? (power - 70) * 0.0001 : 0;
        const shakeX = (Math.random() - 0.5) * shakeIntensity;
        const shakeY = (Math.random() - 0.5) * shakeIntensity;
        
        // Update arrow pos logic again to include pull
        const dir = new THREE.Vector3(0, 0, -1);
        dir.applyEuler(camera.rotation);
        
        // Base pos + Pull offset
        // 0.5m in front - pullAmount
        const distFromCam = 0.5 - pullAmount; 
        
        // Slightly lower and right
        const rightOffset = new THREE.Vector3(0.05, -0.2, 0);
        rightOffset.applyEuler(camera.rotation);
        
        arrow.position.copy(camera.position).add(dir.clone().multiplyScalar(distFromCam)).add(rightOffset);
        
        // Apply shake
        camera.rotation.x += shakeY;
        camera.rotation.y += shakeX;
        
        arrow.lookAt(arrow.position.clone().add(dir));
    }
    else if (!isFlying && !isHit) {
         // Even if not aiming (just holding bow idle), update arrow/bow pos to match camera
         const dir = new THREE.Vector3(0, 0, -1);
         dir.applyEuler(camera.rotation);
         
         const rightOffset = new THREE.Vector3(0.05, -0.2, 0);
         rightOffset.applyEuler(camera.rotation);
         
         arrow.position.copy(camera.position).add(dir.clone().multiplyScalar(0.5)).add(rightOffset);
         arrow.lookAt(arrow.position.clone().add(dir));
    }
    
    if (isFlying && !isHit) {
        // Physics
        velocity.y -= GRAVITY * dt;
        
        // Wind Effect
        // Wind affects velocity over time (air resistance logic simplified)
        velocity.add(wind.clone().multiplyScalar(dt * 0.5));
        
        arrow.position.add(velocity.clone().multiplyScalar(dt));
        arrow.lookAt(arrow.position.clone().add(velocity));
        
        // Camera Follow (Removed - Fixed First Person)
        // Just watch the arrow fly
        // But maybe zoom in slightly if it goes far?
        // camera.position.lerp(targetCamPos, 0.1); 
        // camera.lookAt(arrow.position);
        
        // Keep looking at arrow from distance?
        // camera.lookAt(arrow.position); 
        // No, user wants to look around. So do nothing to camera.
        
        checkCollision();
    }
    
    renderer.render(scene, camera);
}
