window.CC = window.CC || {};

/**
 * High-Viscosity Granular Stone Dust Fluid Simulation (2D Spatial-Hash SPH)
 * Pulverized small stone shards turn into heavy, viscous stone-dust fluid blobs
 * that pile, slump, flow slowly, interact with the wrecking ball, and can be
 * sucked up by the player's vacuum nozzle into the ball's glass storage hopper.
 */
window.CC.DustFluidSystem = class DustFluidSystem {
    constructor() {
        this.particles = [];
        this.grid = new Map();
    }

    /**
     * Spawns viscous stone dust blobs from a destroyed small stone shard,
     * preserving its exact proportional cash value (1 full 200x200 cube = $10.00).
     */
    spawnFromShard(shard, impactWorldX, impactWorldY, impactSpeed) {
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const CrunchValues = window.CC.CrunchValues;
        const cfg = PhysicsValues.dust || {};
        const econ = GameValues.economy || { cubeTotalCashValue: 10.0, fullCubeArea: 40000 };

        const shardArea = Math.max(100, shard.area || 1000);
        const unitArea = 100 * 100; // 1 rock unit = 100x100px
        const totalCashValue = (CrunchValues && CrunchValues.rockValues !== undefined)
            ? (shardArea / unitArea) * CrunchValues.rockValues
            : (shardArea / Math.max(1, econ.fullCubeArea)) * econ.cubeTotalCashValue;

        const areaPerP = cfg.areaPerParticle || 185;
        let count = Math.round(shardArea / areaPerP);
        count = Math.max(cfg.minParticlesPerShard || 6, Math.min(cfg.maxParticlesPerShard || 34, count));

        const maxTotal = cfg.maxTotalParticles || 460;
        if (this.particles.length + count > maxTotal) {
            // Merge oldest particles' value into neighbors rather than losing economy value, or trim oldest
            const excess = (this.particles.length + count) - maxTotal;
            let removedArea = 0;
            let removedCash = 0;
            for (let i = 0; i < excess && this.particles.length > 0; i++) {
                const old = this.particles.shift();
                removedArea += old.areaValue;
                removedCash += old.cashValue;
            }
            if (this.particles.length > 0 && removedCash > 0) {
                const share = Math.min(10, this.particles.length);
                for (let i = 0; i < share; i++) {
                    this.particles[i].areaValue += removedArea / share;
                    this.particles[i].cashValue += removedCash / share;
                }
            }
        }

        const areaEach = shardArea / count;
        const cashEach = totalCashValue / count;
        const baseR = cfg.particleRadius || 6.5;
        const spreadR = Math.max(10, (shard.boundRadius || 24) * 0.65);

        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const dist = Math.sqrt(Math.random()) * spreadR;
            const px = shard.x + Math.cos(ang) * dist;
            const py = shard.y + Math.sin(ang) * dist;

            // Gentle outward burst from impact point + inherited shard velocity
            const dx = px - impactWorldX;
            const dy = py - impactWorldY;
            const dLen = Math.hypot(dx, dy) || 1;
            const burst = Math.min(260, impactSpeed * 0.22) * (0.4 + Math.random() * 0.8);

            this.particles.push({
                x: px,
                y: py,
                vx: (shard.vx || 0) * 0.55 + (dx / dLen) * burst + (Math.random() - 0.5) * 90,
                vy: (shard.vy || 0) * 0.55 + (dy / dLen) * burst - 35 - Math.random() * 55,
                radius: baseR * (0.85 + Math.random() * 0.3),
                density: 0,
                areaValue: areaEach,
                cashValue: cashEach,
                shade: Math.random(),
                suckedRatio: 0
            });
        }
    }

    update(dt, physicsState) {
        const n = this.particles.length;
        if (n === 0 || !physicsState) return;

        const PhysicsValues = window.CC.PhysicsValues;
        const cfg = PhysicsValues.dust || {};
        const vacCfg = PhysicsValues.vacuum || {};
        const gravity = (PhysicsValues.world.gravity || 1850) * 0.82;

        const h = cfg.interactionRadius || 18.0;
        const hSq = h * h;
        const restDensity = cfg.restDensity || 1.85;
        const stiffness = cfg.pressureStiffness || 620.0;
        const viscosity = cfg.viscosity || 0.42;
        const cohesion = cfg.cohesion || 18.0;
        const floorFriction = cfg.floorFriction || 0.84;
        const ballPush = cfg.ballPushStrength || 0.85;

        const clampedDt = Math.min(dt, 0.025);
        const subSteps = 2;
        const subDt = clampedDt / subSteps;

        const groundY = physicsState.groundY;
        const ceilingY = physicsState.ceilingY;
        const leftWallX = physicsState.leftWallX;
        const rightWallX = physicsState.rightWallX;
        const ball = physicsState.ball;
        const hand = physicsState.hand;

        const vacuumActive = physicsState.activeTool === 'vacuum' &&
            physicsState.isClenching &&
            physicsState.storage &&
            physicsState.storage.area < (vacCfg.storageCapacityArea || 40000) - 1;

        const vacRange = vacCfg.suctionRange || 210;
        const vacRangeSq = vacRange * vacRange;
        const vacConeCos = vacCfg.suctionConeCos !== undefined ? vacCfg.suctionConeCos : 0.45;
        const vacForce = vacCfg.suctionForce || 3400;
        const captureR = vacCfg.captureRadius || 28;
        const captureRSq = captureR * captureR;
        const nozzleDirX = Math.cos(hand.angle);
        const nozzleDirY = Math.sin(hand.angle);

        for (let step = 0; step < subSteps; step++) {
            const count = this.particles.length;
            if (count === 0) break;

            // 1. Rebuild spatial hash grid
            this.grid.clear();
            const invH = 1.0 / h;
            for (let i = 0; i < count; i++) {
                const p = this.particles[i];
                const gx = Math.floor(p.x * invH);
                const gy = Math.floor(p.y * invH);
                const key = ((gx + 32768) << 16) ^ (gy + 32768);
                let bucket = this.grid.get(key);
                if (!bucket) {
                    bucket = [];
                    this.grid.set(key, bucket);
                }
                bucket.push(i);
                p.density = 1.0;
            }

            // 2. Compute local fluid density
            for (let i = 0; i < count; i++) {
                const p = this.particles[i];
                const gx = Math.floor(p.x * invH);
                const gy = Math.floor(p.y * invH);

                for (let ox = -1; ox <= 1; ox++) {
                    for (let oy = -1; oy <= 1; oy++) {
                        const key = ((gx + ox + 32768) << 16) ^ (gy + oy + 32768);
                        const bucket = this.grid.get(key);
                        if (!bucket) continue;

                        for (let b = 0; b < bucket.length; b++) {
                            const j = bucket[b];
                            if (j <= i) continue;
                            const q = this.particles[j];
                            const dx = q.x - p.x;
                            const dy = q.y - p.y;
                            const dSq = dx * dx + dy * dy;
                            if (dSq < hSq) {
                                const d = Math.sqrt(dSq);
                                const w = 1.0 - d * invH;
                                const w2 = w * w;
                                p.density += w2;
                                q.density += w2;
                            }
                        }
                    }
                }
            }

            // 3. Apply pressure, high-viscosity damping, and cohesion between neighbors
            for (let i = 0; i < count; i++) {
                const p = this.particles[i];
                const gx = Math.floor(p.x * invH);
                const gy = Math.floor(p.y * invH);

                for (let ox = -1; ox <= 1; ox++) {
                    for (let oy = -1; oy <= 1; oy++) {
                        const key = ((gx + ox + 32768) << 16) ^ (gy + oy + 32768);
                        const bucket = this.grid.get(key);
                        if (!bucket) continue;

                        for (let b = 0; b < bucket.length; b++) {
                            const j = bucket[b];
                            if (j <= i) continue;
                            const q = this.particles[j];
                            const dx = q.x - p.x;
                            const dy = q.y - p.y;
                            const dSq = dx * dx + dy * dy;
                            if (dSq < hSq && dSq > 1e-5) {
                                const d = Math.sqrt(dSq);
                                const invD = 1.0 / d;
                                const nx = dx * invD;
                                const ny = dy * invD;
                                const w = 1.0 - d * invH;

                                // Soft pressure repulsion (incompressibility)
                                const avgDensity = 0.5 * (p.density + q.density);
                                const pressure = Math.max(0, avgDensity - restDensity) * stiffness;
                                // Extra short-range granular spacing so particles stack into mounds
                                const minSep = (p.radius + q.radius) * 0.82;
                                const overlapForce = d < minSep ? ((minSep - d) / minSep) * stiffness * 1.45 : 0;
                                // Gentle cohesion at mid-range so viscous stone slurry clumps nicely
                                const cohForce = (d > minSep && d < h * 0.88) ? -cohesion * w : 0;

                                const totalForce = (pressure * w + overlapForce + cohForce) * subDt;
                                p.vx -= nx * totalForce;
                                p.vy -= ny * totalForce;
                                q.vx += nx * totalForce;
                                q.vy += ny * totalForce;

                                // High viscosity: blend relative velocities strongly
                                const viscAlpha = Math.min(0.45, viscosity * w * subDt * 24.0);
                                const dvx = (q.vx - p.vx) * viscAlpha;
                                const dvy = (q.vy - p.vy) * viscAlpha;
                                p.vx += dvx;
                                p.vy += dvy;
                                q.vx -= dvx;
                                q.vy -= dvy;
                            }
                        }
                    }
                }
            }

            // 4. Integrate gravity, vacuum suction, ball interaction, and room bounds
            const airDamp = Math.pow(0.92, subDt * 60);
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.vy += gravity * subDt;
                p.suckedRatio *= 0.82;

                // Vacuum suction cone from nozzle tip
                if (vacuumActive) {
                    const toNozzleX = hand.x - p.x;
                    const toNozzleY = hand.y - p.y;
                    const distSq = toNozzleX * toNozzleX + toNozzleY * toNozzleY;

                    if (distSq <= captureRSq) {
                        // Sucked into the player's ball glass storage!
                        const cap = vacCfg.storageCapacityArea || 40000;
                        const spaceLeft = cap - physicsState.storage.area;
                        if (spaceLeft > 0.5) {
                            physicsState.storage.area = Math.min(cap, physicsState.storage.area + p.areaValue);
                            physicsState.storage.cash += p.cashValue;
                            physicsState.storage.suctionPulse = 1.0;
                            this.particles.splice(i, 1);
                            continue;
                        }
                    } else if (distSq < vacRangeSq) {
                        const dist = Math.sqrt(distSq);
                        const dirFromNozzleX = -toNozzleX / dist;
                        const dirFromNozzleY = -toNozzleY / dist;
                        const coneDot = dirFromNozzleX * nozzleDirX + dirFromNozzleY * nozzleDirY;

                        if (coneDot >= vacConeCos || dist < captureR * 2.4) {
                            const falloff = 1.0 - dist / vacRange;
                            const pull = vacForce * (0.45 + 1.25 * falloff * falloff);
                            const pullNx = toNozzleX / dist;
                            const pullNy = toNozzleY / dist;

                            // Pull directly toward nozzle mouth + cancel gravity + subtle inward vortex
                            p.vx += pullNx * pull * subDt;
                            p.vy += (pullNy * pull - gravity * (0.65 + 0.35 * falloff)) * subDt;
                            p.suckedRatio = Math.min(1.0, falloff * 1.4);
                        }
                    }
                }

                p.vx *= airDamp;
                p.vy *= airDamp;

                // Clamp max dust speed for stability
                const spdSq = p.vx * p.vx + p.vy * p.vy;
                if (spdSq > 1600 * 1600) {
                    const s = 1600 / Math.sqrt(spdSq);
                    p.vx *= s;
                    p.vy *= s;
                }

                p.x += p.vx * subDt;
                p.y += p.vy * subDt;

                // Wrecking ball collision (pushes/splashes dust piles)
                const bdx = p.x - ball.x;
                const bdy = p.y - ball.y;
                const minBallDist = ball.radius + p.radius * 0.7;
                const bDistSq = bdx * bdx + bdy * bdy;
                if (bDistSq < minBallDist * minBallDist && bDistSq > 1e-4) {
                    const bDist = Math.sqrt(bDistSq);
                    const bnx = bdx / bDist;
                    const bny = bdy / bDist;
                    const overlap = minBallDist - bDist;
                    p.x += bnx * overlap;
                    p.y += bny * overlap;
                    const relVn = (p.vx - ball.vx) * bnx + (p.vy - ball.vy) * bny;
                    if (relVn < 0) {
                        p.vx -= bnx * relVn * (1.0 + ballPush * 0.25);
                        p.vy -= bny * relVn * (1.0 + ballPush * 0.25);
                    }
                }

                // Room bounds with heavy viscous floor friction
                const r = p.radius * 0.8;
                if (p.y > groundY - r) {
                    p.y = groundY - r;
                    if (p.vy > 0) p.vy *= -0.05;
                    p.vx *= Math.pow(1.0 - floorFriction, subDt * 18.0);
                } else if (p.y < ceilingY + r) {
                    p.y = ceilingY + r;
                    if (p.vy < 0) p.vy *= -0.1;
                }

                if (p.x < leftWallX + r) {
                    p.x = leftWallX + r;
                    if (p.vx < 0) p.vx *= -0.1;
                    p.vy *= 0.92;
                } else if (p.x > rightWallX - r) {
                    p.x = rightWallX - r;
                    if (p.vx > 0) p.vx *= -0.1;
                    p.vy *= 0.92;
                }
            }
        }
    }

    /**
     * Renders the viscous stone dust fluid blobs in 3 cohesive layers:
     * merged dark slurry base, warm stone core, and sunlit mineral grain flecks.
     */
    render(ctx, camera) {
        const n = this.particles.length;
        if (n === 0) return;

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;
        const vw = ctx.canvas.width;
        const vh = ctx.canvas.height;

        ctx.save();

        // Pass 1: Merged dark stone-slurry base halo (makes nearby blobs look like thick cohesive fluid)
        ctx.fillStyle = 'rgba(42, 39, 34, 0.88)';
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const p = this.particles[i];
            const sx = p.x - camX;
            const sy = p.y - camY;
            if (sx < -24 || sx > vw + 24 || sy < -24 || sy > vh + 24) continue;
            const r = p.radius * 1.28;
            ctx.moveTo(sx + r, sy);
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
        }
        ctx.fill();

        // Pass 2: Warm slate-stone midtone body
        ctx.fillStyle = 'rgba(116, 108, 96, 0.95)';
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const p = this.particles[i];
            const sx = p.x - camX;
            const sy = p.y - camY;
            if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;
            const r = p.radius * 0.94;
            ctx.moveTo(sx + r, sy - 0.5);
            ctx.arc(sx, sy - 0.5, r, 0, Math.PI * 2);
        }
        ctx.fill();

        // Pass 3: Sunlit mineral grain highlights & subtle cyan sheen while being vacuumed
        for (let i = 0; i < n; i++) {
            const p = this.particles[i];
            const sx = p.x - camX;
            const sy = p.y - camY;
            if (sx < -16 || sx > vw + 16 || sy < -16 || sy > vh + 16) continue;

            ctx.fillStyle = p.suckedRatio > 0.25
                ? `rgba(186, 230, 253, ${0.35 + p.suckedRatio * 0.45})`
                : (p.shade > 0.5 ? 'rgba(182, 170, 148, 0.72)' : 'rgba(72, 66, 58, 0.65)');
            ctx.beginPath();
            ctx.arc(sx - p.radius * 0.24, sy - p.radius * 0.28, p.radius * 0.36, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }
};
