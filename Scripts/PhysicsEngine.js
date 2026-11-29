window.CC = window.CC || {};

/**
 * 2D Getting-Over-It Style Physics Engine
 */
window.CC.PhysicsEngine = class PhysicsEngine {
    constructor(viewportWidth, viewportHeight, callbacks = {}) {
        const PhysicsValues = window.CC.PhysicsValues;
        this.callbacks = callbacks;
        this.viewportWidth = viewportWidth;
        this.viewportHeight = viewportHeight;

        this.groundY = this.computeGroundY(viewportHeight);
        this.roomCenterX = viewportWidth * 0.5;
        this.leftWallX = 0;
        this.rightWallX = viewportWidth;
        this.roomHeight = 1100;
        this.ceilingY = this.groundY - this.roomHeight;
        this.blocks = [];
        this.pendingFractures = [];
        this.pendingPulverizes = [];
        this.activeTool = 'hand'; // 'hand' | 'vacuum'

        this.storage = {
            area: 0,
            cash: 0,
            fillRatio: 0,
            sloshAngle: 0,
            suctionPulse: 0,
            draining: false
        };

        this.sellZone = {
            x: this.leftWallX,
            y: this.groundY,
            width: (PhysicsValues.sellZone && PhysicsValues.sellZone.width) || 240,
            height: (PhysicsValues.sellZone && PhysicsValues.sellZone.height) || 250,
            active: false,
            pullIntensity: 0
        };

        const wl = PhysicsValues.wallLever || {};
        const gvDispenser = (window.CC.GameValues && window.CC.GameValues.dispenser) || {};
        const initCooldown = gvDispenser.cooldownSeconds !== undefined ? gvDispenser.cooldownSeconds : 60.0;
        const initSwing = wl.maxSwingAngle !== undefined ? wl.maxSwingAngle : 0.65;
        const initArmLen = wl.armLength !== undefined ? wl.armLength : 78;
        const initInset = wl.pivotInsetX !== undefined ? wl.pivotInsetX : 18;
        const initOffsetY = wl.offsetFromGroundY !== undefined ? wl.offsetFromGroundY : 130;
        const initAngle = Math.PI - initSwing; // starts DOWN (ready to be pulled up)

        this.wallLever = {
            x: this.rightWallX,
            y: this.groundY - initOffsetY,
            pivotX: this.rightWallX - initInset,
            pivotY: this.groundY - initOffsetY,
            handleX: (this.rightWallX - initInset) + Math.cos(initAngle) * initArmLen,
            handleY: (this.groundY - initOffsetY) + Math.sin(initAngle) * initArmLen,
            angle: initAngle,
            position: 0,           // 0 = fully DOWN (ready), 1 = fully UP (triggered/latched)
            angularVel: 0,         // normalized position velocity (units/s)
            appliedTorque: 0,
            isLatchedUp: false,
            isReady: true,
            cooldownTimer: 0,
            cooldownDuration: initCooldown,
            pulseTimer: 0,
            pullCount: 0
        };

        this.roofPipe = {
            x: this.roomCenterX,
            y: this.ceilingY,
            recoilOffset: 0,
            recoilVel: 0,
            valveOpenAmount: 0,
            dropFlashTimer: 0,
            dispensedCount: 0
        };

        this.stepLeverTorque = 0;
        this.stepLeverImpulse = 0;
        this.lastBallForceX = 0;
        this.lastBlockForceX = 0;

        this.updateRoomBounds();

        const startX = this.roomCenterX;
        const startY = this.groundY - PhysicsValues.ball.radius - 140;

        this.ball = {
            x: startX,
            y: startY,
            vx: 0,
            vy: 0,
            radius: PhysicsValues.ball.radius,
            mass: PhysicsValues.ball.mass,
            angle: 0,
            angularVel: 0,
            onGround: false
        };

        this.hand = {
            x: startX + 110,
            y: startY,
            vx: 0,
            vy: 0,
            radius: PhysicsValues.arm.handRadius,
            angle: 0,
            currentLength: 110,
            targetLength: 110,
            loadRatio: 0
        };

        this.desiredOffset = { x: 110, y: 0 };
        this.rawTargetOffset = { x: 110, y: 0 };

        this.handPlanted = false;
        this.plantedSurface = 'none'; // 'ground' | 'ceiling' | 'leftWall' | 'rightWall' | 'block' | 'none'
        this.plantedBlock = null;
        this.plantedBlockLocalX = 0;
        this.plantedBlockLocalY = 0;
        this.plantedSurfaceAngle = Math.PI * 0.5;
        this.wasHandPlanted = false;
        this.isClenching = false;
        this.handPose = 'open';

        this.initTestBlocks();
    }

    createBlock(x, y, vx = 0, vy = 0, angularVel = 0) {
        const PhysicsValues = window.CC.PhysicsValues;
        const CrunchValues = window.CC.CrunchValues;
        const tb = PhysicsValues.testBlock || {};
        const rockSizePx = (CrunchValues && CrunchValues.rockSize > 0) ? (CrunchValues.rockSize * 100) : null;
        const w = rockSizePx || tb.width || 96;
        const h = rockSizePx || tb.height || 96;
        const hw = w * 0.5;
        const hh = h * 0.5;
        const baseMass = tb.mass || 8.5;
        const mass = rockSizePx ? baseMass * ((w * h) / 40000) : baseMass;

        const nextSeed = ((this.roofPipe ? this.roofPipe.dispensedCount : 0) + this.blocks.length + 1) * 1.6180339;
        const vertices = [
            { x: -hw, y: -hh },
            { x:  hw, y: -hh },
            { x:  hw, y:  hh },
            { x: -hw, y:  hh }
        ];

        return {
            x: Math.max(this.leftWallX + w * 0.55, Math.min(this.rightWallX - w * 0.55, x)),
            y: Math.max(this.ceilingY + h * 0.5, Math.min(this.groundY - h * 0.5, y)),
            vx: vx,
            vy: vy,
            vertices: vertices,
            convexParts: [vertices],
            area: w * h,
            boundRadius: Math.hypot(hw, hh),
            boundHalfW: hw,
            boundHalfH: hh,
            width: w,
            height: h,
            mass: mass,
            inertia: (mass * (w * w + h * h)) / 12.0,
            angle: 0,
            angularVel: angularVel,
            restitution: tb.restitution !== undefined ? tb.restitution : 0.24,
            friction: tb.friction !== undefined ? tb.friction : 0.82,
            angularDamping: tb.angularDamping !== undefined ? tb.angularDamping : 0.98,
            fromPipeAge: 0,
            seed: nextSeed,
            texOffsetX: 0,
            texOffsetY: 0,
            origHalfW: hw,
            origHalfH: hh,
            scars: [],
            scarCooldown: 0,
            fractureCooldown: 0,
            fractureGeneration: 0,
            isFragment: false
        };
    }

    initTestBlocks() {
        const PhysicsValues = window.CC.PhysicsValues;
        const CrunchValues = window.CC.CrunchValues;
        const tb = PhysicsValues.testBlock || {};
        this.blocks = [];
        if (tb.enabled === false) return;

        const h = (CrunchValues && CrunchValues.rockSize > 0) ? (CrunchValues.rockSize * 100) : (tb.height || 96);
        const spawnX = this.roomCenterX + (tb.spawnOffsetX !== undefined ? tb.spawnOffsetX : 220);
        const spawnY = this.groundY - h * 0.5 + (tb.spawnOffsetY !== undefined ? tb.spawnOffsetY : -60);

        const initialBlock = this.createBlock(spawnX, spawnY, 0, 0, 0);
        initialBlock.fromPipeAge = 99;
        this.blocks.push(initialBlock);
    }

    dispenseBlockFromRoofPipe() {
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const CrunchValues = window.CC.CrunchValues;
        const tb = PhysicsValues.testBlock || {};
        const rp = PhysicsValues.roofPipe || {};

        const maxBlocks = rp.maxBlocksInRoom || 24;
        if (this.blocks.length >= maxBlocks) {
            const removeIdx = this.blocks.findIndex((b) => b !== this.plantedBlock);
            if (removeIdx !== -1) {
                this.blocks.splice(removeIdx, 1);
            }
        }

        const h = (CrunchValues && CrunchValues.rockSize > 0) ? (CrunchValues.rockSize * 100) : (tb.height || 96);
        const pipeX = this.roomCenterX + (rp.offsetXFromCenter || 0);
        const pipeLength = rp.pipeLength || 86;
        const spawnX = pipeX;
        const spawnY = this.ceilingY + h * 0.5 + 4;
        const vx = (Math.random() - 0.5) * 2.0 * (rp.ejectSpeedXVariance !== undefined ? rp.ejectSpeedXVariance : 24);
        const vy = rp.ejectSpeedY !== undefined ? rp.ejectSpeedY : 180;
        const angVel = (Math.random() - 0.5) * 2.0 * (rp.ejectAngularVariance !== undefined ? rp.ejectAngularVariance : 0.55);

        const newBlock = this.createBlock(spawnX, spawnY, vx, vy, angVel);
        newBlock.fromPipeAge = 0;
        newBlock.pipeDropProtected = true;
        this.blocks.push(newBlock);

        if (this.roofPipe) {
            this.roofPipe.recoilVel = -180;
            this.roofPipe.valveOpenAmount = 1.0;
            this.roofPipe.dropFlashTimer = 0.7;
            this.roofPipe.dispensedCount += 1;
        }

        if (GameValues && GameValues.stats) {
            GameValues.stats.blocksDispensed = (GameValues.stats.blocksDispensed || 0) + 1;
        }

        this.emitImpact(pipeX, this.ceilingY + pipeLength, 270, 'block');
    }

    updateRoomBounds() {
        const PhysicsValues = window.CC.PhysicsValues;
        const roomCfg = PhysicsValues.room || {};
        const configuredWidth = roomCfg.sideWallsDistance !== undefined
            ? roomCfg.sideWallsDistance
            : roomCfg.width;
        const minWidth = roomCfg.minWidth || 320;
        const roomWidth = Math.max(minWidth, configuredWidth !== undefined ? configuredWidth : 1800);

        const configuredHeight = roomCfg.height !== undefined ? roomCfg.height : 1100;
        const minHeight = roomCfg.minHeight || 360;
        const roomHeight = Math.max(minHeight, configuredHeight);

        this.roomWidth = roomWidth;
        this.roomHeight = roomHeight;
        this.leftWallX = this.roomCenterX - roomWidth * 0.5;
        this.rightWallX = this.roomCenterX + roomWidth * 0.5;
        this.ceilingY = this.groundY - roomHeight;

        this.syncWallLeverGeometry();

        const rp = PhysicsValues.roofPipe || {};
        if (this.roofPipe) {
            this.roofPipe.x = this.roomCenterX + (rp.offsetXFromCenter || 0);
            this.roofPipe.y = this.ceilingY;
        }

        const sz = PhysicsValues.sellZone || {};
        if (this.sellZone) {
            this.sellZone.x = this.leftWallX;
            this.sellZone.y = this.groundY;
            this.sellZone.width = sz.width || 240;
            this.sellZone.height = sz.height || 250;
        }

        if (this.ball) {
            const minBallX = this.leftWallX + this.ball.radius;
            const maxBallX = this.rightWallX - this.ball.radius;
            const minBallY = this.ceilingY + this.ball.radius;
            const maxBallY = this.groundY - this.ball.radius;
            if (this.ball.x < minBallX) this.ball.x = minBallX;
            if (this.ball.x > maxBallX) this.ball.x = maxBallX;
            if (this.ball.y < minBallY) this.ball.y = minBallY;
            if (this.ball.y > maxBallY) this.ball.y = maxBallY;
        }
        if (this.hand) {
            const minHandX = this.leftWallX + this.hand.radius;
            const maxHandX = this.rightWallX - this.hand.radius;
            const minHandY = this.ceilingY + this.hand.radius;
            const maxHandY = this.groundY - this.hand.radius;
            if (this.hand.x < minHandX) this.hand.x = minHandX;
            if (this.hand.x > maxHandX) this.hand.x = maxHandX;
            if (this.hand.y < minHandY) this.hand.y = minHandY;
            if (this.hand.y > maxHandY) this.hand.y = maxHandY;
        }
    }

    syncWallLeverGeometry() {
        const PhysicsValues = window.CC.PhysicsValues;
        const wl = (PhysicsValues && PhysicsValues.wallLever) || {};
        const lever = this.wallLever;
        if (!lever) return;

        const offsetY = wl.offsetFromGroundY !== undefined ? wl.offsetFromGroundY : 130;
        const insetX = wl.pivotInsetX !== undefined ? wl.pivotInsetX : 18;
        const armLen = wl.armLength !== undefined ? wl.armLength : 78;
        const maxSwing = wl.maxSwingAngle !== undefined ? wl.maxSwingAngle : 0.65;

        const pos = Math.max(0, Math.min(1, lever.position || 0));
        lever.position = pos;
        lever.x = this.rightWallX;
        lever.y = this.groundY - offsetY;
        lever.pivotX = this.rightWallX - insetX;
        lever.pivotY = lever.y;
        lever.angle = (Math.PI - maxSwing) + pos * (maxSwing * 2.0);
        lever.handleX = lever.pivotX + Math.cos(lever.angle) * armLen;
        lever.handleY = lever.pivotY + Math.sin(lever.angle) * armLen;
    }

    setRoomWidth(widthPx) {
        const PhysicsValues = window.CC.PhysicsValues;
        PhysicsValues.room = PhysicsValues.room || {};
        const minWidth = PhysicsValues.room.minWidth || 320;
        PhysicsValues.room.width = Math.max(minWidth, Number(widthPx) || 1800);
        if (PhysicsValues.room.sideWallsDistance !== undefined) {
            PhysicsValues.room.sideWallsDistance = PhysicsValues.room.width;
        }
        this.updateRoomBounds();
    }

    setRoomHeight(heightPx) {
        const PhysicsValues = window.CC.PhysicsValues;
        PhysicsValues.room = PhysicsValues.room || {};
        const minHeight = PhysicsValues.room.minHeight || 360;
        PhysicsValues.room.height = Math.max(minHeight, Number(heightPx) || 1100);
        this.updateRoomBounds();
    }

    computeGroundY(height) {
        const PhysicsValues = window.CC.PhysicsValues;
        const groundHeight = Math.max(
            PhysicsValues.ground.minHeightPx,
            Math.floor(height * PhysicsValues.ground.heightRatio)
        );
        return height - groundHeight;
    }

    resize(width, height) {
        this.viewportWidth = width;
        this.viewportHeight = height;
        this.groundY = this.computeGroundY(height);
        this.updateRoomBounds();
        if (this.ball.y + this.ball.radius > this.groundY) {
            this.ball.y = this.groundY - this.ball.radius;
        }
        if (this.ball.x - this.ball.radius < this.leftWallX) {
            this.ball.x = this.leftWallX + this.ball.radius;
        } else if (this.ball.x + this.ball.radius > this.rightWallX) {
            this.ball.x = this.rightWallX - this.ball.radius;
        }
    }

    setCursorWorldTarget(worldX, worldY) {
        const PhysicsValues = window.CC.PhysicsValues;
        const dx = worldX - this.ball.x;
        const dy = worldY - this.ball.y;
        const dist = Math.hypot(dx, dy) || 0.0001;

        const clampedLen = Math.max(
            PhysicsValues.arm.minReach,
            Math.min(PhysicsValues.arm.maxReach, dist)
        );

        this.rawTargetOffset.x = (dx / dist) * clampedLen;
        this.rawTargetOffset.y = (dy / dist) * clampedLen;
    }

    setClenching(isClenching) {
        this.isClenching = isClenching;
    }

    setActiveTool(tool) {
        const nextTool = tool === 'vacuum' ? 'vacuum' : 'hand';
        if (this.activeTool !== nextTool) {
            this.activeTool = nextTool;
            if (nextTool === 'vacuum') {
                this.handPlanted = false;
                this.plantedSurface = 'none';
                this.plantedBlock = null;
            }
        }
    }

    update(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        this.updateRoomBounds();
        const clampedDt = Math.min(dt, PhysicsValues.world.maxDeltaTime);
        const subSteps = PhysicsValues.world.subSteps;
        const subDt = clampedDt / subSteps;

        for (let step = 0; step < subSteps; step++) {
            this.stepPhysics(subDt);
        }

        if (this.handPlanted && this.plantedSurface !== 'block' && this.plantedSurface !== 'lever') {
            this.handPose = 'planted';
        } else if (this.isClenching) {
            this.handPose = 'crunch';
        } else {
            this.handPose = 'open';
        }
    }

    collideCircleWithBlock(cx, cy, radius, block) {
        const dx = cx - block.x;
        const dy = cy - block.y;
        const maxDist = (block.boundRadius || Math.hypot(block.width * 0.5, block.height * 0.5)) + radius;
        if (dx * dx + dy * dy > maxDist * maxDist) {
            return null;
        }

        const cosA = Math.cos(-block.angle);
        const sinA = Math.sin(-block.angle);
        const lx = dx * cosA - dy * sinA;
        const ly = dx * sinA + dy * cosA;

        const verts = block.vertices;
        const n = verts.length;

        let minSegDistSq = Infinity;
        let closestClx = lx;
        let closestCly = ly;
        let closestEdgeNx = 0;
        let closestEdgeNy = -1;
        let isInside = false;

        for (let i = 0, j = n - 1; i < n; j = i++) {
            const a = verts[i];
            const b = verts[(i + 1) % n];
            const ex = b.x - a.x;
            const ey = b.y - a.y;
            const eLenSq = ex * ex + ey * ey;
            if (eLenSq >= 1e-8) {
                const t = Math.max(0, Math.min(1, ((lx - a.x) * ex + (ly - a.y) * ey) / eLenSq));
                const px = a.x + ex * t;
                const py = a.y + ey * t;
                const dpx = lx - px;
                const dpy = ly - py;
                const dSq = dpx * dpx + dpy * dpy;
                if (dSq < minSegDistSq) {
                    minSegDistSq = dSq;
                    closestClx = px;
                    closestCly = py;
                    const eLen = Math.sqrt(eLenSq);
                    // Outward unit normal for positive-area Y-down simple polygon
                    closestEdgeNx = ey / eLen;
                    closestEdgeNy = -ex / eLen;
                }
            }

            // Even-odd ray-casting point-in-polygon test (works for both convex & concave polygons)
            const vi = verts[i];
            const vj = verts[j];
            if (((vi.y > ly) !== (vj.y > ly)) &&
                (lx < (vj.x - vi.x) * (ly - vi.y) / ((vj.y - vi.y) || 1e-12) + vi.x)) {
                isInside = !isInside;
            }
        }

        let nlx = closestEdgeNx;
        let nly = closestEdgeNy;
        let clx = closestClx;
        let cly = closestCly;
        let penetration = 0;

        let grabLocalX = clx;
        let grabLocalY = cly;

        if (isInside) {
            // Circle center is inside the (possibly concave) polygon:
            // keep exact interior point for claw grabbing, push contact to nearest boundary edge for ball collision
            grabLocalX = lx;
            grabLocalY = ly;
            const dist = Math.sqrt(minSegDistSq);
            if (dist > 1e-5) {
                nlx = (closestClx - lx) / dist;
                nly = (closestCly - ly) / dist;
            } else {
                nlx = closestEdgeNx;
                nly = closestEdgeNy;
            }
            penetration = radius + dist;
        } else {
            if (minSegDistSq >= radius * radius) {
                return null;
            }
            const dist = Math.sqrt(minSegDistSq);
            if (dist > 1e-5) {
                nlx = (lx - closestClx) / dist;
                nly = (ly - closestCly) / dist;
            } else {
                nlx = closestEdgeNx;
                nly = closestEdgeNy;
            }
            penetration = radius - dist;
        }

        const cosW = cosA;
        const sinW = -sinA;
        const nx = nlx * cosW - nly * sinW;
        const ny = nlx * sinW + nly * cosW;
        const contactX = block.x + (clx * cosW - cly * sinW);
        const contactY = block.y + (clx * sinW + cly * cosW);
        const grabWorldX = block.x + (grabLocalX * cosW - grabLocalY * sinW);
        const grabWorldY = block.y + (grabLocalX * sinW + grabLocalY * cosW);

        return {
            nx,
            ny,
            nlx,
            nly,
            clx,
            cly,
            contactX,
            contactY,
            grabLocalX,
            grabLocalY,
            grabWorldX,
            grabWorldY,
            penetration
        };
    }

    stepPhysics(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const { world, room, ground, ball: ballCfg, arm: armCfg, feedback } = PhysicsValues;
        const wl = PhysicsValues.wallLever || {};

        this.stepLeverTorque = 0;
        this.stepLeverImpulse = 0;
        this.lastBallForceX = 0;
        this.lastBlockForceX = 0;

        const followAlpha = 1.0 - Math.exp(-armCfg.mouseFollowSpeed * dt);
        const prevDesiredX = this.desiredOffset.x;
        const prevDesiredY = this.desiredOffset.y;

        this.desiredOffset.x += (this.rawTargetOffset.x - this.desiredOffset.x) * followAlpha;
        this.desiredOffset.y += (this.rawTargetOffset.y - this.desiredOffset.y) * followAlpha;

        const actuatorVx = (this.desiredOffset.x - prevDesiredX) / Math.max(dt, 0.00001);
        const actuatorVy = (this.desiredOffset.y - prevDesiredY) / Math.max(dt, 0.00001);

        this.ball.vy += world.gravity * dt;

        const unobstructedHandX = this.ball.x + this.desiredOffset.x;
        const unobstructedHandY = this.ball.y + this.desiredOffset.y;
        const contactFloorY = this.groundY - this.hand.radius;
        const contactCeilingY = this.ceilingY + this.hand.radius;
        const contactLeftX = this.leftWallX + this.hand.radius;
        const contactRightX = this.rightWallX - this.hand.radius;

        const lever = this.wallLever;
        const leverHandleR = wl.handleRadius !== undefined ? wl.handleRadius : 18;
        const leverGrabPad = wl.grabPadding !== undefined ? wl.grabPadding : 14;
        const leverArmLen = wl.armLength !== undefined ? wl.armLength : 78;

        // Check if claw is close enough to grab the lever handle (when lever is ready / not locked on cooldown)
        const distHandToLever = lever
            ? Math.hypot(unobstructedHandX - lever.handleX, unobstructedHandY - lever.handleY)
            : Infinity;
        const touchingLever = !!(lever && lever.isReady && distHandToLever <= (leverHandleR + this.hand.radius + leverGrabPad));

        // Unclenched claw sweeping upward against the lever handle can also push/flip it up
        if (lever && lever.isReady && !this.handPlanted && !this.isClenching &&
            distHandToLever <= (leverHandleR + this.hand.radius + 6)) {
            const clawVx = this.ball.vx + actuatorVx;
            const clawVy = this.ball.vy + actuatorVy;
            const tx = -Math.sin(lever.angle);
            const ty = Math.cos(lever.angle);
            const tangentSpeed = clawVx * tx + clawVy * ty;
            if (tangentSpeed > 25) {
                const pushTorque = tangentSpeed * this.ball.mass * leverArmLen * 4.2;
                this.stepLeverTorque += pushTorque;
                this.hand.loadRatio = Math.max(this.hand.loadRatio, Math.min(0.65, tangentSpeed / 650));
            }
        }

        const touchingFloor = unobstructedHandY >= contactFloorY;
        const touchingCeiling = unobstructedHandY <= contactCeilingY;
        const touchingLeftWall = unobstructedHandX <= contactLeftX;
        const touchingRightWall = unobstructedHandX >= contactRightX;

        // Check if unobstructed hand touches any test block
        let touchedBlockHit = null;
        let touchedBlock = null;
        for (const blk of this.blocks) {
            const hit = this.collideCircleWithBlock(unobstructedHandX, unobstructedHandY, this.hand.radius + 1.5, blk);
            if (hit) {
                touchedBlockHit = hit;
                touchedBlock = blk;
                break;
            }
        }

        const shouldGrabSurface = (this.activeTool === 'hand') && this.isClenching && (
            this.handPlanted || touchingLever || touchingFloor || touchingCeiling || touchingLeftWall || touchingRightWall || touchedBlock !== null
        );

        if (shouldGrabSurface) {
            if (!this.handPlanted) {
                const clampedX = Math.max(contactLeftX, Math.min(contactRightX, unobstructedHandX));
                const clampedY = Math.max(contactCeilingY, Math.min(contactFloorY, unobstructedHandY));

                if (touchingLever && lever) {
                    this.plantedSurface = 'lever';
                    this.plantedBlock = null;
                    this.plantedSurfaceAngle = this.hand.angle;
                    this.hand.x = lever.handleX;
                    this.hand.y = lever.handleY;
                } else if (touchedBlock && touchedBlockHit) {
                    this.plantedSurface = 'block';
                    this.plantedBlock = touchedBlock;
                    this.plantedBlockLocalX = touchedBlockHit.grabLocalX;
                    this.plantedBlockLocalY = touchedBlockHit.grabLocalY;
                    this.plantedSurfaceAngle = this.hand.angle;

                    const impactVel = Math.hypot(this.ball.vx + actuatorVx - touchedBlock.vx, this.ball.vy + actuatorVy - touchedBlock.vy);
                    if (impactVel > feedback.slamVelocityThreshold) {
                        this.emitImpact(touchedBlockHit.grabWorldX, touchedBlockHit.grabWorldY, impactVel * 0.75, 'claw');
                    }
                    this.hand.x = touchedBlockHit.grabWorldX;
                    this.hand.y = touchedBlockHit.grabWorldY;
                } else if (touchingLeftWall && (!touchingFloor || (contactLeftX - unobstructedHandX) >= (unobstructedHandY - contactFloorY))) {
                    this.plantedSurface = 'leftWall';
                    this.plantedSurfaceAngle = Math.PI;
                    const impactVel = Math.max(0, -(this.ball.vx + actuatorVx));
                    if (impactVel > feedback.slamVelocityThreshold) {
                        this.emitImpact(this.leftWallX, clampedY, impactVel * 0.85, 'claw');
                    }
                    this.hand.x = clampedX;
                    this.hand.y = clampedY;
                } else if (touchingRightWall && (!touchingFloor || (unobstructedHandX - contactRightX) >= (unobstructedHandY - contactFloorY))) {
                    this.plantedSurface = 'rightWall';
                    this.plantedSurfaceAngle = 0;
                    const impactVel = Math.max(0, this.ball.vx + actuatorVx);
                    if (impactVel > feedback.slamVelocityThreshold) {
                        this.emitImpact(this.rightWallX, clampedY, impactVel * 0.85, 'claw');
                    }
                    this.hand.x = clampedX;
                    this.hand.y = clampedY;
                } else if (touchingCeiling) {
                    this.plantedSurface = 'ceiling';
                    this.plantedSurfaceAngle = -Math.PI * 0.5;
                    const impactVel = Math.max(0, -(this.ball.vy + actuatorVy));
                    if (impactVel > feedback.slamVelocityThreshold) {
                        this.emitImpact(clampedX, this.ceilingY, impactVel * 0.85, 'claw');
                    }
                    this.hand.x = clampedX;
                    this.hand.y = clampedY;
                } else {
                    this.plantedSurface = 'ground';
                    this.plantedSurfaceAngle = Math.PI * 0.5;
                    const impactVel = Math.max(0, this.ball.vy + actuatorVy);
                    if (impactVel > feedback.slamVelocityThreshold) {
                        this.emitImpact(clampedX, this.groundY, impactVel * 0.85, 'claw');
                    }
                    this.hand.x = clampedX;
                    this.hand.y = clampedY;
                }
            }

            this.handPlanted = true;
            if (this.plantedSurface === 'lever' && lever) {
                const maxSwing = wl.maxSwingAngle !== undefined ? wl.maxSwingAngle : 0.65;
                const angVelRad = (lever.angularVel || 0) * (maxSwing * 2.0);
                this.hand.x = lever.handleX;
                this.hand.y = lever.handleY;
                this.hand.vx = -Math.sin(lever.angle) * leverArmLen * angVelRad;
                this.hand.vy = Math.cos(lever.angle) * leverArmLen * angVelRad;
            } else if (this.plantedSurface === 'block' && this.plantedBlock) {
                const blk = this.plantedBlock;
                const cosW = Math.cos(blk.angle);
                const sinW = Math.sin(blk.angle);
                const rx = this.plantedBlockLocalX * cosW - this.plantedBlockLocalY * sinW;
                const ry = this.plantedBlockLocalX * sinW + this.plantedBlockLocalY * cosW;
                this.hand.x = Math.max(contactLeftX, Math.min(contactRightX, blk.x + rx));
                this.hand.y = Math.max(contactCeilingY, Math.min(contactFloorY, blk.y + ry));
                this.hand.vx = blk.vx - blk.angularVel * ry;
                this.hand.vy = blk.vy + blk.angularVel * rx;
            } else if (this.plantedSurface === 'leftWall') {
                this.hand.x = contactLeftX;
                this.hand.y = Math.max(contactCeilingY, Math.min(contactFloorY, this.hand.y));
                this.hand.vx = 0;
                this.hand.vy = 0;
            } else if (this.plantedSurface === 'rightWall') {
                this.hand.x = contactRightX;
                this.hand.y = Math.max(contactCeilingY, Math.min(contactFloorY, this.hand.y));
                this.hand.vx = 0;
                this.hand.vy = 0;
            } else if (this.plantedSurface === 'ceiling') {
                this.hand.x = Math.max(contactLeftX, Math.min(contactRightX, this.hand.x));
                this.hand.y = contactCeilingY;
                this.hand.vx = 0;
                this.hand.vy = 0;
            } else {
                this.hand.x = Math.max(contactLeftX, Math.min(contactRightX, this.hand.x));
                this.hand.y = contactFloorY;
                this.hand.vx = 0;
                this.hand.vy = 0;
            }

            const idealBallX = this.hand.x - this.desiredOffset.x;
            const idealBallY = this.hand.y - this.desiredOffset.y;

            const dispX = idealBallX - this.ball.x;
            const dispY = idealBallY - this.ball.y;

            const relBallVx = this.ball.vx - this.hand.vx;
            const relBallVy = this.ball.vy - this.hand.vy;

            let forceX = (dispX * armCfg.stiffness - (relBallVx + actuatorVx * 0.45) * armCfg.damping) * this.ball.mass;
            let forceY = (dispY * armCfg.stiffness - (relBallVy + actuatorVy * 0.55) * armCfg.damping) * this.ball.mass;

            const forceMag = Math.hypot(forceX, forceY);
            if (forceMag > armCfg.maxPushForce) {
                const scale = armCfg.maxPushForce / forceMag;
                forceX *= scale;
                forceY *= scale;
            }

            this.hand.loadRatio = Math.min(1.0, forceMag / (armCfg.maxPushForce * 0.75));

            if (this.plantedSurface === 'lever' && lever) {
                // Claw pulling/pushing the wall lever handle applies rotational torque around the pivot
                const leverForceX = -forceX * armCfg.recoilTransfer;
                const leverForceY = -forceY * armCfg.recoilTransfer;
                const rx = lever.handleX - lever.pivotX;
                const ry = lever.handleY - lever.pivotY;
                const torque = rx * leverForceY - ry * leverForceX;
                this.stepLeverTorque += torque;

                // Subtle tactile reaction force back into the wrecking ball so the lever has mechanical weight
                const ballRecoil = lever.isReady ? 0.24 : 0.85;
                const accelX = (forceX / this.ball.mass) * armCfg.recoilTransfer * ballRecoil;
                const accelY = (forceY / this.ball.mass) * armCfg.recoilTransfer * ballRecoil;
                this.ball.vx += accelX * dt;
                this.ball.vy += accelY * dt;
                this.ball.angularVel += (accelX / (this.ball.radius * 2.4)) * dt;
                this.lastBallForceX = forceX * armCfg.recoilTransfer * ballRecoil;
            } else if (this.plantedSurface === 'block' && this.plantedBlock) {
                // Equal-and-opposite hydraulic force shared between wrecking ball and movable block
                const blk = this.plantedBlock;
                const ballShare = blk.mass / (this.ball.mass + blk.mass);
                const blockShare = this.ball.mass / (this.ball.mass + blk.mass);

                const accelBallX = (forceX / this.ball.mass) * armCfg.recoilTransfer * (0.45 + 0.55 * ballShare);
                const accelBallY = (forceY / this.ball.mass) * armCfg.recoilTransfer * (0.45 + 0.55 * ballShare);
                this.ball.vx += accelBallX * dt;
                this.ball.vy += accelBallY * dt;
                this.ball.angularVel += (accelBallX / (this.ball.radius * 2.4)) * dt;

                const blockForceX = -forceX * armCfg.recoilTransfer * blockShare;
                const blockForceY = -forceY * armCfg.recoilTransfer * blockShare;
                blk.vx += (blockForceX / blk.mass) * dt;
                blk.vy += (blockForceY / blk.mass) * dt;

                this.lastBallForceX = forceX * armCfg.recoilTransfer * (0.45 + 0.55 * ballShare);
                this.lastBlockForceX = blockForceX;

                const rx = this.hand.x - blk.x;
                const ry = this.hand.y - blk.y;
                const torque = rx * blockForceY - ry * blockForceX;
                blk.angularVel += (torque / blk.inertia) * dt * 0.45;
            } else {
                const accelX = (forceX / this.ball.mass) * armCfg.recoilTransfer;
                const accelY = (forceY / this.ball.mass) * armCfg.recoilTransfer;
                this.ball.vx += accelX * dt;
                this.ball.vy += accelY * dt;
                this.ball.angularVel += (accelX / (this.ball.radius * 2.4)) * dt;
                this.lastBallForceX = forceX * armCfg.recoilTransfer;
            }
        } else {
            this.handPlanted = false;
            this.plantedSurface = 'none';
            this.plantedBlock = null;
            this.hand.loadRatio *= Math.pow(0.05, dt);

            const prevHandX = this.hand.x;
            const prevHandY = this.hand.y;
            this.hand.x = Math.max(contactLeftX, Math.min(contactRightX, unobstructedHandX));
            this.hand.y = Math.max(contactCeilingY, Math.min(contactFloorY, unobstructedHandY));
            this.hand.vx = (this.hand.x - prevHandX) / dt;
            this.hand.vy = (this.hand.y - prevHandY) / dt;
        }

        const drag = Math.pow(world.airDrag, dt * 60);
        this.ball.vx *= drag;
        this.ball.vy *= drag;

        const speed = Math.hypot(this.ball.vx, this.ball.vy);
        if (speed > ballCfg.maxSpeed) {
            const s = ballCfg.maxSpeed / speed;
            this.ball.vx *= s;
            this.ball.vy *= s;
        }

        const prevBallX = this.ball.x;
        this.ball.x += this.ball.vx * dt;
        this.ball.y += this.ball.vy * dt;

        // Step rigid-body stone blocks/shards, resolve collisions, apply localized impact-zone fractures, then re-constrain
        this.stepBlocks(dt);
        this.resolveBlockBlockCollisions();
        this.resolveBallBlockCollisions();
        this.processPendingFractures();
        for (const b of this.blocks) {
            this.constrainBlockToRoom(b, dt);
        }
        this.processPendingFractures();

        if (this.handPlanted && this.plantedSurface === 'block' && this.plantedBlock) {
            const blk = this.plantedBlock;
            const cosW = Math.cos(blk.angle);
            const sinW = Math.sin(blk.angle);
            const rx = this.plantedBlockLocalX * cosW - this.plantedBlockLocalY * sinW;
            const ry = this.plantedBlockLocalX * sinW + this.plantedBlockLocalY * cosW;
            this.hand.x = Math.max(contactLeftX, Math.min(contactRightX, blk.x + rx));
            this.hand.y = Math.max(contactCeilingY, Math.min(contactFloorY, blk.y + ry));
        }

        // While the hand is anchored, keep the ball constrained within max arm reach of the planted hand
        if (this.handPlanted) {
            const dxFromHand = this.ball.x - this.hand.x;
            const dyFromHand = this.ball.y - this.hand.y;
            const distFromHand = Math.hypot(dxFromHand, dyFromHand) || 0.0001;
            if (distFromHand > armCfg.maxReach) {
                const nx = dxFromHand / distFromHand;
                const ny = dyFromHand / distFromHand;
                const excess = distFromHand - armCfg.maxReach;

                if (this.plantedSurface === 'block' && this.plantedBlock) {
                    const blk = this.plantedBlock;
                    const ballShare = blk.mass / (this.ball.mass + blk.mass);
                    const blockShare = this.ball.mass / (this.ball.mass + blk.mass);
                    this.ball.x -= nx * excess * ballShare;
                    this.ball.y -= ny * excess * ballShare;
                    blk.x += nx * excess * blockShare;
                    blk.y += ny * excess * blockShare;
                    this.hand.x += nx * excess * blockShare;
                    this.hand.y += ny * excess * blockShare;
                } else {
                    this.ball.x = this.hand.x + nx * armCfg.maxReach;
                    this.ball.y = this.hand.y + ny * armCfg.maxReach;
                }

                // Cancel outward radial velocity so the ball swings/pivots cleanly around the anchored hand
                const radialVel = (this.ball.vx - this.hand.vx) * nx + (this.ball.vy - this.hand.vy) * ny;
                if (radialVel > 0) {
                    this.ball.vx -= radialVel * nx;
                    this.ball.vy -= radialVel * ny;
                }
            }
        }

        GameValues.stats.distanceRolledPx += Math.abs(this.ball.x - prevBallX);

        // Wrecking ball vs Right-Wall Lever Handle (ball bumping the lever from below can push it up)
        const wallRestitution = (room && room.wallRestitution !== undefined) ? room.wallRestitution : ground.restitution;
        const wallFriction = (room && room.wallFriction !== undefined) ? room.wallFriction : ground.friction;
        const ballLeftLimit = this.leftWallX + this.ball.radius;
        const ballRightLimit = this.rightWallX - this.ball.radius;

        if (lever && lever.isReady) {
            const dxL = this.ball.x - lever.handleX;
            const dyL = this.ball.y - lever.handleY;
            const distL = Math.hypot(dxL, dyL);
            const minDistL = this.ball.radius + leverHandleR;
            if (distL < minDistL && distL > 0.0001) {
                const tx = -Math.sin(lever.angle);
                const ty = Math.cos(lever.angle);
                const tangentSpeed = this.ball.vx * tx + this.ball.vy * ty;
                if (tangentSpeed > 15) {
                    this.stepLeverTorque += tangentSpeed * this.ball.mass * leverArmLen * 5.0;
                    if (tangentSpeed > 90) {
                        this.stepLeverImpulse += (tangentSpeed - 70) * 0.008;
                    }
                    this.ball.vx -= tx * tangentSpeed * 0.18;
                    this.ball.vy -= ty * tangentSpeed * 0.18;
                }
            }
        }

        if (this.ball.x <= ballLeftLimit) {
            const impactSpeed = -this.ball.vx;
            this.ball.x = ballLeftLimit;

            if (impactSpeed > feedback.slamVelocityThreshold) {
                this.emitImpact(this.leftWallX, this.ball.y, impactSpeed * 1.15, 'ball');
            }

            if (this.ball.vx < 0) {
                this.ball.vx = -this.ball.vx * wallRestitution;
                if (Math.abs(this.ball.vx) < 28) {
                    this.ball.vx = 0;
                }
            }

            this.ball.vy *= Math.pow(wallFriction, dt * 2.5);
            this.ball.angularVel += (this.ball.vy / this.ball.radius - this.ball.angularVel) * (1.0 - Math.exp(-8.0 * dt));
        } else if (this.ball.x >= ballRightLimit) {
            const impactSpeed = this.ball.vx;
            this.ball.x = ballRightLimit;

            if (impactSpeed > feedback.slamVelocityThreshold) {
                this.emitImpact(this.rightWallX, this.ball.y, impactSpeed * 1.15, 'ball');
            }

            if (this.ball.vx > 0) {
                this.ball.vx = -this.ball.vx * wallRestitution;
                if (Math.abs(this.ball.vx) < 28) {
                    this.ball.vx = 0;
                }
            }

            this.ball.vy *= Math.pow(wallFriction, dt * 2.5);
            this.ball.angularVel += (-this.ball.vy / this.ball.radius - this.ball.angularVel) * (1.0 - Math.exp(-8.0 * dt));
        }

        // Concrete Roof (ceiling) collision for the wrecking ball
        const ballCeilingY = this.ceilingY + this.ball.radius;
        if (this.ball.y <= ballCeilingY) {
            const impactSpeed = -this.ball.vy;
            this.ball.y = ballCeilingY;

            if (impactSpeed > feedback.slamVelocityThreshold) {
                this.emitImpact(this.ball.x, this.ceilingY, impactSpeed * 1.15, 'ball');
            }

            if (this.ball.vy < 0) {
                this.ball.vy = -this.ball.vy * wallRestitution;
                if (Math.abs(this.ball.vy) < 28) {
                    this.ball.vy = 0;
                }
            }

            this.ball.vx *= Math.pow(wallFriction, dt * 2.5);
            this.ball.angularVel += (-this.ball.vx / this.ball.radius - this.ball.angularVel) * (1.0 - Math.exp(-8.0 * dt));
        }

        const ballFloorY = this.groundY - this.ball.radius;
        if (this.ball.y >= ballFloorY) {
            const impactSpeed = this.ball.vy;
            this.ball.y = ballFloorY;

            if (impactSpeed > feedback.slamVelocityThreshold) {
                this.emitImpact(this.ball.x, this.groundY, impactSpeed * 1.15, 'ball');
            }

            if (this.ball.vy > 0) {
                this.ball.vy = -this.ball.vy * ground.restitution;
                if (Math.abs(this.ball.vy) < 28) {
                    this.ball.vy = 0;
                }
            }

            this.ball.onGround = true;

            const targetAngularVel = this.ball.vx / this.ball.radius;
            const angularBlend = 1.0 - Math.exp(-16.0 * dt);
            this.ball.angularVel += (targetAngularVel - this.ball.angularVel) * angularBlend;

            const rollingFriction = Math.pow(ground.friction, dt * 4.5);
            this.ball.vx *= rollingFriction;
        } else {
            this.ball.onGround = false;
            this.ball.angularVel *= Math.pow(ballCfg.angularDamping, dt * 60);
        }

        this.ball.angle += this.ball.angularVel * dt;

        if (!this.handPlanted) {
            const desiredHandY = Math.max(
                this.ceilingY + this.hand.radius,
                Math.min(this.groundY - this.hand.radius, this.ball.y + this.desiredOffset.y)
            );

            this.hand.x = Math.max(
                this.leftWallX + this.hand.radius,
                Math.min(this.rightWallX - this.hand.radius, this.ball.x + this.desiredOffset.x)
            );
            this.hand.y = desiredHandY;
        }

        this.updateWallLeverAndRoofPipe(dt);
        this.updateStorageAndSellZone(dt);

        if (this.handPlanted && this.plantedSurface === 'lever' && this.wallLever) {
            this.hand.x = this.wallLever.handleX;
            this.hand.y = this.wallLever.handleY;
        }

        const armDx = this.hand.x - this.ball.x;
        const armDy = this.hand.y - this.ball.y;
        this.hand.currentLength = Math.hypot(armDx, armDy);
        this.hand.angle = Math.atan2(armDy, armDx);
    }

    updateWallLeverAndRoofPipe(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const wl = PhysicsValues.wallLever || {};
        const gvDispenser = (GameValues && GameValues.dispenser) || {};
        const lever = this.wallLever;

        if (lever) {
            const cooldownDuration = gvDispenser.cooldownSeconds !== undefined ? gvDispenser.cooldownSeconds : 60.0;
            lever.cooldownDuration = cooldownDuration;

            if (lever.cooldownTimer > 0) {
                lever.cooldownTimer = Math.max(0, lever.cooldownTimer - dt);
            }
            if (lever.pulseTimer > 0) {
                lever.pulseTimer = Math.max(0, lever.pulseTimer - dt);
            }

            const inertia = wl.leverInertia !== undefined ? wl.leverInertia : 165000;
            const returnGravity = wl.returnGravity !== undefined ? wl.returnGravity : 2.6;
            const dropGravity = wl.dropGravity !== undefined ? wl.dropGravity : 5.2;
            const damping = wl.damping !== undefined ? wl.damping : 0.035;
            const triggerPos = wl.triggerPosition !== undefined ? wl.triggerPosition : 0.88;
            const resetPos = wl.resetPosition !== undefined ? wl.resetPosition : 0.15;

            const torque = this.stepLeverTorque || 0;
            const impulse = this.stepLeverImpulse || 0;
            lever.appliedTorque += (torque - lever.appliedTorque) * (1.0 - Math.exp(-22.0 * dt));

            if (lever.isLatchedUp) {
                // Lever stays locked UP for the full cooldown duration
                lever.position = 1.0;
                lever.angularVel = 0;

                // Cooldown finished -> release latch so the lever drops back down
                if (lever.cooldownTimer <= 0) {
                    lever.isLatchedUp = false;
                    lever.angularVel = -1.2;
                }
            } else if (!lever.isReady) {
                // Dropping back down after cooldown ended
                lever.angularVel -= dropGravity * dt;
                lever.angularVel *= Math.pow(0.18, dt);
                lever.position += lever.angularVel * dt;

                if (lever.position <= 0) {
                    lever.position = 0;
                    lever.angularVel = 0;
                    lever.isReady = true;
                    this.syncWallLeverGeometry();
                    this.emitImpact(lever.handleX, lever.handleY, 170, 'claw');
                }
            } else {
                // Ready state: player pushes/pulls lever UP from 0 (down) toward 1 (up)
                if (impulse > 0) {
                    lever.angularVel = Math.min(8.0, lever.angularVel + impulse);
                }

                const torqueAccel = torque / Math.max(1000, inertia);
                lever.angularVel += (torqueAccel - returnGravity) * dt;
                lever.angularVel *= Math.pow(damping, dt);
                lever.position += lever.angularVel * dt;

                if (lever.position <= 0) {
                    lever.position = 0;
                    if (lever.angularVel < 0) lever.angularVel = 0;
                } else if (lever.position >= 1.0) {
                    lever.position = 1.0;
                    if (lever.angularVel > 0) lever.angularVel = 0;
                }

                // Trigger block dispense when pulled all the way UP
                if (lever.position >= triggerPos && lever.cooldownTimer <= 0) {
                    lever.position = 1.0;
                    lever.angularVel = 0;
                    lever.isLatchedUp = true;
                    lever.isReady = false;
                    lever.cooldownTimer = cooldownDuration;
                    lever.pulseTimer = 0.85;
                    lever.pullCount += 1;

                    // Release claw grip cleanly on mechanical latch snap
                    if (this.plantedSurface === 'lever') {
                        this.handPlanted = false;
                        this.plantedSurface = 'none';
                    }

                    this.syncWallLeverGeometry();
                    this.emitImpact(lever.pivotX, lever.pivotY, 300, 'claw');
                    this.dispenseBlockFromRoofPipe();
                } else if (lever.position <= resetPos && lever.cooldownTimer <= 0) {
                    lever.isReady = true;
                }
            }

            this.syncWallLeverGeometry();
        }

        const pipe = this.roofPipe;
        if (pipe) {
            const rp = PhysicsValues.roofPipe || {};
            pipe.x = this.roomCenterX + (rp.offsetXFromCenter || 0);
            pipe.y = this.ceilingY;

            // Damped harmonic spring for pipe mechanical recoil
            const springK = 260.0;
            const damping = 18.0;
            const accel = -springK * pipe.recoilOffset - damping * pipe.recoilVel;
            pipe.recoilVel += accel * dt;
            pipe.recoilOffset += pipe.recoilVel * dt;
            if (Math.abs(pipe.recoilOffset) < 0.05 && Math.abs(pipe.recoilVel) < 0.5) {
                pipe.recoilOffset = 0;
                pipe.recoilVel = 0;
            }

            if (pipe.valveOpenAmount > 0) {
                pipe.valveOpenAmount = Math.max(0, pipe.valveOpenAmount - dt * 2.2);
            }
            if (pipe.dropFlashTimer > 0) {
                pipe.dropFlashTimer = Math.max(0, pipe.dropFlashTimer - dt);
            }
        }
    }

    resolveBlockPlane(b, nx, ny, getPenetration, surfaceType) {
        const PhysicsValues = window.CC.PhysicsValues;
        const { feedback, fracture } = PhysicsValues;

        const cosA = Math.cos(b.angle);
        const sinA = Math.sin(b.angle);
        const verts = b.vertices;

        let contactCount = 0;
        let maxPen = 0;
        let sumRx = 0;
        let sumRy = 0;
        let sumWx = 0;
        let sumWy = 0;

        for (let i = 0; i < verts.length; i++) {
            const lc = verts[i];
            const rx = lc.x * cosA - lc.y * sinA;
            const ry = lc.x * sinA + lc.y * cosA;
            const wx = b.x + rx;
            const wy = b.y + ry;
            const pen = getPenetration(wx, wy);

            if (pen > 0) {
                contactCount++;
                if (pen > maxPen) {
                    maxPen = pen;
                }
                sumRx += rx;
                sumRy += ry;
                sumWx += wx;
                sumWy += wy;
            }
        }

        if (contactCount === 0) {
            return 0;
        }

        // Push block out along inward room normal
        b.x += nx * maxPen;
        b.y += ny * maxPen;

        // Average contact point across all penetrating vertices on this plane
        const avgRx = sumRx / contactCount;
        const avgRy = sumRy / contactCount;
        const avgWx = sumWx / contactCount + nx * maxPen;
        const avgWy = sumWy / contactCount + ny * maxPen;

        const vcx = b.vx - b.angularVel * avgRy;
        const vcy = b.vy + b.angularVel * avgRx;
        const vn = vcx * nx + vcy * ny;

        if (vn < 0) {
            const impactSpeed = -vn;
            if (impactSpeed > feedback.slamVelocityThreshold * 1.15) {
                this.emitImpact(avgWx, avgWy, impactSpeed * 0.75, 'block');
            }

            // Do not shatter on initial landing when freshly dropped from the roof pipe
            let suppressPipeLanding = false;
            if (surfaceType === 'ground' && b.pipeDropProtected) {
                suppressPipeLanding = true;
                b.pipeDropProtected = false;
                b.scarCooldown = Math.max(b.scarCooldown || 0, 0.45);
                b.fractureCooldown = Math.max(b.fractureCooldown || 0, 0.45);
            }

            const dustCfg = PhysicsValues.dust || {};
            const shouldPulverize = surfaceType === 'ground' &&
                !suppressPipeLanding &&
                b.fractureCooldown <= 0 &&
                b.area <= (dustCfg.pulverizeMaxArea || 5600) &&
                impactSpeed >= (dustCfg.pulverizeGroundThreshold || 440);

            // Cut restitution to zero on low-speed resting contacts to prevent micro-bouncing
            const canScar = surfaceType === 'ground' &&
                !suppressPipeLanding &&
                !shouldPulverize &&
                fracture && fracture.enabled &&
                (b.scarCooldown || 0) <= 0 &&
                b.area >= fracture.minFractureArea &&
                impactSpeed >= fracture.groundScarThreshold;

            const e = (impactSpeed < 55) ? 0.0 : b.restitution;
            const rCrossN = avgRx * ny - avgRy * nx;
            const invEffN = (1.0 / b.mass) + (rCrossN * rCrossN) / b.inertia;
            const jn = -(1.0 + e) * vn / invEffN;

            b.vx += (jn * nx) / b.mass;
            b.vy += (jn * ny) / b.mass;
            b.angularVel += (rCrossN * jn) / b.inertia;

            // Tangential Coulomb friction impulse
            const tx = -ny;
            const ty = nx;
            const vcx2 = b.vx - b.angularVel * avgRy;
            const vcy2 = b.vy + b.angularVel * avgRx;
            const vt = vcx2 * tx + vcy2 * ty;

            const rCrossT = avgRx * ty - avgRy * tx;
            const invEffT = (1.0 / b.mass) + (rCrossT * rCrossT) / b.inertia;
            let jt = -vt / invEffT;
            const maxJt = jn * b.friction;
            jt = Math.max(-maxJt, Math.min(maxJt, jt));

            b.vx += (jt * tx) / b.mass;
            b.vy += (jt * ty) / b.mass;
            b.angularVel += (rCrossT * jt) / b.inertia;

            if (shouldPulverize) {
                this.queuePulverize(b, avgWx, avgWy, impactSpeed);
            } else if (canScar) {
                // Inward direction into the block from the ground is (nx, ny) = (0, -1)
                this.registerBlockImpactScar(b, avgWx, avgWy, nx, ny, impactSpeed, 'ground');
            }
        }

        return contactCount;
    }

    constrainBlockToRoom(b, dt) {
        // 1. Floor: inward normal (0, -1)
        const floorContacts = this.resolveBlockPlane(b, 0, -1, (wx, wy) => wy - this.groundY, 'ground');
        // 2. Ceiling (roof): inward normal (0, 1)
        this.resolveBlockPlane(b, 0, 1, (wx, wy) => this.ceilingY - wy, 'ceiling');
        // 3. Left wall: inward normal (1, 0)
        this.resolveBlockPlane(b, 1, 0, (wx, wy) => this.leftWallX - wx, 'leftWall');
        // 4. Right wall: inward normal (-1, 0)
        this.resolveBlockPlane(b, -1, 0, (wx, wy) => wx - this.rightWallX, 'rightWall');

        // Gentle flat-face settling when resting on the floor
        if (floorContacts >= 1) {
            if (!b.isFragment) {
                const nearestRightAngle = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                const angleDiff = nearestRightAngle - b.angle;
                if (Math.abs(angleDiff) < 0.24 && Math.abs(b.angularVel) < 3.0) {
                    b.angularVel += angleDiff * 22.0 * dt;
                    b.angularVel *= Math.pow(0.015, dt);
                }
                if (floorContacts >= 2) {
                    b.vx *= Math.pow(1.0 - b.friction * 0.85, dt * 8.0);
                    if (Math.abs(b.vx) < 6) b.vx = 0;
                    if (Math.abs(b.vy) < 15) b.vy = 0;
                    if (Math.abs(angleDiff) < 0.02 && Math.abs(b.angularVel) < 0.25) {
                        b.angle = nearestRightAngle;
                        b.angularVel = 0;
                    }
                }
            } else if (floorContacts >= 2) {
                b.vx *= Math.pow(1.0 - b.friction * 0.85, dt * 8.0);
                b.angularVel *= Math.pow(0.02, dt);
                if (Math.abs(b.vx) < 6) b.vx = 0;
                if (Math.abs(b.vy) < 15) b.vy = 0;
                if (Math.abs(b.angularVel) < 0.18) b.angularVel = 0;
            }
        }
    }

    stepBlocks(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        const { world, ball: ballCfg } = PhysicsValues;
        const drag = Math.pow(world.airDrag, dt * 60);
        const maxBlockSpeed = ballCfg.maxSpeed || 2200;
        const maxAngularSpeed = 16.0;

        for (const b of this.blocks) {
            if (b.fromPipeAge !== undefined && b.fromPipeAge < 10) {
                b.fromPipeAge += dt;
            }
            if (b.scarCooldown > 0) {
                b.scarCooldown = Math.max(0, b.scarCooldown - dt);
            }
            if (b.fractureCooldown > 0) {
                b.fractureCooldown = Math.max(0, b.fractureCooldown - dt);
            }
            b.vy += world.gravity * dt;
            b.vx *= drag;
            b.vy *= drag;
            b.angularVel *= Math.pow(b.angularDamping, dt * 60);

            const speed = Math.hypot(b.vx, b.vy);
            if (speed > maxBlockSpeed) {
                const s = maxBlockSpeed / speed;
                b.vx *= s;
                b.vy *= s;
            }
            b.angularVel = Math.max(-maxAngularSpeed, Math.min(maxAngularSpeed, b.angularVel));

            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.angle += b.angularVel * dt;

            this.constrainBlockToRoom(b, dt);
        }
    }

    getWorldVertices(b) {
        const cosA = Math.cos(b.angle);
        const sinA = Math.sin(b.angle);
        const verts = b.vertices;
        const out = new Array(verts.length);
        for (let i = 0; i < verts.length; i++) {
            const v = verts[i];
            out[i] = {
                x: b.x + (v.x * cosA - v.y * sinA),
                y: b.y + (v.x * sinA + v.y * cosA)
            };
        }
        return out;
    }

    getWorldConvexParts(b) {
        const cosA = Math.cos(b.angle);
        const sinA = Math.sin(b.angle);
        const parts = (b.convexParts && b.convexParts.length > 0) ? b.convexParts : [b.vertices];
        const outParts = new Array(parts.length);
        for (let p = 0; p < parts.length; p++) {
            const verts = parts[p];
            const wVerts = new Array(verts.length);
            let cx = 0;
            let cy = 0;
            for (let i = 0; i < verts.length; i++) {
                const v = verts[i];
                const wx = b.x + (v.x * cosA - v.y * sinA);
                const wy = b.y + (v.x * sinA + v.y * cosA);
                wVerts[i] = { x: wx, y: wy };
                cx += wx;
                cy += wy;
            }
            const invLen = verts.length > 0 ? (1.0 / verts.length) : 1.0;
            outParts[p] = {
                verts: wVerts,
                cx: cx * invLen,
                cy: cy * invLen
            };
        }
        return outParts;
    }

    resolveBlockBlockCollisions() {
        const n = this.blocks.length;
        if (n < 2) return;

        const PhysicsValues = window.CC.PhysicsValues;
        const { feedback } = PhysicsValues;

        const worldPartsList = new Array(n);
        for (let i = 0; i < n; i++) {
            worldPartsList[i] = this.getWorldConvexParts(this.blocks[i]);
        }

        for (let i = 0; i < n; i++) {
            const a = this.blocks[i];
            const aParts = worldPartsList[i];
            const aRadius = a.boundRadius || Math.hypot(a.width * 0.5, a.height * 0.5);

            for (let j = i + 1; j < n; j++) {
                const b = this.blocks[j];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const bRadius = b.boundRadius || Math.hypot(b.width * 0.5, b.height * 0.5);
                const maxRadiusSum = aRadius + bRadius;
                if (dx * dx + dy * dy > maxRadiusSum * maxRadiusSum) continue;

                const bParts = worldPartsList[j];

                // Test SAT across all convex part pairs and pick the deepest penetration contact
                let bestOverlap = 0;
                let bestNx = 0;
                let bestNy = 0;
                let bestPartA = null;
                let bestPartB = null;

                for (let pa = 0; pa < aParts.length; pa++) {
                    const partA = aParts[pa];
                    const aVerts = partA.verts;
                    for (let pb = 0; pb < bParts.length; pb++) {
                        const partB = bParts[pb];
                        const bVerts = partB.verts;
                        const pdx = partB.cx - partA.cx;
                        const pdy = partB.cy - partA.cy;

                        let minOverlap = Infinity;
                        let nx = 0;
                        let ny = 0;
                        let separated = false;

                        for (let polyIdx = 0; polyIdx < 2 && !separated; polyIdx++) {
                            const poly = polyIdx === 0 ? aVerts : bVerts;
                            const vCount = poly.length;
                            for (let k = 0; k < vCount; k++) {
                                const p1 = poly[k];
                                const p2 = poly[(k + 1) % vCount];
                                const ex = p2.x - p1.x;
                                const ey = p2.y - p1.y;
                                const eLen = Math.hypot(ex, ey);
                                if (eLen < 1e-6) continue;
                                const ax = ey / eLen;
                                const ay = -ex / eLen;

                                let minA = Infinity, maxA = -Infinity;
                                for (let m = 0; m < aVerts.length; m++) {
                                    const proj = aVerts[m].x * ax + aVerts[m].y * ay;
                                    if (proj < minA) minA = proj;
                                    if (proj > maxA) maxA = proj;
                                }

                                let minB = Infinity, maxB = -Infinity;
                                for (let m = 0; m < bVerts.length; m++) {
                                    const proj = bVerts[m].x * ax + bVerts[m].y * ay;
                                    if (proj < minB) minB = proj;
                                    if (proj > maxB) maxB = proj;
                                }

                                const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
                                if (overlap <= 0) {
                                    separated = true;
                                    break;
                                }
                                if (overlap < minOverlap) {
                                    minOverlap = overlap;
                                    const centerProj = pdx * ax + pdy * ay;
                                    const sign = centerProj >= 0 ? 1 : -1;
                                    nx = ax * sign;
                                    ny = ay * sign;
                                }
                            }
                        }

                        if (!separated && minOverlap > bestOverlap) {
                            bestOverlap = minOverlap;
                            bestNx = nx;
                            bestNy = ny;
                            bestPartA = partA;
                            bestPartB = partB;
                        }
                    }
                }

                if (bestOverlap <= 0 || !bestPartA || !bestPartB) continue;

                const invMA = 1.0 / a.mass;
                const invMB = 1.0 / b.mass;
                const totalInvM = invMA + invMB;

                const shiftA = bestOverlap * (invMA / totalInvM);
                const shiftB = bestOverlap * (invMB / totalInvM);
                a.x -= bestNx * shiftA;
                a.y -= bestNy * shiftA;
                b.x += bestNx * shiftB;
                b.y += bestNy * shiftB;

                // Update cached world convex parts for shifted bodies
                for (let pa = 0; pa < aParts.length; pa++) {
                    const part = aParts[pa];
                    part.cx -= bestNx * shiftA;
                    part.cy -= bestNy * shiftA;
                    for (let m = 0; m < part.verts.length; m++) {
                        part.verts[m].x -= bestNx * shiftA;
                        part.verts[m].y -= bestNy * shiftA;
                    }
                }
                for (let pb = 0; pb < bParts.length; pb++) {
                    const part = bParts[pb];
                    part.cx += bestNx * shiftB;
                    part.cy += bestNy * shiftB;
                    for (let m = 0; m < part.verts.length; m++) {
                        part.verts[m].x += bestNx * shiftB;
                        part.verts[m].y += bestNy * shiftB;
                    }
                }

                // Compute contact point from deepest support vertices of the colliding convex parts
                const hitAVerts = bestPartA.verts;
                const hitBVerts = bestPartB.verts;
                let maxProjA = -Infinity;
                let supAx = a.x, supAy = a.y;
                for (let m = 0; m < hitAVerts.length; m++) {
                    const p = hitAVerts[m].x * bestNx + hitAVerts[m].y * bestNy;
                    if (p > maxProjA) {
                        maxProjA = p;
                        supAx = hitAVerts[m].x;
                        supAy = hitAVerts[m].y;
                    }
                }
                let minProjB = Infinity;
                let supBx = b.x, supBy = b.y;
                for (let m = 0; m < hitBVerts.length; m++) {
                    const p = hitBVerts[m].x * bestNx + hitBVerts[m].y * bestNy;
                    if (p < minProjB) {
                        minProjB = p;
                        supBx = hitBVerts[m].x;
                        supBy = hitBVerts[m].y;
                    }
                }

                const contactX = 0.5 * (supAx + supBx);
                const contactY = 0.5 * (supAy + supBy);
                const rAx = contactX - a.x;
                const rAy = contactY - a.y;
                const rBx = contactX - b.x;
                const rBy = contactY - b.y;

                const vAx = a.vx - a.angularVel * rAy;
                const vAy = a.vy + a.angularVel * rAx;
                const vBx = b.vx - b.angularVel * rBy;
                const vBy = b.vy + b.angularVel * rBx;

                const rvx = vBx - vAx;
                const rvy = vBy - vAy;
                const velAlongNormal = rvx * bestNx + rvy * bestNy;
                if (velAlongNormal >= 0) continue;

                const impactSpeed = -velAlongNormal;
                if (impactSpeed > feedback.slamVelocityThreshold * 1.1) {
                    this.emitImpact(contactX, contactY, impactSpeed * 0.7, 'block');
                }

                const e = impactSpeed < 55 ? 0.0 : Math.min(a.restitution, b.restitution);
                const rACrossN = rAx * bestNy - rAy * bestNx;
                const rBCrossN = rBx * bestNy - rBy * bestNx;
                const invEffN = totalInvM + (rACrossN * rACrossN) / a.inertia + (rBCrossN * rBCrossN) / b.inertia;
                const jn = -(1.0 + e) * velAlongNormal / invEffN;

                a.vx -= (jn * bestNx) * invMA;
                a.vy -= (jn * bestNy) * invMA;
                a.angularVel -= (rACrossN * jn) / a.inertia;

                b.vx += (jn * bestNx) * invMB;
                b.vy += (jn * bestNy) * invMB;
                b.angularVel += (rBCrossN * jn) / b.inertia;

                // Tangential friction between blocks
                const tx = -bestNy;
                const ty = bestNx;
                const relTanVel = rvx * tx + rvy * ty;
                const rACrossT = rAx * ty - rAy * tx;
                const rBCrossT = rBx * ty - rBy * tx;
                const invEffT = totalInvM + (rACrossT * rACrossT) / a.inertia + (rBCrossT * rBCrossT) / b.inertia;
                let jt = -relTanVel / invEffT;
                const maxJt = jn * Math.min(a.friction, b.friction) * 0.85;
                jt = Math.max(-maxJt, Math.min(maxJt, jt));

                a.vx -= (jt * tx) * invMA;
                a.vy -= (jt * ty) * invMA;
                a.angularVel -= (rACrossT * jt) / a.inertia;

                b.vx += (jt * tx) * invMB;
                b.vy += (jt * ty) * invMB;
                b.angularVel += (rBCrossT * jt) / b.inertia;
            }
        }
    }

    resolveBallBlockCollisions() {
        const PhysicsValues = window.CC.PhysicsValues;
        const { feedback, fracture } = PhysicsValues;

        for (const b of this.blocks) {
            const hit = this.collideCircleWithBlock(this.ball.x, this.ball.y, this.ball.radius, b);
            if (!hit || hit.penetration <= 0) continue;

            const invMBall = 1.0 / this.ball.mass;
            const invMBlock = 1.0 / b.mass;
            const totalInvM = invMBall + invMBlock;

            // Positional correction split by inverse mass
            this.ball.x += hit.nx * hit.penetration * (invMBall / totalInvM);
            this.ball.y += hit.ny * hit.penetration * (invMBall / totalInvM);
            b.x -= hit.nx * hit.penetration * (invMBlock / totalInvM);
            b.y -= hit.ny * hit.penetration * (invMBlock / totalInvM);

            const rx = hit.contactX - b.x;
            const ry = hit.contactY - b.y;

            const vBlockX = b.vx - b.angularVel * ry;
            const vBlockY = b.vy + b.angularVel * rx;
            const rvx = this.ball.vx - vBlockX;
            const rvy = this.ball.vy - vBlockY;

            const velAlongNormal = rvx * hit.nx + rvy * hit.ny;
            if (velAlongNormal >= 0) continue;

            const impactSpeed = -velAlongNormal;
            if (impactSpeed > feedback.slamVelocityThreshold) {
                this.emitImpact(hit.contactX, hit.contactY, impactSpeed * 0.9, 'ball');
            }

            const dustCfg = PhysicsValues.dust || {};
            const shouldPulverize = b.fractureCooldown <= 0 &&
                b.area <= (dustCfg.pulverizeMaxArea || 5600) &&
                impactSpeed >= (dustCfg.pulverizeBallThreshold || 220);

            const canScar = !shouldPulverize &&
                fracture && fracture.enabled &&
                (b.scarCooldown || 0) <= 0 &&
                b.area >= fracture.minFractureArea &&
                impactSpeed >= fracture.ballScarThreshold;

            const baseRestitution = Math.min(b.restitution, PhysicsValues.ground.restitution);
            const e = (impactSpeed < 55) ? 0.0 : (shouldPulverize ? 0.05 : baseRestitution);
            const rCrossN = rx * hit.ny - ry * hit.nx;
            const invEffNormal = totalInvM + (rCrossN * rCrossN) / b.inertia;
            const jn = -(1.0 + e) * velAlongNormal / invEffNormal;

            this.ball.vx += (jn * hit.nx) * invMBall;
            this.ball.vy += (jn * hit.ny) * invMBall;
            b.vx -= (jn * hit.nx) * invMBlock;
            b.vy -= (jn * hit.ny) * invMBlock;
            b.angularVel -= (rCrossN * jn) / b.inertia;

            // Tangential friction impulse & spin transfer with accurate surface velocity
            const tx = -hit.ny;
            const ty = hit.nx;
            const rbx = -hit.nx * this.ball.radius;
            const rby = -hit.ny * this.ball.radius;

            const vBlockX2 = b.vx - b.angularVel * ry;
            const vBlockY2 = b.vy + b.angularVel * rx;
            const vBallSurfaceX = this.ball.vx - this.ball.angularVel * rby;
            const vBallSurfaceY = this.ball.vy + this.ball.angularVel * rbx;

            const relTanVel = (vBallSurfaceX - vBlockX2) * tx + (vBallSurfaceY - vBlockY2) * ty;
            const rCrossT = rx * ty - ry * tx;
            const rbCrossT = rbx * ty - rby * tx; // equals -ball.radius
            const ballInertia = 0.5 * this.ball.mass * this.ball.radius * this.ball.radius;

            const invEffTan = totalInvM + (rbCrossT * rbCrossT) / ballInertia + (rCrossT * rCrossT) / b.inertia;
            let jt = -relTanVel / invEffTan;
            const maxJt = jn * b.friction * 0.6;
            jt = Math.max(-maxJt, Math.min(maxJt, jt));

            this.ball.vx += (jt * tx) * invMBall;
            this.ball.vy += (jt * ty) * invMBall;
            this.ball.angularVel += (rbCrossT * jt) / ballInertia;

            b.vx -= (jt * tx) * invMBlock;
            b.vy -= (jt * ty) * invMBlock;
            b.angularVel -= (rCrossT * jt) / b.inertia;

            if (hit.ny < -0.5) {
                this.ball.onGround = true;
            }

            if (shouldPulverize) {
                this.queuePulverize(b, hit.contactX, hit.contactY, impactSpeed);
            } else if (canScar) {
                // hit.nx/ny points from block toward ball, so inward into the block is (-hit.nx, -hit.ny)
                this.registerBlockImpactScar(b, hit.contactX, hit.contactY, -hit.nx, -hit.ny, impactSpeed, 'ball');
            }
        }
    }

    /**
     * Records a localized impact scar on the block at the hit location.
     * Repeated impacts in the same zone deepen the scar; once damage reaches 1.0,
     * a single little stone shard pops off right from that scarred spot.
     */
    registerBlockImpactScar(block, impactWorldX, impactWorldY, inwardWorldNx, inwardWorldNy, impactSpeed, source) {
        const PhysicsValues = window.CC.PhysicsValues;
        const CrunchValues = window.CC.CrunchValues;
        const cfg = PhysicsValues.fracture;
        if (!cfg || !cfg.enabled) return;

        const isGround = source === 'ground';
        const threshold = isGround ? cfg.groundScarThreshold : cfg.ballScarThreshold;
        if (impactSpeed < threshold) return;

        const ballEnergy = (CrunchValues && CrunchValues.ballEnergy > 0) ? CrunchValues.ballEnergy : 1.0;
        const rockResistance = (CrunchValues && CrunchValues.rockResistance > 0) ? CrunchValues.rockResistance : 1200;
        const impactNewtons = isGround
            ? impactSpeed * ballEnergy * 0.5
            : impactSpeed * ballEnergy;
        const addedDamage = impactNewtons / rockResistance;

        const cosInv = Math.cos(-block.angle);
        const sinInv = Math.sin(-block.angle);
        const relX = impactWorldX - block.x;
        const relY = impactWorldY - block.y;
        const localX = relX * cosInv - relY * sinInv;
        const localY = relX * sinInv + relY * cosInv;
        const inwardLocalX = inwardWorldNx * cosInv - inwardWorldNy * sinInv;
        const inwardLocalY = inwardWorldNx * sinInv + inwardWorldNy * cosInv;

        if (!block.scars) block.scars = [];
        block.scarCooldown = cfg.scarCooldown || 0.10;

        // Check if this hit lands on an existing scar zone
        const mergeR = cfg.scarMergeRadius || 48;
        const mergeRSq = mergeR * mergeR;
        let matchedIdx = -1;
        let bestDistSq = mergeRSq;

        for (let i = 0; i < block.scars.length; i++) {
            const sc = block.scars[i];
            const dx = sc.x - localX;
            const dy = sc.y - localY;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                matchedIdx = i;
            }
        }

        let targetScar = null;
        if (matchedIdx !== -1) {
            targetScar = block.scars[matchedIdx];
            targetScar.newtons = (targetScar.newtons !== undefined ? targetScar.newtons : targetScar.damage * rockResistance) + impactNewtons;
            targetScar.damage = targetScar.newtons / rockResistance;
            // Slightly blend scar center toward the latest impact
            targetScar.x += (localX - targetScar.x) * 0.25;
            targetScar.y += (localY - targetScar.y) * 0.25;
            const dmgFrac = Math.min(1.0, targetScar.damage);
            targetScar.radius = cfg.baseScarRadius + (cfg.maxScarRadius - cfg.baseScarRadius) * dmgFrac;
        } else {
            const maxScars = cfg.maxScarsPerBlock || 8;
            if (block.scars.length >= maxScars) {
                // Replace the weakest scar if at capacity
                let weakestIdx = 0;
                for (let i = 1; i < block.scars.length; i++) {
                    if (block.scars[i].damage < block.scars[weakestIdx].damage) {
                        weakestIdx = i;
                    }
                }
                block.scars.splice(weakestIdx, 1);
            }
            const dmgFrac = Math.min(1.0, addedDamage);
            targetScar = {
                x: localX,
                y: localY,
                newtons: impactNewtons,
                damage: addedDamage,
                radius: cfg.baseScarRadius + (cfg.maxScarRadius - cfg.baseScarRadius) * dmgFrac,
                seed: Math.random() * 100
            };
            block.scars.push(targetScar);
            matchedIdx = block.scars.length - 1;
        }

        // Once accumulated newtons reach rockResistance, pop off shard(s) from this crack!
        if (targetScar.newtons >= rockResistance && block.fractureCooldown <= 0 && block.area >= cfg.minFractureArea) {
            this.queueFracture(
                block,
                impactWorldX,
                impactWorldY,
                inwardLocalX,
                inwardLocalY,
                impactSpeed,
                source,
                targetScar.x,
                targetScar.y,
                matchedIdx,
                impactNewtons
            );
        }
    }

    queueFracture(block, impactWorldX, impactWorldY, inwardLocalX, inwardLocalY, impactSpeed, source, scarLocalX, scarLocalY, scarIndex, impactNewtons) {
        for (let i = 0; i < this.pendingFractures.length; i++) {
            const existing = this.pendingFractures[i];
            if (existing.block === block) {
                if (impactSpeed > existing.impactSpeed) {
                    existing.impactWorldX = impactWorldX;
                    existing.impactWorldY = impactWorldY;
                    existing.inwardLocalX = inwardLocalX;
                    existing.inwardLocalY = inwardLocalY;
                    existing.impactSpeed = impactSpeed;
                    existing.source = source;
                    existing.scarLocalX = scarLocalX;
                    existing.scarLocalY = scarLocalY;
                    existing.scarIndex = scarIndex;
                    existing.impactNewtons = impactNewtons;
                }
                return;
            }
        }

        this.pendingFractures.push({
            block,
            impactWorldX,
            impactWorldY,
            inwardLocalX,
            inwardLocalY,
            impactSpeed,
            source,
            scarLocalX,
            scarLocalY,
            scarIndex,
            impactNewtons
        });
    }

    queuePulverize(block, impactWorldX, impactWorldY, impactSpeed) {
        for (let i = 0; i < this.pendingPulverizes.length; i++) {
            if (this.pendingPulverizes[i].block === block) return;
        }
        this.pendingPulverizes.push({ block, impactWorldX, impactWorldY, impactSpeed });
    }

    processPendingFractures() {
        const BlockFracture = window.CC.BlockFracture;
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const cfg = PhysicsValues.fracture || {};

        // 1. Process pulverized small shards -> turn into viscous stone dust fluid
        if (this.pendingPulverizes.length > 0) {
            const pQueue = this.pendingPulverizes.splice(0, this.pendingPulverizes.length);
            for (const req of pQueue) {
                const idx = this.blocks.indexOf(req.block);
                if (idx === -1) continue;

                if (this.plantedBlock === req.block) {
                    this.handPlanted = false;
                    this.plantedSurface = 'none';
                    this.plantedBlock = null;
                }

                this.blocks.splice(idx, 1);

                if (GameValues && GameValues.stats) {
                    GameValues.stats.shardsPulverized = (GameValues.stats.shardsPulverized || 0) + 1;
                }

                if (this.callbacks.onPulverize) {
                    this.callbacks.onPulverize(req.block, req.impactWorldX, req.impactWorldY, req.impactSpeed);
                }
            }
        }

        if (this.pendingFractures.length === 0) return;

        const queue = this.pendingFractures.splice(0, this.pendingFractures.length);
        if (!BlockFracture) return;

        for (const req of queue) {
            const idx = this.blocks.indexOf(req.block);
            if (idx === -1) continue;

            const result = BlockFracture.chipShardAtScar(
                req.block,
                req.scarLocalX,
                req.scarLocalY,
                req.inwardLocalX,
                req.inwardLocalY,
                req.impactSpeed,
                req.source,
                req.scarIndex,
                req.impactNewtons
            );

            if (!result || !result.pieces || result.pieces.length < 2) continue;

            // Keep claw gripping the remaining intact chunk if it was holding the block
            if (this.plantedBlock === req.block) {
                this.handPlanted = false;
                this.plantedSurface = 'none';
                this.plantedBlock = null;
            }

            // Replace original block with its intact remainder + popped-off little shard
            this.blocks.splice(idx, 1, ...result.pieces);

            if (GameValues && GameValues.stats) {
                GameValues.stats.blocksFractured = (GameValues.stats.blocksFractured || 0) + 1;
                GameValues.stats.shardsCreated = (GameValues.stats.shardsCreated || 0) + result.impactShardCount;
            }

            if (this.callbacks.onFracture) {
                this.callbacks.onFracture(
                    req.impactWorldX,
                    req.impactWorldY,
                    req.impactSpeed,
                    result.impactShardCount,
                    req.source
                );
            }
        }

        // Enforce room piece cap by pruning oldest smallest fragments first (keeping intact blocks & grabbed piece)
        const maxPieces = cfg.maxPiecesInRoom || 84;
        while (this.blocks.length > maxPieces) {
            let removeIdx = -1;
            let smallestArea = Infinity;
            for (let i = 0; i < this.blocks.length; i++) {
                const candidate = this.blocks[i];
                if (candidate === this.plantedBlock) continue;
                const score = candidate.isFragment ? candidate.area : (candidate.area * 100);
                if (score < smallestArea) {
                    smallestArea = score;
                    removeIdx = i;
                }
            }
            if (removeIdx === -1) break;
            this.blocks.splice(removeIdx, 1);
        }
    }

    updateStorageAndSellZone(dt) {
        const PhysicsValues = window.CC.PhysicsValues;
        const GameValues = window.CC.GameValues;
        const vacCfg = PhysicsValues.vacuum || {};
        const szCfg = PhysicsValues.sellZone || {};

        const cap = vacCfg.storageCapacityArea || 40000;
        this.storage.fillRatio = Math.max(0, Math.min(1, this.storage.area / Math.max(1, cap)));

        // Subtle gravity-leveled slosh tilt driven by ball horizontal motion
        const targetSlosh = Math.max(-0.35, Math.min(0.35, -this.ball.vx * 0.00032));
        this.storage.sloshAngle += (targetSlosh - this.storage.sloshAngle) * (1.0 - Math.exp(-8.5 * dt));

        if (this.storage.suctionPulse > 0) {
            this.storage.suctionPulse = Math.max(0, this.storage.suctionPulse - dt * 3.5);
        }

        // Left-wall extraction / cash-in zone check
        const sz = this.sellZone;
        const inZone = sz &&
            (this.ball.x - this.ball.radius <= this.leftWallX + sz.width) &&
            (this.ball.y + this.ball.radius >= this.groundY - sz.height);

        if (inZone && this.storage.area > 0.05) {
            sz.active = true;
            this.storage.draining = true;
            sz.pullIntensity = Math.min(1.0, sz.pullIntensity + dt * 6.0);

            const drainArea = Math.min(this.storage.area, (szCfg.drainAreaPerSecond || 24000) * dt);
            const frac = this.storage.area > 0.001 ? (drainArea / this.storage.area) : 1.0;
            const earnedCash = this.storage.cash * frac;

            this.storage.area -= drainArea;
            this.storage.cash -= earnedCash;

            if (this.storage.area < 0.5) {
                const leftover = Math.max(0, this.storage.cash);
                this.storage.area = 0;
                this.storage.cash = 0;
                if (leftover > 0 && GameValues && GameValues.currency) {
                    GameValues.currency.cash = (GameValues.currency.cash || 0) + leftover;
                    if (GameValues.stats) {
                        GameValues.stats.totalCashEarned = (GameValues.stats.totalCashEarned || 0) + leftover;
                    }
                    if (this.callbacks.onCashEarned) {
                        this.callbacks.onCashEarned(leftover);
                    }
                }
            }

            if (earnedCash > 0 && GameValues && GameValues.currency) {
                GameValues.currency.cash = (GameValues.currency.cash || 0) + earnedCash;
                if (GameValues.stats) {
                    GameValues.stats.totalCashEarned = (GameValues.stats.totalCashEarned || 0) + earnedCash;
                }
                if (this.callbacks.onCashEarned) {
                    this.callbacks.onCashEarned(earnedCash);
                }
            }
        } else {
            if (sz) {
                sz.active = false;
                sz.pullIntensity = Math.max(0, sz.pullIntensity - dt * 5.0);
            }
            this.storage.draining = false;
        }
    }

    emitImpact(worldX, worldY, speed, source) {
        const GameValues = window.CC.GameValues;
        GameValues.stats.groundImpacts += 1;
        const roundedForce = Math.round(speed * (source === 'ball' ? 1.4 : 1.0));
        if (roundedForce > GameValues.stats.peakImpactForce) {
            GameValues.stats.peakImpactForce = roundedForce;
        }
        if (this.callbacks.onImpact) {
            this.callbacks.onImpact(worldX, worldY, speed, source);
        }
    }

    emitScrape(worldX, worldY, speed) {
        if (this.callbacks.onScrape) {
            this.callbacks.onScrape(worldX, worldY, speed);
        }
    }
};
