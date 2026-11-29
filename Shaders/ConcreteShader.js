/**
 * Procedural Dark Industrial Concrete & Atmosphere GLSL Shader
 */
window.CC = window.CC || {};

window.CC.ConcreteShader = {
    vertex: `
        attribute vec2 a_position;
        varying vec2 v_uv;
        void main() {
            v_uv = a_position * 0.5 + 0.5;
            gl_Position = vec4(a_position, 0.0, 1.0);
        }
    `,

    fragment: `
        precision highp float;
        varying vec2 v_uv;

        uniform vec2 u_resolution;
        uniform float u_time;
        uniform float u_groundY;
        uniform float u_ceilingY;
        uniform float u_leftWallX;
        uniform float u_rightWallX;
        uniform float u_cameraX;
        uniform float u_cameraY;
        uniform vec2 u_ballPos;
        uniform float u_ballRadius;
        uniform float u_ballAngle;
        uniform vec2 u_handPos;
        uniform float u_handState;
        uniform sampler2D u_armTex;
        uniform vec2 u_glassReflectOffset;
        uniform vec4 u_glassReflectParams;

        uniform vec3 u_impact0;
        uniform float u_impact0Power;
        uniform vec3 u_impact1;
        uniform float u_impact1Power;

        uniform vec3 u_baseDark;
        uniform vec3 u_baseMid;
        uniform vec3 u_baseHighlight;
        uniform vec3 u_bevelColor;
        uniform float u_gritScale;
        uniform float u_macroScale;
        uniform float u_slabSpacing;
        uniform float u_crackDepth;
        uniform float u_bumpStrength;

        float hash12(vec2 p) {
            vec3 p3  = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
        }

        vec2 hash22(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.xx + p3.yz) * p3.zy);
        }

        float valueNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
                mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
                u.y
            );
        }

        float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
            for (int i = 0; i < 5; i++) {
                v += a * valueNoise(p);
                p = rot * p * 2.04 + vec2(17.3, 9.1);
                a *= 0.5;
            }
            return v;
        }

        float voronoiCracks(vec2 p) {
            vec2 n = floor(p);
            vec2 f = fract(p);
            vec2 mg, mr;
            float md = 8.0;

            for (int j = -1; j <= 1; j++) {
                for (int i = -1; i <= 1; i++) {
                    vec2 g = vec2(float(i), float(j));
                    vec2 o = hash22(n + g);
                    vec2 r = g + o - f;
                    float d = dot(r, r);
                    if (d < md) {
                        md = d;
                        mr = r;
                        mg = g;
                    }
                }
            }

            md = 8.0;
            for (int j = -1; j <= 1; j++) {
                for (int i = -1; i <= 1; i++) {
                    vec2 g = mg + vec2(float(i), float(j));
                    vec2 o = hash22(n + g);
                    vec2 r = g + o - f;
                    if (dot(mr - r, mr - r) > 0.00001) {
                        md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
                    }
                }
            }
            return md;
        }

        float concreteHeight(vec2 worldPos, float depthFromSurface) {
            float macro = fbm(worldPos * u_macroScale);
            float mid = fbm(worldPos * (u_gritScale * 0.35) + vec2(macro * 1.4));
            float fineGrit = valueNoise(worldPos * (u_gritScale * 2.4));
            float microPores = smoothstep(0.22, 0.35, valueNoise(worldPos * (u_gritScale * 4.2)));

            vec2 crackCoord = worldPos * 0.011 + vec2(macro * 1.65, mid * 1.25);
            float crackEdge = voronoiCracks(crackCoord);
            float secondaryCrack = voronoiCracks(crackCoord * 2.3 + vec2(14.2, 7.8));

            float crackMask = smoothstep(0.35, 0.75, macro);
            float mainCrack = smoothstep(0.0, 0.042, crackEdge);
            float subCrack = smoothstep(0.0, 0.025, secondaryCrack);
            float combinedCracks = mix(1.0, min(mainCrack, mix(1.0, subCrack, 0.6)), crackMask * u_crackDepth);

            float jointDistX = abs(mod(worldPos.x + u_slabSpacing * 0.5, u_slabSpacing) - u_slabSpacing * 0.5);
            float jointDistY = abs(mod(worldPos.y + u_slabSpacing * 0.5, u_slabSpacing) - u_slabSpacing * 0.5);
            float jointGroove = min(smoothstep(1.5, 5.5, jointDistX), smoothstep(1.5, 5.5, jointDistY));

            float topLip = smoothstep(0.0, 10.0, depthFromSurface) * (1.0 - smoothstep(10.0, 22.0, depthFromSurface) * 0.25);

            float h = (macro * 0.42 + mid * 0.35 + fineGrit * 0.15 + microPores * 0.08);
            h *= combinedCracks;
            h *= (0.25 + 0.75 * jointGroove);
            h += topLip * 0.22;
            return h;
        }

        float computeShockwave(vec2 worldPos, vec3 impactData, float power) {
            float age = impactData.z;
            if (age < 0.0 || age > 1.2 || power <= 0.01) return 0.0;
            float dist = length(worldPos - impactData.xy);
            float radius = age * 460.0;
            float ringWidth = 28.0 + age * 45.0;
            float ring = exp(-pow((dist - radius) / ringWidth, 2.0));
            float fade = pow(1.0 - clamp(age / 1.2, 0.0, 1.0), 1.8);
            return ring * fade * power;
        }

        bool isGlassCell(vec2 tid, float floorTileY, float ceilingTileY) {
            // Keep at least 1 full row of solid concrete tiles above the floor and below the concrete roof
            if (tid.y >= floorTileY - 1.0 || tid.y <= ceilingTileY) return false;

            // Group tiles into 4x3 architectural bays so we can form varied multi-tile window shapes
            vec2 bayID = floor(tid / vec2(4.0, 3.0));
            vec2 local = mod(tid, vec2(4.0, 3.0)); // x in {0,1,2,3}, y in {0,1,2}
            float r = hash12(bayID + vec2(19.7, 73.1));

            if (r < 0.42) return false; // Solid concrete tile bay

            if (r < 0.57) {
                // Shape 1: Wide horizontal observation slit (3x1 merged glass)
                return (local.y == 1.0 && local.x < 3.0);
            } else if (r < 0.72) {
                // Shape 2: Large panoramic lab window (2x2 merged glass)
                return (local.x >= 1.0 && local.x <= 2.0 && local.y <= 1.0);
            } else if (r < 0.86) {
                // Shape 3: Vertical observation window (1x2 merged glass)
                return (local.x == 1.0 && local.y >= 1.0);
            } else {
                // Shape 4: Grand viewing bay / L-corner or 3x2 merged window
                return (local.x < 3.0 && local.y <= 1.0 && !(r > 0.93 && local.x == 2.0 && local.y == 0.0));
            }
        }

        vec4 sampleArmTexSafe(vec2 uv) {
            if (uv.x < 0.001 || uv.x > 0.999 || uv.y < 0.001 || uv.y > 0.999) {
                return vec4(0.0);
            }
            return texture2D(u_armTex, uv);
        }

        // 13-tap 2-ring isotropic Gaussian blur over the pre-filtered live 2D piston/claw/hub canvas texture (premultiplied RGBA)
        vec4 sampleBlurredArmTexture(vec2 playerSpacePos, float blurRadius) {
            vec2 playerScreenPos = vec2(playerSpacePos.x - u_cameraX, playerSpacePos.y - u_cameraY);
            vec2 uv = playerScreenPos / u_resolution;
            vec2 rInner = (vec2(blurRadius * 0.42) / u_resolution);
            vec2 rOuter = (vec2(blurRadius * 0.92) / u_resolution);

            // Center tap (weight 0.20)
            vec4 accum = sampleArmTexSafe(uv) * 0.20;

            // Inner ring: 4 taps at 45-degree diagonals (4 * 0.11 = 0.44)
            accum += sampleArmTexSafe(uv + vec2( rInner.x,  rInner.y)) * 0.11;
            accum += sampleArmTexSafe(uv + vec2(-rInner.x,  rInner.y)) * 0.11;
            accum += sampleArmTexSafe(uv + vec2( rInner.x, -rInner.y)) * 0.11;
            accum += sampleArmTexSafe(uv + vec2(-rInner.x, -rInner.y)) * 0.11;

            // Outer ring: 8 taps every 45 degrees (8 * 0.045 = 0.36)
            accum += sampleArmTexSafe(uv + vec2( rOuter.x,  0.0)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2(-rOuter.x,  0.0)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2( 0.0,  rOuter.y)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2( 0.0, -rOuter.y)) * 0.045;
            vec2 diagOuter = rOuter * 0.7071;
            accum += sampleArmTexSafe(uv + vec2( diagOuter.x,  diagOuter.y)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2(-diagOuter.x,  diagOuter.y)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2( diagOuter.x, -diagOuter.y)) * 0.045;
            accum += sampleArmTexSafe(uv + vec2(-diagOuter.x, -diagOuter.y)) * 0.045;

            return accum;
        }

        // Returns premultiplied RGBA for a single tap of the 3D spinning wrecking ball
        vec4 sampleBallReflectionTap(vec2 p, float softEdge) {
            vec2 bp = p - u_ballPos;
            float r = length(bp);
            float ballMask = 1.0 - smoothstep(u_ballRadius - softEdge * 0.65, u_ballRadius + softEdge * 0.85, r);
            if (ballMask <= 0.001) {
                return vec4(0.0);
            }

            vec2 sp = bp / max(u_ballRadius, r + 0.001);
            float z = sqrt(max(0.02, 1.0 - dot(sp, sp)));
            vec3 N = normalize(vec3(sp, z));

            float c = cos(-u_ballAngle);
            float s = sin(-u_ballAngle);
            vec2 rotXY = vec2(sp.x * c - sp.y * s, sp.x * s + sp.y * c);
            float lon = atan(rotXY.x, z);

            // Pre-blurred armor seam grooves & spinning hazard amber band
            float grooveA = smoothstep(0.01, 0.11, abs(rotXY.y));
            float grooveB = smoothstep(0.01, 0.11, abs(rotXY.x));
            float armorGroove = min(grooveA, grooveB);

            float hazardBand = smoothstep(0.22, 0.13, abs(rotXY.y)) * smoothstep(0.03, 0.09, abs(rotXY.y));
            float softChevrons = 0.5 + 0.32 * sin(lon * 12.0 + rotXY.y * 12.0);
            vec3 stripeCol = mix(vec3(0.09, 0.10, 0.12), vec3(0.92, 0.62, 0.12), softChevrons);

            vec3 ballAlbedo = vec3(0.18, 0.20, 0.23) * (0.52 + 0.48 * armorGroove);
            ballAlbedo = mix(ballAlbedo, stripeCol, hazardBand * 0.82);

            vec3 lightDir = normalize(vec3(-0.48, -0.62, 0.62));
            vec3 viewDir = vec3(0.0, 0.0, 1.0);
            vec3 halfDir = normalize(lightDir + viewDir);
            float NdotL = max(dot(N, lightDir), 0.0);
            float specBroad = pow(max(dot(N, halfDir), 0.0), 8.0);
            float fresnel = pow(1.0 - max(dot(N, viewDir), 0.0), 2.6);

            vec3 ballCol = ballAlbedo * (0.32 + 0.82 * NdotL)
                         + vec3(0.68, 0.74, 0.82) * specBroad * 0.42
                         + vec3(0.38, 0.58, 0.78) * fresnel * 0.38;

            return vec4(ballCol * ballMask, ballMask);
        }

        vec4 computeBlurredPlayerReflection(vec2 worldPos, vec2 screenPos) {
            float reflScale = max(0.5, u_glassReflectParams.x);
            float blurRadius = max(2.0, u_glassReflectParams.y);
            float opacity = u_glassReflectParams.z;
            float parallax = u_glassReflectParams.w;

            // Offset reflection so it isn't occluded directly behind the player, plus subtle view-angle parallax
            vec2 viewOffset = (screenPos - u_resolution * 0.5) * parallax;
            vec2 reflBallCenter = u_ballPos + u_glassReflectOffset + viewOffset;

            // Subtle optical glass warble across large laminated observation panes
            vec2 glassWarp = vec2(
                sin(worldPos.y * 0.032 + worldPos.x * 0.015),
                cos(worldPos.x * 0.028 - worldPos.y * 0.018)
            ) * 1.6;

            // Transform glass world position into the reflected player's local space
            vec2 playerSpacePos = u_ballPos + ((worldPos + glassWarp) - reflBallCenter) / reflScale;

            // Fast bounding check around ball + extended piston arm + claw
            vec2 midPlayer = 0.5 * (u_ballPos + u_handPos);
            float maxSpan = length(u_handPos - u_ballPos) * 0.5 + u_ballRadius + blurRadius * 2.5 + 55.0;
            if (length(playerSpacePos - midPlayer) > maxSpan) {
                return vec4(0.0);
            }

            // 1. 5-tap spatial blur + soft SDF edge for the 3D spinning wrecking ball (premultiplied)
            float softEdge = blurRadius * 0.75;
            float tapSpread = blurRadius * 0.48;
            vec4 b0 = sampleBallReflectionTap(playerSpacePos, softEdge);
            vec4 b1 = sampleBallReflectionTap(playerSpacePos + vec2( tapSpread,  tapSpread * 0.65), softEdge);
            vec4 b2 = sampleBallReflectionTap(playerSpacePos + vec2(-tapSpread, -tapSpread * 0.65), softEdge);
            vec4 b3 = sampleBallReflectionTap(playerSpacePos + vec2(-tapSpread * 0.65,  tapSpread), softEdge);
            vec4 b4 = sampleBallReflectionTap(playerSpacePos + vec2( tapSpread * 0.65, -tapSpread), softEdge);
            vec4 ballPremul = b0 * 0.32 + (b1 + b2 + b3 + b4) * 0.17;

            // 2. 13-tap Gaussian blur of the actual 2D canvas piston arm, turret hub, hoses & claw texture (premultiplied)
            vec4 armPremul = sampleBlurredArmTexture(playerSpacePos, blurRadius);

            // Exact Porter-Duff OVER compositing (piston/turret hub/claw OVER wrecking ball) in premultiplied space
            vec3 outPremul = armPremul.rgb + ballPremul.rgb * (1.0 - armPremul.a);
            float outAlpha = armPremul.a + ballPremul.a * (1.0 - armPremul.a);

            vec3 finalCol = (outAlpha > 0.001) ? (outPremul / outAlpha) : vec3(0.0);
            return vec4(finalCol, outAlpha * opacity);
        }

        void main() {
            vec2 screenPos = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
            vec2 worldPos = vec2(screenPos.x + u_cameraX, screenPos.y + u_cameraY);

            float floorEdgeNoise   = (valueNoise(vec2(worldPos.x * 0.08, 0.0)) - 0.5) * 2.2;
            float ceilingEdgeNoise = (valueNoise(vec2(worldPos.x * 0.08, 29.4)) - 0.5) * 2.2;
            float leftEdgeNoise    = (valueNoise(vec2(0.0, worldPos.y * 0.08)) - 0.5) * 2.2;
            float rightEdgeNoise   = (valueNoise(vec2(13.7, worldPos.y * 0.08)) - 0.5) * 2.2;

            float surfaceY = u_groundY + floorEdgeNoise;
            float ceilingSurfaceY = u_ceilingY + ceilingEdgeNoise;
            float leftWallSurfaceX = u_leftWallX + leftEdgeNoise;
            float rightWallSurfaceX = u_rightWallX + rightEdgeNoise;

            float distToFloor = surfaceY - worldPos.y;
            float distToCeiling = worldPos.y - ceilingSurfaceY;
            float distToLeftWall = worldPos.x - leftWallSurfaceX;
            float distToRightWall = rightWallSurfaceX - worldPos.x;

            bool inRoomInterior = (distToFloor > 0.0) && (distToCeiling > 0.0) && (distToLeftWall > 0.0) && (distToRightWall > 0.0);

            if (inRoomInterior) {
                vec2 normUV = screenPos / u_resolution;
                float distFromFloor = distToFloor;
                float distFromCeiling = distToCeiling;
                float distFromSideWall = min(distToLeftWall, distToRightWall);

                // Parallax horizontal background coordinates (0.55x scroll for architectural depth)
                // Anchor vertical tile grid in world space to u_groundY so rows align cleanly with both floor and roof
                float tileSize = 96.0;
                float gridOriginY = mod(u_groundY, tileSize);
                vec2 wallPos = vec2(screenPos.x + u_cameraX * 0.55, worldPos.y - gridOriginY);

                vec2 tileID = floor(wallPos / tileSize);
                vec2 tileUV = fract(wallPos / tileSize);
                float floorTileY = floor((u_groundY - gridOriginY) / tileSize + 0.5);
                float ceilingTileY = ceil((u_ceilingY - gridOriginY) / tileSize - 0.01);

                bool isGlassTile = isGlassCell(tileID, floorTileY, ceilingTileY);

                // Subtle concrete micro-grain & macro variation across the wall
                float wallGrain = valueNoise(wallPos * 0.14);
                float wallMacro = fbm(wallPos * 0.005);

                vec3 clawGlowCol = (u_handState > 1.5) ? vec3(0.95, 0.25, 0.20) :
                                   (u_handState > 0.5) ? vec3(0.96, 0.62, 0.08) :
                                                         vec3(0.18, 0.72, 0.98);

                vec3 wallColor;

                if (!isGlassTile) {
                    // --- SCIENTIFIC WHITE PRECAST CONCRETE TILE ---
                    float tileRand = hash12(tileID);

                    // Clean clinical off-white / lab concrete palette with subtle per-tile tonal variation
                    vec3 tileBase = mix(vec3(0.84, 0.865, 0.89), vec3(0.92, 0.94, 0.96), tileRand * 0.7 + 0.15);
                    tileBase += (wallGrain - 0.5) * 0.024;
                    tileBase *= mix(0.95, 1.03, wallMacro);

                    // Crisp recessed seam joints & 3D beveled tile edges
                    vec2 edgeDist = min(tileUV, 1.0 - tileUV) * tileSize;
                    float minEdge = min(edgeDist.x, edgeDist.y);

                    // Dark precision expansion seam between white panels
                    float groutMask = smoothstep(1.2, 2.6, minEdge);
                    // Subtle inner chamfer bevel (lit on top/left, shaded on bottom/right)
                    float bevelBand = smoothstep(2.0, 5.0, minEdge) * (1.0 - smoothstep(5.0, 9.0, minEdge));
                    float bevelLight = ((tileUV.x < 0.12 || tileUV.y < 0.12) ? 1.0 : -0.85) * bevelBand;

                    // Corner form-tie / mounting bolt indentations on lab panels
                    vec2 cornerUV = abs(tileUV - 0.5);
                    float cornerPin = smoothstep(0.032, 0.018, length(cornerUV - vec2(0.40, 0.40)));

                    wallColor = tileBase + vec3(bevelLight * 0.055);
                    wallColor = mix(wallColor, vec3(0.60, 0.64, 0.69), cornerPin * 0.65);
                    // Seam mortar / dark gasket groove
                    wallColor = mix(vec3(0.40, 0.44, 0.49), wallColor, groutMask);
                } else {
                    // --- MERGED SEAMLESS OBSERVATION GLASS WINDOW ---
                    // Check neighboring cells so adjacent glass tiles merge into one continuous glass pane
                    bool gL = isGlassCell(tileID + vec2(-1.0,  0.0), floorTileY, ceilingTileY);
                    bool gR = isGlassCell(tileID + vec2( 1.0,  0.0), floorTileY, ceilingTileY);
                    bool gU = isGlassCell(tileID + vec2( 0.0, -1.0), floorTileY, ceilingTileY);
                    bool gD = isGlassCell(tileID + vec2( 0.0,  1.0), floorTileY, ceilingTileY);

                    bool gUL = isGlassCell(tileID + vec2(-1.0, -1.0), floorTileY, ceilingTileY);
                    bool gUR = isGlassCell(tileID + vec2( 1.0, -1.0), floorTileY, ceilingTileY);
                    bool gDL = isGlassCell(tileID + vec2(-1.0,  1.0), floorTileY, ceilingTileY);
                    bool gDR = isGlassCell(tileID + vec2( 1.0,  1.0), floorTileY, ceilingTileY);

                    // Distance to nearest non-glass boundary along each cardinal edge
                    float dL = gL ? 999.0 : tileUV.x * tileSize;
                    float dR = gR ? 999.0 : (1.0 - tileUV.x) * tileSize;
                    float dU = gU ? 999.0 : tileUV.y * tileSize;
                    float dD = gD ? 999.0 : (1.0 - tileUV.y) * tileSize;

                    float minEdge = min(min(dL, dR), min(dU, dD));

                    // Handle inner corners for L-shaped merged windows so the frame wraps cleanly
                    if (gL && gU && !gUL) minEdge = min(minEdge, length(tileUV) * tileSize);
                    if (gR && gU && !gUR) minEdge = min(minEdge, length(vec2(1.0 - tileUV.x, tileUV.y)) * tileSize);
                    if (gL && gD && !gDL) minEdge = min(minEdge, length(vec2(tileUV.x, 1.0 - tileUV.y)) * tileSize);
                    if (gR && gD && !gDR) minEdge = min(minEdge, length(1.0 - tileUV) * tileSize);

                    // Heavy anodized aluminum / dark steel window outer frame & rubber gasket
                    float frameOuter = smoothstep(1.2, 2.4, minEdge);
                    float frameMetal = smoothstep(7.5, 9.0, minEdge);
                    float gasketLip  = smoothstep(9.0, 11.0, minEdge);

                    // Deep dark laboratory control room interior behind glass (continuous across merged glass)
                    vec2 roomPos = vec2(screenPos.x + u_cameraX * 0.25, screenPos.y + u_cameraY * 0.25);
                    vec3 glassInterior = mix(vec3(0.08, 0.13, 0.18), vec3(0.15, 0.23, 0.30), normUV.y);

                    // Interior structural pillars & ceiling lab light strips inside the observation room
                    float innerPillar = smoothstep(22.0, 16.0, abs(mod(roomPos.x, 260.0) - 130.0));
                    glassInterior = mix(glassInterior, vec3(0.05, 0.08, 0.12), innerPillar * 0.75);

                    float lightStripY = abs(mod(roomPos.y, 96.0) - 28.0);
                    float lightStripX = smoothstep(0.15, 0.25, fract(roomPos.x / 180.0)) *
                                        (1.0 - smoothstep(0.75, 0.85, fract(roomPos.x / 180.0)));
                    float ceilingGlow = exp(-lightStripY * 0.18) * lightStripX;
                    glassInterior += vec3(0.42, 0.75, 0.92) * ceilingGlow * 0.45;

                    // Subtle scientific wire-mesh / safety glass cross-grid (continuous in world space)
                    float safetyMeshX = smoothstep(0.9, 0.0, abs(mod(wallPos.x, 24.0) - 12.0));
                    float safetyMeshY = smoothstep(0.9, 0.0, abs(mod(wallPos.y, 24.0) - 12.0));
                    float safetyMesh = max(safetyMeshX, safetyMeshY) * 0.08;
                    glassInterior += vec3(0.35, 0.55, 0.68) * safetyMesh;

                    // Continuous diagonal architectural specular reflection streaks across the entire merged glass pane
                    float diagCoord = (wallPos.x * 0.65 - wallPos.y) * 0.014;
                    float glint1 = smoothstep(0.45, 0.52, sin(diagCoord)) * (1.0 - smoothstep(0.52, 0.60, sin(diagCoord)));
                    float glint2 = smoothstep(0.80, 0.90, sin(diagCoord * 1.7 + 1.4));
                    float fresnelTop = exp(-dU * 0.045) * 0.24;

                    vec3 glassColor = mix(glassInterior, vec3(0.76, 0.89, 0.94), 0.14);

                    // Blurry, offset reflection of the Wrecking Ball & real 2D Telescoping Piston / Claw on the glass pane
                    vec4 playerRefl = computeBlurredPlayerReflection(worldPos, screenPos);
                    if (playerRefl.a > 0.001) {
                        vec3 glassTintedRefl = mix(playerRefl.rgb, playerRefl.rgb * vec3(0.85, 0.96, 1.05) + vec3(0.04, 0.08, 0.11), 0.25);
                        glassColor = mix(glassColor, glassTintedRefl, playerRefl.a);
                        glassColor += max(vec3(0.0), glassTintedRefl - 0.25) * playerRefl.a * 0.45;
                    }

                    glassColor += vec3(0.72, 0.88, 0.98) * (glint1 * 0.28 + glint2 * 0.16 + fresnelTop);

                    // Window inset shadow cast only from the actual top and left outer window borders
                    float insetShadow = (1.0 - smoothstep(9.0, 18.0, dU)) * 0.35 +
                                        (1.0 - smoothstep(9.0, 17.0, dL)) * 0.22;
                    glassColor *= (1.0 - clamp(insetShadow, 0.0, 0.45));

                    // Assemble metallic frame, dark rubber gasket, and seamless glass pane
                    float frameLight = clamp((dD - dU) * 0.02 + 0.5, 0.0, 1.0);
                    vec3 metalFrameCol = mix(vec3(0.30, 0.34, 0.39), vec3(0.56, 0.61, 0.67), frameLight);
                    vec3 gasketCol = vec3(0.14, 0.16, 0.19);

                    wallColor = mix(metalFrameCol, gasketCol, frameMetal);
                    wallColor = mix(wallColor, glassColor, gasketLip);
                    wallColor = mix(vec3(0.22, 0.25, 0.29), wallColor, frameOuter);
                }

                // Soft studio / test-chamber overhead vignette, roof, floor & side concrete wall ambient occlusion
                float ceilingAO = smoothstep(0.0, 85.0, distFromCeiling);
                float floorWallAO = smoothstep(0.0, 85.0, distFromFloor);
                float sideWallAO = smoothstep(0.0, 95.0, distFromSideWall);
                float studioLighting = (0.82 + 0.18 * (1.0 - normUV.y * 0.45)) *
                                       (0.72 + 0.28 * ceilingAO) *
                                       (0.68 + 0.32 * floorWallAO) *
                                       (0.62 + 0.38 * sideWallAO);
                vec3 bg = wallColor * studioLighting;

                // Clean laboratory baseboard, roof & side wall trim next to the dark concrete perimeter
                float minTrimDist = min(min(distFromFloor, distFromCeiling), distFromSideWall);
                if (minTrimDist < 14.0) {
                    float trimBevel = smoothstep(11.0, 14.0, minTrimDist);
                    vec3 trimCol = mix(vec3(0.26, 0.29, 0.34), vec3(0.48, 0.52, 0.58), trimBevel);
                    bg = mix(trimCol, bg, smoothstep(13.0, 14.5, minTrimDist));
                }

                // Dynamic soft contact shadow cast by the heavy wrecking ball onto the white lab wall
                float distBall = length(worldPos - u_ballPos);
                float ballWallShadow = exp(-distBall * 0.0085) * 0.32;
                bg *= (1.0 - ballWallShadow);

                // Dynamic hydraulic actuator glow reflecting off the tile wall and extra bright on glass
                float distHand = length(worldPos - u_handPos);
                float distReflHand = length(worldPos - (u_handPos + u_glassReflectOffset));
                float wallGlow = exp(-distHand * 0.011) * (isGlassTile ? 0.24 : 0.22);
                float glassReflGlow = isGlassTile ? (exp(-distReflHand * 0.012) * 0.36) : 0.0;
                bg += clawGlowCol * (wallGlow + glassReflGlow);

                gl_FragColor = vec4(bg, 1.0);
                return;
            }

            // True Euclidean distance from the inner room opening (floor, roof, and left/right concrete walls)
            vec2 interiorPenetration = vec2(
                max(0.0, max(leftWallSurfaceX - worldPos.x, worldPos.x - rightWallSurfaceX)),
                max(0.0, max(worldPos.y - surfaceY, ceilingSurfaceY - worldPos.y))
            );
            float depth = length(interiorPenetration);

            float eps = 1.35;
            float hCenter = concreteHeight(worldPos, depth);
            float hRight  = concreteHeight(worldPos + vec2(eps, 0.0), depth);
            float hDown   = concreteHeight(worldPos + vec2(0.0, eps), depth);

            vec3 normal = normalize(vec3(
                (hCenter - hRight) * u_bumpStrength,
                (hCenter - hDown) * u_bumpStrength,
                1.0
            ));

            float macroStain = fbm(worldPos * (u_macroScale * 0.8) + vec2(42.0));
            float speckles = hash12(floor(worldPos * 0.45));
            vec3 albedo = mix(u_baseDark, u_baseMid, smoothstep(0.18, 0.68, hCenter));
            albedo = mix(albedo, u_baseHighlight, smoothstep(0.68, 0.95, hCenter) * 0.75);

            albedo += (speckles - 0.5) * 0.045;
            albedo *= mix(0.78, 1.08, macroStain);

            float bevelMask = exp(-depth * 0.14);
            albedo = mix(albedo, u_bevelColor, bevelMask * 0.65);

            vec3 overheadDir = normalize(vec3(-0.28, -0.65, 0.70));
            float diffOverhead = max(dot(normal, overheadDir), 0.0);

            vec3 handToFrag = vec3(u_handPos - worldPos, 75.0);
            float handDist = length(handToFrag);
            vec3 handLightDir = handToFrag / max(handDist, 1.0);
            float handAtten = 1.0 / (1.0 + 0.00018 * handDist * handDist);
            vec3 handLightColor = (u_handState > 1.5) ? vec3(1.0, 0.3, 0.2) :
                                  (u_handState > 0.5) ? vec3(1.0, 0.68, 0.15) :
                                                        vec3(0.3, 0.78, 1.0);
            float diffHand = max(dot(normal, handLightDir), 0.0) * handAtten;

            vec3 viewDir = vec3(0.0, 0.0, 1.0);
            vec3 halfVec = normalize(overheadDir + viewDir);
            float spec = pow(max(dot(normal, halfVec), 0.0), 24.0) * 0.22 * (0.4 + 0.6 * hCenter);

            // Wrecking ball proximity contact shadow on floor and side walls
            float ballDist2D = length(worldPos - u_ballPos);
            float ballAO = 1.0 - (
                smoothstep(u_ballRadius * 2.1, u_ballRadius * 0.4, ballDist2D) *
                exp(-depth * 0.04) * 0.62
            );

            float handDistToFrag2D = length(worldPos - u_handPos);
            float handAO = 1.0 - smoothstep(32.0, 4.0, handDistToFrag2D) * 0.45;

            vec3 litColor = albedo * (0.38 + 0.78 * diffOverhead) + vec3(spec);
            litColor += albedo * handLightColor * diffHand * 1.45;
            litColor *= (ballAO * handAO);

            float depthVignette = mix(1.0, 0.38, smoothstep(0.0, 280.0, depth));
            litColor *= depthVignette;

            float wave0 = computeShockwave(worldPos, u_impact0, u_impact0Power);
            float wave1 = computeShockwave(worldPos, u_impact1, u_impact1Power);
            float totalWave = wave0 + wave1;
            if (totalWave > 0.001) {
                float crackHighlight = 1.0 - smoothstep(0.15, 0.55, hCenter);
                vec3 waveColor = mix(vec3(0.95, 0.58, 0.12), vec3(1.0, 0.88, 0.55), crackHighlight);
                litColor += waveColor * totalWave * (0.45 + 1.15 * crackHighlight);
            }

            float rimLine = smoothstep(2.2, 0.0, depth);
            litColor = mix(litColor, u_bevelColor * 1.35, rimLine * 0.6);

            gl_FragColor = vec4(litColor, 1.0);
        }
    `
};
