window.CC = window.CC || {};

/**
 * High-Detail Anisotropic Metallic Right-Wall Lever & Roof Pipe Dispenser Renderer
 * Features 8-stop horizon reflection gradients, machined brass fluted wiper glands,
 * brushed metal micro-grooves, braided hydraulic conduits, cast contact shadows,
 * and an integrated lever cooldown status indicator.
 */
window.CC.DispenserRenderer = class DispenserRenderer {
    /**
     * Renders foreground elements (Wall Lever & Roof Pipe outer barrel/flanges/clamps).
     * Drawn with 'destination-over' BEFORE BlockRenderer so dispensed stone cubes
     * visibly slide out from inside the pipe nozzle while the player's claw renders in front.
     */
    renderForeground(ctx, physicsState, camera) {
        if (!physicsState) return;

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        if (physicsState.wallLever) {
            this.renderWallLever(ctx, physicsState, camX, camY);
        }
        if (physicsState.roofPipe) {
            this.renderRoofPipeExterior(ctx, physicsState, camX, camY);
        }

        ctx.restore();
    }

    /**
     * Renders the deep hollow bore interior of the roof pipe behind emerging blocks.
     * Drawn with 'destination-over' AFTER BlockRenderer.
     */
    renderBackground(ctx, physicsState, camera) {
        if (!physicsState || !physicsState.roofPipe) return;

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        ctx.save();
        this.renderRoofPipeBore(ctx, physicsState, camX, camY);
        ctx.restore();
    }

    /**
     * Helper to build a stylized chamfered octagon/hex polygon path
     */
    traceChamferedRect(ctx, x, y, w, h, chamfer) {
        const c = Math.min(chamfer, Math.abs(w) * 0.45, Math.abs(h) * 0.45);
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
     * Creates an 8-stop vertical anisotropic chrome/steel horizon gradient
     */
    createVerticalAnisotropicMetalGrad(ctx, topY, bottomY, isChrome = false) {
        const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
        if (isChrome) {
            grad.addColorStop(0.00, '#475569');
            grad.addColorStop(0.16, '#e2e8f0');
            grad.addColorStop(0.28, '#ffffff');
            grad.addColorStop(0.44, '#cbd5e1');
            grad.addColorStop(0.50, '#1e293b');
            grad.addColorStop(0.64, '#334155');
            grad.addColorStop(0.84, '#94a3b8');
            grad.addColorStop(1.00, '#0f172a');
        } else {
            grad.addColorStop(0.00, '#141922');
            grad.addColorStop(0.14, '#475569');
            grad.addColorStop(0.26, '#94a3b8');
            grad.addColorStop(0.35, '#e2e8f0');
            grad.addColorStop(0.48, '#334155');
            grad.addColorStop(0.54, '#131820');
            grad.addColorStop(0.76, '#475569');
            grad.addColorStop(1.00, '#0b0e14');
        }
        return grad;
    }

    /**
     * Creates a 9-stop horizontal cylindrical anisotropic steel reflection gradient
     */
    createHorizontalCylindricalMetalGrad(ctx, leftX, rightX) {
        const grad = ctx.createLinearGradient(leftX, 0, rightX, 0);
        grad.addColorStop(0.00, '#0b0e14');
        grad.addColorStop(0.10, '#263040');
        grad.addColorStop(0.24, '#64748b');
        grad.addColorStop(0.34, '#cbd5e1');
        grad.addColorStop(0.40, '#f8fafc'); // Razor cylindrical specular highlight
        grad.addColorStop(0.47, '#94a3b8');
        grad.addColorStop(0.53, '#161c26'); // Crisp cylindrical horizon reflection drop-off
        grad.addColorStop(0.68, '#334155');
        grad.addColorStop(0.84, '#64748b'); // Secondary ambient bounce light
        grad.addColorStop(1.00, '#090c10');
        return grad;
    }

    /**
     * Creates a 7-stop machined brass reflection gradient
     */
    createBrassGrad(ctx, x0, y0, x1, y1) {
        const grad = ctx.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0.00, '#4a2f09');
        grad.addColorStop(0.18, '#f6d365');
        grad.addColorStop(0.32, '#fffbeb');
        grad.addColorStop(0.48, '#c48b28');
        grad.addColorStop(0.56, '#4a2f09');
        grad.addColorStop(0.82, '#d99b26');
        grad.addColorStop(1.00, '#291903');
        return grad;
    }

    /**
     * Helper to build a rectangle with rounded left corners and flush right edge
     */
    traceLeftRoundedRect(ctx, x, y, w, h, radius) {
        const r = Math.max(0, Math.min(radius, w * 0.48, h * 0.48));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    }

    renderWallLever(ctx, physicsState, camX, camY) {
        const PhysicsValues = window.CC.PhysicsValues;
        const VisualValues = window.CC.VisualValues;
        const wl = (PhysicsValues && PhysicsValues.wallLever) || {};
        const vv = (VisualValues && VisualValues.wallLever) || {};

        const lever = physicsState.wallLever;
        const wallX = physicsState.rightWallX - camX;
        const pivotX = lever.pivotX - camX;
        const pivotY = lever.pivotY - camY;
        const handleX = lever.handleX - camX;
        const handleY = lever.handleY - camY;

        const hDepth = wl.housingDepth !== undefined ? wl.housingDepth : 26;
        const hHeight = wl.housingHeight !== undefined ? wl.housingHeight : 156;
        const handleR = wl.handleRadius !== undefined ? wl.handleRadius : 18;
        const housingFrontX = wallX - hDepth;

        const minX = Math.min(housingFrontX, handleX - handleR) - 16;
        const maxX = wallX + 6;
        const minY = Math.min(pivotY - hHeight * 0.5, handleY - handleR) - 16;
        const maxY = Math.max(pivotY + hHeight * 0.5, handleY + handleR) + 16;

        if (minX > ctx.canvas.width + 100 || maxX < -100) return;

        const strokeColor = vv.stroke || '#090b0f';
        const baseRadius = vv.baseRadius !== undefined ? vv.baseRadius : 7;
        const pulse = lever.pulseTimer > 0 ? Math.min(1.0, lever.pulseTimer * 1.8) : 0;
        const onCooldown = (lever.cooldownTimer || 0) > 0;
        const cooldownFrac = onCooldown
            ? Math.max(0, Math.min(1, lever.cooldownTimer / Math.max(0.001, lever.cooldownDuration || 60)))
            : 0;
        const isGrabbed = physicsState.handPlanted && physicsState.plantedSurface === 'lever';

        const originX = Math.floor(minX);
        const originY = Math.floor(minY);
        const bufW = Math.max(1, Math.ceil(maxX - originX));
        const bufH = Math.max(1, Math.ceil(maxY - originY));

        if (!this._leverBuffer) {
            this._leverBuffer = document.createElement('canvas');
            this._leverBufferCtx = this._leverBuffer.getContext('2d');
        }
        if (this._leverBuffer.width < bufW) this._leverBuffer.width = bufW;
        if (this._leverBuffer.height < bufH) this._leverBuffer.height = bufH;

        const bctx = this._leverBufferCtx;
        bctx.clearRect(0, 0, bufW, bufH);
        bctx.save();
        bctx.globalCompositeOperation = 'source-over';
        bctx.lineJoin = 'round';
        bctx.lineCap = 'round';
        bctx.translate(-originX, -originY);

        // =========================================================================
        // 1. ARMORED METALLIC WALL MOUNTING PLATE
        // =========================================================================
        const hTop = pivotY - hHeight * 0.5;
        const baseW = hDepth + 2;

        const baseGrad = bctx.createLinearGradient(0, hTop, 0, hTop + hHeight);
        baseGrad.addColorStop(0.00, vv.baseDark || '#1e2430');
        baseGrad.addColorStop(0.14, vv.baseLight || '#94a3b8');
        baseGrad.addColorStop(0.24, vv.baseSpecular || '#e2e8f0');
        baseGrad.addColorStop(0.42, vv.baseMid || '#475569');
        baseGrad.addColorStop(0.68, vv.baseDark || '#1e2430');
        baseGrad.addColorStop(0.88, vv.baseMid || '#475569');
        baseGrad.addColorStop(1.00, vv.baseShadow || '#0b0e14');

        this.traceLeftRoundedRect(bctx, housingFrontX, hTop, baseW, hHeight, baseRadius);
        bctx.fillStyle = baseGrad;
        bctx.fill();

        bctx.save();
        bctx.clip();

        // Subtle left-face specular bevel
        bctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
        bctx.lineWidth = 1.6;
        bctx.beginPath();
        bctx.moveTo(housingFrontX + 2.2, hTop + baseRadius);
        bctx.lineTo(housingFrontX + 2.2, hTop + hHeight - baseRadius);
        bctx.stroke();

        // Wall contact shadow on right edge
        const wallShadow = bctx.createLinearGradient(wallX, 0, wallX - 8, 0);
        wallShadow.addColorStop(0, 'rgba(9, 11, 15, 0.55)');
        wallShadow.addColorStop(1, 'rgba(9, 11, 15, 0.0)');
        bctx.fillStyle = wallShadow;
        bctx.fillRect(wallX - 8, hTop, 8, hHeight);

        bctx.restore();

        this.traceLeftRoundedRect(bctx, housingFrontX, hTop, baseW, hHeight, baseRadius);
        bctx.lineWidth = 2.4;
        bctx.strokeStyle = strokeColor;
        bctx.stroke();

        // Recessed mechanical throw slot along left side of housing
        const slotW = 8;
        const slotH = 74;
        const slotX = housingFrontX + 3;
        const slotY = pivotY - slotH * 0.5;
        bctx.fillStyle = vv.slotDark || '#07090d';
        bctx.fillRect(slotX, slotY, slotW, slotH);
        bctx.strokeStyle = '#090b0f';
        bctx.lineWidth = 1.4;
        bctx.strokeRect(slotX, slotY, slotW, slotH);

        // Cooldown progress bar inside the slot while locked UP
        if (onCooldown) {
            const barH = Math.max(2, (slotH - 4) * cooldownFrac);
            bctx.fillStyle = vv.ledCooldown || '#f59e0b';
            bctx.fillRect(slotX + 2, slotY + 2, slotW - 4, barH);
        }

        // Corner mounting hex bolts
        const boltX = housingFrontX + hDepth * 0.56;
        this.drawMachinedBolt(bctx, boltX, hTop + 14, 3.3);
        this.drawMachinedBolt(bctx, boltX, hTop + hHeight - 14, 3.3);

        // Top & bottom status LEDs (Top = latched/cooldown/triggered, Bottom = ready)
        const ledX = housingFrontX + hDepth * 0.56;
        const topLedCol = pulse > 0
            ? (vv.ledTriggered || '#22c55e')
            : (onCooldown ? (vv.ledCooldown || '#f59e0b') : '#1e293b');
        const botLedCol = (!onCooldown && lever.isReady)
            ? (vv.ledReady || '#38bdf8')
            : '#1e293b';

        this.drawStatusLED(bctx, ledX, hTop + 31, 3.2, topLedCol);
        this.drawStatusLED(bctx, ledX, hTop + hHeight - 31, 3.2, botLedCol);

        // =========================================================================
        // 2. HEAVY TAPERED METALLIC LEVER SHAFT
        // =========================================================================
        const angle = lever.angle;
        const armLen = Math.hypot(handleX - pivotX, handleY - pivotY);

        bctx.save();
        bctx.translate(pivotX, pivotY);
        bctx.rotate(angle);

        const shaftBaseHalfW = 7.0;
        const shaftTipHalfW = 4.6;
        const shaftEnd = Math.max(12, armLen - handleR * 0.72);

        const shaftGrad = bctx.createLinearGradient(0, -shaftBaseHalfW, 0, shaftBaseHalfW);
        shaftGrad.addColorStop(0.00, vv.shaftDark || '#1e293b');
        shaftGrad.addColorStop(0.24, vv.shaftLight || '#f8fafc');
        shaftGrad.addColorStop(0.50, vv.shaftMid || '#94a3b8');
        shaftGrad.addColorStop(0.82, vv.shaftDark || '#1e293b');
        shaftGrad.addColorStop(1.00, '#090b0f');

        bctx.beginPath();
        bctx.moveTo(0, -shaftBaseHalfW);
        bctx.lineTo(shaftEnd, -shaftTipHalfW);
        bctx.lineTo(shaftEnd, shaftTipHalfW);
        bctx.lineTo(0, shaftBaseHalfW);
        bctx.closePath();
        bctx.fillStyle = shaftGrad;
        bctx.fill();
        bctx.lineWidth = 2.2;
        bctx.strokeStyle = strokeColor;
        bctx.stroke();

        // Machined brass ferrule collar just before the red handle knob
        const ferruleX = Math.max(8, shaftEnd - 9);
        const ferruleW = 9;
        const ferruleHalfH = shaftTipHalfW + 2.4;
        bctx.fillStyle = this.createBrassGrad(bctx, 0, -ferruleHalfH, 0, ferruleHalfH);
        bctx.fillRect(ferruleX, -ferruleHalfH, ferruleW, ferruleHalfH * 2);
        bctx.lineWidth = 1.8;
        bctx.strokeStyle = strokeColor;
        bctx.strokeRect(ferruleX, -ferruleHalfH, ferruleW, ferruleHalfH * 2);

        bctx.restore();

        // =========================================================================
        // 3. MACHINED PIVOT HUB & BRASS BEARING COLLAR
        // =========================================================================
        const hubR = 14;
        const hubGrad = bctx.createRadialGradient(
            pivotX - 4, pivotY - 4, 2,
            pivotX, pivotY, hubR
        );
        hubGrad.addColorStop(0.00, '#f8fafc');
        hubGrad.addColorStop(0.45, '#64748b');
        hubGrad.addColorStop(0.85, '#1e293b');
        hubGrad.addColorStop(1.00, '#090b0f');

        bctx.fillStyle = hubGrad;
        bctx.beginPath();
        bctx.arc(pivotX, pivotY, hubR, 0, Math.PI * 2);
        bctx.fill();
        bctx.lineWidth = 2.2;
        bctx.strokeStyle = strokeColor;
        bctx.stroke();

        // Inner brass bearing ring
        bctx.strokeStyle = this.createBrassGrad(bctx, pivotX - 8, pivotY - 8, pivotX + 8, pivotY + 8);
        bctx.lineWidth = 2.6;
        bctx.beginPath();
        bctx.arc(pivotX, pivotY, 8.2, 0, Math.PI * 2);
        bctx.stroke();

        this.drawMachinedBolt(bctx, pivotX, pivotY, 4.2);

        // =========================================================================
        // 4. TACTILE RED INDUSTRIAL LEVER KNOB
        // =========================================================================
        const knobGrad = bctx.createRadialGradient(
            handleX - handleR * 0.34, handleY - handleR * 0.36, handleR * 0.12,
            handleX, handleY, handleR
        );
        knobGrad.addColorStop(0.00, vv.knobHighlight || '#fca5a5');
        knobGrad.addColorStop(0.24, vv.knobBright || '#ef4444');
        knobGrad.addColorStop(0.62, vv.knobMid || '#dc2626');
        knobGrad.addColorStop(0.88, vv.knobDark || '#991b1b');
        knobGrad.addColorStop(1.00, vv.knobShadow || '#651010');

        bctx.beginPath();
        bctx.arc(handleX, handleY, handleR, 0, Math.PI * 2);
        bctx.fillStyle = knobGrad;
        bctx.fill();

        // Subtle muted dark tint while latched UP on cooldown
        if (onCooldown && pulse <= 0) {
            bctx.save();
            bctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
            bctx.fill();
            bctx.restore();
        }

        // Responsive glow when grabbed, pulled upward, or triggered
        if (isGrabbed || pulse > 0) {
            bctx.save();
            bctx.globalAlpha = Math.min(0.48, (isGrabbed ? 0.24 : 0) + pulse * 0.42);
            bctx.fillStyle = vv.knobGlow || '#ff6b6b';
            bctx.fill();
            bctx.restore();
        }

        // Glossy specular crescent highlight on knob
        bctx.save();
        bctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        bctx.beginPath();
        bctx.ellipse(
            handleX - handleR * 0.30,
            handleY - handleR * 0.32,
            handleR * 0.34,
            handleR * 0.18,
            -0.65,
            0,
            Math.PI * 2
        );
        bctx.fill();
        bctx.restore();

        // Crisp knob outline
        bctx.beginPath();
        bctx.arc(handleX, handleY, handleR, 0, Math.PI * 2);
        bctx.lineWidth = 2.4;
        bctx.strokeStyle = strokeColor;
        bctx.stroke();

        bctx.restore();

        // Blit the composited lever onto the main overlay canvas
        ctx.drawImage(this._leverBuffer, 0, 0, bufW, bufH, originX, originY, bufW, bufH);
    }

    renderRoofPipeBore(ctx, physicsState, camX, camY) {
        const PhysicsValues = window.CC.PhysicsValues;
        const VisualValues = window.CC.VisualValues;
        const rp = (PhysicsValues && PhysicsValues.roofPipe) || {};
        const rv = (VisualValues && VisualValues.roofPipe) || {};

        const pipe = physicsState.roofPipe;
        const pipeX = pipe.x - camX;
        const recoilY = pipe.recoilOffset || 0;
        const ceilingY = physicsState.ceilingY - camY;
        const pipeLen = (rp.pipeLength !== undefined ? rp.pipeLength : 104) + recoilY;
        const boreW = rp.boreWidth !== undefined ? rp.boreWidth : 212;

        if (pipeX + boreW < -100 || pipeX - boreW > ctx.canvas.width + 100) return;

        const boreLeft = pipeX - boreW * 0.5;
        const boreGrad = ctx.createLinearGradient(boreLeft, ceilingY, boreLeft + boreW, ceilingY);
        boreGrad.addColorStop(0.00, '#030406');
        boreGrad.addColorStop(0.18, rv.boreInteriorMid || '#10141d');
        boreGrad.addColorStop(0.35, '#1b2230');
        boreGrad.addColorStop(0.50, rv.boreInteriorDark || '#05070a');
        boreGrad.addColorStop(0.75, rv.boreInteriorMid || '#10141d');
        boreGrad.addColorStop(1.00, '#030406');

        ctx.fillStyle = boreGrad;
        ctx.fillRect(boreLeft, ceilingY - 14, boreW, pipeLen + 12);

        // Internal metallic guide rails & roller tracks inside the bore
        const railOffsets = [-boreW * 0.36, -boreW * 0.14, boreW * 0.14, boreW * 0.36];
        for (const ro of railOffsets) {
            const rx = pipeX + ro;
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
            ctx.lineWidth = 3.0;
            ctx.beginPath();
            ctx.moveTo(rx, ceilingY);
            ctx.lineTo(rx, ceilingY + pipeLen);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(rx + 2, ceilingY);
            ctx.lineTo(rx + 2, ceilingY + pipeLen);
            ctx.stroke();
        }
    }

    renderRoofPipeExterior(ctx, physicsState, camX, camY) {
        const PhysicsValues = window.CC.PhysicsValues;
        const VisualValues = window.CC.VisualValues;
        const rp = (PhysicsValues && PhysicsValues.roofPipe) || {};
        const rv = (VisualValues && VisualValues.roofPipe) || {};

        const pipe = physicsState.roofPipe;
        const pipeX = pipe.x - camX;
        const ceilingY = physicsState.ceilingY - camY;
        const recoilY = pipe.recoilOffset || 0;

        const pipeW = rp.pipeWidth !== undefined ? rp.pipeWidth : 256;
        const boreW = rp.boreWidth !== undefined ? rp.boreWidth : 212;
        const baseLen = rp.pipeLength !== undefined ? rp.pipeLength : 104;
        const pipeLen = Math.max(55, baseLen + recoilY);
        const flangeW = rp.flangeWidth !== undefined ? rp.flangeWidth : 314;
        const flangeH = rp.flangeHeight !== undefined ? rp.flangeHeight : 26;
        const rimH = rp.nozzleRimHeight !== undefined ? rp.nozzleRimHeight : 22;

        if (pipeX + flangeW < -120 || pipeX - flangeW > ctx.canvas.width + 120) return;

        ctx.save();

        const bodyLeft = pipeX - pipeW * 0.5;
        const bodyTop = ceilingY + flangeH - 2;
        const bodyHeight = Math.max(24, pipeLen - flangeH - rimH + 4);
        const rimW = pipeW + 18;
        const rimLeft = pipeX - rimW * 0.5;
        const rimY = ceilingY + pipeLen - rimH;

        // =========================================================================
        // 0. TWIN SIDE BRAIDED HYDRAULIC HOSES & PNEUMATIC ACTUATOR RODS
        // =========================================================================
        for (const side of [-1, 1]) {
            const hoseStartX = pipeX + side * (pipeW * 0.5 + 14);
            const hoseStartY = ceilingY + flangeH;
            const hoseEndX = pipeX + side * (pipeW * 0.5 + 5);
            const hoseEndY = rimY + 4;

            // Braided steel hose
            ctx.save();
            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 6.0;
            ctx.beginPath();
            ctx.moveTo(hoseStartX, hoseStartY);
            ctx.bezierCurveTo(
                hoseStartX + side * 14, hoseStartY + bodyHeight * 0.35,
                hoseEndX + side * 12, hoseEndY - bodyHeight * 0.25,
                hoseEndX, hoseEndY
            );
            ctx.stroke();

            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 2.8;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.restore();

            // Auxiliary chrome guide strut beside pipe barrel
            const strutX = pipeX + side * (pipeW * 0.5 + 5) - 2.5;
            const strutGrad = ctx.createLinearGradient(strutX, 0, strutX + 5, 0);
            strutGrad.addColorStop(0, '#0f172a');
            strutGrad.addColorStop(0.4, '#f8fafc');
            strutGrad.addColorStop(1, '#1e293b');
            ctx.fillStyle = strutGrad;
            ctx.fillRect(strutX, hoseStartY, 5, Math.max(10, bodyHeight - 6));
            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(strutX, hoseStartY, 5, Math.max(10, bodyHeight - 6));
        }

        // =========================================================================
        // 1. MAIN CYLINDRICAL METALLIC PIPE BARREL (9-Stop Anisotropic Horizon Reflection)
        // =========================================================================
        const cylGrad = this.createHorizontalCylindricalMetalGrad(ctx, bodyLeft, bodyLeft + pipeW);

        ctx.fillStyle = cylGrad;
        ctx.fillRect(bodyLeft, bodyTop, pipeW, bodyHeight);

        // Lathe-machined horizontal brushed metal micro-grooves & vertical armor weld seams
        ctx.save();
        ctx.beginPath();
        ctx.rect(bodyLeft, bodyTop, pipeW, bodyHeight);
        ctx.clip();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1.0;
        for (let gy = bodyTop + 3; gy < bodyTop + bodyHeight; gy += 3.5) {
            ctx.beginPath();
            ctx.moveTo(bodyLeft, gy);
            ctx.lineTo(bodyLeft + pipeW, gy);
            ctx.stroke();
        }

        // Vertical riveted armor plate seams on the cylinder
        const seamOffsets = [-pipeW * 0.28, pipeW * 0.28];
        for (const so of seamOffsets) {
            ctx.strokeStyle = 'rgba(9, 11, 15, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(pipeX + so, bodyTop);
            ctx.lineTo(pipeX + so, bodyTop + bodyHeight);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(248, 250, 252, 0.28)';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(pipeX + so + 1.6, bodyTop);
            ctx.lineTo(pipeX + so + 1.6, bodyTop + bodyHeight);
            ctx.stroke();
        }

        // Cast contact shadow directly beneath the upper ceiling flange onto the barrel
        const topShadowGrad = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + 14);
        topShadowGrad.addColorStop(0, 'rgba(9, 11, 15, 0.78)');
        topShadowGrad.addColorStop(1, 'rgba(9, 11, 15, 0.0)');
        ctx.fillStyle = topShadowGrad;
        ctx.fillRect(bodyLeft, bodyTop, pipeW, 14);
        ctx.restore();

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rv.strokeColor || '#090b0f';
        ctx.strokeRect(bodyLeft, bodyTop, pipeW, bodyHeight);

        // Industrial Hazard Chevron Collar with metallic bevel welds
        const bandH = 15;
        const bandY = bodyTop + bodyHeight * 0.36 - bandH * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.rect(bodyLeft + 3, bandY, pipeW - 6, bandH);
        ctx.clip();

        ctx.fillStyle = rv.hazardYellow || '#f5a623';
        ctx.fillRect(bodyLeft + 3, bandY, pipeW - 6, bandH);

        ctx.fillStyle = rv.hazardBlack || '#14171c';
        for (let sx = bodyLeft - 24; sx < bodyLeft + pipeW + 24; sx += 20) {
            ctx.beginPath();
            ctx.moveTo(sx, bandY + bandH);
            ctx.lineTo(sx + 11, bandY);
            ctx.lineTo(sx + 20, bandY);
            ctx.lineTo(sx + 9, bandY + bandH);
            ctx.closePath();
            ctx.fill();
        }

        // Cylindrical shading overlay across hazard band so it curves with the metallic pipe
        const bandShade = ctx.createLinearGradient(bodyLeft, 0, bodyLeft + pipeW, 0);
        bandShade.addColorStop(0.00, 'rgba(9, 11, 15, 0.55)');
        bandShade.addColorStop(0.38, 'rgba(255, 255, 255, 0.18)');
        bandShade.addColorStop(0.55, 'rgba(9, 11, 15, 0.35)');
        bandShade.addColorStop(1.00, 'rgba(9, 11, 15, 0.62)');
        ctx.fillStyle = bandShade;
        ctx.fillRect(bodyLeft + 3, bandY, pipeW - 6, bandH);
        ctx.restore();

        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bodyLeft + 3, bandY, pipeW - 6, bandH);

        // =========================================================================
        // 2. MACHINED BRASS WIPER GLAND COLLAR & FLUTED KNURLING
        // =========================================================================
        const brassH = 11;
        const brassY = rimY - brassH;
        const brassLeft = bodyLeft - 5;
        const brassW = pipeW + 10;

        ctx.fillStyle = this.createBrassGrad(ctx, brassLeft, 0, brassLeft + brassW, 0);
        this.traceChamferedRect(ctx, brassLeft, brassY, brassW, brassH, 2.5);
        ctx.fill();
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = rv.strokeColor || '#090b0f';
        ctx.stroke();

        // Vertical knurling flutes across the brass collar
        ctx.strokeStyle = 'rgba(9, 11, 15, 0.52)';
        ctx.lineWidth = 1.2;
        for (let fx = brassLeft + 6; fx <= brassLeft + brassW - 6; fx += 5.5) {
            ctx.beginPath();
            ctx.moveTo(fx, brassY + 2.2);
            ctx.lineTo(fx, brassY + brassH - 2.2);
            ctx.stroke();
        }

        // Specular highlight line across upper edge of brass collar
        ctx.strokeStyle = 'rgba(255, 251, 235, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(brassLeft + 4, brassY + 2.2);
        ctx.lineTo(brassLeft + brassW - 4, brassY + 2.2);
        ctx.stroke();

        // =========================================================================
        // 3. HEAVY CHAMFERED BOTTOM NOZZLE RIM & MECHANICAL RETENTION CLAMPS
        // =========================================================================
        const valveOpen = pipe.valveOpenAmount || 0;
        const flapSpread = valveOpen * 16;
        const flapAngle = valveOpen * 0.45;

        for (const side of [-1, 1]) {
            ctx.save();
            const pivotX = pipeX + side * (boreW * 0.5 + 6 + flapSpread * 0.3);
            const pivotY = rimY + rimH - 2;
            ctx.translate(pivotX, pivotY);
            ctx.rotate(-side * flapAngle);

            const jawGrad = ctx.createLinearGradient(-side * 26, -6, 0, 14);
            jawGrad.addColorStop(0, '#94a3b8');
            jawGrad.addColorStop(0.45, '#475569');
            jawGrad.addColorStop(1, '#1e293b');

            ctx.fillStyle = jawGrad;
            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-side * 22, 13);
            ctx.lineTo(-side * 28, 7);
            ctx.lineTo(-side * 8, -5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            this.drawMachinedBolt(ctx, -side * 5, 1, 2.8);
            ctx.restore();
        }

        // Heavy Chamfered Nozzle Lip Collar
        const rimGrad = this.createHorizontalCylindricalMetalGrad(ctx, rimLeft, rimLeft + rimW);
        ctx.beginPath();
        ctx.moveTo(rimLeft + 6, rimY);
        ctx.lineTo(rimLeft + rimW - 6, rimY);
        ctx.lineTo(rimLeft + rimW, rimY + 6);
        ctx.lineTo(rimLeft + rimW - 5, rimY + rimH);
        ctx.lineTo(rimLeft + 5, rimY + rimH);
        ctx.lineTo(rimLeft, rimY + 6);
        ctx.closePath();

        ctx.fillStyle = rimGrad;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rv.strokeColor || '#090b0f';
        ctx.stroke();

        // Top specular rim bevel on nozzle collar
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rimLeft + 7, rimY + 2.2);
        ctx.lineTo(rimLeft + rimW - 7, rimY + 2.2);
        ctx.stroke();

        // Dark recessed bore opening lip at the bottom edge
        ctx.fillStyle = '#05070a';
        ctx.fillRect(pipeX - boreW * 0.5, rimY + rimH - 5, boreW, 5);

        // Bolts & Status LEDs along the nozzle collar
        this.drawMachinedBolt(ctx, rimLeft + 16, rimY + rimH * 0.48, 3.6);
        this.drawMachinedBolt(ctx, rimLeft + rimW - 16, rimY + rimH * 0.48, 3.6);

        const isFlashing = (pipe.dropFlashTimer || 0) > 0;
        const onCooldown = physicsState.wallLever && physicsState.wallLever.cooldownTimer > 0;
        const ledCol = isFlashing
            ? (rv.indicatorDrop || '#22c55e')
            : (onCooldown ? (rv.indicatorCooldown || '#f59e0b') : (rv.indicatorReady || '#38bdf8'));
        this.drawStatusLED(ctx, pipeX, rimY + rimH * 0.46, 4.2, ledCol);

        // =========================================================================
        // 4. UPPER HEAVY RIVETED CEILING MOUNTING FLANGE & STRUCTURAL GUSSETS
        // =========================================================================
        const flangeLeft = pipeX - flangeW * 0.5;
        const flangeTop = ceilingY - 2;
        const flangeGrad = this.createHorizontalCylindricalMetalGrad(ctx, flangeLeft, flangeLeft + flangeW);

        ctx.beginPath();
        ctx.moveTo(flangeLeft, flangeTop);
        ctx.lineTo(flangeLeft + flangeW, flangeTop);
        ctx.lineTo(flangeLeft + flangeW, flangeTop + flangeH - 6);
        ctx.lineTo(flangeLeft + flangeW - 8, flangeTop + flangeH);
        ctx.lineTo(flangeLeft + 8, flangeTop + flangeH);
        ctx.lineTo(flangeLeft, flangeTop + flangeH - 6);
        ctx.closePath();

        ctx.fillStyle = flangeGrad;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rv.strokeColor || '#090b0f';
        ctx.stroke();

        // Specular lower bevel highlight on ceiling flange
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(flangeLeft + 9, flangeTop + flangeH - 2.2);
        ctx.lineTo(flangeLeft + flangeW - 9, flangeTop + flangeH - 2.2);
        ctx.stroke();

        // Chamfered Structural Gusset Ribs connecting ceiling flange to pipe barrel
        for (const side of [-1, 1]) {
            const gx = pipeX + side * (pipeW * 0.5);
            const gGrad = ctx.createLinearGradient(gx, flangeTop + flangeH, gx + side * 22, flangeTop + flangeH + 26);
            gGrad.addColorStop(0, side < 0 ? '#64748b' : '#334155');
            gGrad.addColorStop(1, '#0f172a');

            ctx.fillStyle = gGrad;
            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(gx, flangeTop + flangeH);
            ctx.lineTo(gx + side * 22, flangeTop + flangeH);
            ctx.lineTo(gx + side * 22, flangeTop + flangeH + 5);
            ctx.lineTo(gx, flangeTop + flangeH + 26);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // 6 Machined Hex Bolts across ceiling flange
        const boltY = flangeTop + flangeH * 0.52;
        const boltPositions = [
            -flangeW * 0.43,
            -flangeW * 0.30,
            -flangeW * 0.16,
             flangeW * 0.16,
             flangeW * 0.30,
             flangeW * 0.43
        ];
        for (const bx of boltPositions) {
            this.drawMachinedBolt(ctx, pipeX + bx, boltY, 4.0);
        }

        ctx.restore();
    }

    drawMachinedBolt(ctx, x, y, radius) {
        ctx.save();
        // Socket recess
        ctx.fillStyle = '#090b0f';
        ctx.beginPath();
        ctx.arc(x, y, radius + 1.2, 0, Math.PI * 2);
        ctx.fill();

        // Metallic hex head directional gradient
        const grad = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
        grad.addColorStop(0, '#f8fafc');
        grad.addColorStop(0.45, '#94a3b8');
        grad.addColorStop(1, '#334155');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Inner hex socket
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    drawStatusLED(ctx, x, y, radius, color) {
        ctx.save();
        ctx.fillStyle = '#090b0f';
        ctx.beginPath();
        ctx.arc(x, y, radius + 2.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = color;
        ctx.shadowBlur = 9;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(x - radius * 0.28, y - radius * 0.28, radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
};
