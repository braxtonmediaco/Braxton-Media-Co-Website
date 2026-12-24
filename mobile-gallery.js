(function () {
    'use strict';

    function ready(callback) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', callback, { once: true });
        } else {
            callback();
        }
    }

    ready(function () {
        var lightbox = document.getElementById('lightbox');
        var image = document.getElementById('lightbox-img');

        if (!lightbox || !image) return;

        var startX = 0;
        var startY = 0;

        lightbox.addEventListener('touchstart', function (event) {
            if (event.touches.length !== 1) return;
            startX = event.touches[0].clientX;
            startY = event.touches[0].clientY;
        }, { passive: true });

        lightbox.addEventListener('touchend', function (event) {
            if (!event.changedTouches.length) return;

            var dx = event.changedTouches[0].clientX - startX;
            var dy = event.changedTouches[0].clientY - startY;
            var horizontal = Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.25;
            var downward = dy > 80 && Math.abs(dy) > Math.abs(dx) * 1.25;

            if (horizontal) {
                navigate(dx < 0 ? 1 : -1);
            } else if (downward && typeof window.closeLightbox === 'function') {
                window.closeLightbox();
            }
        }, { passive: true });

        function navigate(direction) {
            var next = document.getElementById(direction > 0 ? 'lightbox-next' : 'lightbox-prev');

            if (next && !next.classList.contains('hidden')) {
                next.click();
                return;
            }

            var sources = getGallerySources();
            if (sources.length < 2) return;

            var current = normalize(image.src);
            var index = sources.findIndex(function (source) {
                return normalize(source) === current;
            });

            if (index === -1) index = 0;
            var nextIndex = (index + direction + sources.length) % sources.length;

            if (typeof window.openLightbox === 'function') {
                window.openLightbox(sources[nextIndex]);
            } else {
                image.src = sources[nextIndex];
            }
        }

        function getGallerySources() {
            var sources = [];

            document.querySelectorAll('[onclick*="openLightbox"]').forEach(function (element) {
                var match = element.getAttribute('onclick').match(/openLightbox\(['"]([^'"]+)['"]\)/);
                if (match) sources.push(match[1]);
            });

            document.querySelectorAll('[data-full]').forEach(function (element) {
                if (element.dataset.full) sources.push(element.dataset.full);
            });

            return Array.from(new Set(sources));
        }

        function normalize(source) {
            try {
                return new URL(source, window.location.href).href;
            } catch (error) {
                return source;
            }
        }
    });
})();
