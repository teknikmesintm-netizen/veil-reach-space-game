window.Veil = window.Veil || {};

(function (Veil) {
  'use strict';

  const PREVENT_CODES = {
    Space: true,
    ArrowUp: true,
    ArrowDown: true,
    ArrowLeft: true,
    ArrowRight: true
  };

  Veil.Input = {
    keys: {},
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },

    attach: function (canvas, handlers) {
      const h = handlers || {};
      const self = this;

      window.addEventListener('keydown', function (e) {
        if (PREVENT_CODES[e.code]) {
          e.preventDefault();
        }
        self.keys[e.code] = true;
        if (e.repeat) return;

        if (e.code === 'Space' && h.onScan) {
          h.onScan();
        } else if (e.code === 'KeyE' && h.onDockPress) {
          h.onDockPress();
        } else if (e.code === 'KeyP' && h.onPause) {
          h.onPause();
        } else if (e.code === 'KeyM' && h.onMute) {
          h.onMute();
        } else if (e.code === 'Enter' && h.onStart) {
          h.onStart();
        }
      });

      window.addEventListener('keyup', function (e) {
        self.keys[e.code] = false;
      });

      canvas.addEventListener('mousemove', function (e) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width > 0 ? 1280 / rect.width : 1;
        const scaleY = rect.height > 0 ? 720 / rect.height : 1;
        self.mouse.x = (e.clientX - rect.left) * scaleX;
        self.mouse.y = (e.clientY - rect.top) * scaleY;
      });

      canvas.addEventListener('click', function (e) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width > 0 ? 1280 / rect.width : 1;
        const scaleY = rect.height > 0 ? 720 / rect.height : 1;
        self.mouse.clickX = (e.clientX - rect.left) * scaleX;
        self.mouse.clickY = (e.clientY - rect.top) * scaleY;
        self.mouse.clicked = true;
      });
    },

    read: function () {
      const k = this.keys;
      return {
        thrust: !!(k.KeyW || k.ArrowUp),
        left: !!(k.KeyA || k.ArrowLeft),
        right: !!(k.KeyD || k.ArrowRight),
        brake: !!(k.KeyS || k.ArrowDown),
        dockHeld: !!k.KeyE
      };
    },

    consumeClick: function () {
      if (!this.mouse.clicked) return null;
      this.mouse.clicked = false;
      return { x: this.mouse.clickX, y: this.mouse.clickY };
    }
  };
})(window.Veil);
