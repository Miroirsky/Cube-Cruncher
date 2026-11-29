window.CC = window.CC || {};

/**
 * Modular Impact & Scrape Particle System
 */
window.CC.ParticleSystem = class ParticleSystem {
    constructor() {
        this.particles = [];
        this.lastScrapeEmitTime = 0;
    }

    spawnImpact(worldX, worldY, impactSpeed, source = 'claw') {
        const intensity = Math.min(1.8, impactSpeed / 650);
        const sparkCount = Math.floor((source === 'ball' ? 18 : 14) * intensity) + 4;
        const chipCount = Math.floor(8 * intensity) + 2;
        const dustCount = Math.floor(7 * intensity) + 3;

        for (let i = 0; i < sparkCount; i++) {
            const angle = -Math.PI * (0.08 + Math.random() * 0.84);
            const speed = (140 + Math.random() * 440) * (0.65 + intensity * 0.55);
            this.addParticle({
                type: 'spark',
                x: worldX + (Math.random() - 0.5) * 18,
                y: worldY - 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 1.8 + Math.random() * 2.2,
                life: 0,
                maxLife: 0.24 + Math.random() * 0.32
            });
        }

        for (let i = 0; i < chipCount; i++) {
            const angle = -Math.PI * (0.15 + Math.random() * 0.70);
            const speed = (90 + Math.random() * 260) * (0.6 + intensity * 0.5);
            this.addParticle({
                type: 'chip',
                x: worldX + (Math.random() - 0.5) * 22,
                y: worldY - 3,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 3 + Math.random() * 4.5,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 14,
                life: 0,
                maxLife: 0.38 + Math.random() * 0.35
            });
        }

        for (let i = 0; i < dustCount; i++) {
            const dir = (i % 2 === 0 ? 1 : -1) * (0.4 + Math.random() * 0.8);
            this.addParticle({
                type: 'dust',
                x: worldX + dir * 10,
                y: worldY - 4 - Math.random() * 8,
                vx: dir * (55 + Math.random() * 140) * intensity,
                vy: -(18 + Math.random() * 55),
                size: 10 + Math.random() * 16,
                life: 0,
                maxLife: 0.42 + Math.random() * 0.38
            });
        }
    }

    spawnFracture(worldX, worldY, impactSpeed, shardCount = 3) {
        const intensity = Math.min(2.0, Math.max(0.45, impactSpeed / 700));
        const chipCount = Math.min(28, Math.floor(shardCount * 2.5 + 5 * intensity));
        const dustCount = Math.min(16, Math.floor(shardCount * 1.2 + 4 * intensity));

        for (let i = 0; i < chipCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (110 + Math.random() * 340) * (0.55 + intensity * 0.55);
            this.addParticle({
                type: 'chip',
                x: worldX + (Math.random() - 0.5) * 28,
                y: worldY + (Math.random() - 0.5) * 28,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 65,
                size: 3.5 + Math.random() * 5.5,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 18,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.42
            });
        }

        for (let i = 0; i < dustCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (45 + Math.random() * 145) * intensity;
            this.addParticle({
                type: 'dust',
                x: worldX + (Math.random() - 0.5) * 24,
                y: worldY + (Math.random() - 0.5) * 24,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 30,
                size: 12 + Math.random() * 18,
                life: 0,
                maxLife: 0.48 + Math.random() * 0.42
            });
        }
    }

    spawnScrape(worldX, worldY, scrapeSpeed, nowMs) {
        if (nowMs - this.lastScrapeEmitTime < 22) return;
        this.lastScrapeEmitTime = nowMs;

        const intensity = Math.min(1.5, scrapeSpeed / 400);
        const count = Math.random() < 0.7 ? 2 : 1;

        for (let i = 0; i < count; i++) {
            const angle = -Math.PI * (0.12 + Math.random() * 0.76);
            const speed = 90 + Math.random() * 230 * intensity;
            this.addParticle({
                type: 'spark',
                x: worldX + (Math.random() - 0.5) * 14,
                y: worldY - 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 1.5 + Math.random() * 1.8,
                life: 0,
                maxLife: 0.16 + Math.random() * 0.22
            });
        }

        if (Math.random() < 0.55) {
            this.addParticle({
                type: 'dust',
                x: worldX + (Math.random() - 0.5) * 12,
                y: worldY - 4,
                vx: (Math.random() - 0.5) * 70,
                vy: -(15 + Math.random() * 35),
                size: 7 + Math.random() * 10,
                life: 0,
                maxLife: 0.28 + Math.random() * 0.22
            });
        }
    }

    addParticle(p) {
        const VisualValues = window.CC.VisualValues;
        if (this.particles.length >= VisualValues.particles.maxCount) {
            this.particles.shift();
        }
        this.particles.push(p);
    }

    update(dt, groundY, leftWallX = -Infinity, rightWallX = Infinity, ceilingY = -Infinity) {
        const PhysicsValues = window.CC.PhysicsValues;
        const gravity = PhysicsValues.world.gravity * 0.72;

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                this.particles.splice(i, 1);
                continue;
            }

            if (p.type === 'spark' || p.type === 'chip') {
                p.vy += gravity * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;

                if (p.x <= leftWallX + 1) {
                    p.x = leftWallX + 1;
                    p.vx = Math.abs(p.vx) * (p.type === 'spark' ? 0.45 : 0.28);
                } else if (p.x >= rightWallX - 1) {
                    p.x = rightWallX - 1;
                    p.vx = -Math.abs(p.vx) * (p.type === 'spark' ? 0.45 : 0.28);
                }

                if (p.y <= ceilingY + 1) {
                    p.y = ceilingY + 1;
                    p.vy = Math.abs(p.vy) * (p.type === 'spark' ? 0.45 : 0.28);
                } else if (p.y >= groundY - 1) {
                    p.y = groundY - 1;
                    p.vy = -p.vy * (p.type === 'spark' ? 0.45 : 0.28);
                    p.vx *= 0.78;
                }
                if (p.type === 'chip') {
                    p.rot += p.vRot * dt;
                }
            } else if (p.type === 'dust') {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vx *= Math.pow(0.08, dt);
                p.vy *= Math.pow(0.25, dt);
                p.size += 26 * dt;
            }
        }
    }

    render(ctx, camera) {
        const VisualValues = window.CC.VisualValues;
        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;
        const pv = VisualValues.particles;

        ctx.save();
        for (const p of this.particles) {
            const t = p.life / p.maxLife;
            const alpha = 1.0 - t * t;
            const sx = p.x - camX;
            const sy = p.y - camY;

            if (p.type === 'dust') {
                ctx.globalAlpha = alpha * 0.36;
                ctx.fillStyle = pv.dustColor;
                ctx.beginPath();
                ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.type === 'chip') {
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.translate(sx, sy);
                ctx.rotate(p.rot);
                ctx.fillStyle = pv.chipColor;
                ctx.fillRect(-p.size * 0.5, -p.size * 0.4, p.size, p.size * 0.8);
                ctx.restore();
            } else if (p.type === 'spark') {
                ctx.globalAlpha = alpha;
                ctx.strokeStyle = pv.sparkColor;
                ctx.lineWidth = p.size;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(sx - p.vx * 0.028, sy - p.vy * 0.028);
                ctx.stroke();

                ctx.fillStyle = pv.sparkCoreColor;
                ctx.beginPath();
                ctx.arc(sx, sy, p.size * 0.55, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }
};
