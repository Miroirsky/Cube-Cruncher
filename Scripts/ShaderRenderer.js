window.CC = window.CC || {};

/**
 * WebGL Shader Pipeline Renderer
 * Compiles and executes the Concrete Ground Shader and the Wrecking-Ball Shader.
 */
window.CC.ShaderRenderer = class ShaderRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.gl = canvas.getContext('webgl', {
            alpha: false,
            antialias: true,
            powerPreference: 'high-performance'
        });

        if (!this.gl) {
            throw new Error('WebGL is required for Cube Cruncher shaders.');
        }

        this.impacts = [
            { x: -9999, y: -9999, age: 99, power: 0 },
            { x: -9999, y: -9999, age: 99, power: 0 }
        ];
        this.nextImpactSlot = 0;

        // Offscreen half-resolution canvas for pre-filtering the 2D piston arm reflection texture
        this.armReflectCanvas = document.createElement('canvas');
        this.armReflectCtx = this.armReflectCanvas.getContext('2d');

        this.initPrograms();
        this.initBuffers();
        this.initTextures();
    }

    compileShader(type, source) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const info = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error('Shader compilation error: ' + info);
        }
        return shader;
    }

    createProgram(vsSource, fsSource) {
        const gl = this.gl;
        const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
        const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const info = gl.getProgramInfoLog(program);
            throw new Error('Shader program link error: ' + info);
        }
        return program;
    }

    initPrograms() {
        const gl = this.gl;
        const ConcreteShader = window.CC.ConcreteShader;
        const BallShader = window.CC.BallShader;
        const CubeShader = window.CC.CubeShader;

        // 1. Concrete Ground & Background Shader Program
        this.concreteProg = this.createProgram(ConcreteShader.vertex, ConcreteShader.fragment);
        this.concreteLocs = {
            a_position: gl.getAttribLocation(this.concreteProg, 'a_position'),
            u_resolution: gl.getUniformLocation(this.concreteProg, 'u_resolution'),
            u_time: gl.getUniformLocation(this.concreteProg, 'u_time'),
            u_groundY: gl.getUniformLocation(this.concreteProg, 'u_groundY'),
            u_ceilingY: gl.getUniformLocation(this.concreteProg, 'u_ceilingY'),
            u_leftWallX: gl.getUniformLocation(this.concreteProg, 'u_leftWallX'),
            u_rightWallX: gl.getUniformLocation(this.concreteProg, 'u_rightWallX'),
            u_cameraX: gl.getUniformLocation(this.concreteProg, 'u_cameraX'),
            u_cameraY: gl.getUniformLocation(this.concreteProg, 'u_cameraY'),
            u_ballPos: gl.getUniformLocation(this.concreteProg, 'u_ballPos'),
            u_ballRadius: gl.getUniformLocation(this.concreteProg, 'u_ballRadius'),
            u_ballAngle: gl.getUniformLocation(this.concreteProg, 'u_ballAngle'),
            u_handPos: gl.getUniformLocation(this.concreteProg, 'u_handPos'),
            u_handState: gl.getUniformLocation(this.concreteProg, 'u_handState'),
            u_armTex: gl.getUniformLocation(this.concreteProg, 'u_armTex'),
            u_glassReflectOffset: gl.getUniformLocation(this.concreteProg, 'u_glassReflectOffset'),
            u_glassReflectParams: gl.getUniformLocation(this.concreteProg, 'u_glassReflectParams'),
            u_impact0: gl.getUniformLocation(this.concreteProg, 'u_impact0'),
            u_impact0Power: gl.getUniformLocation(this.concreteProg, 'u_impact0Power'),
            u_impact1: gl.getUniformLocation(this.concreteProg, 'u_impact1'),
            u_impact1Power: gl.getUniformLocation(this.concreteProg, 'u_impact1Power'),
            u_baseDark: gl.getUniformLocation(this.concreteProg, 'u_baseDark'),
            u_baseMid: gl.getUniformLocation(this.concreteProg, 'u_baseMid'),
            u_baseHighlight: gl.getUniformLocation(this.concreteProg, 'u_baseHighlight'),
            u_bevelColor: gl.getUniformLocation(this.concreteProg, 'u_bevelColor'),
            u_gritScale: gl.getUniformLocation(this.concreteProg, 'u_gritScale'),
            u_macroScale: gl.getUniformLocation(this.concreteProg, 'u_macroScale'),
            u_slabSpacing: gl.getUniformLocation(this.concreteProg, 'u_slabSpacing'),
            u_crackDepth: gl.getUniformLocation(this.concreteProg, 'u_crackDepth'),
            u_bumpStrength: gl.getUniformLocation(this.concreteProg, 'u_bumpStrength')
        };

        // 2. Wrecking-Ball Core Shader Program
        this.ballProg = this.createProgram(BallShader.vertex, BallShader.fragment);
        this.ballLocs = {
            a_quadPos: gl.getAttribLocation(this.ballProg, 'a_quadPos'),
            u_resolution: gl.getUniformLocation(this.ballProg, 'u_resolution'),
            u_ballScreenPos: gl.getUniformLocation(this.ballProg, 'u_ballScreenPos'),
            u_ballRadius: gl.getUniformLocation(this.ballProg, 'u_ballRadius'),
            u_angle: gl.getUniformLocation(this.ballProg, 'u_angle'),
            u_angularVel: gl.getUniformLocation(this.ballProg, 'u_angularVel'),
            u_storageFill: gl.getUniformLocation(this.ballProg, 'u_storageFill'),
            u_storageSlosh: gl.getUniformLocation(this.ballProg, 'u_storageSlosh'),
            u_suctionPulse: gl.getUniformLocation(this.ballProg, 'u_suctionPulse'),
            u_metalBase: gl.getUniformLocation(this.ballProg, 'u_metalBase'),
            u_metalHighlight: gl.getUniformLocation(this.ballProg, 'u_metalHighlight'),
            u_rimColor: gl.getUniformLocation(this.ballProg, 'u_rimColor'),
            u_accentColor: gl.getUniformLocation(this.ballProg, 'u_accentColor'),
            u_dustFillDark: gl.getUniformLocation(this.ballProg, 'u_dustFillDark'),
            u_dustFillLight: gl.getUniformLocation(this.ballProg, 'u_dustFillLight'),
            u_glassTint: gl.getUniformLocation(this.ballProg, 'u_glassTint'),
            u_wearScale: gl.getUniformLocation(this.ballProg, 'u_wearScale')
        };

        // 3. Squared & Fractured Natural Stone Polygon Shader Program
        if (CubeShader) {
            this.cubeProg = this.createProgram(CubeShader.vertex, CubeShader.fragment);
            this.cubeVertScratch = new Float32Array(32); // up to 16 vec2 vertices
            this.cubeScarScratch = new Float32Array(32); // up to 8 vec4 scars
            this.cubeLocs = {
                a_quadPos: gl.getAttribLocation(this.cubeProg, 'a_quadPos'),
                u_resolution: gl.getUniformLocation(this.cubeProg, 'u_resolution'),
                u_cubeScreenPos: gl.getUniformLocation(this.cubeProg, 'u_cubeScreenPos'),
                u_boundHalfSize: gl.getUniformLocation(this.cubeProg, 'u_boundHalfSize'),
                u_origHalfSize: gl.getUniformLocation(this.cubeProg, 'u_origHalfSize'),
                u_texOffset: gl.getUniformLocation(this.cubeProg, 'u_texOffset'),
                u_angle: gl.getUniformLocation(this.cubeProg, 'u_angle'),
                u_seed: gl.getUniformLocation(this.cubeProg, 'u_seed'),
                u_vertCount: gl.getUniformLocation(this.cubeProg, 'u_vertCount'),
                u_verts: gl.getUniformLocation(this.cubeProg, 'u_verts'),
                u_scarCount: gl.getUniformLocation(this.cubeProg, 'u_scarCount'),
                u_scars: gl.getUniformLocation(this.cubeProg, 'u_scars'),
                u_stoneBase: gl.getUniformLocation(this.cubeProg, 'u_stoneBase'),
                u_stoneLight: gl.getUniformLocation(this.cubeProg, 'u_stoneLight'),
                u_stoneDark: gl.getUniformLocation(this.cubeProg, 'u_stoneDark'),
                u_stoneWarm: gl.getUniformLocation(this.cubeProg, 'u_stoneWarm'),
                u_inkColor: gl.getUniformLocation(this.cubeProg, 'u_inkColor'),
                u_rimColor: gl.getUniformLocation(this.cubeProg, 'u_rimColor'),
                u_grainScale: gl.getUniformLocation(this.cubeProg, 'u_grainScale'),
                u_outlineWidth: gl.getUniformLocation(this.cubeProg, 'u_outlineWidth')
            };
        }
    }

    initBuffers() {
        const gl = this.gl;
        const quadVerts = new Float32Array([
            -1, -1,
             1, -1,
            -1,  1,
            -1,  1,
             1, -1,
             1,  1
        ]);
        this.quadBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    }

    initTextures() {
        const gl = this.gl;
        this.armTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.armTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
        this.canvas.width = width;
        this.canvas.height = height;
        this.armReflectCanvas.width = Math.max(1, Math.floor(width * 0.5));
        this.armReflectCanvas.height = Math.max(1, Math.floor(height * 0.5));
        this.gl.viewport(0, 0, width, height);
    }

    triggerImpact(worldX, worldY, power) {
        const slot = this.impacts[this.nextImpactSlot];
        slot.x = worldX;
        slot.y = worldY;
        slot.age = 0.0;
        slot.power = Math.min(1.6, Math.max(0.2, power));
        this.nextImpactSlot = (this.nextImpactSlot + 1) % this.impacts.length;
    }

    updateImpacts(dt) {
        for (const imp of this.impacts) {
            if (imp.age < 10.0) {
                imp.age += dt;
            }
        }
    }

    render(dt, timeSeconds, physicsState, camera, armCanvas) {
        this.updateImpacts(dt);

        const gl = this.gl;
        const VisualValues = window.CC.VisualValues;
        const cs = VisualValues.concreteShader;
        const bs = VisualValues.ballShader;

        const handStateNum = physicsState.handPose === 'crunch' ? 2.0 :
                             (physicsState.handPlanted ? 1.0 : 0.0);

        if (armCanvas && armCanvas.width > 0 && armCanvas.height > 0) {
            const rw = this.armReflectCanvas.width;
            const rh = this.armReflectCanvas.height;
            this.armReflectCtx.clearRect(0, 0, rw, rh);
            this.armReflectCtx.drawImage(armCanvas, 0, 0, rw, rh);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.armTexture);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLIED_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.armReflectCanvas);
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);

        // --- PASS 1: Concrete Ground & Industrial Atmosphere ---
        gl.disable(gl.BLEND);
        gl.useProgram(this.concreteProg);

        gl.enableVertexAttribArray(this.concreteLocs.a_position);
        gl.vertexAttribPointer(this.concreteLocs.a_position, 2, gl.FLOAT, false, 0, 0);

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        gl.uniform1i(this.concreteLocs.u_armTex, 0);

        gl.uniform2f(this.concreteLocs.u_resolution, this.width, this.height);
        gl.uniform1f(this.concreteLocs.u_time, timeSeconds);
        gl.uniform1f(this.concreteLocs.u_groundY, physicsState.groundY);
        gl.uniform1f(this.concreteLocs.u_ceilingY, physicsState.ceilingY);
        gl.uniform1f(this.concreteLocs.u_leftWallX, physicsState.leftWallX);
        gl.uniform1f(this.concreteLocs.u_rightWallX, physicsState.rightWallX);
        gl.uniform1f(this.concreteLocs.u_cameraX, camX);
        gl.uniform1f(this.concreteLocs.u_cameraY, camY);
        gl.uniform2f(this.concreteLocs.u_ballPos, physicsState.ball.x, physicsState.ball.y);
        gl.uniform1f(this.concreteLocs.u_ballRadius, physicsState.ball.radius);
        gl.uniform1f(this.concreteLocs.u_ballAngle, physicsState.ball.angle);
        gl.uniform2f(this.concreteLocs.u_handPos, physicsState.hand.x, physicsState.hand.y);
        gl.uniform1f(this.concreteLocs.u_handState, handStateNum);

        const gr = cs.glassReflection;
        gl.uniform2f(this.concreteLocs.u_glassReflectOffset, gr.offsetX, gr.offsetY);
        gl.uniform4f(
            this.concreteLocs.u_glassReflectParams,
            gr.scale,
            gr.blurRadius,
            gr.opacity,
            gr.parallaxFactor
        );

        gl.uniform3f(this.concreteLocs.u_impact0, this.impacts[0].x, this.impacts[0].y, this.impacts[0].age);
        gl.uniform1f(this.concreteLocs.u_impact0Power, this.impacts[0].power);
        gl.uniform3f(this.concreteLocs.u_impact1, this.impacts[1].x, this.impacts[1].y, this.impacts[1].age);
        gl.uniform1f(this.concreteLocs.u_impact1Power, this.impacts[1].power);

        gl.uniform3fv(this.concreteLocs.u_baseDark, cs.baseColorDark);
        gl.uniform3fv(this.concreteLocs.u_baseMid, cs.baseColorMid);
        gl.uniform3fv(this.concreteLocs.u_baseHighlight, cs.baseColorHighlight);
        gl.uniform3fv(this.concreteLocs.u_bevelColor, cs.topBevelColor);
        gl.uniform1f(this.concreteLocs.u_gritScale, cs.gritScale);
        gl.uniform1f(this.concreteLocs.u_macroScale, cs.macroScale);
        gl.uniform1f(this.concreteLocs.u_slabSpacing, cs.slabJointSpacing);
        gl.uniform1f(this.concreteLocs.u_crackDepth, cs.crackDepth);
        gl.uniform1f(this.concreteLocs.u_bumpStrength, cs.bumpStrength);

        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // --- PASS 2: Procedural Squared Natural Stone Cubes (WebGL Shader) ---
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const blocks = physicsState.blocks;
        if (this.cubeProg && blocks && blocks.length > 0) {
            const cbs = VisualValues.cubeShader || {
                stoneBaseColor: [0.56, 0.53, 0.47],
                stoneLightColor: [0.90, 0.82, 0.67],
                stoneDarkColor: [0.37, 0.34, 0.29],
                stoneWarmColor: [0.66, 0.56, 0.37],
                inkColor: [0.045, 0.060, 0.085],
                rimColor: [0.98, 0.95, 0.87],
                grainScale: 1.55,
                outlineWidth: 3.6
            };

            gl.useProgram(this.cubeProg);
            gl.enableVertexAttribArray(this.cubeLocs.a_quadPos);
            gl.vertexAttribPointer(this.cubeLocs.a_quadPos, 2, gl.FLOAT, false, 0, 0);

            gl.uniform2f(this.cubeLocs.u_resolution, this.width, this.height);
            gl.uniform3fv(this.cubeLocs.u_stoneBase, cbs.stoneBaseColor);
            gl.uniform3fv(this.cubeLocs.u_stoneLight, cbs.stoneLightColor);
            gl.uniform3fv(this.cubeLocs.u_stoneDark, cbs.stoneDarkColor);
            gl.uniform3fv(this.cubeLocs.u_stoneWarm, cbs.stoneWarmColor || [0.66, 0.56, 0.37]);
            gl.uniform3fv(this.cubeLocs.u_inkColor, cbs.inkColor || [0.045, 0.060, 0.085]);
            gl.uniform3fv(this.cubeLocs.u_rimColor, cbs.rimColor || [0.98, 0.95, 0.87]);
            gl.uniform1f(this.cubeLocs.u_grainScale, cbs.grainScale !== undefined ? cbs.grainScale : 1.55);
            gl.uniform1f(this.cubeLocs.u_outlineWidth, cbs.outlineWidth !== undefined ? cbs.outlineWidth : 3.6);

            const vertScratch = this.cubeVertScratch;
            const scarScratch = this.cubeScarScratch;
            for (const b of blocks) {
                const cubeScreenX = b.x - camX;
                const cubeScreenY = b.y - camY;
                const maxR = b.boundRadius || Math.max(b.width, b.height);
                if (cubeScreenX + maxR < -40 || cubeScreenX - maxR > this.width + 40 ||
                    cubeScreenY + maxR < -40 || cubeScreenY - maxR > this.height + 40) {
                    continue;
                }

                const verts = b.vertices;
                const vCount = verts ? Math.min(16, verts.length) : 0;
                if (vCount < 3) continue;

                for (let i = 0; i < vCount; i++) {
                    vertScratch[i * 2] = verts[i].x;
                    vertScratch[i * 2 + 1] = verts[i].y;
                }

                const scars = b.scars;
                const sCount = scars ? Math.min(8, scars.length) : 0;
                for (let i = 0; i < sCount; i++) {
                    const sc = scars[i];
                    scarScratch[i * 4] = sc.x;
                    scarScratch[i * 4 + 1] = sc.y;
                    scarScratch[i * 4 + 2] = sc.damage;
                    scarScratch[i * 4 + 3] = sc.radius;
                }

                const boundHalfW = b.boundHalfW || (b.width * 0.5);
                const boundHalfH = b.boundHalfH || (b.height * 0.5);
                const origHalfW = b.origHalfW || (b.width * 0.5);
                const origHalfH = b.origHalfH || (b.height * 0.5);

                gl.uniform2f(this.cubeLocs.u_cubeScreenPos, cubeScreenX, cubeScreenY);
                gl.uniform2f(this.cubeLocs.u_boundHalfSize, boundHalfW, boundHalfH);
                gl.uniform2f(this.cubeLocs.u_origHalfSize, origHalfW, origHalfH);
                gl.uniform2f(this.cubeLocs.u_texOffset, b.texOffsetX || 0, b.texOffsetY || 0);
                gl.uniform1f(this.cubeLocs.u_angle, b.angle);
                gl.uniform1f(this.cubeLocs.u_seed, b.seed !== undefined ? b.seed : 1.618);
                gl.uniform1i(this.cubeLocs.u_vertCount, vCount);
                gl.uniform2fv(this.cubeLocs.u_verts, vertScratch);
                gl.uniform1i(this.cubeLocs.u_scarCount, sCount);
                if (sCount > 0) {
                    gl.uniform4fv(this.cubeLocs.u_scars, scarScratch);
                }

                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
        }

        // --- PASS 3: Procedural 3D-Spinning Heavy Wrecking Ball Core ---
        gl.useProgram(this.ballProg);

        gl.enableVertexAttribArray(this.ballLocs.a_quadPos);
        gl.vertexAttribPointer(this.ballLocs.a_quadPos, 2, gl.FLOAT, false, 0, 0);

        const ballScreenX = physicsState.ball.x - camX;
        const ballScreenY = physicsState.ball.y - camY;

        gl.uniform2f(this.ballLocs.u_resolution, this.width, this.height);
        gl.uniform2f(this.ballLocs.u_ballScreenPos, ballScreenX, ballScreenY);
        gl.uniform1f(this.ballLocs.u_ballRadius, physicsState.ball.radius);
        gl.uniform1f(this.ballLocs.u_angle, physicsState.ball.angle);
        gl.uniform1f(this.ballLocs.u_angularVel, physicsState.ball.angularVel);
        gl.uniform1f(this.ballLocs.u_storageFill, physicsState.storage ? physicsState.storage.fillRatio : 0.0);
        gl.uniform1f(this.ballLocs.u_storageSlosh, physicsState.storage ? physicsState.storage.sloshAngle : 0.0);
        gl.uniform1f(this.ballLocs.u_suctionPulse, physicsState.storage ? physicsState.storage.suctionPulse : 0.0);

        gl.uniform3fv(this.ballLocs.u_metalBase, bs.metalBaseColor);
        gl.uniform3fv(this.ballLocs.u_metalHighlight, bs.metalHighlight);
        gl.uniform3fv(this.ballLocs.u_rimColor, bs.rimColor);
        gl.uniform3fv(this.ballLocs.u_accentColor, bs.accentStripeColor);
        gl.uniform3fv(this.ballLocs.u_dustFillDark, bs.dustFillDark || [0.34, 0.31, 0.27]);
        gl.uniform3fv(this.ballLocs.u_dustFillLight, bs.dustFillLight || [0.66, 0.61, 0.53]);
        gl.uniform3fv(this.ballLocs.u_glassTint, bs.glassTint || [0.68, 0.84, 0.94]);
        gl.uniform1f(this.ballLocs.u_wearScale, bs.wearScale);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
};
