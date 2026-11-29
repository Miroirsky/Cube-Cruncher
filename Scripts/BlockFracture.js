window.CC = window.CC || {};

/**
 * Localized Impact-Zone Polygon Fracture Engine
 * Breaks convex stone blocks locally around the exact point of impact using
 * Voronoi half-plane polygon clipping:
 *   - More impact force -> larger impact zone & more jagged shards
 *   - Un-impacted portion of the block stays intact as a solid rock chunk
 *   - Conserves exact geometry, mass, moment of inertia & continuous stone UVs
 */
window.CC.BlockFracture = (function () {
    const MAX_POLY_VERTS = 16;

    /**
     * Computes signed area (positive = clockwise in Y-down screen space),
     * centroid, local-centered vertices, bounds, and unit-mass inertia factor.
     */
    function computePolygonMetrics(rawVertices) {
        if (!rawVertices || rawVertices.length < 3) return null;

        let verts = rawVertices.map((v) => ({ x: v.x, y: v.y }));
        let signedArea2 = 0;
        let cx = 0;
        let cy = 0;

        for (let i = 0; i < verts.length; i++) {
            const a = verts[i];
            const b = verts[(i + 1) % verts.length];
            const cross = a.x * b.y - b.x * a.y;
            signedArea2 += cross;
            cx += (a.x + b.x) * cross;
            cy += (a.y + b.y) * cross;
        }

        if (Math.abs(signedArea2) < 1e-4) return null;

        // Enforce positive signed area (clockwise in Y-down coords)
        if (signedArea2 < 0) {
            verts.reverse();
            signedArea2 = -signedArea2;
            cx = -cx;
            cy = -cy;
        }

        const area = signedArea2 * 0.5;
        cx /= (3.0 * signedArea2);
        cy /= (3.0 * signedArea2);

        const localVerts = [];
        let maxR2 = 0;
        let maxAbsX = 0;
        let maxAbsY = 0;

        for (let i = 0; i < verts.length; i++) {
            const lx = verts[i].x - cx;
            const ly = verts[i].y - cy;
            localVerts.push({ x: lx, y: ly });
            const r2 = lx * lx + ly * ly;
            if (r2 > maxR2) maxR2 = r2;
            if (Math.abs(lx) > maxAbsX) maxAbsX = Math.abs(lx);
            if (Math.abs(ly) > maxAbsY) maxAbsY = Math.abs(ly);
        }

        // Exact 2D polygon moment of inertia around centroid (per unit mass), valid for both convex & concave polygons
        let inertiaNum = 0;
        let inertiaDen = 0;
        for (let i = 0; i < localVerts.length; i++) {
            const a = localVerts[i];
            const b = localVerts[(i + 1) % localVerts.length];
            const cross = a.x * b.y - b.x * a.y;
            const dotAA = a.x * a.x + a.y * a.y;
            const dotAB = a.x * b.x + a.y * b.y;
            const dotBB = b.x * b.x + b.y * b.y;
            inertiaNum += cross * (dotAA + dotAB + dotBB);
            inertiaDen += cross;
        }

        const inertiaPerMass = Math.abs(inertiaDen) > 1e-5 ? Math.abs(inertiaNum / (6.0 * inertiaDen)) : 100.0;

        return {
            area,
            cx,
            cy,
            vertices: localVerts,
            boundRadius: Math.sqrt(maxR2),
            boundHalfW: maxAbsX,
            boundHalfH: maxAbsY,
            inertiaPerMass: Math.max(24.0, inertiaPerMass)
        };
    }

    /**
     * Removes near-duplicate vertices and caps vertex count to maxVerts
     * by dropping vertices with the smallest adjacent triangle area.
     */
    function simplifyConvexPolygon(vertices, maxVerts = MAX_POLY_VERTS) {
        if (!vertices || vertices.length < 3) return [];

        const cleaned = [];
        const minEdgeSq = 1.2 * 1.2;
        for (let i = 0; i < vertices.length; i++) {
            const curr = vertices[i];
            const prev = cleaned.length > 0 ? cleaned[cleaned.length - 1] : null;
            if (!prev) {
                cleaned.push({ x: curr.x, y: curr.y });
            } else {
                const dx = curr.x - prev.x;
                const dy = curr.y - prev.y;
                if (dx * dx + dy * dy >= minEdgeSq) {
                    cleaned.push({ x: curr.x, y: curr.y });
                }
            }
        }

        if (cleaned.length >= 2) {
            const first = cleaned[0];
            const last = cleaned[cleaned.length - 1];
            const dx = first.x - last.x;
            const dy = first.y - last.y;
            if (dx * dx + dy * dy < minEdgeSq) {
                cleaned.pop();
            }
        }

        while (cleaned.length > maxVerts) {
            let minTriArea = Infinity;
            let removeIdx = 0;
            const n = cleaned.length;
            for (let i = 0; i < n; i++) {
                const prev = cleaned[(i + n - 1) % n];
                const curr = cleaned[i];
                const next = cleaned[(i + 1) % n];
                const triArea = Math.abs(
                    (curr.x - prev.x) * (next.y - prev.y) -
                    (curr.y - prev.y) * (next.x - prev.x)
                );
                if (triArea < minTriArea) {
                    minTriArea = triArea;
                    removeIdx = i;
                }
            }
            cleaned.splice(removeIdx, 1);
        }

        return cleaned;
    }

    /**
     * Sutherland-Hodgman convex polygon clipping against half-plane:
     * keeps points where dot(V - P, N) <= 0.
     */
    function clipPolygonHalfPlane(vertices, px, py, nx, ny) {
        if (!vertices || vertices.length < 3) return [];

        const out = [];
        const n = vertices.length;
        const eps = 1e-6;

        for (let i = 0; i < n; i++) {
            const a = vertices[i];
            const b = vertices[(i + 1) % n];
            const da = (a.x - px) * nx + (a.y - py) * ny;
            const db = (b.x - px) * nx + (b.y - py) * ny;
            const aIn = da <= eps;
            const bIn = db <= eps;

            if (aIn && bIn) {
                out.push(b);
            } else if (aIn && !bIn) {
                const denom = da - db;
                if (Math.abs(denom) > 1e-8) {
                    const t = da / denom;
                    out.push({
                        x: a.x + (b.x - a.x) * t,
                        y: a.y + (b.y - a.y) * t
                    });
                }
            } else if (!aIn && bIn) {
                const denom = da - db;
                if (Math.abs(denom) > 1e-8) {
                    const t = da / denom;
                    out.push({
                        x: a.x + (b.x - a.x) * t,
                        y: a.y + (b.y - a.y) * t
                    });
                }
                out.push(b);
            }
        }

        return out;
    }

    /**
     * Clamps a point (px, py) to lie inside (or slightly within) a convex polygon
     * with positive signed area in Y-down coordinates.
     */
    function clampPointInsidePolygon(px, py, vertices, inset = 2.0) {
        let x = px;
        let y = py;
        const n = vertices.length;
        for (let iter = 0; iter < 2; iter++) {
            for (let i = 0; i < n; i++) {
                const a = vertices[i];
                const b = vertices[(i + 1) % n];
                const ex = b.x - a.x;
                const ey = b.y - a.y;
                const eLen = Math.hypot(ex, ey) || 1;
                const nx = ey / eLen;
                const ny = -ex / eLen;
                const d = (x - a.x) * nx + (y - a.y) * ny;
                if (d > -inset) {
                    const push = d + inset;
                    x -= nx * push;
                    y -= ny * push;
                }
            }
        }
        return { x, y };
    }

    /**
     * Generates Voronoi sites concentrated in the impact zone around (ix, iy),
     * plus 1-2 intact-body anchor sites on the un-impacted side of the polygon.
     */
    function generateImpactZoneSites(block, ix, iy, dx, dy, intensity, cfg) {
        const verts = block.vertices;
        const R = block.boundRadius || 100;
        const baseArea = (block.origHalfW * 2) * (block.origHalfH * 2);
        const sizeScale = Math.max(0.38, Math.sqrt(Math.max(1, block.area) / Math.max(1, baseArea)));

        // Clamp impact point slightly inside the polygon so epicenter sites fall inside geometry
        const epicenter = clampPointInsidePolygon(ix, iy, verts, Math.min(6.0, R * 0.08));

        // Find the furthest point of the polygon from the impact epicenter
        let farX = 0;
        let farY = 0;
        let maxDist = 0;
        for (const v of verts) {
            const d = Math.hypot(v.x - epicenter.x, v.y - epicenter.y);
            if (d > maxDist) {
                maxDist = d;
                farX = v.x;
                farY = v.y;
            }
        }

        // Blend inward impact normal with direction toward the polygon's un-impacted bulk
        const toFarX = farX - epicenter.x;
        const toFarY = farY - epicenter.y;
        const toFarLen = Math.hypot(toFarX, toFarY) || 1;
        const bulkDx = toFarX / toFarLen;
        const bulkDy = toFarY / toFarLen;

        let dirX = dx * 0.65 + bulkDx * 0.35;
        let dirY = dy * 0.65 + bulkDy * 0.35;
        const dirLen = Math.hypot(dirX, dirY) || 1;
        dirX /= dirLen;
        dirY /= dirLen;

        const tanX = -dirY;
        const tanY = dirX;

        const clampedInt = Math.max(0, Math.min(1.25, intensity));
        const zoneRatio = cfg.minZoneRadiusRatio + (cfg.maxZoneRadiusRatio - cfg.minZoneRadiusRatio) * Math.min(1.0, clampedInt);
        const zoneRadius = Math.max(28, Math.min(maxDist * 0.94, R * zoneRatio));

        const rawShardCount = Math.round(
            (cfg.minShards + (cfg.maxShards - cfg.minShards) * Math.min(1.15, clampedInt)) * (0.45 + 0.55 * sizeScale)
        );
        const shardCount = Math.max(2, Math.min(cfg.maxShards, rawShardCount));

        const sites = [];

        // 1. Impact-zone Voronoi sites: tightly clustered near the impact epicenter,
        //    fanning inward & tangentially within zoneRadius
        for (let i = 0; i < shardCount; i++) {
            // Stratified angular spread across the impact fan [-0.52*PI, +0.52*PI]
            const frac = shardCount > 1 ? (i / (shardCount - 1)) : 0.5;
            const fanAngle = (frac - 0.5) * Math.PI * 1.04 + (Math.random() - 0.5) * (0.45 / Math.sqrt(shardCount));

            // Bias radial distance toward epicenter (smaller shards right where the impact hits)
            const ringBias = (i % 2 === 0) ? (0.14 + Math.random() * 0.44) : (0.42 + Math.random() * 0.48);
            const r = zoneRadius * Math.pow(ringBias, 1.15);

            const cosF = Math.cos(fanAngle);
            const sinF = Math.sin(fanAngle);
            const rayX = dirX * cosF + tanX * sinF;
            const rayY = dirY * cosF + tanY * sinF;

            const rawSx = epicenter.x + rayX * r;
            const rawSy = epicenter.y + rayY * r;
            const clamped = clampPointInsidePolygon(rawSx, rawSy, verts, 3.0);

            // Avoid near-identical duplicate sites
            let tooClose = false;
            const minSepSq = Math.pow(Math.max(8, zoneRadius * 0.14), 2);
            for (const existing of sites) {
                const ex = existing.x - clamped.x;
                const ey = existing.y - clamped.y;
                if (ex * ex + ey * ey < minSepSq) {
                    tooClose = true;
                    break;
                }
            }
            if (!tooClose) {
                sites.push({
                    x: clamped.x,
                    y: clamped.y,
                    isIntactAnchor: false
                });
            }
        }

        // Ensure at least 2 impact-zone sites exist even after deduplication
        if (sites.length < 2) {
            const offset = Math.max(10, zoneRadius * 0.25);
            const s1 = clampPointInsidePolygon(epicenter.x + tanX * offset, epicenter.y + tanY * offset, verts, 3.0);
            const s2 = clampPointInsidePolygon(epicenter.x - tanX * offset, epicenter.y - tanY * offset, verts, 3.0);
            sites.push({ x: s1.x, y: s1.y, isIntactAnchor: false });
            sites.push({ x: s2.x, y: s2.y, isIntactAnchor: false });
        }

        // 2. Intact-body anchor site(s) OUTSIDE the impact zone so the rest of the block stays intact!
        if (maxDist > zoneRadius * 1.02) {
            const anchorDist = Math.min(maxDist * 0.82, Math.max(zoneRadius * 1.32, maxDist * 0.62));
            const anchorBaseX = epicenter.x + bulkDx * anchorDist;
            const anchorBaseY = epicenter.y + bulkDy * anchorDist;

            // On very heavy slams against large blocks, split the remaining bulk into 2 big chunks;
            // otherwise keep the ENTIRE un-impacted body as ONE solid intact piece!
            const splitRemainingBulk = (clampedInt >= 0.78 && sizeScale >= 0.65 && maxDist > zoneRadius * 1.15);

            if (splitRemainingBulk) {
                const spread = R * 0.36;
                const a1 = clampPointInsidePolygon(anchorBaseX + tanX * spread, anchorBaseY + tanY * spread, verts, 6.0);
                const a2 = clampPointInsidePolygon(anchorBaseX - tanX * spread, anchorBaseY - tanY * spread, verts, 6.0);
                sites.push({ x: a1.x, y: a1.y, isIntactAnchor: true });
                sites.push({ x: a2.x, y: a2.y, isIntactAnchor: true });
            } else {
                const a0 = clampPointInsidePolygon(anchorBaseX, anchorBaseY, verts, 6.0);
                sites.push({ x: a0.x, y: a0.y, isIntactAnchor: true });
            }
        }

        return {
            sites,
            epicenter,
            zoneRadius,
            dirX,
            dirY
        };
    }

    /**
     * Fractures a convex stone block locally around the world impact point.
     * Returns an array of new rigid-body piece objects, or null if fracture didn't split.
     */
    function fractureBlockAtImpact(block, impactWorldX, impactWorldY, inwardWorldNx, inwardWorldNy, impactSpeed, source) {
        const PhysicsValues = window.CC.PhysicsValues;
        const cfg = PhysicsValues.fracture;
        if (!cfg || !cfg.enabled) return null;
        if (!block || !block.vertices || block.vertices.length < 3) return null;
        if (block.area < cfg.minFractureArea) return null;
        if (block.fractureCooldown > 0) return null;

        const isGround = source === 'ground';
        const threshold = isGround ? cfg.groundImpactThreshold : cfg.ballImpactThreshold;
        const fullForce = isGround ? cfg.groundFullForceSpeed : cfg.ballFullForceSpeed;
        if (impactSpeed < threshold) return null;

        const intensity = Math.max(0, (impactSpeed - threshold) / Math.max(100, fullForce - threshold));

        // Transform world impact point & inward direction into block-local space
        const cosInv = Math.cos(-block.angle);
        const sinInv = Math.sin(-block.angle);
        const relX = impactWorldX - block.x;
        const relY = impactWorldY - block.y;
        const impactLocalX = relX * cosInv - relY * sinInv;
        const impactLocalY = relX * sinInv + relY * cosInv;

        const inwardLocalX = inwardWorldNx * cosInv - inwardWorldNy * sinInv;
        const inwardLocalY = inwardWorldNx * sinInv + inwardWorldNy * cosInv;

        const { sites, epicenter, zoneRadius } = generateImpactZoneSites(
            block,
            impactLocalX,
            impactLocalY,
            inwardLocalX,
            inwardLocalY,
            intensity,
            cfg
        );

        if (sites.length < 2) return null;

        const cosW = Math.cos(block.angle);
        const sinW = Math.sin(block.angle);
        const tb = PhysicsValues.testBlock || {};
        const origArea = (block.origHalfW * 2) * (block.origHalfH * 2);
        const origMass = tb.mass || 8.5;

        const pieces = [];
        let impactShardCount = 0;

        for (let i = 0; i < sites.length; i++) {
            let cell = block.vertices;
            const si = sites[i];

            for (let j = 0; j < sites.length; j++) {
                if (i === j) continue;
                const sj = sites[j];
                const mx = 0.5 * (si.x + sj.x);
                const my = 0.5 * (si.y + sj.y);
                const nx = sj.x - si.x;
                const ny = sj.y - si.y;
                if (nx * nx + ny * ny < 1e-6) continue;
                cell = clipPolygonHalfPlane(cell, mx, my, nx, ny);
                if (cell.length < 3) break;
            }

            if (cell.length < 3) continue;

            const simplified = simplifyConvexPolygon(cell, MAX_POLY_VERTS);
            if (simplified.length < 3) continue;

            const metrics = computePolygonMetrics(simplified);
            if (!metrics || metrics.area < cfg.minPieceArea) continue;

            // World position of this piece's centroid
            const rWorldX = metrics.cx * cosW - metrics.cy * sinW;
            const rWorldY = metrics.cx * sinW + metrics.cy * cosW;
            const worldX = block.x + rWorldX;
            const worldY = block.y + rWorldY;

            // Inherit parent rigid-body velocity at this piece's centroid
            let vx = block.vx - block.angularVel * rWorldY;
            let vy = block.vy + block.angularVel * rWorldX;
            let angularVel = block.angularVel;

            // Compute distance from impact epicenter in local space
            const distToImpact = Math.hypot(metrics.cx - epicenter.x, metrics.cy - epicenter.y);
            const zoneProximity = Math.max(0, 1.0 - distToImpact / (zoneRadius * 1.25));

            // Pieces in the impact zone get localized outward shatter impulse & tumble;
            // intact remainder chunk(s) outside the impact zone keep clean rigid-body recoil!
            if (!si.isIntactAnchor && zoneProximity > 0.02) {
                impactShardCount++;

                // Direction from impact point outward to this shard (in world space)
                const outLocalX = metrics.cx - epicenter.x;
                const outLocalY = metrics.cy - epicenter.y;
                const outLocalLen = Math.hypot(outLocalX, outLocalY) || 1;
                const outWorldX = (outLocalX * cosW - outLocalY * sinW) / outLocalLen;
                const outWorldY = (outLocalX * sinW + outLocalY * cosW) / outLocalLen;

                // Blend outward radial burst with tangential scatter away from impact normal
                const impulseMag = impactSpeed * cfg.ejectionSpeedScale * (0.35 + 0.65 * zoneProximity) * (0.75 + Math.random() * 0.5);
                vx += outWorldX * impulseMag + (Math.random() - 0.5) * impulseMag * 0.45;
                vy += outWorldY * impulseMag + (Math.random() - 0.5) * impulseMag * 0.45;

                // Ground impacts kick shards slightly upward so they pop off the concrete
                if (isGround) {
                    vy -= impulseMag * (0.35 + Math.random() * 0.35);
                }

                angularVel += (Math.random() - 0.5) * 2.0 * cfg.ejectionSpinScale * (0.4 + 0.6 * zoneProximity) * (0.7 + intensity * 0.6);
            } else {
                // Slight separation nudge on the intact chunk so seams visibly crack open
                const tinyNudge = Math.min(35, impactSpeed * 0.03);
                vx += inwardWorldNx * tinyNudge;
                vy += inwardWorldNy * tinyNudge;
            }

            const pieceMass = Math.max(cfg.minPieceMass, origMass * (metrics.area / Math.max(1, origArea)));
            const pieceInertia = Math.max(25.0, pieceMass * metrics.inertiaPerMass);

            pieces.push({
                x: worldX,
                y: worldY,
                vx,
                vy,
                vertices: metrics.vertices,
                area: metrics.area,
                boundRadius: metrics.boundRadius,
                boundHalfW: metrics.boundHalfW,
                boundHalfH: metrics.boundHalfH,
                width: metrics.boundHalfW * 2,
                height: metrics.boundHalfH * 2,
                mass: pieceMass,
                inertia: pieceInertia,
                angle: block.angle,
                angularVel,
                restitution: block.restitution,
                friction: block.friction,
                angularDamping: block.angularDamping,
                fromPipeAge: block.fromPipeAge !== undefined ? block.fromPipeAge : 99,
                seed: block.seed,
                texOffsetX: (block.texOffsetX || 0) + metrics.cx,
                texOffsetY: (block.texOffsetY || 0) + metrics.cy,
                origHalfW: block.origHalfW,
                origHalfH: block.origHalfH,
                fractureCooldown: cfg.fractureCooldown,
                fractureGeneration: (block.fractureGeneration || 0) + 1,
                isFragment: true
            });
        }

        if (pieces.length < 2) return null;

        return {
            pieces,
            impactShardCount: Math.max(1, impactShardCount),
            intensity
        };
    }

    /**
     * Exact even-odd ray-casting point-in-polygon test.
     * Works for any simple polygon (both convex and concave).
     */
    function pointInPolygon(px, py, verts) {
        if (!verts || verts.length < 3) return false;
        let inside = false;
        for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
            const xi = verts[i].x, yi = verts[i].y;
            const xj = verts[j].x, yj = verts[j].y;
            const intersect = ((yi > py) !== (yj > py)) &&
                (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-12) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    /**
     * Returns true if a CW (positive-area in Y-down) simple polygon is convex.
     */
    function isPolygonConvex(verts) {
        if (!verts || verts.length < 3) return false;
        const n = verts.length;
        for (let i = 0; i < n; i++) {
            const a = verts[i];
            const b = verts[(i + 1) % n];
            const c = verts[(i + 2) % n];
            const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
            if (cross < -1e-3) return false;
        }
        return true;
    }

    /**
     * Tests strict interior intersection between segments (a -> b) and (c -> d).
     */
    function segmentsIntersectStrict(a, b, c, d) {
        const rX = b.x - a.x;
        const rY = b.y - a.y;
        const sX = d.x - c.x;
        const sY = d.y - c.y;
        const denom = rX * sY - rY * sX;
        if (Math.abs(denom) < 1e-9) return null;

        const qpX = c.x - a.x;
        const qpY = c.y - a.y;
        const t = (qpX * sY - qpY * sX) / denom;
        const u = (qpX * rY - qpY * rX) / denom;
        const eps = 1e-6;
        if (t > eps && t < 1.0 - eps && u > eps && u < 1.0 - eps) {
            return {
                t,
                u,
                x: a.x + rX * t,
                y: a.y + rY * t
            };
        }
        return null;
    }

    /**
     * Tests if point p lies strictly inside (or on boundary of) CW triangle (a, b, c) in Y-down coords.
     */
    function pointInTriangleCW(p, a, b, c) {
        const c1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
        const c2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
        const c3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
        return c1 >= -1e-5 && c2 >= -1e-5 && c3 >= -1e-5;
    }

    /**
     * Decomposes any simple CW polygon (convex or concave) into a minimal set of
     * convex CW sub-polygons using ear-clipping + Hertel-Mehlhorn greedy merging.
     */
    function decomposeToConvex(verts) {
        if (!verts || verts.length < 3) return [];
        if (verts.length <= 3 || isPolygonConvex(verts)) {
            return [verts.map((v) => ({ x: v.x, y: v.y }))];
        }

        // Ear-clipping triangulation
        const indices = [];
        for (let i = 0; i < verts.length; i++) indices.push(i);
        const polys = [];
        let guard = 0;

        while (indices.length > 3 && guard < 128) {
            guard++;
            let earFound = false;
            const m = indices.length;

            for (let i = 0; i < m; i++) {
                const iPrev = indices[(i + m - 1) % m];
                const iCurr = indices[i];
                const iNext = indices[(i + 1) % m];
                const a = verts[iPrev];
                const b = verts[iCurr];
                const c = verts[iNext];

                // Convex ear in Y-down CW space has positive cross product
                const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
                if (cross <= 1e-4) continue;

                let hasPointInside = false;
                for (let k = 0; k < m; k++) {
                    const idx = indices[k];
                    if (idx === iPrev || idx === iCurr || idx === iNext) continue;
                    if (pointInTriangleCW(verts[idx], a, b, c)) {
                        hasPointInside = true;
                        break;
                    }
                }

                if (!hasPointInside) {
                    polys.push([
                        { x: a.x, y: a.y },
                        { x: b.x, y: b.y },
                        { x: c.x, y: c.y }
                    ]);
                    indices.splice(i, 1);
                    earFound = true;
                    break;
                }
            }

            if (!earFound) break;
        }

        if (indices.length === 3) {
            polys.push([
                { x: verts[indices[0]].x, y: verts[indices[0]].y },
                { x: verts[indices[1]].x, y: verts[indices[1]].y },
                { x: verts[indices[2]].x, y: verts[indices[2]].y }
            ]);
        }

        if (polys.length === 0) {
            return [verts.map((v) => ({ x: v.x, y: v.y }))];
        }

        // Hertel-Mehlhorn greedy merge of adjacent convex polygons sharing a reversed edge
        const samePt = (p, q) => Math.abs(p.x - q.x) < 1e-3 && Math.abs(p.y - q.y) < 1e-3;
        let merged = true;
        let mergeGuard = 0;
        while (merged && mergeGuard < 64) {
            merged = false;
            mergeGuard++;
            for (let i = 0; i < polys.length && !merged; i++) {
                const pA = polys[i];
                for (let j = i + 1; j < polys.length && !merged; j++) {
                    const pB = polys[j];
                    for (let ea = 0; ea < pA.length && !merged; ea++) {
                        const a0 = pA[ea];
                        const a1 = pA[(ea + 1) % pA.length];
                        for (let eb = 0; eb < pB.length && !merged; eb++) {
                            const b0 = pB[eb];
                            const b1 = pB[(eb + 1) % pB.length];
                            if (samePt(a0, b1) && samePt(a1, b0)) {
                                // Merge pA and pB along shared edge (a0->a1 == b1->b0)
                                const combined = [];
                                for (let k = 0; k <= ea; k++) combined.push(pA[k]);
                                for (let k = 2; k < pB.length; k++) combined.push(pB[(eb + k) % pB.length]);
                                for (let k = ea + 1; k < pA.length; k++) combined.push(pA[k]);

                                if (isPolygonConvex(combined)) {
                                    polys[i] = combined;
                                    polys.splice(j, 1);
                                    merged = true;
                                }
                            }
                        }
                    }
                }
            }
        }

        return polys;
    }

    /**
     * Simplifies a general simple polygon (convex or concave) while preventing self-intersections
     * and capping vertex count to maxVerts.
     */
    function simplifySimplePolygon(vertices, maxVerts = MAX_POLY_VERTS) {
        if (!vertices || vertices.length < 3) return [];

        const cleaned = [];
        const minEdgeSq = 2.0 * 2.0;
        for (let i = 0; i < vertices.length; i++) {
            const curr = vertices[i];
            const prev = cleaned.length > 0 ? cleaned[cleaned.length - 1] : null;
            if (!prev) {
                cleaned.push({ x: curr.x, y: curr.y });
            } else {
                const dx = curr.x - prev.x;
                const dy = curr.y - prev.y;
                if (dx * dx + dy * dy >= minEdgeSq) {
                    cleaned.push({ x: curr.x, y: curr.y });
                }
            }
        }

        if (cleaned.length >= 2) {
            const first = cleaned[0];
            const last = cleaned[cleaned.length - 1];
            const dx = first.x - last.x;
            const dy = first.y - last.y;
            if (dx * dx + dy * dy < minEdgeSq) {
                cleaned.pop();
            }
        }

        // Remove nearly collinear vertices
        let changed = true;
        while (changed && cleaned.length > 3) {
            changed = false;
            const n = cleaned.length;
            for (let i = 0; i < n; i++) {
                const prev = cleaned[(i + n - 1) % n];
                const curr = cleaned[i];
                const next = cleaned[(i + 1) % n];
                const ax = curr.x - prev.x, ay = curr.y - prev.y;
                const bx = next.x - curr.x, by = next.y - curr.y;
                const lenA = Math.hypot(ax, ay) || 1;
                const lenB = Math.hypot(bx, by) || 1;
                const sinAng = Math.abs((ax * by - ay * bx) / (lenA * lenB));
                const dot = (ax * bx + ay * by) / (lenA * lenB);
                if (sinAng < 0.03 && dot > 0) {
                    cleaned.splice(i, 1);
                    changed = true;
                    break;
                }
            }
        }

        // Cap vertex count without introducing self-intersections
        while (cleaned.length > maxVerts) {
            const n = cleaned.length;
            let bestIdx = -1;
            let minTriArea = Infinity;

            for (let i = 0; i < n; i++) {
                const prevIdx = (i + n - 1) % n;
                const nextIdx = (i + 1) % n;
                const prev = cleaned[prevIdx];
                const curr = cleaned[i];
                const next = cleaned[nextIdx];

                const triArea = Math.abs(
                    (curr.x - prev.x) * (next.y - prev.y) -
                    (curr.y - prev.y) * (next.x - prev.x)
                );
                if (triArea >= minTriArea) continue;

                // Ensure replacement edge (prev -> next) does not intersect any other edge
                let intersects = false;
                for (let e = 0; e < n; e++) {
                    const eNext = (e + 1) % n;
                    if (e === prevIdx || e === i || eNext === prevIdx || eNext === i || e === nextIdx) continue;
                    if (segmentsIntersectStrict(prev, next, cleaned[e], cleaned[eNext])) {
                        intersects = true;
                        break;
                    }
                }
                if (!intersects) {
                    minTriArea = triArea;
                    bestIdx = i;
                }
            }

            if (bestIdx === -1) break;
            cleaned.splice(bestIdx, 1);
        }

        return cleaned;
    }

    /**
     * Computes the CW convex hull (positive signed area in Y-down coords) of a point set.
     */
    function convexHullCW(points) {
        if (!points || points.length < 3) return [];
        const pts = points.map((p) => ({ x: p.x, y: p.y }));
        pts.sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));

        const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
        const lower = [];
        for (let i = 0; i < pts.length; i++) {
            while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) {
                lower.pop();
            }
            lower.push(pts[i]);
        }
        const upper = [];
        for (let i = pts.length - 1; i >= 0; i--) {
            while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) {
                upper.pop();
            }
            upper.push(pts[i]);
        }
        lower.pop();
        upper.pop();
        return lower.concat(upper);
    }

    /**
     * Exact 2D polygon boolean intersection (P ∩ B) and difference (P \ B)
     * for any simple CW polygon P and any convex CW bite polygon B.
     * Uses vertex perturbation (Simulation of Simplicity) + exact keyed edge-graph chaining.
     */
    function booleanSubtractAndIntersect(polyP, convexB) {
        if (!polyP || polyP.length < 3 || !convexB || convexB.length < 3) {
            return { intersection: [], difference: [] };
        }

        const nP = polyP.length;
        const nB = convexB.length;

        // Slight deterministic perturbation on B so no vertex of P lies exactly on an edge of B
        const B = convexB.map((v, idx) => ({
            x: v.x + (1.3e-3 + idx * 2.1e-4),
            y: v.y + (1.7e-3 - idx * 1.9e-4)
        }));

        const pEdgeInts = Array.from({ length: nP }, () => []);
        const bEdgeInts = Array.from({ length: nB }, () => []);
        let intCount = 0;

        for (let i = 0; i < nP; i++) {
            const p0 = polyP[i];
            const p1 = polyP[(i + 1) % nP];
            for (let j = 0; j < nB; j++) {
                const b0 = B[j];
                const b1 = B[(j + 1) % nB];
                const hit = segmentsIntersectStrict(p0, p1, b0, b1);
                if (hit) {
                    const key = 'I' + intCount++;
                    pEdgeInts[i].push({ key, t: hit.t, x: hit.x, y: hit.y });
                    bEdgeInts[j].push({ key, t: hit.u, x: hit.x, y: hit.y });
                }
            }
        }

        if (intCount < 2) {
            // No boundary crossing: either P is wholly inside B, or disjoint/hole
            if (pointInPolygon(polyP[0].x, polyP[0].y, B)) {
                return { intersection: [polyP.map((v) => ({ x: v.x, y: v.y }))], difference: [] };
            }
            return { intersection: [], difference: [polyP.map((v) => ({ x: v.x, y: v.y }))] };
        }

        const interEdges = [];
        const diffEdges = [];

        // Split P's edges at intersection points
        for (let i = 0; i < nP; i++) {
            const ints = pEdgeInts[i];
            ints.sort((a, b) => a.t - b.t);
            const chain = [
                { key: 'P' + i, x: polyP[i].x, y: polyP[i].y },
                ...ints,
                { key: 'P' + ((i + 1) % nP), x: polyP[(i + 1) % nP].x, y: polyP[(i + 1) % nP].y }
            ];
            for (let k = 0; k < chain.length - 1; k++) {
                const u = chain[k];
                const v = chain[k + 1];
                const mx = 0.5 * (u.x + v.x);
                const my = 0.5 * (u.y + v.y);
                if (pointInPolygon(mx, my, B)) {
                    interEdges.push({ fromKey: u.key, toKey: v.key, x0: u.x, y0: u.y, x1: v.x, y1: v.y });
                } else {
                    diffEdges.push({ fromKey: u.key, toKey: v.key, x0: u.x, y0: u.y, x1: v.x, y1: v.y });
                }
            }
        }

        // Split B's edges at intersection points
        for (let j = 0; j < nB; j++) {
            const ints = bEdgeInts[j];
            ints.sort((a, b) => a.t - b.t);
            const chain = [
                { key: 'B' + j, x: B[j].x, y: B[j].y },
                ...ints,
                { key: 'B' + ((j + 1) % nB), x: B[(j + 1) % nB].x, y: B[(j + 1) % nB].y }
            ];
            for (let k = 0; k < chain.length - 1; k++) {
                const u = chain[k];
                const v = chain[k + 1];
                const mx = 0.5 * (u.x + v.x);
                const my = 0.5 * (u.y + v.y);
                if (pointInPolygon(mx, my, polyP)) {
                    // Forward for P ∩ B, reversed for P \ B
                    interEdges.push({ fromKey: u.key, toKey: v.key, x0: u.x, y0: u.y, x1: v.x, y1: v.y });
                    diffEdges.push({ fromKey: v.key, toKey: u.key, x0: v.x, y0: v.y, x1: u.x, y1: u.y });
                }
            }
        }

        const traceLoops = (edges) => {
            const adj = new Map();
            for (let i = 0; i < edges.length; i++) {
                const e = edges[i];
                let list = adj.get(e.fromKey);
                if (!list) {
                    list = [];
                    adj.set(e.fromKey, list);
                }
                list.push({ edge: e, used: false });
            }

            const loops = [];
            for (const list of adj.values()) {
                for (const entry of list) {
                    if (entry.used) continue;
                    const loop = [];
                    let curr = entry;
                    const startKey = curr.edge.fromKey;
                    let guard = 0;

                    while (curr && !curr.used && guard < 256) {
                        guard++;
                        curr.used = true;
                        loop.push({ x: curr.edge.x0, y: curr.edge.y0 });
                        const nextKey = curr.edge.toKey;
                        if (nextKey === startKey) {
                            break;
                        }
                        const nextList = adj.get(nextKey);
                        curr = nextList ? nextList.find((item) => !item.used) : null;
                    }

                    if (loop.length >= 3) {
                        // Compute signed area; keep positive-area loops (CW in Y-down)
                        let area2 = 0;
                        for (let k = 0; k < loop.length; k++) {
                            const a = loop[k];
                            const b = loop[(k + 1) % loop.length];
                            area2 += a.x * b.y - b.x * a.y;
                        }
                        if (area2 > 2.0) {
                            loops.push(loop);
                        }
                    }
                }
            }
            return loops;
        };

        return {
            intersection: traceLoops(interEdges),
            difference: traceLoops(diffEdges)
        };
    }

    /**
     * Finds the closest point on a CW polygon's boundary to (px, py)
     * and returns that boundary point plus its inward unit normal.
     */
    function findClosestBoundaryPoint(px, py, verts) {
        const n = verts.length;
        let bestDistSq = Infinity;
        let bestX = px;
        let bestY = py;
        let bestInX = 0;
        let bestInY = 1;

        for (let i = 0; i < n; i++) {
            const a = verts[i];
            const b = verts[(i + 1) % n];
            const ex = b.x - a.x;
            const ey = b.y - a.y;
            const eLenSq = ex * ex + ey * ey;
            if (eLenSq < 1e-6) continue;
            const t = Math.max(0, Math.min(1, ((px - a.x) * ex + (py - a.y) * ey) / eLenSq));
            const cx = a.x + ex * t;
            const cy = a.y + ey * t;
            const dx = px - cx;
            const dy = py - cy;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestX = cx;
                bestY = cy;
                const eLen = Math.sqrt(eLenSq);
                // Outward normal for CW in Y-down is (ey/eLen, -ex/eLen), so inward is (-ey/eLen, ex/eLen)
                bestInX = -ey / eLen;
                bestInY = ex / eLen;
            }
        }

        return { x: bestX, y: bestY, inX: bestInX, inY: bestInY };
    }

    /**
     * Builds a random, jagged, chunky convex bite polygon entering the block from outside
     * across the impact boundary point, so the carved shard is a random rock chunk (not a thin line).
     */
    function buildRandomBitePolygon(edgePt, inX, inY, tanX, tanY, biteHalfW, biteDepth, outerMargin) {
        const pts = [];

        // Two exterior anchor vertices well outside the block boundary so the bite always enters/exits cleanly
        const outerHalfW = biteHalfW * (1.12 + Math.random() * 0.25);
        pts.push({
            x: edgePt.x - inX * outerMargin - tanX * outerHalfW,
            y: edgePt.y - inY * outerMargin - tanY * outerHalfW
        });
        pts.push({
            x: edgePt.x - inX * outerMargin + tanX * outerHalfW,
            y: edgePt.y - inY * outerMargin + tanY * outerHalfW
        });

        // 3 to 5 randomized jagged interior vertices forming an irregular rock-chunk cavity
        const interiorCount = 3 + Math.floor(Math.random() * 3); // 3, 4, or 5
        const skew = (Math.random() - 0.5) * 0.36; // slight asymmetric rock fracture skew

        for (let i = 0; i < interiorCount; i++) {
            const frac = interiorCount > 1 ? (i / (interiorCount - 1)) : 0.5; // 0..1 across width
            const baseU = (frac - 0.5) * 2.0; // -1..+1
            const jitterU = (Math.random() - 0.5) * (0.45 / interiorCount);
            const u = Math.max(-1.08, Math.min(1.08, baseU + jitterU + skew * (1.0 - Math.abs(baseU))));

            // Arch depth profile: deepest near center, tapering on flanks, with jagged rock variation
            const arch = Math.sqrt(Math.max(0.18, 1.0 - Math.min(0.88, u * u * 0.78)));
            const dFactor = arch * (0.76 + Math.random() * 0.36);

            const localTan = u * biteHalfW;
            const localIn = Math.max(12, biteDepth * dFactor);

            pts.push({
                x: edgePt.x + tanX * localTan + inX * localIn,
                y: edgePt.y + tanY * localTan + inY * localIn
            });
        }

        return convexHullCW(pts);
    }

    /**
     * Splits a convex polygon into 2 chunky convex halves by cutting roughly perpendicular
     * to its longest diameter (preventing thin-line slivers).
     */
    function splitPolyChunky(poly, minPieceArea) {
        if (!poly || poly.length < 3) return null;

        // Compute centroid and longest vertex-to-vertex diameter
        const metrics = computePolygonMetrics(poly);
        if (!metrics || metrics.area < minPieceArea * 2.2) return null;

        let maxDistSq = 0;
        let axisX = 1;
        let axisY = 0;
        for (let i = 0; i < poly.length; i++) {
            for (let j = i + 1; j < poly.length; j++) {
                const dx = poly[j].x - poly[i].x;
                const dy = poly[j].y - poly[i].y;
                const dSq = dx * dx + dy * dy;
                if (dSq > maxDistSq) {
                    maxDistSq = dSq;
                    const d = Math.sqrt(dSq) || 1;
                    axisX = dx / d;
                    axisY = dy / d;
                }
            }
        }

        const longestLen = Math.sqrt(maxDistSq);

        for (let attempt = 0; attempt < 3; attempt++) {
            // Cut plane normal is aligned with the longest axis (so cut line runs across the narrow waist!)
            const jitter = (Math.random() - 0.5) * 0.78;
            const cosJ = Math.cos(jitter);
            const sinJ = Math.sin(jitter);
            const nx = axisX * cosJ - axisY * sinJ;
            const ny = axisX * sinJ + axisY * cosJ;

            const offset = (Math.random() - 0.5) * longestLen * 0.16;
            const px = metrics.cx + nx * offset;
            const py = metrics.cy + ny * offset;

            const halfA = simplifyConvexPolygon(clipPolygonHalfPlane(poly, px, py, nx, ny), MAX_POLY_VERTS);
            const halfB = simplifyConvexPolygon(clipPolygonHalfPlane(poly, px, py, -nx, -ny), MAX_POLY_VERTS);

            const mA = computePolygonMetrics(halfA);
            const mB = computePolygonMetrics(halfB);

            if (mA && mB && mA.area >= minPieceArea && mB.area >= minPieceArea) {
                return [halfA, halfB];
            }
        }

        return null;
    }

    /**
     * Carves a localized random chunky shape (or multiple shards on hard impacts!) out of a block
     * right at an accumulated scar, leaving the remaining block intact with a jagged concave notch
     * and preserving any surviving scars on it.
     */
    function chipShardAtScar(block, scarLocalX, scarLocalY, inwardLocalX, inwardLocalY, impactSpeed, source, scarIndexToRemove = -1, impactNewtons = null) {
        const PhysicsValues = window.CC.PhysicsValues;
        const CrunchValues = window.CC.CrunchValues;
        const cfg = PhysicsValues.fracture;
        if (!cfg || !cfg.enabled) return null;
        if (!block || !block.vertices || block.vertices.length < 3) return null;
        if (block.area < cfg.minFractureArea) return null;

        const isGround = source === 'ground';
        const threshold = isGround ? cfg.groundScarThreshold : cfg.ballScarThreshold;
        const fullForce = isGround ? cfg.groundFullScarSpeed : cfg.ballFullScarSpeed;
        const intensity = Math.max(0, Math.min(1.25, (impactSpeed - threshold) / Math.max(100, fullForce - threshold)));

        const ballEnergy = (CrunchValues && CrunchValues.ballEnergy > 0) ? CrunchValues.ballEnergy : 1.0;
        const receivedNewtons = (impactNewtons !== null && impactNewtons !== undefined)
            ? impactNewtons
            : (isGround ? impactSpeed * ballEnergy * 0.5 : impactSpeed * ballEnergy);

        // Determine how many shards to carve out from CrunchValues.impactFrag (shards per newton received)
        const minShards = cfg.minShardsPerBreak || 1;
        const maxShards = cfg.maxShardsPerBreak || 4;
        let targetShardCount = minShards;
        if (CrunchValues && CrunchValues.impactFrag > 0) {
            targetShardCount = Math.max(minShards, Math.min(maxShards, Math.round(receivedNewtons * CrunchValues.impactFrag)));
        } else {
            const multiThresh = cfg.multiShardIntensityThreshold !== undefined ? cfg.multiShardIntensityThreshold : 0.35;
            if (intensity >= multiThresh) {
                const hardFrac = Math.min(1.0, (intensity - multiThresh) / Math.max(0.15, 1.0 - multiThresh));
                targetShardCount = Math.round(2 + hardFrac * (maxShards - 2));
                targetShardCount = Math.max(2, Math.min(maxShards, targetShardCount));
            }
        }

        // Cap shard count on smaller already-broken chunks so they don't over-fragment
        const maxByArea = Math.max(1, Math.floor(block.area / (cfg.minPieceArea * 4.5)));
        targetShardCount = Math.max(1, Math.min(targetShardCount, maxByArea));

        // Locate exact boundary contact point & inward direction at the scar
        const edgePt = findClosestBoundaryPoint(scarLocalX, scarLocalY, block.vertices);
        const toCenterLen = Math.hypot(-edgePt.x, -edgePt.y);
        const tcx = toCenterLen > 1e-3 ? (-edgePt.x / toCenterLen) : edgePt.inX;
        const tcy = toCenterLen > 1e-3 ? (-edgePt.y / toCenterLen) : edgePt.inY;

        let inX = edgePt.inX * 0.55 + inwardLocalX * 0.25 + tcx * 0.20;
        let inY = edgePt.inY * 0.55 + inwardLocalY * 0.25 + tcy * 0.20;
        const inLen = Math.hypot(inX, inY) || 1;
        inX /= inLen;
        inY /= inLen;

        // Slight natural cleavage angle jitter
        const jitterAngle = (Math.random() - 0.5) * 0.38;
        const cosJ = Math.cos(jitterAngle);
        const sinJ = Math.sin(jitterAngle);
        const dirX = inX * cosJ - inY * sinJ;
        const dirY = inX * sinJ + inY * cosJ;
        const tanX = -dirY;
        const tanY = dirX;

        // Measure polygon span along inward direction
        let minProj = Infinity;
        let maxProj = -Infinity;
        for (const v of block.vertices) {
            const proj = v.x * dirX + v.y * dirY;
            if (proj < minProj) minProj = proj;
            if (proj > maxProj) maxProj = proj;
        }
        const span = maxProj - minProj;
        if (span < 30) return null;

        const origArea = (block.origHalfW * 2) * (block.origHalfH * 2);
        const sizeScale = Math.max(0.45, Math.min(1.0, Math.sqrt(block.area / Math.max(1, origArea))));

        const baseDepthMin = cfg.biteDepthMin || cfg.chipDepthMin || 34;
        const baseDepthMax = cfg.biteDepthMax || cfg.chipDepthMax || 66;
        const baseWidthMin = cfg.biteWidthMin || 34;
        const baseWidthMax = cfg.biteWidthMax || 62;

        // Hard impacts with multiple shards carve a wider & slightly deeper crater so every shard stays chunky
        const multiScaleW = 1.0 + (targetShardCount - 1) * 0.34;
        const multiScaleD = 1.0 + (targetShardCount - 1) * 0.14;

        let biteDepth;
        let biteHalfW;
        if (CrunchValues && CrunchValues.impactSize > 0) {
            // impactSize is in 100px per newton received
            const impactSizePx = receivedNewtons * CrunchValues.impactSize * 100;
            biteDepth = impactSizePx * (0.65 + 0.35 * sizeScale) * multiScaleD * (0.88 + Math.random() * 0.24);
            biteHalfW = impactSizePx * (0.65 + 0.35 * sizeScale) * multiScaleW * (0.88 + Math.random() * 0.24);
        } else {
            biteDepth = (baseDepthMin + (baseDepthMax - baseDepthMin) * Math.min(1.0, intensity))
                * (0.65 + 0.35 * sizeScale) * multiScaleD * (0.88 + Math.random() * 0.24);
            biteHalfW = (baseWidthMin + (baseWidthMax - baseWidthMin) * Math.min(1.0, intensity))
                * (0.65 + 0.35 * sizeScale) * multiScaleW * (0.88 + Math.random() * 0.24);
        }

        biteDepth = Math.min(span * 0.58, Math.max(26, biteDepth));
        biteHalfW = Math.min((block.boundRadius || 120) * 0.85, Math.max(24, biteHalfW));

        const outerMargin = Math.max(70, (block.boundRadius || 120) * 0.75);

        let carvedPolys = null;
        let remainingPolys = null;
        let usedBitePoly = null;

        for (let attempt = 0; attempt < 3; attempt++) {
            const bitePoly = buildRandomBitePolygon(edgePt, dirX, dirY, tanX, tanY, biteHalfW, biteDepth, outerMargin);
            const boolRes = booleanSubtractAndIntersect(block.vertices, bitePoly);

            const validInter = [];
            for (const poly of boolRes.intersection) {
                const simp = simplifySimplePolygon(poly, MAX_POLY_VERTS);
                const m = computePolygonMetrics(simp);
                if (m && m.area >= cfg.minPieceArea) {
                    validInter.push(simp);
                }
            }

            const validDiff = [];
            for (const poly of boolRes.difference) {
                const simp = simplifySimplePolygon(poly, MAX_POLY_VERTS);
                const m = computePolygonMetrics(simp);
                if (m && m.area >= cfg.minPieceArea) {
                    validDiff.push(simp);
                }
            }

            if (validInter.length > 0 && validDiff.length > 0) {
                carvedPolys = validInter;
                remainingPolys = validDiff;
                usedBitePoly = bitePoly;
                break;
            }

            // Expand bite slightly on retry
            biteDepth = Math.min(span * 0.65, biteDepth * 1.25);
            biteHalfW = Math.min((block.boundRadius || 120) * 0.92, biteHalfW * 1.22);
        }

        if (!carvedPolys || !remainingPolys) return null;

        // Decompose carved chunk(s) into convex polygons, then subdivide into targetShardCount chunky shards
        let shardPolys = [];
        for (const poly of carvedPolys) {
            const parts = decomposeToConvex(poly);
            for (const part of parts) {
                const simp = simplifyConvexPolygon(part, MAX_POLY_VERTS);
                const m = computePolygonMetrics(simp);
                if (m && m.area >= cfg.minPieceArea) {
                    shardPolys.push(simp);
                }
            }
        }

        if (shardPolys.length === 0) return null;

        // Split largest carved shard(s) across their longest axis until we hit targetShardCount
        let splitGuard = 0;
        while (shardPolys.length < targetShardCount && splitGuard < 10) {
            splitGuard++;
            let bestIdx = -1;
            let bestArea = 0;
            for (let i = 0; i < shardPolys.length; i++) {
                const m = computePolygonMetrics(shardPolys[i]);
                if (m && m.area > bestArea) {
                    bestArea = m.area;
                    bestIdx = i;
                }
            }
            if (bestIdx === -1 || bestArea < cfg.minPieceArea * 2.3) break;

            const halves = splitPolyChunky(shardPolys[bestIdx], cfg.minPieceArea);
            if (!halves) break;
            shardPolys.splice(bestIdx, 1, halves[0], halves[1]);
        }

        const cosW = Math.cos(block.angle);
        const sinW = Math.sin(block.angle);
        const tb = PhysicsValues.testBlock || {};
        const origMass = tb.mass || 8.5;

        const makePiece = (rawPoly, isChipShard) => {
            const metrics = computePolygonMetrics(rawPoly);
            if (!metrics || metrics.area < cfg.minPieceArea) return null;

            const rWorldX = metrics.cx * cosW - metrics.cy * sinW;
            const rWorldY = metrics.cx * sinW + metrics.cy * cosW;
            const worldX = block.x + rWorldX;
            const worldY = block.y + rWorldY;

            let vx = block.vx - block.angularVel * rWorldY;
            let vy = block.vy + block.angularVel * rWorldX;
            let angularVel = block.angularVel;

            if (isChipShard) {
                // Radiate popped shards outward from the bite cavity & impact point
                const outLocalX = -(dirX * 0.65) + (metrics.cx - edgePt.x) * 0.012;
                const outLocalY = -(dirY * 0.65) + (metrics.cy - edgePt.y) * 0.012;
                const outLen = Math.hypot(outLocalX, outLocalY) || 1;
                const outWorldX = ((outLocalX / outLen) * cosW - (outLocalY / outLen) * sinW);
                const outWorldY = ((outLocalX / outLen) * sinW + (outLocalY / outLen) * cosW);

                const popSpeed = Math.max(150, impactSpeed * cfg.ejectionSpeedScale * (0.72 + Math.random() * 0.52));
                vx += outWorldX * popSpeed + (Math.random() - 0.5) * popSpeed * 0.55;
                vy += outWorldY * popSpeed + (Math.random() - 0.5) * popSpeed * 0.55;
                if (isGround) {
                    vy -= popSpeed * (0.45 + Math.random() * 0.35);
                }
                angularVel += (Math.random() - 0.5) * 2.0 * cfg.ejectionSpinScale * (0.7 + intensity * 0.65);
            } else {
                // Subtle recoil nudge on the remaining body so the new notch visibly cracks open
                const nudge = Math.min(28, impactSpeed * 0.025);
                const inWorldX = dirX * cosW - dirY * sinW;
                const inWorldY = dirX * sinW + dirY * cosW;
                vx += inWorldX * nudge;
                vy += inWorldY * nudge;
            }

            const pieceMass = Math.max(cfg.minPieceMass, origMass * (metrics.area / Math.max(1, origArea)));
            const pieceInertia = Math.max(25.0, pieceMass * metrics.inertiaPerMass);

            // Preserve surviving scars that still lie inside this remaining body piece
            const transferredScars = [];
            if (!isChipShard && block.scars && block.scars.length > 0) {
                for (let i = 0; i < block.scars.length; i++) {
                    if (i === scarIndexToRemove) continue;
                    const sc = block.scars[i];
                    if (usedBitePoly && pointInPolygon(sc.x, sc.y, usedBitePoly)) continue;
                    if (pointInPolygon(sc.x, sc.y, rawPoly)) {
                        transferredScars.push({
                            x: sc.x - metrics.cx,
                            y: sc.y - metrics.cy,
                            newtons: sc.newtons,
                            damage: sc.damage,
                            radius: sc.radius,
                            seed: sc.seed
                        });
                    }
                }
            }

            const convexParts = decomposeToConvex(metrics.vertices);

            return {
                x: worldX,
                y: worldY,
                vx,
                vy,
                vertices: metrics.vertices,
                convexParts,
                area: metrics.area,
                boundRadius: metrics.boundRadius,
                boundHalfW: metrics.boundHalfW,
                boundHalfH: metrics.boundHalfH,
                width: metrics.boundHalfW * 2,
                height: metrics.boundHalfH * 2,
                mass: pieceMass,
                inertia: pieceInertia,
                angle: block.angle,
                angularVel,
                restitution: block.restitution,
                friction: block.friction,
                angularDamping: block.angularDamping,
                fromPipeAge: block.fromPipeAge !== undefined ? block.fromPipeAge : 99,
                seed: block.seed,
                texOffsetX: (block.texOffsetX || 0) + metrics.cx,
                texOffsetY: (block.texOffsetY || 0) + metrics.cy,
                origHalfW: block.origHalfW,
                origHalfH: block.origHalfH,
                scars: transferredScars,
                scarCooldown: cfg.scarCooldown || 0.10,
                fractureCooldown: cfg.fractureCooldown,
                fractureGeneration: isChipShard ? ((block.fractureGeneration || 0) + 1) : (block.fractureGeneration || 0),
                isFragment: isChipShard ? true : block.isFragment
            };
        };

        const pieces = [];
        let primaryRemaining = null;
        let maxRemArea = 0;

        for (const remPoly of remainingPolys) {
            const piece = makePiece(remPoly, false);
            if (piece) {
                pieces.push(piece);
                if (piece.area > maxRemArea) {
                    maxRemArea = piece.area;
                    primaryRemaining = piece;
                }
            }
        }

        const poppedShards = [];
        for (const shPoly of shardPolys) {
            const shard = makePiece(shPoly, true);
            if (shard) {
                pieces.push(shard);
                poppedShards.push(shard);
            }
        }

        if (pieces.length < 2 || poppedShards.length === 0) return null;

        return {
            pieces,
            remainingBody: primaryRemaining,
            poppedShard: poppedShards[0],
            poppedShards,
            impactShardCount: poppedShards.length,
            intensity
        };
    }

    return {
        MAX_POLY_VERTS,
        computePolygonMetrics,
        simplifyConvexPolygon,
        simplifySimplePolygon,
        clipPolygonHalfPlane,
        pointInPolygon,
        isPolygonConvex,
        decomposeToConvex,
        booleanSubtractAndIntersect,
        fractureBlockAtImpact,
        chipShardAtScar
    };
})();
