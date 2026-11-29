/**
 * Centralized Rock, Ball Impact & Fracture Tuning Values
 * Stored in Values/ per project architecture guidelines.
 */
window.CC = window.CC || {};

window.CC.CrunchValues = {
    rockResistance: 2000, // How many newtons a crack on the rock can handle before breaking
    ballEnergy: 1.0,      // How many newtons per velocity (px/s) the ball gives on impact
    rockSize: 5,          // Rock size in 100px (2 = 200x200px, and 4 units: 2x2)
    rockValues: 2.5,      // Cash earned per rock unit (100x100px)
    impactSize: 0.01,   // Size of the impact in 100px per newton received
    impactFrag: 0.0018    // How many shards per newton received
};
