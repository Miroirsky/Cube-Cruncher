window.CC = window.CC || {};

/**
 * Stylized Heavy-Metal Telescoping Hydraulic Piston-Arm & Mechanical Claw Renderer
 * Uses multi-stop anisotropic chrome reflection gradients, chamfered armor plates,
 * machined brass wiper glands, dual stabilizer struts, and crisp industrial silhouettes.
 */
window.CC.ArmClawRenderer = class ArmClawRenderer {
    constructor() {
        this.plantedWeight = 0;
        this.crunchWeight = 0;
        this.wristAngle = 0;
        this.timeAcc = 0;
    }

    updateAnimation(dt, physicsState) {
        this.timeAcc += dt;

        const grabbingBlock = physicsState.handPlanted && (
            physicsState.plantedSurface === 'block' || physicsState.plantedSurface === 'lever'
        );
        const targetPlanted = (physicsState.handPlanted && !grabbingBlock) ? 1.0 : 0.0;
        const targetCrunch = ((physicsState.isClenching && !physicsState.handPlanted) || grabbingBlock) ? 1.0 : 0.0;

        const speed = 18.0;
        const blend = 1.0 - Math.exp(-speed * dt);

        this.plantedWeight += (targetPlanted - this.plantedWeight) * blend;
        this.crunchWeight += (targetCrunch - this.crunchWeight) * blend;

        const armAngle = physicsState.hand.angle;
        let plantedPalmAngle = Math.PI * 0.5;
        if (physicsState.plantedSurface === 'leftWall') {
            plantedPalmAngle = Math.PI;
        } else if (physicsState.plantedSurface === 'rightWall') {
            plantedPalmAngle = 0;
        } else if (physicsState.plantedSurface === 'ceiling') {
            plantedPalmAngle = -Math.PI * 0.5;
        } else if (physicsState.plantedSurface === 'block' || physicsState.plantedSurface === 'lever') {
            plantedPalmAngle = physicsState.plantedSurfaceAngle !== undefined
                ? physicsState.plantedSurfaceAngle
                : armAngle;
        }

        let deltaAngle = plantedPalmAngle - armAngle;
        while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;

        this.wristAngle = armAngle + deltaAngle * (this.plantedWeight * 0.85);
    }

    render(ctx, dt, physicsState, camera) {
        this.updateAnimation(dt, physicsState);

        const VisualValues = window.CC.VisualValues;
        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        const bx = physicsState.ball.x - camX;
        const by = physicsState.ball.y - camY;
        const hx = physicsState.hand.x - camX;
        const hy = physicsState.hand.y - camY;

        const armAngle = Math.atan2(hy - by, hx - bx);
        const totalLen = Math.hypot(hx - bx, hy - by);

        const pv = VisualValues.pistonArm;
        const glowColor = physicsState.handPose === 'crunch' ? pv.hydraulicGlowCrunch :
                          (physicsState.handPlanted ? pv.hydraulicGlowPlanted : pv.hydraulicGlowFree);

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        this.renderTelescopingPiston(ctx, bx, by, armAngle, totalLen, glowColor, physicsState.hand.loadRatio);
        this.renderTurretHub(ctx, bx, by, armAngle, glowColor, physicsState.hand.loadRatio);
        if (physicsState.activeTool === 'vacuum') {
            this.renderVacuumNozzle(ctx, hx, hy, armAngle, physicsState);
        } else {
            this.renderMechanicalClaw(ctx, hx, hy, this.wristAngle, glowColor, physicsState);
        }

        ctx.restore();
    }

    /**
     * Renders an industrial flared metallic vacuum suction nozzle at the end of the piston arm,
     * with animated intake vortex airflow lines when actively sucking dust (LMB held).
     */
    renderVacuumNozzle(ctx, hx, hy, angle, physicsState) {
        const isSucking = physicsState.isClenching &&
            physicsState.storage &&
            physicsState.storage.fillRatio < 0.998;
        const isFull = physicsState.storage && physicsState.storage.fillRatio >= 0.998;
        const t = this.timeAcc;

        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(angle);

        // 1. Animated conical suction vortex field & airflow streaks when LMB is held
        if (isSucking) {
            const range = (window.CC.PhysicsValues && window.CC.PhysicsValues.vacuum && window.CC.PhysicsValues.vacuum.suctionRange) || 210;
            const coneGrad = ctx.createLinearGradient(14, 0, range * 0.85, 0);
            coneGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0.24)');
            coneGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.09)');
            coneGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');

            ctx.fillStyle = coneGrad;
            ctx.beginPath();
            ctx.moveTo(16, -15);
            ctx.lineTo(range * 0.85, -range * 0.52);
            ctx.lineTo(range * 0.85, range * 0.52);
            ctx.lineTo(16, 15);
            ctx.closePath();
            ctx.fill();

            // Swirling inward airflow streaks
            ctx.lineCap = 'round';
            for (let i = 0; i < 6; i++) {
                const phase = (t * 2.8 + i / 6) % 1.0;
                const invP = 1.0 - phase; // moves inward from far to mouth
                const dist = 20 + invP * (range * 0.72);
                const lane = ((i % 3) - 1) * (0.45 + 0.55 * invP);
                const ySpread = lane * (14 + invP * 68);
                const alpha = Math.sin(phase * Math.PI) * 0.65;

                ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
                ctx.lineWidth = 1.4 + (1.0 - invP) * 1.4;
                ctx.beginPath();
                ctx.moveTo(dist + 22 * invP, ySpread * 1.15);
                ctx.lineTo(dist - 8, ySpread * 0.85);
                ctx.stroke();
            }
        }

        // 2. Machined brass coupling collar
        const brassGrad = ctx.createLinearGradient(0, -12, 0, 12);
        brassGrad.addColorStop(0, '#593a0e');
        brassGrad.addColorStop(0.3, '#f6d365');
        brassGrad.addColorStop(0.65, '#c48b28');
        brassGrad.addColorStop(1, '#3b2406');
        ctx.fillStyle = brassGrad;
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 2;
        this.traceChamferedRect(ctx, -18, -11, 14, 22, 3);
        ctx.fill();
        ctx.stroke();

        // 3. Flared armored gunmetal vacuum bell / nozzle shroud
        const bodyGrad = ctx.createLinearGradient(0, -22, 0, 22);
        bodyGrad.addColorStop(0.0, '#141922');
        bodyGrad.addColorStop(0.22, '#64748b');
        bodyGrad.addColorStop(0.38, '#e2e8f0');
        bodyGrad.addColorStop(0.55, '#273142');
        bodyGrad.addColorStop(0.82, '#475569');
        bodyGrad.addColorStop(1.0, '#0b0e14');

        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(-6, -11);
        ctx.lineTo(14, -21);
        ctx.lineTo(20, -19);
        ctx.lineTo(20, 19);
        ctx.lineTo(14, 21);
        ctx.lineTo(-6, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 4. Intake mouth dark bore & inner glowing ring
        ctx.fillStyle = '#05070a';
        ctx.beginPath();
        ctx.ellipse(19, 0, 4.5, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isFull ? '#f59e0b' : (isSucking ? '#38bdf8' : '#64748b');
        ctx.lineWidth = isSucking ? 2.4 : 1.6;
        ctx.stroke();

        // 5. Status LED bar on nozzle shroud
        const ledCol = isFull ? '#ef4444' : (isSucking ? '#38bdf8' : '#22c55e');
        ctx.fillStyle = ledCol;
        ctx.shadowColor = ledCol;
        ctx.shadowBlur = isSucking ? 10 : 4;
        ctx.fillRect(1, -3, 8, 6);
        ctx.shadowBlur = 0;

        this.drawMachinedBolt(ctx, -1, -7, 2.2);
        this.drawMachinedBolt(ctx, -1, 7, 2.2);

        ctx.restore();
    }

    /**
     * Helper to build a stylized chamfered octagon/hex polygon path
     */
    traceChamferedRect(ctx, x, y, w, h, chamfer) {
        const c = Math.min(chamfer, w * 0.45, h * 0.45);
        ctx.beginPath();
        ctx.moveTo(x + c, y);
        ctx.lineTo(x + w - c, y);
        ctx.lineTo(x + w, y + c);
        ctx.lineTo(x + w, y + h - c);
        ctx.lineTo(x + w - c, y + h);
        ctx.lineTo(x + c, y + h);
        ctx.lineTo(x, y + h - c);
        ctx.lineTo(x, y + c);
        ctx.closePath();
    }

    /**
     * Helper to draw a sunken hex bolt / machined rivet with metallic sheen
     */
    drawMachinedBolt(ctx, x, y, radius) {
        ctx.save();
        // Socket recess
        ctx.fillStyle = '#090b0f';
        ctx.beginPath();
        ctx.arc(x, y, radius + 1.1, 0, Math.PI * 2);
        ctx.fill();

        // Metallic hex head gradient
        const grad = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
        grad.addColorStop(0, '#f8fafc');
        grad.addColorStop(0.45, '#94a3b8');
        grad.addColorStop(1, '#334155');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Inner hex dot
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /**
     * Helper to draw a machined brass/titanium collar gland with vertical knurling/flutes
     */
    drawMachinedCollarGland(ctx, x, halfH, width, isBrass) {
        const pv = window.CC.VisualValues.pistonArm;
        const grad = ctx.createLinearGradient(0, -halfH, 0, halfH);

        if (isBrass) {
            grad.addColorStop(0.0, '#784f14');
            grad.addColorStop(0.18, pv.brassGlandLight);
            grad.addColorStop(0.32, '#fffbeb');
            grad.addColorStop(0.48, pv.brassGlandMid);
            grad.addColorStop(0.56, pv.brassGlandDark);
            grad.addColorStop(0.82, '#d99b26');
            grad.addColorStop(1.0, '#3b2506');
        } else {
            grad.addColorStop(0.0, '#334155');
            grad.addColorStop(0.2, '#e2e8f0');
            grad.addColorStop(0.32, '#ffffff');
            grad.addColorStop(0.5, '#64748b');
            grad.addColorStop(0.58, '#1e293b');
            grad.addColorStop(0.85, '#94a3b8');
            grad.addColorStop(1.0, '#0f172a');
        }

        // Rubber dust seal lip extending slightly forward
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 1.5;
        this.traceChamferedRect(ctx, x + width - 1, -halfH + 2.5, 4.5, (halfH - 2.5) * 2, 1.8);
        ctx.fill();
        ctx.stroke();

        // Main chamfered collar block
        ctx.fillStyle = grad;
        ctx.lineWidth = 2.0;
        this.traceChamferedRect(ctx, x, -halfH, width, halfH * 2, 2.5);
        ctx.fill();
        ctx.stroke();

        // Machined horizontal grip flutes
        ctx.strokeStyle = 'rgba(9, 11, 15, 0.55)';
        ctx.lineWidth = 1.2;
        for (let fy = -halfH + 4; fy <= halfH - 4; fy += 4) {
            ctx.beginPath();
            ctx.moveTo(x + 2.2, fy);
            ctx.lineTo(x + width - 2.2, fy);
            ctx.stroke();
        }

        // Crisp specular highlight line along upper bevel
        ctx.strokeStyle = isBrass ? 'rgba(255, 251, 235, 0.75)' : 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + 2, -halfH * 0.45);
        ctx.lineTo(x + width - 2, -halfH * 0.45);
        ctx.stroke();
    }

    renderTelescopingPiston(ctx, bx, by, angle, totalLen, glowColor, loadRatio) {
        const VisualValues = window.CC.VisualValues;
        const PhysicsValues = window.CC.PhysicsValues;
        const pv = VisualValues.pistonArm;
        const minReach = PhysicsValues.arm.minReach;
        const maxReach = PhysicsValues.arm.maxReach;

        const extensionRatio = Math.max(0, Math.min(1, (totalLen - minReach) / (maxReach - minReach)));

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(angle);

        const outerLen = Math.min(totalLen * 0.50, Math.max(48, minReach * 0.94));
        const midLen = Math.min(totalLen * 0.77, Math.max(outerLen + 12, totalLen * 0.73));
        const innerLen = Math.max(midLen, totalLen - 5);

        // =========================================================================
        // 0. TWIN AUXILIARY DAMPER RODS & COILED HYDRAULIC HOSES (Behind main shaft)
        // =========================================================================
        const auxOffset = 15.5;
        const auxStart = 20;
        const auxEnd = Math.max(auxStart + 14, midLen - 6);

        for (let side = -1; side <= 1; side += 2) {
            const sy = side * auxOffset;

            // Braided steel hydraulic line connecting outer cylinder to mid stage
            ctx.save();
            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 4.6;
            ctx.beginPath();
            ctx.moveTo(outerLen - 14, sy * 0.85);
            ctx.bezierCurveTo(
                outerLen + 6, sy * (1.28 + (1 - extensionRatio) * 0.35),
                midLen - 18, sy * (1.15 + (1 - extensionRatio) * 0.25),
                midLen - 6, sy * 0.62
            );
            ctx.stroke();

            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([2.5, 2.5]);
            ctx.stroke();
            ctx.restore();

            // Auxiliary chrome guide rod running along the outer housing
            const guideEnd = Math.min(midLen - 4, outerLen + 18 + extensionRatio * 14);
            const guideGrad = ctx.createLinearGradient(0, sy - 2.5, 0, sy + 2.5);
            guideGrad.addColorStop(0, '#1e293b');
            guideGrad.addColorStop(0.35, '#f8fafc');
            guideGrad.addColorStop(0.6, '#475569');
            guideGrad.addColorStop(1, '#0f172a');

            ctx.fillStyle = guideGrad;
            ctx.strokeStyle = pv.outerHousingStroke;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.rect(auxStart, sy - 2.2, Math.max(8, guideEnd - auxStart), 4.4);
            ctx.fill();
            ctx.stroke();
        }

        // =========================================================================
        // STAGE 3: MIRROR-CHROME INNER PISTON ROD (Anisotropic Horizon Reflection)
        // =========================================================================
        const rodHalfH = 6.2;
        const rodStart = midLen - 8;
        const rodSpan = Math.max(2, innerLen - rodStart);

        const rodGrad = ctx.createLinearGradient(0, -rodHalfH, 0, rodHalfH);
        rodGrad.addColorStop(0.00, '#475569');
        rodGrad.addColorStop(0.16, '#e2e8f0');
        rodGrad.addColorStop(0.28, '#ffffff'); // Razor-sharp sky specular band
        rodGrad.addColorStop(0.44, '#cbd5e1');
        rodGrad.addColorStop(0.50, '#1e293b'); // Crisp horizon reflection drop-off
        rodGrad.addColorStop(0.64, '#334155');
        rodGrad.addColorStop(0.84, '#94a3b8'); // Secondary ground bounce light
        rodGrad.addColorStop(1.00, '#0f172a');

        ctx.fillStyle = rodGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.rect(rodStart, -rodHalfH, rodSpan, rodHalfH * 2);
        ctx.fill();
        ctx.stroke();

        // Precision laser-etched millimeter graduations on chrome rod
        if (rodSpan > 8) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(rodStart + 2, -rodHalfH, Math.max(0, rodSpan - 6), rodHalfH * 2);
            ctx.clip();

            ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
            ctx.lineWidth = 1.2;
            for (let gx = innerLen - 10; gx > rodStart; gx -= 7) {
                ctx.beginPath();
                ctx.moveTo(gx, -rodHalfH + 1.5);
                ctx.lineTo(gx, -rodHalfH + 4.2);
                ctx.stroke();
            }

            // Cast contact shadow where Stage 3 slides out of Stage 2 collar
            const shadowGrad3 = ctx.createLinearGradient(midLen, 0, midLen + 11, 0);
            shadowGrad3.addColorStop(0, 'rgba(9, 11, 15, 0.72)');
            shadowGrad3.addColorStop(1, 'rgba(9, 11, 15, 0.0)');
            ctx.fillStyle = shadowGrad3;
            ctx.fillRect(midLen, -rodHalfH, 11, rodHalfH * 2);
            ctx.restore();
        }

        // Stage 3 Fore Clevis Coupler (connects rod into the wrist joint)
        this.drawMachinedCollarGland(ctx, innerLen - 7, rodHalfH + 2.2, 7.5, false);

        // =========================================================================
        // STAGE 2: BRUSHED TITANIUM TELESCOPING SLEEVE & FLUTED CHANNELS
        // =========================================================================
        const midHalfH = 10.5;
        const midStart = outerLen - 6;
        const midSpan = Math.max(10, midLen - midStart);

        const midGrad = ctx.createLinearGradient(0, -midHalfH, 0, midHalfH);
        midGrad.addColorStop(0.00, '#1e293b');
        midGrad.addColorStop(0.15, '#94a3b8');
        midGrad.addColorStop(0.28, '#f1f5f9'); // Bright brushed titanium crest
        midGrad.addColorStop(0.46, '#64748b');
        midGrad.addColorStop(0.53, '#0f172a'); // Core shadow crease
        midGrad.addColorStop(0.76, '#475569');
        midGrad.addColorStop(0.90, '#64748b'); // Lower rim bounce
        midGrad.addColorStop(1.00, '#090b10');

        ctx.fillStyle = midGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.0;
        this.traceChamferedRect(ctx, midStart, -midHalfH, midSpan, midHalfH * 2, 2.5);
        ctx.fill();
        ctx.stroke();

        // Machined recessed blood-groove / weight-reduction slot on Stage 2
        if (midSpan > 18) {
            ctx.save();
            this.traceChamferedRect(ctx, midStart, -midHalfH, midSpan, midHalfH * 2, 2.5);
            ctx.clip();

            const slotX = midStart + 8;
            const slotW = Math.max(6, midSpan - 18);
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.roundRect(slotX, -2.4, slotW, 4.8, 2);
            ctx.fill();
            ctx.stroke();

            // Glowing internal actuator core peeking through the machined slot
            ctx.fillStyle = glowColor;
            ctx.globalAlpha = 0.55 + Math.min(0.45, loadRatio * 0.45);
            ctx.fillRect(slotX + 2, -0.9, Math.max(2, slotW - 4), 1.8);
            ctx.globalAlpha = 1.0;

            // Diagonal machined cooling ribs along lower flank
            ctx.strokeStyle = 'rgba(9, 11, 15, 0.55)';
            ctx.lineWidth = 1.6;
            for (let rx = midStart + 10; rx < midLen - 10; rx += 6.5) {
                ctx.beginPath();
                ctx.moveTo(rx, midHalfH - 4.5);
                ctx.lineTo(rx - 2.5, midHalfH - 1.2);
                ctx.stroke();
            }

            // Cast contact shadow where Stage 2 emerges from Stage 1 collar
            const shadowGrad2 = ctx.createLinearGradient(outerLen, 0, outerLen + 14, 0);
            shadowGrad2.addColorStop(0, 'rgba(9, 11, 15, 0.78)');
            shadowGrad2.addColorStop(1, 'rgba(9, 11, 15, 0.0)');
            ctx.fillStyle = shadowGrad2;
            ctx.fillRect(outerLen, -midHalfH, 14, midHalfH * 2);
            ctx.restore();
        }

        // Stage 2 Machined Brass Wiper Gland Collar + Aux Guide Bracket
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 1.6;
        this.traceChamferedRect(ctx, midLen - 9, -auxOffset - 2.5, 6, (auxOffset + 2.5) * 2, 2);
        ctx.fill();
        ctx.stroke();

        this.drawMachinedCollarGland(ctx, midLen - 8, midHalfH + 2.4, 8.5, true);

        // =========================================================================
        // STAGE 1: HEAVY CHAMFERED ARMOR HYDRAULIC CYLINDER HOUSING
        // =========================================================================
        const outerHalfH = 15.5;
        const outerStart = 12;
        const outerSpan = Math.max(28, outerLen - outerStart);

        // Rear Auxiliary Manifold Block (holds the twin guide rods)
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 1.8;
        this.traceChamferedRect(ctx, outerStart + 4, -auxOffset - 3.5, 10, (auxOffset + 3.5) * 2, 2.5);
        ctx.fill();
        ctx.stroke();

        // Main Armored Cylinder Body with high-contrast gunmetal shading
        const outerGrad = ctx.createLinearGradient(0, -outerHalfH, 0, outerHalfH);
        outerGrad.addColorStop(0.00, '#0f1319');
        outerGrad.addColorStop(0.12, '#475569');
        outerGrad.addColorStop(0.24, '#7b899e'); // Stylized armor bevel highlight
        outerGrad.addColorStop(0.45, '#262c36');
        outerGrad.addColorStop(0.55, '#12151b'); // Deep core shadow
        outerGrad.addColorStop(0.84, '#2e3644');
        outerGrad.addColorStop(0.93, '#475569'); // Bottom edge metallic bounce light
        outerGrad.addColorStop(1.00, '#090b0f');

        ctx.fillStyle = outerGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.2;
        this.traceChamferedRect(ctx, outerStart, -outerHalfH, outerSpan, outerHalfH * 2, 4.5);
        ctx.fill();
        ctx.stroke();

        // Upper & Lower Stylized Specular Rim Lines
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(outerStart + 5, -outerHalfH + 2.2);
        ctx.lineTo(outerStart + outerSpan - 8, -outerHalfH + 2.2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.beginPath();
        ctx.moveTo(outerStart + 5, outerHalfH - 2.2);
        ctx.lineTo(outerStart + outerSpan - 8, outerHalfH - 2.2);
        ctx.stroke();

        // Sunken Hazard Chevron Plate (Top Half of Armor Housing)
        const plateX = outerStart + 7;
        const plateW = Math.max(12, outerSpan - 18);
        ctx.save();
        this.traceChamferedRect(ctx, plateX, -outerHalfH + 4, plateW, 6.8, 2);
        ctx.fillStyle = pv.hazardBlack;
        ctx.fill();
        ctx.clip();

        // Crisp worn hazard chevrons
        ctx.fillStyle = pv.hazardYellow;
        for (let sx = plateX - 12; sx < plateX + plateW + 12; sx += 13) {
            ctx.beginPath();
            ctx.moveTo(sx, -outerHalfH + 3.5);
            ctx.lineTo(sx + 6.5, -outerHalfH + 3.5);
            ctx.lineTo(sx + 2.0, -outerHalfH + 11.5);
            ctx.lineTo(sx - 4.5, -outerHalfH + 11.5);
            ctx.closePath();
            ctx.fill();
        }

        // Metallic sheen overlay across hazard plate so it feels painted on metal
        const plateSheen = ctx.createLinearGradient(0, -outerHalfH + 4, 0, -outerHalfH + 11);
        plateSheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
        plateSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
        plateSheen.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
        ctx.fillStyle = plateSheen;
        ctx.fillRect(plateX, -outerHalfH + 4, plateW, 7);
        ctx.restore();

        // Hazard plate dark inner frame
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.3;
        this.traceChamferedRect(ctx, plateX, -outerHalfH + 4, plateW, 6.8, 2);
        ctx.stroke();

        // Segmented Plasma/Hydraulic Pressure Gauge Cells (Bottom Half of Housing)
        ctx.save();
        const gaugeX = outerStart + 7;
        const gaugeY = 3.2;
        const gaugeW = Math.max(12, outerSpan - 18);
        const gaugeH = 5.6;

        // Recessed dark housing slot
        ctx.fillStyle = '#07090e';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(gaugeX, gaugeY, gaugeW, gaugeH, 2);
        ctx.fill();
        ctx.stroke();

        const gaugeFill = Math.max(0.32, Math.min(1.0, 0.34 + loadRatio * 0.66));
        const activeW = Math.max(4, (gaugeW - 2) * gaugeFill);

        // Glowing plasma fill
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(gaugeX + 1, gaugeY + 1, activeW, gaugeH - 2, 1.5);
        ctx.clip();

        ctx.fillStyle = glowColor;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 10 + loadRatio * 10;
        ctx.fillRect(gaugeX + 1, gaugeY + 1, activeW, gaugeH - 2);

        // Hot white-hot core highlight inside the gauge bar
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.65;
        ctx.fillRect(gaugeX + 1, gaugeY + 1.5, activeW, 1.5);
        ctx.restore();

        // Metallic cell dividers over the gauge
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.4;
        for (let cx = gaugeX + 6; cx < gaugeX + gaugeW - 3; cx += 6) {
            ctx.beginPath();
            ctx.moveTo(cx, gaugeY);
            ctx.lineTo(cx, gaugeY + gaugeH);
            ctx.stroke();
        }
        ctx.restore();

        // Armor rivets on outer housing
        this.drawMachinedBolt(ctx, outerStart + 4.5, 0, 1.8);
        if (outerSpan > 42) {
            this.drawMachinedBolt(ctx, outerStart + outerSpan - 13, 0, 1.8);
        }

        // Heavy Front Gland Cap + Guide Rod Support Bridge on Stage 1
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 1.8;
        this.traceChamferedRect(ctx, outerLen - 10, -auxOffset - 3, 7, (auxOffset + 3) * 2, 2);
        ctx.fill();
        ctx.stroke();

        this.drawMachinedCollarGland(ctx, outerLen - 9, outerHalfH + 2.8, 10, true);

        ctx.restore();
    }

    renderTurretHub(ctx, bx, by, armAngle, glowColor, loadRatio = 0) {
        const pv = window.CC.VisualValues.pistonArm;

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(armAngle);

        // Heavy twin trunnion mounting yoke ears extending toward the piston cylinder
        const yokeGrad = ctx.createLinearGradient(0, -19, 0, 19);
        yokeGrad.addColorStop(0.0, '#1e293b');
        yokeGrad.addColorStop(0.25, '#94a3b8');
        yokeGrad.addColorStop(0.5, '#334155');
        yokeGrad.addColorStop(0.8, '#0f172a');
        yokeGrad.addColorStop(1.0, '#475569');

        ctx.fillStyle = yokeGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.2;
        this.traceChamferedRect(ctx, -4, -18.5, 22, 37, 5);
        ctx.fill();
        ctx.stroke();

        // Outer Octagonal Armored Turret Bezel
        const octR = 19.5;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + Math.PI / 8;
            const px = Math.cos(a) * octR;
            const py = Math.sin(a) * octR;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();

        const bezelGrad = ctx.createLinearGradient(-16, -16, 16, 16);
        bezelGrad.addColorStop(0.0, '#94a3b8');
        bezelGrad.addColorStop(0.25, '#e2e8f0');
        bezelGrad.addColorStop(0.55, '#334155');
        bezelGrad.addColorStop(0.85, '#1e293b');
        bezelGrad.addColorStop(1.0, '#090b0f');

        ctx.fillStyle = bezelGrad;
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();

        // Inner Conic Spun-Metal Hub Dome
        const domeR = 14.5;
        const hubGrad = ctx.createRadialGradient(-4, -5, 1.5, 0, 0, domeR);
        hubGrad.addColorStop(0.0, '#ffffff');
        hubGrad.addColorStop(0.22, '#cbd5e1');
        hubGrad.addColorStop(0.55, '#475569');
        hubGrad.addColorStop(0.85, '#1e293b');
        hubGrad.addColorStop(1.0, '#090b0f');

        ctx.fillStyle = hubGrad;
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, domeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Specular crescent rim inside dome
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, domeR - 1.5, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();

        // 6 Recessed Perimeter Hex Bolts
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            this.drawMachinedBolt(ctx, Math.cos(a) * 10.6, Math.sin(a) * 10.6, 1.9);
        }

        // Brass Center Core Ring
        ctx.fillStyle = pv.brassGlandMid;
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing Hydraulic Power Core Lens
        ctx.save();
        ctx.fillStyle = glowColor;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 11 + loadRatio * 8;
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
        ctx.fill();

        // White-hot specular lens dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-1.4, -1.4, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.restore();
    }

    renderMechanicalClaw(ctx, hx, hy, wristAngle, glowColor) {
        const planted = this.plantedWeight;
        const crunch = this.crunchWeight;
        const pv = window.CC.VisualValues.pistonArm;

        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(wristAngle);

        const openBaseAngle = 0.62;
        const plantedBaseAngle = 1.38;
        const crunchBaseAngle = 0.28;

        const openTipCurl = 0.52;
        const plantedTipCurl = -0.18;
        const crunchTipCurl = 1.32;

        const baseAngle = this.lerpPose(openBaseAngle, plantedBaseAngle, crunchBaseAngle, planted, crunch);
        const tipCurl = this.lerpPose(openTipCurl, plantedTipCurl, crunchTipCurl, planted, crunch);

        // Render Twin Articulated Pincer Jaws
        this.drawArticulatedFinger(ctx, -1, baseAngle, tipCurl, glowColor, planted, crunch);
        this.drawArticulatedFinger(ctx,  1, baseAngle, tipCurl, glowColor, planted, crunch);

        // Telescoping High-Impact Strike Anvil Pad (extends forward when planted/crunching)
        const padExtend = 5.5 + planted * 6.5 + crunch * 3.5;
        const padGrad = ctx.createLinearGradient(0, -10, 0, 10);
        padGrad.addColorStop(0.0, '#475569');
        padGrad.addColorStop(0.25, '#f8fafc');
        padGrad.addColorStop(0.5, '#64748b');
        padGrad.addColorStop(0.6, '#1e293b');
        padGrad.addColorStop(1.0, '#0f172a');

        ctx.fillStyle = padGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.0;
        this.traceChamferedRect(ctx, 3, -9.5, padExtend, 19, 2.5);
        ctx.fill();
        ctx.stroke();

        // Serrated Gripper Teeth on the front strike face of the anvil pad
        const teethX = 3 + padExtend;
        ctx.fillStyle = planted > 0.4 ? pv.brassGlandLight : '#cbd5e1';
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 1.3;
        for (let ty = -6.5; ty <= 4.5; ty += 3.6) {
            ctx.beginPath();
            ctx.moveTo(teethX - 0.5, ty);
            ctx.lineTo(teethX + 2.8, ty + 1.5);
            ctx.lineTo(teethX - 0.5, ty + 3.0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // Heavy Forged Steel Wrist Block (Chamfered Armored Chassis)
        const palmGrad = ctx.createLinearGradient(-13, -15, 11, 15);
        palmGrad.addColorStop(0.00, '#64748b');
        palmGrad.addColorStop(0.20, '#cbd5e1');
        palmGrad.addColorStop(0.45, '#334155');
        palmGrad.addColorStop(0.55, '#12151b');
        palmGrad.addColorStop(0.85, '#334155');
        palmGrad.addColorStop(1.00, '#090b0f');

        ctx.fillStyle = palmGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.2;
        this.traceChamferedRect(ctx, -12.5, -14.5, 19.5, 29, 4.5);
        ctx.fill();
        ctx.stroke();

        // Top & Bottom bevel highlight strokes on wrist block
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-8, -12.2);
        ctx.lineTo(3, -12.2);
        ctx.stroke();

        // Recessed Glowing Actuator Core Vent in Wrist
        ctx.save();
        ctx.fillStyle = '#090b0f';
        this.traceChamferedRect(ctx, -7.5, -7.5, 8.5, 15, 2);
        ctx.fill();

        ctx.fillStyle = glowColor;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 12;
        this.traceChamferedRect(ctx, -6.2, -6.0, 6.0, 12, 1.5);
        ctx.fill();

        // White hot vertical filament
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.75;
        ctx.fillRect(-4.2, -4.5, 1.8, 9);
        ctx.restore();

        // Corner Knuckle Pivot Bolts on Wrist Block
        this.drawMachinedBolt(ctx, 2.5, -10.5, 2.3);
        this.drawMachinedBolt(ctx, 2.5,  10.5, 2.3);
        this.drawMachinedBolt(ctx, -8.5, 0, 2.2);

        ctx.restore();
    }

    drawArticulatedFinger(ctx, sideSign, baseAngle, tipCurl, glowColor, plantedWeight, crunchWeight) {
        const pv = window.CC.VisualValues.pistonArm;
        ctx.save();

        const knuckleX = 3;
        const knuckleY = sideSign * 10.8;
        ctx.translate(knuckleX, knuckleY);
        ctx.rotate(sideSign * baseAngle);

        const proxLen = 18.5;
        const proxThick = 8.2;

        // Mini Hydraulic Micro-Strut behind the proximal jaw link
        ctx.save();
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-3, -sideSign * 3.5);
        ctx.lineTo(proxLen * 0.72, -sideSign * 4.8);
        ctx.stroke();

        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-3, -sideSign * 3.5);
        ctx.lineTo(proxLen * 0.72, -sideSign * 4.8);
        ctx.stroke();
        ctx.restore();

        // Proximal Armored Jaw Segment (Machined I-Beam Steel Link)
        const proxGrad = ctx.createLinearGradient(0, -proxThick * 0.5, 0, proxThick * 0.5);
        proxGrad.addColorStop(0.0, '#1e293b');
        proxGrad.addColorStop(0.22, '#94a3b8');
        proxGrad.addColorStop(0.38, '#f1f5f9');
        proxGrad.addColorStop(0.55, '#334155');
        proxGrad.addColorStop(1.0, '#0f172a');

        ctx.fillStyle = proxGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.0;
        this.traceChamferedRect(ctx, -2.5, -proxThick * 0.5, proxLen + 3, proxThick, 2.5);
        ctx.fill();
        ctx.stroke();

        // Recessed I-beam dark pocket on proximal jaw
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(2.5, -1.6, proxLen - 6, 3.2);

        // Distal Claw Talon / Crusher Blade
        ctx.translate(proxLen, 0);
        ctx.rotate(-sideSign * tipCurl);

        const distLen = 18.5;
        const talonGrad = ctx.createLinearGradient(0, -proxThick * 0.6, distLen, sideSign * 6);
        if (plantedWeight > 0.45) {
            // Heated / Energized Amber-Gold Titanium Carbide when planted
            talonGrad.addColorStop(0.0, '#78350f');
            talonGrad.addColorStop(0.25, '#f59e0b');
            talonGrad.addColorStop(0.45, '#fef3c7');
            talonGrad.addColorStop(0.75, '#b45309');
            talonGrad.addColorStop(1.0, '#451a03');
        } else if (crunchWeight > 0.45) {
            // Overdrive Crimson-Chrome Edge when crunching
            talonGrad.addColorStop(0.0, '#450a0a');
            talonGrad.addColorStop(0.25, '#f87171');
            talonGrad.addColorStop(0.45, '#ffffff');
            talonGrad.addColorStop(0.75, '#991b1b');
            talonGrad.addColorStop(1.0, '#1e293b');
        } else {
            // High-Gloss Hardened Chrome-Steel Blade
            talonGrad.addColorStop(0.0, '#334155');
            talonGrad.addColorStop(0.25, '#cbd5e1');
            talonGrad.addColorStop(0.42, '#ffffff');
            talonGrad.addColorStop(0.60, '#475569');
            talonGrad.addColorStop(1.0, '#0f172a');
        }

        ctx.fillStyle = talonGrad;
        ctx.strokeStyle = pv.outerHousingStroke;
        ctx.lineWidth = 2.0;

        // Aggressive hooked shear blade silhouette with inner gripping teeth
        ctx.beginPath();
        ctx.moveTo(-2.5, -sideSign * (proxThick * 0.52));
        // Outer armored spine with bevel bend
        ctx.lineTo(distLen * 0.55, -sideSign * (proxThick * 0.44));
        ctx.lineTo(distLen + 1.5, -sideSign * 1.2);
        // Hooked piercing tip
        ctx.lineTo(distLen - 2.0, sideSign * 5.2);
        // Inner serrated jaw edge
        ctx.lineTo(distLen * 0.62, sideSign * 2.8);
        ctx.lineTo(distLen * 0.48, sideSign * 4.4);
        ctx.lineTo(distLen * 0.34, sideSign * 2.6);
        ctx.lineTo(distLen * 0.20, sideSign * 4.2);
        ctx.lineTo(-2.5, sideSign * (proxThick * 0.52));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bright beveled cutting-edge highlight along talon spine
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -sideSign * (proxThick * 0.3));
        ctx.lineTo(distLen * 0.55, -sideSign * (proxThick * 0.25));
        ctx.lineTo(distLen - 1, -sideSign * 0.5);
        ctx.stroke();

        // Brass + Steel Knuckle Hinge Pin at Distal Joint
        this.drawMachinedBolt(ctx, 0, 0, 2.6);

        ctx.restore();
    }

    lerpPose(openVal, plantedVal, crunchVal, plantedW, crunchW) {
        const afterPlanted = openVal + (plantedVal - openVal) * plantedW;
        return afterPlanted + (crunchVal - afterPlanted) * crunchW;
    }
};
