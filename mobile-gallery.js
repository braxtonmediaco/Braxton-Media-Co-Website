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
        var zoomScale = 1;
        var panX = 0;
        var panY = 0;
        var pinchStartDistance = 0;
        var pinchStartScale = 1;
        var pinchStartCenterX = 0;
        var pinchStartCenterY = 0;
        var pinchStartPanX = 0;
        var pinchStartPanY = 0;
        var pinchActive = false;
        var panStartX = 0;
        var panStartY = 0;
        var panStartPanX = 0;
        var panStartPanY = 0;
        var lastTapTime = 0;
        var lastTapX = 0;
        var lastTapY = 0;
        var ignoreTouchEnd = false;
        var dragStartX = 0;
        var dragStartY = 0;
        var dragStartPanX = 0;
        var dragStartPanY = 0;
        var dragging = false;

        lightbox.addEventListener('touchstart', function (event) {
            ignoreTouchEnd = false;

            if (event.touches.length === 2) {
                pinchActive = true;
                pinchStartDistance = distance(event.touches[0], event.touches[1]);
                pinchStartScale = zoomScale;
                pinchStartCenterX = center(event.touches[0], event.touches[1]).x;
                pinchStartCenterY = center(event.touches[0], event.touches[1]).y;
                pinchStartPanX = panX;
                pinchStartPanY = panY;
                return;
            }

            if (event.touches.length !== 1) return;
            startX = event.touches[0].clientX;
            startY = event.touches[0].clientY;

            if (zoomScale > 1) {
                panStartX = startX;
                panStartY = startY;
                panStartPanX = panX;
                panStartPanY = panY;
            }
        }, { passive: true });

        lightbox.addEventListener('touchmove', function (event) {
            if (event.touches.length === 2 && pinchActive) {
                event.preventDefault();
                var current = center(event.touches[0], event.touches[1]);
                var scale = pinchStartScale * distance(event.touches[0], event.touches[1]) / Math.max(1, pinchStartDistance);
                zoomScale = Math.max(1, Math.min(4, scale));
                panX = pinchStartPanX + current.x - pinchStartCenterX;
                panY = pinchStartPanY + current.y - pinchStartCenterY;
                if (zoomScale <= 1) {
                    resetZoom();
                } else {
                    applyZoom();
                }
                return;
            }

            if (event.touches.length === 1 && zoomScale > 1) {
                event.preventDefault();
                panX = panStartPanX + event.touches[0].clientX - panStartX;
                panY = panStartPanY + event.touches[0].clientY - panStartY;
                applyZoom();
            }
        }, { passive: false });

        lightbox.addEventListener('touchend', function (event) {
            if (pinchActive) {
                pinchActive = false;
                ignoreTouchEnd = true;
                return;
            }

            if (event.target.closest('button')) return;

            if (ignoreTouchEnd) {
                ignoreTouchEnd = false;
                return;
            }

            if (!event.changedTouches.length) return;

            var dx = event.changedTouches[0].clientX - startX;
            var dy = event.changedTouches[0].clientY - startY;
            var horizontal = Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.25;
            var downward = dy > 80 && Math.abs(dy) > Math.abs(dx) * 1.25;

            if (zoomScale > 1) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) handleDoubleTap(event.changedTouches[0]);
                return;
            }

            if (horizontal) {
                navigate(dx < 0 ? 1 : -1);
            } else if (downward && typeof window.closeLightbox === 'function') {
                window.closeLightbox();
            } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
                handleDoubleTap(event.changedTouches[0]);
            }
        }, { passive: true });

        lightbox.addEventListener('wheel', function (event) {
            event.preventDefault();
            zoomScale = Math.max(1, Math.min(4, zoomScale - event.deltaY * 0.003));

            if (zoomScale <= 1) {
                resetZoom();
            } else {
                applyZoom();
            }
        }, { passive: false });

        lightbox.addEventListener('pointerdown', function (event) {
            if (event.pointerType !== 'mouse' || zoomScale <= 1 || event.target !== image) return;
            event.preventDefault();
            dragging = true;
            dragStartX = event.clientX;
            dragStartY = event.clientY;
            dragStartPanX = panX;
            dragStartPanY = panY;
            image.setPointerCapture(event.pointerId);
        });

        lightbox.addEventListener('pointermove', function (event) {
            if (!dragging) return;
            panX = dragStartPanX + event.clientX - dragStartX;
            panY = dragStartPanY + event.clientY - dragStartY;
            applyZoom();
        });

        lightbox.addEventListener('pointerup', function (event) {
            if (!dragging) return;
            dragging = false;
            if (image.hasPointerCapture(event.pointerId)) image.releasePointerCapture(event.pointerId);
        });

        function handleDoubleTap(touch) {
            var now = Date.now();
            var distanceFromLastTap = Math.hypot(touch.clientX - lastTapX, touch.clientY - lastTapY);

            if (now - lastTapTime < 320 && distanceFromLastTap < 30) {
                if (zoomScale > 1) {
                    resetZoom();
                } else {
                    zoomScale = 2.5;
                    panX = 0;
                    panY = 0;
                    applyZoom();
                }
                lastTapTime = 0;
            } else {
                lastTapTime = now;
                lastTapX = touch.clientX;
                lastTapY = touch.clientY;
            }
        }

        function distance(first, second) {
            return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
        }

        function center(first, second) {
            return {
                x: (first.clientX + second.clientX) / 2,
                y: (first.clientY + second.clientY) / 2
            };
        }

        function applyZoom() {
            image.style.transition = 'none';
            image.style.transformOrigin = 'center';
            image.style.transform = 'translate3d(' + panX + 'px,' + panY + 'px,0) scale(' + zoomScale + ')';
        }

        function resetZoom() {
            zoomScale = 1;
            panX = 0;
            panY = 0;
            image.style.removeProperty('transform');
            image.style.removeProperty('transform-origin');
            image.style.removeProperty('transition');
        }

        function navigate(direction) {
            resetZoom();
            var oldSource = image.src;
            var next = document.getElementById(direction > 0 ? 'lightbox-next' : 'lightbox-prev');

            if (!next || next.classList.contains('hidden')) return;
            next.click();
            animateImageChange(oldSource, direction);
        }

        // Arrow buttons and arrow keys for pages whose viewer doesn't have its own
        function addArrows() {
            if (document.getElementById('lightbox-next') || getGallerySources().length < 2) return;

            var close = lightbox.querySelector('button');
            var buttons = [makeArrow('lightbox-prev', 'Previous image', 'left-3 md:left-8', 'M15 18l-6-6 6-6', -1),
                makeArrow('lightbox-next', 'Next image', 'right-3 md:right-8', 'M9 18l6-6-6-6', 1)];
            var controls = (close ? [close] : []).concat(buttons);
            var opener = null;
            var wasOpen = false;

            lightbox.setAttribute('role', 'dialog');
            lightbox.setAttribute('aria-modal', 'true');
            lightbox.setAttribute('aria-label', 'Image viewer');

            document.addEventListener('keydown', function (event) {
                if (lightbox.classList.contains('hidden')) return;
                if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    navigate(-1);
                } else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    navigate(1);
                } else if (event.key === 'Tab') {
                    event.preventDefault();
                    var at = controls.indexOf(document.activeElement);
                    var to = at === -1 ? 0 : (at + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
                    controls[to].focus();
                }
            });

            // Move focus into the viewer when it opens and back to the photo when it closes
            document.addEventListener('click', function (event) {
                if (!lightbox.contains(event.target)) opener = event.target.closest('button');
            }, true);
            new MutationObserver(function () {
                var open = !lightbox.classList.contains('hidden');
                if (open === wasOpen) return;
                wasOpen = open;
                var target = open ? close : opener;
                if (target) setTimeout(function () { target.focus(); }, 20);
            }).observe(lightbox, { attributes: true, attributeFilter: ['class'] });
        }

        function makeArrow(id, label, side, path, direction) {
            var button = document.createElement('button');
            button.type = 'button';
            button.id = id;
            button.className = 'absolute ' + side + ' top-1/2 -translate-y-1/2 z-50 flex items-center justify-center w-12 h-12 rounded-full bg-black/60 text-white hover:bg-brand-blue transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue';
            button.setAttribute('aria-label', label);
            button.innerHTML = '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
            button.addEventListener('click', function () { step(direction); });
            lightbox.appendChild(button);
            return button;
        }

        function step(direction) {
            var sources = getGallerySources();
            var current = normalize(image.src);
            var index = sources.findIndex(function (source) {
                return normalize(source) === current;
            });
            var next = sources[(Math.max(index, 0) + direction + sources.length) % sources.length];

            if (typeof window.openLightbox === 'function') {
                window.openLightbox(next, altFor(next));
            } else {
                image.src = next;
            }
            image.alt = altFor(next);
        }

        function altFor(source) {
            var thumbnails = document.querySelectorAll('[onclick*="openLightbox"] img, [data-full] img');
            for (var i = 0; i < thumbnails.length; i++) {
                var holder = thumbnails[i].closest('[onclick*="openLightbox"], [data-full]');
                var full = holder.dataset.full || (holder.getAttribute('onclick').match(/openLightbox\(['"]([^'"]+)/) || [])[1];
                if (full && normalize(full) === normalize(source)) return thumbnails[i].alt;
            }
            return '';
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

        // Category pages: set the alt text when a photo is clicked
        document.addEventListener('click', function (event) {
            var button = event.target.closest('[onclick*="openLightbox"]');
            if (button && button.querySelector('img')) image.alt = button.querySelector('img').alt;
        });

        // Page scripts such as openLightbox are defined by the time this runs
        addArrows();

        // Start each new photo unzoomed, however it was changed
        new MutationObserver(resetZoom).observe(image, { attributes: true, attributeFilter: ['src'] });

        var hiddenObserver = new MutationObserver(function () {
            if (lightbox.classList.contains('hidden')) resetZoom();
        });
        hiddenObserver.observe(lightbox, { attributes: true, attributeFilter: ['class'] });
    });
})();
