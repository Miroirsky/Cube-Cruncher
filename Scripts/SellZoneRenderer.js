window.CC = window.CC || {};

/**
 * Left-Wall Extraction / Cash-In Zone Renderer & Minimal Cash/Tool HUD
 * Renders the industrial left-wall suction hopper, floor hazard zone,
 * animated dust extraction stream from the ball's glass chamber into the wall vent,
 * and floating cash popups when emptying stored stone dust.
 */
window.CC.SellZoneRenderer = class SellZoneRenderer {
    constructor() {
        this.timeAcc = 0;
        this.streamParticles = [];
        this.cashPopups = [];
        this.pendingPopupCash = 0;
        this.popupAccumTimer = 0;
    }

    onCashEarned(amount, ballX, ballY) {
        this.pendingPopupCash += amount;
        this.lastBallX = ballX;
        this.lastBallY = ballY;
    }

    update(dt, physicsState) {
        this.timeAcc += dt;

        // Batch rapid per-substep cash drains into crisp readable +$X.XX floating popups
        if (this.pendingPopupCash > 0.001) {
            this.popupAccumTimer += dt;
            if (this.popupAccumTimer >= 0.22 || !physicsState.storage.draining) {
                this.cashPopups.push({
                    x: (this.lastBallX || physicsState.ball.x) + (Math.random() - 0.5) * 26,
                    y: (this.lastBallY || physicsState.ball.y) - physicsState.ball.radius - 12,
                    vy: -65,
                    text: `+$${this.pendingPopupCash.toFixed(2)}`,
                    life: 0,
                    maxLife: 1.05
                });
                this.pendingPopupCash = 0;
                this.popupAccumTimer = 0;
            }
        }

        // Spawn visual stone-dust suction stream particles flying from ball into the left-wall vent
        const sz = physicsState.sellZone;
        if (sz && sz.active && physicsState.storage && physicsState.storage.draining) {
            const ventX = physicsState.leftWallX + 26;
            const ventY = physicsState.groundY - 92;
            const spawnCount = 3;
            for (let i = 0; i < spawnCount; i++) {
                this.streamParticles.push({
                    t: 0,
                    speed: 2.4 + Math.random() * 1.4,
                    startX: physicsState.ball.x + (Math.random() - 0.5) * 24,
                    startY: physicsState.ball.y + (Math.random() - 0.5) * 24,
                    ctrlY: (physicsState.ball.y + ventY) * 0.5 + (Math.random() - 0.5) * 75,
                    endX: ventX,
                    endY: ventY + (Math.random() - 0.5) * 44,
                    size: 3.2 + Math.random() * 3.8,
                    shade: Math.random()
                });
            }
        }

        for (let i = this.streamParticles.length - 1; i >= 0; i--) {
            const sp = this.streamParticles[i];
            sp.t += sp.speed * dt;
            if (sp.t >= 1.0) {
                this.streamParticles.splice(i, 1);
            }
        }

        for (let i = this.cashPopups.length - 1; i >= 0; i--) {
            const pop = this.cashPopups[i];
            pop.life += dt;
            pop.y += pop.vy * dt;
            pop.vy *= Math.pow(0.2, dt);
            if (pop.life >= pop.maxLife) {
                this.cashPopups.splice(i, 1);
            }
        }
    }

    renderZone(ctx, physicsState, camera) {
        const sz = physicsState.sellZone;
        if (!sz) return;

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        const wallX = physicsState.leftWallX - camX;
        const groundY = physicsState.groundY - camY;
        const zoneW = sz.width;
        const zoneH = sz.height;

        if (wallX + zoneW < -80 || wallX > ctx.canvas.width + 80) return;

        const active = sz.active;
        const pull = sz.pullIntensity || 0;
        const t = this.timeAcc;

        ctx.save();

        // 1. Subtle glowing extraction zone field along the left wall
        const fieldGrad = ctx.createLinearGradient(wallX, 0, wallX + zoneW, 0);
        if (active) {
            fieldGrad.addColorStop(0.0, `rgba(34, 197, 94, ${(0.20 + pull * 0.14).toFixed(3)})`);
            fieldGrad.addColorStop(0.6, `rgba(56, 189, 248, ${(0.07 + pull * 0.08).toFixed(3)})`);
            fieldGrad.addColorStop(1.0, 'rgba(34, 197, 94, 0.0)');
        } else {
            fieldGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0.10)');
            fieldGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.03)');
            fieldGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
        }
        ctx.fillStyle = fieldGrad;
        ctx.fillRect(wallX, groundY - zoneH, zoneW, zoneH);

        // Dashed vertical zone boundary marker
        ctx.strokeStyle = active ? 'rgba(74, 222, 128, 0.55)' : 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(wallX + zoneW, groundY - zoneH);
        ctx.lineTo(wallX + zoneW, groundY);
        ctx.stroke();
        ctx.setLineDash([]);

        // 2. Floor hazard stripe bar marking the drop-off zone
        ctx.save();
        ctx.beginPath();
        ctx.rect(wallX, groundY - 8, zoneW, 8);
        ctx.clip();
        ctx.fillStyle = '#14171c';
        ctx.fillRect(wallX, groundY - 8, zoneW, 8);
        ctx.fillStyle = active ? '#22c55e' : '#f5a623';
        for (let sx = -16; sx < zoneW + 24; sx += 24) {
            ctx.beginPath();
            ctx.moveTo(wallX + sx, groundY);
            ctx.lineTo(wallX + sx + 12, groundY);
            ctx.lineTo(wallX + sx + 20, groundY - 8);
            ctx.lineTo(wallX + sx + 8, groundY - 8);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // 3. Heavy armored extraction intake hopper mounted on the left wall
        const ventCenterY = groundY - 92;
        const housingW = 34;
        const housingH = 148;
        const housingTop = ventCenterY - housingH * 0.5;

        const metalGrad = ctx.createLinearGradient(wallX, housingTop, wallX + housingW, housingTop);
        metalGrad.addColorStop(0.0, '#0f141c');
        metalGrad.addColorStop(0.45, '#334155');
        metalGrad.addColorStop(0.75, '#64748b');
        metalGrad.addColorStop(1.0, '#1e293b');

        ctx.fillStyle = metalGrad;
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wallX, housingTop - 10);
        ctx.lineTo(wallX + housingW - 6, housingTop);
        ctx.lineTo(wallX + housingW, housingTop + 8);
        ctx.lineTo(wallX + housingW, housingTop + housingH - 8);
        ctx.lineTo(wallX + housingW - 6, housingTop + housingH);
        ctx.lineTo(wallX, housingTop + housingH + 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark recessed intake vent cavity with horizontal steel louvers
        const cavityTop = ventCenterY - 52;
        const cavityH = 104;
        ctx.fillStyle = '#05070a';
        ctx.fillRect(wallX + 10, cavityTop, housingW - 10, cavityH);

        // Glowing interior extraction light behind louvers
        const glowCol = active ? '#22c55e' : '#38bdf8';
        ctx.fillStyle = active ? `rgba(34, 197, 94, ${(0.35 + Math.sin(t * 14) * 0.12).toFixed(3)})` : 'rgba(56, 189, 248, 0.16)';
        ctx.fillRect(wallX + 12, cavityTop + 4, housingW - 14, cavityH - 8);

        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.2;
        for (let ly = cavityTop + 12; ly < cavityTop + cavityH - 6; ly += 14) {
            ctx.beginPath();
            ctx.moveTo(wallX + 12, ly);
            ctx.lineTo(wallX + housingW - 2, ly - 3);
            ctx.stroke();
        }

        // Top & bottom status beacon LEDs
        ctx.fillStyle = glowCol;
        ctx.shadowColor = glowCol;
        ctx.shadowBlur = active ? 12 : 5;
        ctx.beginPath();
        ctx.arc(wallX + 18, housingTop + 10, 4.2, 0, Math.PI * 2);
        ctx.arc(wallX + 18, housingTop + housingH - 10, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Animated inward suction chevrons when active
        if (active) {
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
            ctx.lineWidth = 2.5;
            ctx.lineCap = 'round';
            for (let i = 0; i < 3; i++) {
                const phase = (t * 2.4 + i / 3) % 1.0;
                const cx = wallX + housingW + 18 + (1.0 - phase) * (zoneW - housingW - 36);
                const alpha = Math.sin(phase * Math.PI) * 0.75;
                ctx.strokeStyle = `rgba(74, 222, 128, ${alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.moveTo(cx + 10, ventCenterY - 14);
                ctx.lineTo(cx, ventCenterY);
                ctx.lineTo(cx + 10, ventCenterY + 14);
                ctx.stroke();
            }
        }

        ctx.restore();
    }

    renderEffects(ctx, camera) {
        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        ctx.save();

        // 1. Stone dust stream particles sucked from ball glass chamber into left-wall hopper
        for (let i = 0; i < this.streamParticles.length; i++) {
            const sp = this.streamParticles[i];
            const u = sp.t;
            const inv = 1.0 - u;
            const midX = (sp.startX + sp.endX) * 0.5;
            const wx = inv * inv * sp.startX + 2 * inv * u * midX + u * u * sp.endX;
            const wy = inv * inv * sp.startY + 2 * inv * u * sp.ctrlY + u * u * sp.endY;

            const sx = wx - camX;
            const sy = wy - camY;
            const r = sp.size * (1.0 - u * 0.4);

            ctx.fillStyle = sp.shade > 0.5 ? 'rgba(182, 170, 148, 0.92)' : 'rgba(116, 108, 96, 0.92)';
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // 2. Floating +$X.XX cash popups
        ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        for (let i = 0; i < this.cashPopups.length; i++) {
            const pop = this.cashPopups[i];
            const alpha = Math.max(0, 1.0 - Math.pow(pop.life / pop.maxLife, 1.8));
            const sx = pop.x - camX;
            const sy = pop.y - camY;

            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#090b0f';
            ctx.fillText(pop.text, sx + 1.5, sy + 1.5);
            ctx.fillStyle = '#4ade80';
            ctx.fillText(pop.text, sx, sy);
        }

        ctx.restore();
    }

    /**
     * Minimal Cash & Tool indicator in the top-left corner (only what's needed for cash & 1/2 tool feedback).
     */
    renderMinimalHud(ctx, physicsState) {
        const GameValues = window.CC.GameValues;
        const cash = (GameValues && GameValues.currency && GameValues.currency.cash) || 0;
        const tool = physicsState.activeTool || 'hand';

        ctx.save();

        // Cash readout pill
        const padX = 18;
        const padY = 18;
        ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(padX, padY, 132, 38, 8);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`$${cash.toFixed(2)}`, padX + 14, padY + 19.5);

        // Minimal [1] Hand / [2] Vacuum selector pill
        const toolY = padY + 46;
        ctx.fillStyle = 'rgba(12, 16, 22, 0.65)';
        ctx.beginPath();
        ctx.roundRect(padX, toolY, 162, 28, 7);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = tool === 'hand' ? '#f8fafc' : '#64748b';
        ctx.fillText('[1] Hand', padX + 12, toolY + 14.5);

        ctx.fillStyle = tool === 'vacuum' ? '#38bdf8' : '#64748b';
        ctx.fillText('[2] Vacuum', padX + 82, toolY + 14.5);

        ctx.restore();
    }
};
