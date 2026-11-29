window.CC = window.CC || {};

/**
 * Stylized Natural Stone Cube Renderer
 * Renders quarried/chiseled natural rock cubes with rotation-aware directional facet lighting,
 * irregular chiseled edge bevels, mineral speckles, organic rock strata patches, and 3D relief fissures.
 */
window.CC.BlockRenderer = class BlockRenderer {
    constructor() {
        this.geometryCache = new WeakMap();
    }

    /**
     * Deterministic hash helper in [0, 1)
     */
    hash(n) {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
        return x - Math.floor(x);
    }

    /**
     * Generates and caches deterministic natural stone geometry for a given block
     * (chiseled outer perimeter, beveled inner plateau, fracture veins, strata patches & mineral grains).
     */
    getStoneGeometry(block) {
        let geom = this.geometryCache.get(block);
        if (geom && geom.width === block.width && geom.height === block.height) {
            return geom;
        }

        const seed = (block.seed !== undefined ? block.seed : 1.618) * 13.37;
        const hw = block.width * 0.5;
        const hh = block.height * 0.5;
        const scale = Math.min(block.width, block.height) / 200;

        // 1. Outer squared rock perimeter (tight squared corners)
        const cTL = (2.0 + this.hash(seed + 1) * 1.5) * scale;
        const cTR = (2.0 + this.hash(seed + 2) * 1.5) * scale;
        const cBR = (2.0 + this.hash(seed + 3) * 1.5) * scale;
        const cBL = (2.0 + this.hash(seed + 4) * 1.5) * scale;

        // 8 main corner vertices of the chiseled octagon
        const corners = [
            { x: -hw + cTL, y: -hh + (this.hash(seed + 5) - 0.5) * 3 * scale }, // 0: Top-Left top
            { x:  hw - cTR, y: -hh + (this.hash(seed + 6) - 0.5) * 3 * scale }, // 1: Top-Right top
            { x:  hw + (this.hash(seed + 7) - 0.5) * 3 * scale, y: -hh + cTR }, // 2: Top-Right right
            { x:  hw + (this.hash(seed + 8) - 0.5) * 3 * scale, y:  hh - cBR }, // 3: Bottom-Right right
            { x:  hw - cBR, y:  hh + (this.hash(seed + 9) - 0.5) * 3 * scale }, // 4: Bottom-Right bottom
            { x: -hw + cBL, y:  hh + (this.hash(seed + 10) - 0.5) * 3 * scale },// 5: Bottom-Left bottom
            { x: -hw + (this.hash(seed + 11) - 0.5) * 3 * scale, y:  hh - cBL },// 6: Bottom-Left left
            { x: -hw + (this.hash(seed + 12) - 0.5) * 3 * scale, y: -hh + cTL } // 7: Top-Left left
        ];

        // Inner chiseled plateau polygon (inset by uneven rock bevel thickness)
        const bevelBase = Math.max(11, Math.min(block.width, block.height) * 0.115);
        const inner = corners.map((pt, idx) => {
            const jitterX = (this.hash(seed + 20 + idx * 2) - 0.5) * 5.5 * scale;
            const jitterY = (this.hash(seed + 21 + idx * 2) - 0.5) * 5.5 * scale;
            const ratioX = (hw - bevelBase) / hw;
            const ratioY = (hh - bevelBase) / hh;
            return {
                x: pt.x * ratioX + jitterX,
                y: pt.y * ratioY + jitterY
            };
        });

        // 8 chiseled perimeter facets with their local outward normal angle
        const facets = [];
        for (let i = 0; i < 8; i++) {
            const next = (i + 1) % 8;
            const p0 = corners[i];
            const p1 = corners[next];
            const i1 = inner[next];
            const i0 = inner[i];
            const edgeDx = p1.x - p0.x;
            const edgeDy = p1.y - p0.y;
            const len = Math.hypot(edgeDx, edgeDy) || 1;
            // Outward normal for clockwise polygon
            const nx = edgeDy / len;
            const ny = -edgeDx / len;
            facets.push({
                pts: [p0, p1, i1, i0],
                nx,
                ny
            });
        }

        // 2. Natural stone strata / relief patches on the inner rock face
        const patches = [];
        const patchCount = 5;
        const innerR = Math.min(hw, hh) - bevelBase - 8 * scale;
        for (let p = 0; p < patchCount; p++) {
            const pSeed = seed + 50 + p * 11;
            const cx = (this.hash(pSeed + 1) - 0.5) * innerR * 1.15;
            const cy = (this.hash(pSeed + 2) - 0.5) * innerR * 1.15;
            const rx = (22 + this.hash(pSeed + 3) * 28) * scale;
            const ry = (14 + this.hash(pSeed + 4) * 22) * scale;
            const rot = (this.hash(pSeed + 5) - 0.5) * 0.85;
            const isLight = p % 2 === 0;
            const poly = [];
            const sides = 6;
            for (let s = 0; s < sides; s++) {
                const a = (s / sides) * Math.PI * 2 + rot;
                const rJitter = 0.72 + this.hash(pSeed + 6 + s) * 0.45;
                poly.push({
                    x: cx + Math.cos(a) * rx * rJitter,
                    y: cy + Math.sin(a) * ry * rJitter
                });
            }
            patches.push({ poly, isLight });
        }

        // 3. Natural fracture fissures & branched stone veins
        const cracks = [];
        const crackCount = 4;
        for (let c = 0; c < crackCount; c++) {
            const cSeed = seed + 120 + c * 17;
            // Start near one of the chiseled bevel edges and zig-zag inward
            const edgeIdx = (c * 2 + Math.floor(this.hash(cSeed) * 2)) % 8;
            const startPt = inner[edgeIdx];
            const pts = [{ x: startPt.x, y: startPt.y }];
            let curX = startPt.x;
            let curY = startPt.y;
            const dirToCenter = Math.atan2(-curY, -curX);
            const segs = 3 + Math.floor(this.hash(cSeed + 1) * 3);

            let branch = null;
            for (let s = 0; s < segs; s++) {
                const stepLen = (15 + this.hash(cSeed + 2 + s) * 18) * scale;
                const angleJitter = (this.hash(cSeed + 7 + s) - 0.5) * 0.95;
                const a = dirToCenter + angleJitter;
                curX += Math.cos(a) * stepLen;
                curY += Math.sin(a) * stepLen;
                pts.push({ x: curX, y: curY });

                if (s === 1 && this.hash(cSeed + 14) > 0.35) {
                    const bAngle = a + (this.hash(cSeed + 15) > 0.5 ? 0.75 : -0.75);
                    const bLen = (12 + this.hash(cSeed + 16) * 14) * scale;
                    branch = [
                        { x: curX, y: curY },
                        {
                            x: curX + Math.cos(bAngle) * bLen,
                            y: curY + Math.sin(bAngle) * bLen
                        }
                    ];
                }
            }
            cracks.push({ pts, branch, width: (1.5 + this.hash(cSeed + 19) * 1.1) * Math.max(0.85, scale) });
        }

        // 4. Mineral grains (quartz light speckles & dark basalt grains)
        const specks = [];
        const speckCount = 26;
        const speckBound = Math.min(hw, hh) - bevelBase * 0.65;
        for (let k = 0; k < speckCount; k++) {
            const kSeed = seed + 220 + k * 7;
            specks.push({
                x: (this.hash(kSeed + 1) * 2 - 1) * speckBound,
                y: (this.hash(kSeed + 2) * 2 - 1) * speckBound,
                r: (1.4 + this.hash(kSeed + 3) * 2.6) * Math.max(0.8, scale),
                isLight: this.hash(kSeed + 4) > 0.52
            });
        }

        geom = {
            width: block.width,
            height: block.height,
            corners,
            inner,
            facets,
            patches,
            cracks,
            specks
        };
        this.geometryCache.set(block, geom);
        return geom;
    }

    /**
     * Interpolates between two hex colors
     */
    lerpHex(hexA, hexB, t) {
        const clampT = Math.max(0, Math.min(1, t));
        const a = parseInt(hexA.slice(1), 16);
        const b = parseInt(hexB.slice(1), 16);
        const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
        const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
        const rr = Math.round(ar + (br - ar) * clampT);
        const rg = Math.round(ag + (bg - ag) * clampT);
        const rb = Math.round(ab + (bb - ab) * clampT);
        return `rgb(${rr}, ${rg}, ${rb})`;
    }

    tracePolygon(ctx, pts) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
            if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
            else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.closePath();
    }

    render(ctx, physicsState, camera) {
        const blocks = physicsState.blocks;
        if (!blocks || blocks.length === 0) return;

        const VisualValues = window.CC.VisualValues;
        const bv = (VisualValues && VisualValues.testBlock) || {};
        const stoneLight = bv.stoneLight || '#9a958c';
        const stoneMidLight = bv.stoneMidLight || '#7d786f';
        const stoneBase = bv.stoneBase || '#635e56';
        const stoneMidDark = bv.stoneMidDark || '#4c4842';
        const stoneShadow = bv.stoneShadow || '#33302b';
        const outlineColor = bv.outlineColor || '#1a1815';
        const ridgeHighlight = bv.ridgeHighlight || '#b8b2a6';
        const crackDark = bv.crackDark || '#24211d';
        const speckLight = bv.mineralSpeckLight || '#c7c1b5';
        const speckDark = bv.mineralSpeckDark || '#3d3933';

        const camX = camera.x + camera.shakeX;
        const camY = (camera.y || 0) - camera.shakeY;

        // World-space light direction (overhead-left industrial skylight)
        const lightDirX = -0.4472;
        const lightDirY = -0.8944;

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        for (const b of blocks) {
            const sx = b.x - camX;
            const sy = b.y - camY;
            const maxDim = Math.max(b.width, b.height);
            if (sx + maxDim < -40 || sx - maxDim > ctx.canvas.width + 40 ||
                sy + maxDim < -40 || sy - maxDim > ctx.canvas.height + 40) {
                continue;
            }

            const geom = this.getStoneGeometry(b);
            const cosA = Math.cos(b.angle);
            const sinA = Math.sin(b.angle);

            // Transform world light vector into block's local coordinate space
            const localLightX = lightDirX * cosA + lightDirY * sinA;
            const localLightY = -lightDirX * sinA + lightDirY * cosA;

            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(b.angle);

            // 1. Base Chiseled Stone Silhouette
            this.tracePolygon(ctx, geom.corners);
            ctx.fillStyle = stoneBase;
            ctx.fill();

            // 2. Outer Chiseled Bevel Facets with Rotation-Aware Directional Lighting
            for (const facet of geom.facets) {
                // World normal of this facet
                const wnx = facet.nx * cosA - facet.ny * sinA;
                const wny = facet.nx * sinA + facet.ny * cosA;
                // Dot product with light direction: +1 when facing light, -1 when facing shadow
                const ndotl = wnx * lightDirX + wny * lightDirY;
                const lightFactor = (ndotl + 1.0) * 0.5; // 0..1

                let facetColor;
                if (lightFactor >= 0.5) {
                    facetColor = this.lerpHex(stoneBase, stoneLight, (lightFactor - 0.5) * 2.0);
                } else {
                    facetColor = this.lerpHex(stoneShadow, stoneBase, lightFactor * 2.0);
                }

                this.tracePolygon(ctx, facet.pts);
                ctx.fillStyle = facetColor;
                ctx.fill();

                // Subtle facet ridge line between bevels
                ctx.strokeStyle = lightFactor > 0.55 ? ridgeHighlight : stoneMidDark;
                ctx.lineWidth = 1.2;
                ctx.stroke();
            }

            // 3. Inner Quarried Stone Plateau with World-Aligned Directional Gradient
            const halfSpan = Math.max(b.width, b.height) * 0.45;
            const faceGrad = ctx.createLinearGradient(
                localLightX * halfSpan,
                localLightY * halfSpan,
                -localLightX * halfSpan,
                -localLightY * halfSpan
            );
            faceGrad.addColorStop(0.0, stoneMidLight);
            faceGrad.addColorStop(0.52, stoneBase);
            faceGrad.addColorStop(1.0, stoneMidDark);

            this.tracePolygon(ctx, geom.inner);
            ctx.fillStyle = faceGrad;
            ctx.fill();

            // Clip inner stone textures (strata patches, mineral speckles) to the inner plateau
            ctx.save();
            this.tracePolygon(ctx, geom.inner);
            ctx.clip();

            // 4. Organic Rock Strata Patches
            for (const patch of geom.patches) {
                this.tracePolygon(ctx, patch.poly);
                ctx.fillStyle = patch.isLight
                    ? 'rgba(184, 178, 166, 0.16)'
                    : 'rgba(36, 33, 29, 0.18)';
                ctx.fill();
            }

            // 5. Mineral Grains (Quartz & Basalt Flecks)
            for (const sp of geom.specks) {
                ctx.fillStyle = sp.isLight ? speckLight : speckDark;
                ctx.globalAlpha = sp.isLight ? 0.38 : 0.42;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1.0;
            ctx.restore();

            // 6. Chiseled Inner Plateau Ridge Border (Lit on top-left edges, shaded on bottom-right)
            for (let i = 0; i < geom.inner.length; i++) {
                const next = (i + 1) % geom.inner.length;
                const p0 = geom.inner[i];
                const p1 = geom.inner[next];
                const facet = geom.facets[i];
                const wnx = facet.nx * cosA - facet.ny * sinA;
                const wny = facet.nx * sinA + facet.ny * cosA;
                const ndotl = wnx * lightDirX + wny * lightDirY;

                ctx.strokeStyle = ndotl > 0.15 ? ridgeHighlight : stoneShadow;
                ctx.lineWidth = ndotl > 0.15 ? 2.2 : 1.8;
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
            }

            // 7. Natural 3D-Relief Rock Fissures & Veins
            for (const crack of geom.cracks) {
                // Offset sunlit lip along light vector for chiseled depth
                ctx.strokeStyle = ridgeHighlight;
                ctx.lineWidth = crack.width * 0.9;
                ctx.beginPath();
                for (let i = 0; i < crack.pts.length; i++) {
                    const pt = crack.pts[i];
                    const lx = pt.x - localLightX * 1.8;
                    const ly = pt.y - localLightY * 1.8;
                    if (i === 0) ctx.moveTo(lx, ly);
                    else ctx.lineTo(lx, ly);
                }
                ctx.stroke();

                // Deep dark fissure core
                ctx.strokeStyle = crackDark;
                ctx.lineWidth = crack.width;
                ctx.beginPath();
                for (let i = 0; i < crack.pts.length; i++) {
                    const pt = crack.pts[i];
                    if (i === 0) ctx.moveTo(pt.x, pt.y);
                    else ctx.lineTo(pt.x, pt.y);
                }
                ctx.stroke();

                if (crack.branch) {
                    ctx.lineWidth = crack.width * 0.72;
                    ctx.beginPath();
                    ctx.moveTo(crack.branch[0].x, crack.branch[0].y);
                    ctx.lineTo(crack.branch[1].x, crack.branch[1].y);
                    ctx.stroke();
                }
            }

            // 8. Crisp Outer Quarried Rock Silhouette Outline
            this.tracePolygon(ctx, geom.corners);
            ctx.strokeStyle = outlineColor;
            ctx.lineWidth = 3.0;
            ctx.stroke();

            ctx.restore();
        }

        ctx.restore();
    }
};
