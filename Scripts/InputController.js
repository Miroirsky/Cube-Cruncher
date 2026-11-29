window.CC = window.CC || {};

/**
 * Modular Mouse & Pointer Input Controller
 */
window.CC.InputController = class InputController {
    constructor(targetElement) {
        this.screenX = window.innerWidth * 0.58;
        this.screenY = window.innerHeight * 0.55;
        this.isMouseDown = false;
        this.activeTool = 'hand'; // 'hand' (key 1) | 'vacuum' (key 2)

        window.addEventListener('keydown', (e) => {
            if (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1') {
                this.activeTool = 'hand';
            } else if (e.key === '2' || e.code === 'Digit2' || e.code === 'Numpad2') {
                this.activeTool = 'vacuum';
            }
        });

        window.addEventListener('mousemove', (e) => {
            this.screenX = e.clientX;
            this.screenY = e.clientY;
        });

        window.addEventListener('mousedown', (e) => {
            if (e.button === 0) {
                this.isMouseDown = true;
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.isMouseDown = false;
            }
        });

        window.addEventListener('blur', () => {
            this.isMouseDown = false;
        });

        window.addEventListener('contextmenu', (e) => e.preventDefault());

        targetElement.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                this.screenX = e.touches[0].clientX;
                this.screenY = e.touches[0].clientY;
                this.isMouseDown = e.touches.length > 1;
            }
        }, { passive: true });

        targetElement.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                this.screenX = e.touches[0].clientX;
                this.screenY = e.touches[0].clientY;
            }
        }, { passive: true });

        targetElement.addEventListener('touchend', () => {
            this.isMouseDown = false;
        });
    }
};
