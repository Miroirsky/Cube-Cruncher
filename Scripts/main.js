window.CC = window.CC || {};

/**
 * Cube Cruncher — Main Application Orchestrator
 */
class CubeCruncherApp {
    constructor() {
        const {
            PhysicsValues,
            PhysicsEngine,
            ShaderRenderer,
            BlockRenderer,
            DispenserRenderer,
            SellZoneRenderer,
            DustFluidSystem,
            ArmClawRenderer,
            ParticleSystem,
            InputController
        } = window.CC;

        this.glCanvas = document.getElementById('gl-canvas');
        this.overlayCanvas = document.getElementById('overlay-canvas');
        this.overlayCtx = this.overlayCanvas.getContext('2d');

        this.camera = {
            x: 0,
            y: 0,
            shakeX: 0,
            shakeY: 0,
            shakeIntensity: 0
        };

        this.particles = new ParticleSystem();
        this.dustFluid = new DustFluidSystem();
        this.shaderRenderer = new ShaderRenderer(this.glCanvas);
        this.blockRenderer = new BlockRenderer();
        this.dispenserRenderer = new DispenserRenderer();
        this.sellZoneRenderer = new SellZoneRenderer();
        this.armRenderer = new ArmClawRenderer();
        this.input = new InputController(document.body);

        this.physics = new PhysicsEngine(window.innerWidth, window.innerHeight, {
            onImpact: (worldX, worldY, speed, source) => {
                const normPower = Math.min(1.5, speed / 550);
                this.shaderRenderer.triggerImpact(worldX, worldY, normPower);

                this.particles.spawnImpact(worldX, worldY, speed, source);

                const shakeAdd = Math.min(
                    PhysicsValues.feedback.maxCameraShake,
                    speed * PhysicsValues.feedback.cameraShakeMultiplier
                );
                this.camera.shakeIntensity = Math.min(
                    PhysicsValues.feedback.maxCameraShake,
                    this.camera.shakeIntensity + shakeAdd
                );
            },
            onScrape: (worldX, worldY, speed) => {
                this.particles.spawnScrape(worldX, worldY, speed, performance.now());
            },
            onFracture: (worldX, worldY, speed, shardCount, source) => {
                const normPower = Math.min(1.6, speed / 520);
                this.shaderRenderer.triggerImpact(worldX, worldY, normPower);
                this.particles.spawnFracture(worldX, worldY, speed, shardCount);

                const shakeAdd = Math.min(
                    PhysicsValues.feedback.maxCameraShake,
                    speed * PhysicsValues.feedback.cameraShakeMultiplier * 1.15
                );
                this.camera.shakeIntensity = Math.min(
                    PhysicsValues.feedback.maxCameraShake,
                    this.camera.shakeIntensity + shakeAdd
                );
            },
            onPulverize: (shard, worldX, worldY, speed) => {
                this.dustFluid.spawnFromShard(shard, worldX, worldY, speed);
                this.particles.spawnFracture(worldX, worldY, speed, 2);
                const shakeAdd = Math.min(
                    PhysicsValues.feedback.maxCameraShake * 0.6,
                    speed * PhysicsValues.feedback.cameraShakeMultiplier * 0.7
                );
                this.camera.shakeIntensity = Math.min(
                    PhysicsValues.feedback.maxCameraShake,
                    this.camera.shakeIntensity + shakeAdd
                );
            },
            onCashEarned: (amount) => {
                this.sellZoneRenderer.onCashEarned(amount, this.physics.ball.x, this.physics.ball.y);
            }
        });

        this.handleResize();
        const camCfg = (PhysicsValues && PhysicsValues.camera) || {};
        const vOffsetRatio = camCfg.verticalOffsetRatio !== undefined ? camCfg.verticalOffsetRatio : 0.56;
        this.camera.x = this.physics.ball.x - window.innerWidth * 0.5;
        this.camera.y = this.physics.ball.y - window.innerHeight * vOffsetRatio;
        window.addEventListener('resize', () => this.handleResize());

        this.lastTimeMs = performance.now();
        requestAnimationFrame((now) => this.loop(now));
    }

    handleResize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.overlayCanvas.width = w;
        this.overlayCanvas.height = h;
        this.shaderRenderer.resize(w, h);
        this.physics.resize(w, h);
    }

    setRoomWidth(widthPx) {
        this.physics.setRoomWidth(widthPx);
    }

    setRoomHeight(heightPx) {
        this.physics.setRoomHeight(heightPx);
    }

    updateCamera(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        const camCfg = (PhysicsValues && PhysicsValues.camera) || {};
        const speedX = camCfg.followSpeedX !== undefined ? camCfg.followSpeedX : 6.5;
        const speedY = camCfg.followSpeedY !== undefined ? camCfg.followSpeedY : 6.5;
        const vOffsetRatio = camCfg.verticalOffsetRatio !== undefined ? camCfg.verticalOffsetRatio : 0.56;

        const targetCamX = this.physics.ball.x - window.innerWidth * 0.5;
        const targetCamY = this.physics.ball.y - window.innerHeight * vOffsetRatio;

        const followBlendX = 1.0 - Math.exp(-speedX * dt);
        const followBlendY = 1.0 - Math.exp(-speedY * dt);
        this.camera.x += (targetCamX - this.camera.x) * followBlendX;
        this.camera.y += (targetCamY - this.camera.y) * followBlendY;

        if (this.camera.shakeIntensity > 0.05) {
            this.camera.shakeX = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
            this.camera.shakeY = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
            this.camera.shakeIntensity *= Math.pow(0.002, dt);
        } else {
            this.camera.shakeX = 0;
            this.camera.shakeY = 0;
            this.camera.shakeIntensity = 0;
        }
    }

    loop(nowMs) {
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
        this.lastTimeMs = nowMs;
        const timeSeconds = nowMs / 1000;

        const worldMouseX = this.input.screenX + this.camera.x;
        const worldMouseY = this.input.screenY + this.camera.y;

        this.physics.setCursorWorldTarget(worldMouseX, worldMouseY);
        this.physics.setActiveTool(this.input.activeTool);
        this.physics.setClenching(this.input.isMouseDown);

        this.physics.update(dt);
        this.dustFluid.update(dt, this.physics);
        this.sellZoneRenderer.update(dt, this.physics);
        this.updateCamera(dt);
        this.particles.update(
            dt,
            this.physics.groundY,
            this.physics.leftWallX,
            this.physics.rightWallX,
            this.physics.ceilingY
        );

        // Render Pass 1: Crisp 2D Mechanical Telescoping Piston Arm & Claw/Vacuum Nozzle onto overlayCanvas first
        // so ShaderRenderer can capture the exact piston silhouette and details for the glass reflection
        this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
        this.armRenderer.render(this.overlayCtx, dt, this.physics, this.camera);

        // Render Pass 2 & 3: WebGL Concrete Ground/Roof + Glass Reflections + Stone Cubes/Shards Shader + 3D Spinning Wrecking Ball with Glass Dust Hopper
        this.shaderRenderer.render(dt, timeSeconds, this.physics, this.camera, this.overlayCanvas);

        // Render Pass 4: Left-Wall Sell Zone, Wall Lever, Roof Pipe & Viscous Stone Dust Fluid (behind piston arm via destination-over), then Stream Effects, Impact Particles & Cash HUD on top
        this.overlayCtx.globalCompositeOperation = 'destination-over';
        this.dustFluid.render(this.overlayCtx, this.camera);
        this.sellZoneRenderer.renderZone(this.overlayCtx, this.physics, this.camera);
        this.dispenserRenderer.renderForeground(this.overlayCtx, this.physics, this.camera);
        this.overlayCtx.globalCompositeOperation = 'source-over';
        this.sellZoneRenderer.renderEffects(this.overlayCtx, this.camera);
        this.particles.render(this.overlayCtx, this.camera);
        this.sellZoneRenderer.renderMinimalHud(this.overlayCtx, this.physics);

        requestAnimationFrame((nextNow) => this.loop(nextNow));
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.cubeCruncher = new CubeCruncherApp();
});
