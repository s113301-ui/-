const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const playerImg = new Image();
playerImg.src = 'images/jet1.png';

const upgrades = {
    speed: { name: '引擎升級', icon: '🚀', basePrice: 500, description: '提升戰機的飛行速度，讓移動更加靈敏。' },
    shield: { name: '護盾強化', icon: '🛡️', basePrice: 500, description: '延長防護盾每次啟動後的持續時間。' },
    weapon: { name: '武器冷卻', icon: '⚔️', basePrice: 500, description: '縮短射擊間隔，並延長拾取特殊武器後的持續時間。' },
    coin: { name: '資源回收', icon: '💰', basePrice: 500, description: '從敵機殘骸回收更多資源，增加金幣獲取量（每級 +20%）。' }
};

// --- 遊戲紀錄變數 (僅限本次網頁開啟期間) ---
let upgradeLevels = { speed: 0, shield: 0, weapon: 0, coin: 0 };
let totalCoins = 0;
let highScoreLevel = 1;
let highScoreBoss = 0;
// ----------------------------------------

const MAX_UPGRADE_LEVEL = 5;
let gameMode = 'level'; // 'level' or 'boss'
let boss = null;
let demonsKilled = 0;
let demonsToKill = 20;

let survivalTime = 0;
let currentSkinIndex = 0; 
const skins = [
    { name: '經典號', color: '#00d4ff' }
];

// Game State
let level = 1;
let currentSessionCoins = 0;
let levelGoal = 500;
let gameOver = false;
let isLevelClearing = false;
let levelUpTimer = 0;
let countdown = 0; 

// Weapon Types
const WEAPONS = {
    NORMAL: { name: '初始', color: '#ffff00', cooldown: 20 },
    TRIPLE: { name: '三連發', color: '#00ffff', cooldown: 25 },
    RAPID: { name: '極速', color: '#ff00ff', cooldown: 5 },
    SPREAD: { name: '擴散', color: '#00ff00', cooldown: 30 }
};

// Level Backgrounds
const levelBackgrounds = [
    { canvas: ['#020024', '#00d4ff'], body: 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)' },
    { canvas: ['#1a0033', '#6600cc'], body: 'linear-gradient(135deg, #1a0033, #330066, #4d0099)' },
    { canvas: ['#330000', '#ff3300'], body: 'linear-gradient(135deg, #330000, #660000, #990000)' },
    { canvas: ['#003300', '#00ff00'], body: 'linear-gradient(135deg, #001a00, #003300, #004d00)' },
    { canvas: ['#333300', '#ffff00'], body: 'linear-gradient(135deg, #1a1a00, #333300, #4d4d00)' }
];

function getCurrentBackground() {
    if (gameMode === 'boss') {
        return { 
            canvas: ['#000000', '#330000'], 
            body: 'linear-gradient(135deg, #000000, #1a0000, #330000)' 
        };
    }
    return levelBackgrounds[(level - 1) % levelBackgrounds.length];
}

// Update UI
function updateUI() {
    const modeBtn = document.getElementById('modeSwitchBtn');
    const instructionBtn = document.getElementById('instructionDisplay');
    
    if (instructionBtn) instructionBtn.innerText = '[左右方向鍵] 移動 | 拾取 🔵 升級武器';

    if (gameMode === 'boss') {
        if (modeBtn) modeBtn.innerText = '切換到闖關模式';
        document.getElementById('sessionCoinDisplay').style.display = 'none';
        document.getElementById('coinDisplay').style.display = 'none';
        document.getElementById('levelDisplay').innerText = `生存時間: ${Math.floor(survivalTime / 60)}秒 (最高: ${highScoreBoss}秒)`;
        document.getElementById('repairBtn').style.display = 'none';
        document.querySelector('.shop-container').style.display = 'none';
    } else {
        if (modeBtn) modeBtn.innerText = '切換到大魔王模式';
        document.getElementById('sessionCoinDisplay').style.display = 'inline';
        document.getElementById('coinDisplay').style.display = 'inline';
        document.getElementById('sessionCoinDisplay').innerText = `本次賺取: ${currentSessionCoins}`;
        document.getElementById('coinDisplay').innerText = `💰 總金幣: ${totalCoins}`;
        document.getElementById('levelDisplay').innerText = `Level: ${level} (最高: ${highScoreLevel})`;
        document.getElementById('repairBtn').style.display = 'inline-block';
        document.querySelector('.shop-container').style.display = 'block';
    }
    
    document.getElementById('weaponDisplay').innerText = `🔫 武器: ${player ? WEAPONS[player.weaponType].name : '初始'}`;
    
    // Update body background
    document.body.style.background = getCurrentBackground().body;

    if (gameMode !== 'boss') {
        // Update Upgrades UI
        for (let key in upgrades) {
            const item = document.getElementById(`upgrade-${key}`);
            if (!item) continue;
            
            const level = upgradeLevels[key];
            const price = upgrades[key].basePrice * (level + 1);
            
            item.querySelector('.upgrade-info').innerText = `等級: ${level} / ${MAX_UPGRADE_LEVEL}`;
            
            if (level >= MAX_UPGRADE_LEVEL) {
                item.classList.add('maxed');
                item.querySelector('.upgrade-price').innerText = 'MAX';
            } else {
                item.classList.remove('maxed');
                item.querySelector('.upgrade-price').innerText = price;
            }
        }
    }
}

// Player Class
class Player {
    constructor(x, y, radius) {
        this.x = x; this.y = y; this.radius = radius;
        // Base stats + upgrades
        this.speed = 8 + (upgradeLevels.speed * 1.5);
        this.maxHealth = 100;
        this.weaponType = 'NORMAL';
        this.weaponTimer = 0;
        this.shotCooldown = 0;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        // Draw fighter jet image with fallback
        const size = this.radius * 3;
        if (playerImg.complete && playerImg.naturalWidth !== 0) {
            ctx.drawImage(playerImg, -size/2, -size/2, size, size);
        } else {
            // Fallback to triangle if image is not loaded
            ctx.fillStyle = '#00d4ff';
            ctx.beginPath();
            const r = this.radius;
            ctx.moveTo(0, -r); ctx.lineTo(-r, r); ctx.lineTo(0, r * 0.5); ctx.lineTo(r, r);
            ctx.closePath(); ctx.fill();
        }
        
        ctx.restore();

        // Draw shield visual if player is shielded
        if (playerShielded && gameMode !== 'boss') {
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.beginPath();
            const sr = this.radius + 8;
            ctx.moveTo(-sr, -sr * 0.8);
            ctx.lineTo(sr, -sr * 0.8);
            ctx.lineTo(sr, sr * 0.2);
            ctx.quadraticCurveTo(sr, sr, 0, sr * 1.3);
            ctx.quadraticCurveTo(-sr, sr, -sr, sr * 0.2);
            ctx.closePath();
            ctx.strokeStyle = 'cyan';
            ctx.lineWidth = 3;
            ctx.shadowBlur = 20;
            ctx.shadowColor = 'cyan';
            ctx.stroke();
            
            // Add some inner detail to make it look more like a "real" shield
            ctx.beginPath();
            const ir = sr * 0.7;
            ctx.moveTo(-ir, -ir * 0.8);
            ctx.lineTo(ir, -ir * 0.8);
            ctx.lineTo(ir, ir * 0.2);
            ctx.quadraticCurveTo(ir, ir, 0, ir * 1.3);
            ctx.quadraticCurveTo(-ir, ir, -ir, ir * 0.2);
            ctx.closePath();
            ctx.lineWidth = 1;
            ctx.stroke();
            
            ctx.restore();
        }
    }

    update() {
        this.draw();
        if (countdown > 0) return; // Prevent movement during countdown
        // Update stats in case of mid-game upgrade (though shop is usually outside, but safe)
        this.speed = 8 + (upgradeLevels.speed * 1.5);
        
        if (keys.ArrowLeft && this.x - this.radius > 0) this.x -= this.speed;
        if (keys.ArrowRight && this.x + this.radius < canvas.width) this.x += this.speed;
        if (keys.ArrowUp && this.y - this.radius > 0) this.y -= this.speed;
        if (keys.ArrowDown && this.y + this.radius < canvas.height) this.y += this.speed;
        
        if (this.weaponTimer > 0) {
            // Weapon duration upgrade
            this.weaponTimer--;
            if (this.weaponTimer === 0) {
                this.weaponType = 'NORMAL';
                updateUI();
            }
        }
        
        if (this.shotCooldown > 0) this.shotCooldown--;
    }

    shoot() {
        const color = WEAPONS[this.weaponType].color;
        const speedMultiplier = 12 + (level * 0.5);
        switch(this.weaponType) {
            case 'NORMAL':
                projectiles.push(new Projectile(this.x, this.y - 15, 4, color, { x: 0, y: -speedMultiplier }));
                break;
            case 'TRIPLE':
                projectiles.push(new Projectile(this.x - 10, this.y - 10, 4, color, { x: 0, y: -speedMultiplier }));
                projectiles.push(new Projectile(this.x, this.y - 15, 4, color, { x: 0, y: -speedMultiplier }));
                projectiles.push(new Projectile(this.x + 10, this.y - 10, 4, color, { x: 0, y: -speedMultiplier }));
                break;
            case 'RAPID':
                projectiles.push(new Projectile(this.x, this.y - 15, 4, color, { x: 0, y: -speedMultiplier }));
                break;
            case 'SPREAD':
                for (let i = -2; i <= 2; i++) {
                    projectiles.push(new Projectile(this.x, this.y - 15, 4, color, { x: i * 2, y: -speedMultiplier }));
                }
                break;
        }
    }
}

// WeaponDrop Class
class WeaponDrop {
    constructor(x, y, type) {
        this.x = x; this.y = y; this.radius = 15;
        this.type = type;
        this.vel = { y: 2 };
        this.color = WEAPONS[type].color;
    }
    draw() {
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.fillStyle = 'white';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(WEAPONS[this.type].name[0], this.x, this.y);
        ctx.restore();
    }
    update() { this.draw(); this.y += this.vel.y; }
}

// Enemy Class
class Enemy {
    constructor(x, y, radius, char, vel) {
        this.x = x; this.y = y; this.radius = radius;
        this.char = char; this.vel = vel;
        this.shotCooldown = 0; // New property for enemy shooting cooldown
        this.fireRate = 90; // New property: how often enemy shoots (frames)
    }
    draw() {
        ctx.font = `${this.radius * 2}px serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(this.char, this.x, this.y);
    }
    update() {
        this.draw();
        this.y += this.vel.y;
        if (this.shotCooldown > 0) this.shotCooldown--;
    }
    // New method for enemy to shoot
    shoot() {
        if (gameMode === 'boss') return; // Demons do not shoot in Boss Mode
        if (this.shotCooldown <= 0) {
            // Enemy bullets will be red and move downwards, speed scales with level
            const enemyBulletSpeed = 5 + (level * 0.4);
            enemyProjectiles.push(new Projectile(this.x, this.y + this.radius, 4, 'red', { x: 0, y: enemyBulletSpeed }));
            this.shotCooldown = this.fireRate;
        }
    }
}

// Boss Class
class Boss {
    constructor() {
        this.radius = 50;
        this.x = canvas.width / 2;
        this.y = -this.radius * 2;
        this.maxHealth = 2000 + (level * 1000);
        this.health = this.maxHealth;
        this.speed = 0.5 + (level * 0.2);
        this.char = '👿';
    }
    draw() {
        // Draw Boss
        ctx.font = `${this.radius * 2}px serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(this.char, this.x, this.y);

        /* // Draw Boss Health Bar - Removed in Great Demon King Mode
        const barWidth = 300;
        const barHeight = 15;
        const barX = canvas.width / 2 - barWidth / 2;
        const barY = 40;
        
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.fillStyle = 'red';
        ctx.fillRect(barX, barY, (this.health / this.maxHealth) * barWidth, barHeight);
        ctx.strokeStyle = 'white';
        ctx.strokeRect(barX, barY, barWidth, barHeight);
        
        ctx.fillStyle = 'white';
        ctx.font = 'bold 12px Arial';
        ctx.fillText('大魔王血量', canvas.width / 2, barY - 10);
        */
    }
    update() {
        this.draw();
        this.y += this.speed;
        
        // If boss reaches bottom, game over
        if (this.y - this.radius > canvas.height) {
            gameOver = true;
        }
    }
}

// Projectile Class
class Projectile {
    constructor(x, y, radius, color, vel) {
        this.x = x; this.y = y; this.radius = radius; this.color = color; this.vel = vel;
    }
    draw() {
        ctx.beginPath(); ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color; ctx.shadowBlur = 10; ctx.shadowColor = this.color; ctx.fill();
    }
    update() { this.draw(); this.x += this.vel.x; this.y += this.vel.y; }
}

// Coin Class
class Coin {
    constructor(x, y, value) {
        this.x = x;
        this.y = y;
        this.radius = 8;
        this.value = value;
        this.vel = {
            x: (Math.random() - 0.5) * 2, // Random horizontal velocity
            y: (Math.random() - 0.5) * 2 + 1 // Random upward/downward velocity, slightly favoring downward
        };
        this.alpha = 1; // For fading effect
        this.gravity = 0.1; // Coins fall down
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'gold';
        ctx.shadowBlur = 5;
        ctx.shadowColor = 'gold';
        ctx.fill();
        ctx.font = 'bold 8px Arial';
        ctx.fillStyle = 'black';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', this.x, this.y + 1);
        ctx.restore();
    }

    update() {
        this.draw();
        this.vel.y += this.gravity; // Apply gravity
        this.x += this.vel.x;
        this.y += this.vel.y;
        this.alpha -= 0.01; // Fade out
    }
}

// Shield Class
class Shield {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 15;
        this.vel = { y: 2 };
        this.color = 'cyan'; // Shield color
    }

    draw() {
        ctx.save();
        ctx.beginPath();
        const r = this.radius;
        ctx.moveTo(this.x - r, this.y - r * 0.8);
        ctx.lineTo(this.x + r, this.y - r * 0.8);
        ctx.lineTo(this.x + r, this.y + r * 0.2);
        ctx.quadraticCurveTo(this.x + r, this.y + r, this.x, this.y + r * 1.3);
        ctx.quadraticCurveTo(this.x - r, this.y + r, this.x - r, this.y + r * 0.2);
        ctx.closePath();
        
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        
        // Add a border
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = 'bold 12px Arial';
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🛡️', this.x, this.y); // Shield emoji
        ctx.restore();
    }

    update() {
        this.draw();
        this.y += this.vel.y;
    }
}

// Stars Class
class Star {
    constructor() { this.x = Math.random() * canvas.width; this.y = Math.random() * canvas.height; this.size = Math.random() * 2; this.speed = Math.random() * 2 + 0.5; }
    update() { 
        this.y += this.speed; 
        if (this.y > canvas.height) { 
            this.y = 0; 
            this.x = Math.random() * canvas.width; 
        } 
        ctx.fillStyle = (gameMode === 'boss') ? '#ff3300' : 'white'; 
        ctx.beginPath(); 
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2); 
        ctx.fill(); 
    }
}

let player, projectiles, enemies, stars, enemySpawnInterval, weaponDrops, enemyProjectiles, coins, playerHealth, shields, playerShielded, shieldTimer, animationId;

window.startGame = (mode) => {
    gameMode = mode;
    document.getElementById('menuOverlay').style.display = 'none';
    init();
};

window.toggleGameMode = () => {
    if (gameMode === 'boss') {
        gameMode = 'level';
    } else {
        gameMode = 'boss';
    }
    init();
};

function init() {
    if (animationId) cancelAnimationFrame(animationId); // Stop previous loop
    
    level = 1; // Reset level first
    player = new Player(canvas.width / 2, canvas.height - 30, 15);
    projectiles = []; enemies = []; stars = []; weaponDrops = []; enemyProjectiles = []; coins = []; shields = [];
    boss = null;
    demonsKilled = 0;
    survivalTime = 0; // Reset survival time
    demonsToKill = 15 + (level * 5); // 隨關卡增加小惡魔數量
    stars = []; // Clear old stars
    for (let i = 0; i < 100; i++) stars.push(new Star());
    currentSessionCoins = 0; levelGoal = 500;
    playerHealth = player.maxHealth; // Initialize player health to full
    gameOver = false; isLevelClearing = false; levelUpTimer = 0;
    countdown = 180; // 3 seconds at 60fps
    playerShielded = false; // Initialize player shielded state
    shieldTimer = 0; // Initialize shield timer
    if (enemySpawnInterval) clearInterval(enemySpawnInterval); // Don't start spawning until countdown ends
    updateUI(); animate();
}

function resetSpawnInterval() {
    if (enemySpawnInterval) clearInterval(enemySpawnInterval);
    const interval = Math.max(120, 800 - (level * 100));
    enemySpawnInterval = setInterval(spawnEnemies, interval);
}

function spawnEnemies() {
    if (gameOver || isLevelClearing) return;
    
    // 隨機掉落武器 (5% 機率)
    if (Math.random() < 0.05) {
        const x = Math.random() * (canvas.width - 30) + 15;
        const types = ['TRIPLE', 'RAPID', 'SPREAD'];
        const type = types[Math.floor(Math.random() * types.length)];
        weaponDrops.push(new WeaponDrop(x, -30, type));
    }

    // 隨機掉落護盾 (1% 機率)
    if (gameMode !== 'boss' && Math.random() < 0.01) {
        const x = Math.random() * (canvas.width - 30) + 15;
        shields.push(new Shield(x, -30));
    }

    const r = Math.random() * 10 + 15;
    const x = Math.random() * (canvas.width - r * 2) + r;
    let chars = ['✈️','🚀','🛸'];
    if (gameMode === 'boss') chars = ['👹', '👺', '💀'];
    const char = chars[Math.floor(Math.random()*chars.length)];
    const vel = { y: Math.random() * (1 + level * 0.5) + 1.5 };
    enemies.push(new Enemy(x, -r, r, char, vel));
}

const keys = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };
window.addEventListener('keydown', e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        keys[e.key] = true;
    }
    if (e.key === 'r' && gameOver) init();
});
window.addEventListener('keyup', e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        keys[e.key] = false;
    }
});

// Shop functions
window.showHelp = (type) => {
    const upgrade = upgrades[type];
    alert(`${upgrade.name} 註解：\n${upgrade.description}`);
};

window.repairPlayer = () => {
    if (gameMode === 'boss') return; // Cannot repair in boss mode
    if (totalCoins >= 500 && playerHealth < player.maxHealth) {
        totalCoins -= 500;
        playerHealth = Math.min(player.maxHealth, playerHealth + 10); // Increase by 10 instead of full
        saveData();
        updateUI();
    }
};

window.buyUpgrade = (type) => {
    if (gameMode === 'boss') return; // Cannot buy in boss mode
    const level = upgradeLevels[type];
    if (level >= MAX_UPGRADE_LEVEL) return;
    
    const price = upgrades[type].basePrice * (level + 1);
    if (totalCoins >= price) {
        totalCoins -= price;
        upgradeLevels[type]++;
        
        saveData();
        updateUI();
    }
};

function saveData() { 
    // 資料僅保存在記憶體中，重新整理網頁即消失
}

function animate() {
    if (gameOver) {
        // Update High Scores
        if (gameMode === 'boss') {
            const currentSeconds = Math.floor(survivalTime / 60);
            if (currentSeconds > highScoreBoss) {
                highScoreBoss = currentSeconds;
                saveData();
            }
        } else {
            if (level > highScoreLevel) {
                highScoreLevel = level;
                saveData();
            }
        }

        ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle = 'white'; ctx.font = 'bold 50px Arial'; ctx.textAlign = 'center';
        ctx.fillText('遊戲結束', canvas.width/2, canvas.height/2 - 30);
        ctx.font = '24px Arial';
        if (gameMode === 'boss') {
            ctx.fillText(`生存時間: ${Math.floor(survivalTime / 60)} 秒`, canvas.width/2, canvas.height/2 + 30);
        } else {
            ctx.fillText(`關卡: ${level} | 本次獲得: 💰 ${currentSessionCoins} | 總金幣: 💰 ${totalCoins}`, canvas.width/2, canvas.height/2 + 30);
        }
        ctx.fillStyle = '#ff00ff'; ctx.fillText('按 R 重新開始', canvas.width/2, canvas.height/2 + 80);
        return;
    }

    animationId = requestAnimationFrame(animate);
    const bg = getCurrentBackground();
    const g = ctx.createLinearGradient(0,0,0,canvas.height); 
    g.addColorStop(0, bg.canvas[0]); 
    g.addColorStop(1, bg.canvas[1]);
    ctx.fillStyle = g; ctx.fillRect(0,0,canvas.width,canvas.height);

    // Draw Health Bar
    const maxH = player.maxHealth;
    const healthBarWidth = 200;
    const healthBarHeight = 20;
    const healthBarX = canvas.width / 2 - healthBarWidth / 2;
    const healthBarY = 10;

    if (gameMode !== 'boss') {
        // Background for health bar
        ctx.fillStyle = 'gray';
        ctx.fillRect(healthBarX, healthBarY, healthBarWidth, healthBarHeight);

        // Current health
        ctx.fillStyle = 'lime';
        ctx.fillRect(healthBarX, healthBarY, (playerHealth / maxH) * healthBarWidth, healthBarHeight);

        // Health bar border
        ctx.strokeStyle = 'black';
        ctx.strokeRect(healthBarX, healthBarY, healthBarWidth, healthBarHeight);
    }

    stars.forEach(s => s.update());
    player.update();

    if (countdown > 0) {
        countdown--;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#00d4ff';
        ctx.font = 'bold 100px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const seconds = Math.ceil(countdown / 60);
        ctx.fillText(seconds > 0 ? seconds : 'GO!', canvas.width / 2, canvas.height / 2);
        
        if (countdown === 0) {
            resetSpawnInterval(); // Start spawning enemies after countdown
        }
        return;
    }

    // Start incrementing survival time after countdown ends
    if (gameMode === 'boss') {
        survivalTime++;
        if (survivalTime % 60 === 0) updateUI(); // Update timer UI every second
    }

    // Shield timer management
    if (playerShielded) {
        shieldTimer--;
        if (shieldTimer <= 0) {
            playerShielded = false; // Deactivate shield
        }
    }

    // Automatic shooting logic
    if (!gameOver && !isLevelClearing) {
        if (player.shotCooldown <= 0) {
            player.shoot();
            // Weapon cooldown upgrade: base cooldown reduced by 1 frame per level
            const baseCooldown = WEAPONS[player.weaponType].cooldown;
            player.shotCooldown = Math.max(2, baseCooldown - (upgradeLevels.weapon * 2));
        }
    }

    projectiles.forEach((p, pi) => { p.update(); if (p.y < 0 || p.x < 0 || p.x > canvas.width) projectiles.splice(pi, 1); });

    weaponDrops.forEach((wd, wdi) => {
        wd.update();
        if (wd.y - wd.radius > canvas.height) { weaponDrops.splice(wdi, 1); return; }

        // 碰撞戰機
        const d = Math.hypot(player.x - wd.x, player.y - wd.y);
        if (d < player.radius + wd.radius) {
            player.weaponType = wd.type;
            // Weapon duration upgrade: base 600 + 120 per level
            player.weaponTimer = 600 + (upgradeLevels.weapon * 120); 
            weaponDrops.splice(wdi, 1);
            updateUI();
        }
    });

    // Update and draw enemy projectiles
    enemyProjectiles.forEach((ep, epi) => {
        ep.update();
        // Remove enemy projectile if it goes off screen
        if (ep.y > canvas.height || ep.x < 0 || ep.x > canvas.width) {
            enemyProjectiles.splice(epi, 1);
            return;
        }

        // Collision with player
        const d = Math.hypot(player.x - ep.x, player.y - ep.y);
        if (d < player.radius + ep.radius) {
            if (!playerShielded) { // Only take damage if not shielded
                playerHealth -= 10; // Player takes damage
                if (playerHealth <= 0) {
                    gameOver = true;
                }
            }
            enemyProjectiles.splice(epi, 1); // Remove projectile on hit
        }
    });

    // Update and draw coins, and check for player collision
    coins.forEach((coin, c_idx) => {
        coin.update();
        // Remove coin if it fades out or goes off screen
        if (coin.alpha <= 0 || coin.y - coin.radius > canvas.height) {
            coins.splice(c_idx, 1);
            return;
        }

        // Collision with player
        const d = Math.hypot(player.x - coin.x, player.y - coin.y);
        if (d < player.radius + coin.radius) {
            // Coin bonus upgrade: +20% coins per level
            const bonus = 1 + (upgradeLevels.coin * 0.2);
            const value = Math.round(coin.value * bonus);
            totalCoins += value;
            currentSessionCoins += value;
            saveData();
            updateUI();
            coins.splice(c_idx, 1); // Remove collected coin
        }
    });

    // Update and draw shields, and check for player collision
    shields.forEach((shield, s_idx) => {
        shield.update();
        // Remove shield if it goes off screen
        if (shield.y - shield.radius > canvas.height) {
            shields.splice(s_idx, 1);
            return;
        }

        // Collision with player
        const d = Math.hypot(player.x - shield.x, player.y - shield.y);
        if (d < player.radius + shield.radius) {
            playerShielded = true; // Activate shield
            // Shield duration upgrade: base 5s + 1s per level
            shieldTimer = (5 + upgradeLevels.shield) * 60; 
            shields.splice(s_idx, 1); // Remove collected shield
        }
    });

    enemies.forEach((e, ei) => {
        e.update();
        // Make enemy shoot
        e.shoot(); // Call enemy shoot method
        // 敵人落地
        if (e.y - e.radius > canvas.height) {
            if (gameMode === 'boss') gameOver = true; // Game ends if demon leaves screen in boss mode
            enemies.splice(ei, 1);
            return;
        }

        // 碰撞戰機
        const d = Math.hypot(player.x - e.x, player.y - e.y);
        if (d < player.radius + e.radius) {
            if (!playerShielded) { // Only take damage if not shielded
                playerHealth -= 10; // Player takes damage
                if (playerHealth <= 0) {
                    gameOver = true;
                }
            }
            enemies.splice(ei, 1);
            updateUI();
        }

        // 碰撞子彈
        projectiles.forEach((p, pi) => {
            if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius) {
                if (gameMode !== 'boss') {
                    // Spawn coins when an enemy is hit
                    for (let i = 0; i < 3; i++) { // Spawn 3 coins
                        coins.push(new Coin(e.x, e.y, 50)); // Each coin worth 50
                    }
                    totalCoins += 100; // Still give 100 for hitting an enemy
                    currentSessionCoins += 100;
                    saveData(); // Save totalCoins to localStorage
                    
                    enemies.splice(ei, 1); projectiles.splice(pi, 1); updateUI();
                    
                    // 檢查是否達成關卡目標
                    if (currentSessionCoins >= levelGoal && !isLevelClearing) {
                        isLevelClearing = true;
                        levelUpTimer = 120;
                        setTimeout(() => {
                            level++;
                            if (level > highScoreLevel) {
                                highScoreLevel = level;
                                saveData();
                            }
                            levelGoal += 500 + (level * 200);
                            isLevelClearing = false;
                            enemies = [];
                            resetSpawnInterval();
                            updateUI();
                        }, 2000);                    }
                } else {
                    // In boss mode, just destroy enemy
                    enemies.splice(ei, 1);
                    projectiles.splice(pi, 1);
                }
            }
        });
    });

    if (isLevelClearing) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle = '#ffff00'; ctx.font = 'bold 60px Arial'; ctx.textAlign = 'center';
        ctx.fillText('LEVEL CLEAR!', canvas.width/2, canvas.height/2);
        
        // 顯示下一關目標
        const nextLevel = level + 1;
        const nextGoal = levelGoal + 500 + (nextLevel * 200);
        ctx.font = 'bold 30px Arial';
        ctx.fillText(`下一關目標: ${nextGoal} 金幣`, canvas.width/2, canvas.height/2 + 60);
    }
}

// startGame is called from index.html manually
updateUI();