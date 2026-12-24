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
        var activeTransition = null;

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
            var oldSource = image.src;
            var next = document.getElementById(direction > 0 ? 'lightbox-next' : 'lightbox-prev');

            if (next && !next.classList.contains('hidden')) {
                next.click();
                animateImageChange(oldSource, direction);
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

            animateImageChange(oldSource, direction);
        }

        function animateImageChange(oldSource, direction) {
            if (!image.animate || normalize(oldSource) === normalize(image.src)) return;

            cancelActiveTransition();

            var layer = document.createElement('div');
            var oldImage = image.cloneNode(true);
            var sign = direction > 0 ? -1 : 1;
            var duration = 320;

            layer.className = 'lightbox-swipe-layer';
            oldImage.id = '';
            oldImage.src = oldSource;
            oldImage.alt = '';
            oldImage.draggable = false;
            oldImage.removeAttribute('srcset');
            oldImage.setAttribute('aria-hidden', 'true');
            oldImage.classList.remove('scale-95', 'scale-100');
            oldImage.style.transition = 'none';
            oldImage.style.transform = 'none';
            layer.appendChild(oldImage);
            lightbox.appendChild(layer);

            var oldAnimation = layer.animate([
                { transform: 'translateX(0)', opacity: 1 },
                { transform: 'translateX(' + (sign * 100) + '%)', opacity: 0 }
            ], {
                duration: duration,
                easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
                fill: 'none'
            });

            var newAnimation = image.animate([
                { transform: 'translateX(' + (sign * -100) + '%) scale(1)', opacity: 0 },
                { transform: 'translateX(0) scale(1)', opacity: 1 }
            ], {
                duration: duration,
                easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
                fill: 'none'
            });

            activeTransition = { layer: layer, animations: [oldAnimation, newAnimation] };
            var remaining = 2;

            function finish() {
                remaining -= 1;
                if (remaining !== 0) return;
                layer.remove();
                if (activeTransition && activeTransition.layer === layer) {
                    activeTransition = null;
                }
            }

            oldAnimation.onfinish = finish;
            oldAnimation.oncancel = finish;
            newAnimation.onfinish = finish;
            newAnimation.oncancel = finish;
        }

        function cancelActiveTransition() {
            if (!activeTransition) return;
            var transition = activeTransition;
            activeTransition = null;
            transition.animations.forEach(function (animation) {
                animation.cancel();
            });
            transition.layer.remove();
        }

        function getGallerySources() {
            var sources = [];

            document.querySelectorAll('[onclick*="openLightbox"]').forEach(function (element) {
                var handler = element.getAttribute('onclick');
                var match = handler.match(/openLightbox\(['"]([^'"]+)['"]\)/);

                if (match) {
                    sources.push(match[1]);
                } else {
                    var thumbnail = element.querySelector('img');
                    if (thumbnail && thumbnail.src) sources.push(thumbnail.src);
                }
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
