/**
 * Centralized Incremental Game State & Economy Values
 * Stored in Values/ so all future cube-crunching upgrades, currencies, and multipliers
 * live in one clean place.
 */
window.CC = window.CC || {};

window.CC.GameValues = {
    meta: {
        title: 'CUBE CRUNCHER',
        version: '0.1.0-proto'
    },

    stats: {
        groundImpacts: 0,
        peakImpactForce: 0,
        distanceRolledPx: 0,
        blocksDispensed: 0,
        blocksFractured: 0,
        shardsCreated: 0,
        shardsPulverized: 0,
        totalCashEarned: 0
    },

    // Centralized economy & incremental progression values
    currency: {
        cash: 0,
        fragments: 0,
        crunchMultiplier: 1.0
    },

    economy: {
        cubeTotalCashValue: 10.0,    // 1 full 200x200 stone cube yields $10.00 in total dust value
        fullCubeArea: 40000          // reference area (200 * 200 px^2) of 1 intact cube
    },

    dispenser: {
        cooldownSeconds: 60.0        // cooldown (s) while the lever stays up before dropping down to allow another block
    },

    upgrades: {
        pistonPowerLevel: 1,
        ballMassLevel: 1,
        clawGripLevel: 1
    }
};
