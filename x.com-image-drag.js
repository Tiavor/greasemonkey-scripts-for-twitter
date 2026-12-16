
// ==UserScript==
// @name         X.com - Mouse Drag Image Carousel
// @namespace    https://x.com/
// @version      8.0
// @author       ChatGPT
// @description  Drag X image carousels with the mouse, just like in the phone app. -> for Firefox, probably doesn't work on Chrome
// @include      https://x.com/*
// @include      https://www.x.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const SELECTOR =
        'div[data-scroll-fade][class*="overflow-x-auto"]';

    const THRESHOLD = 5;
    const MOMENTUM = 0.10;
    const FRICTION = 0.92;
    const MIN_VELOCITY = 0.10;
  
		let suppressDragClick = false;
    let momentumFrame = null;
    let drag = null;
    let suppressClick = false;
    let clickTimer = null;

    const style = document.createElement('style');

    style.textContent = `
        .gm-carousel-dragging {
            scroll-snap-type: none !important;
            scroll-behavior: auto !important;
            overflow-anchor: none !important;
            cursor: grabbing !important;
            user-select: none !important;
            -moz-user-select: none !important;
        }

        .gm-carousel-dragging > * {
            scroll-snap-align: none !important;
            scroll-snap-stop: normal !important;
        }

        .gm-carousel-dragging img,
        .gm-carousel-dragging a {
            -moz-user-select: none !important;
            -webkit-user-drag: none !important;
            user-select: none !important;
        }
        div[data-scroll-fade][class*="overflow-x-auto"] {
            scroll-snap-type: none !important;
            scroll-behavior: auto !important;
        }

        div[data-scroll-fade][class*="overflow-x-auto"] > * {
            scroll-snap-align: none !important;
            scroll-snap-stop: normal !important;
        }
    `;

    document.head.appendChild(style);

    function getCarousel(target) {
        if (!(target instanceof Element)) return null;

        const media = target.closest(
            'img[alt="Image"], a[data-engagement-action="media"]'
        );

        if (!media) return null;

        return media.closest(SELECTOR);
    }

    function disableNativeDrag(carousel) {
        carousel.querySelectorAll(
            'img[alt="Image"], a[data-engagement-action="media"]'
        ).forEach(element => {
            element.draggable = false;
            element.setAttribute('draggable', 'false');
        });
    }

    // Disable native dragging, including on dynamically loaded posts.
    function scan(root) {
        if (!(root instanceof Element)) return;

        if (root.matches(SELECTOR)) {
            disableNativeDrag(root);
        }

        root.querySelectorAll(SELECTOR).forEach(disableNativeDrag);
    }

    scan(document.body);

    new MutationObserver(records => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                scan(node);
            }
        }
    }).observe(document.body, {
        childList: true,
        subtree: true
    });

    // Catch Firefox's native drag operation.
    document.addEventListener('dragstart', event => {
        if (getCarousel(event.target)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

    // Start tracking mouse movement.
    document.addEventListener('mousedown', event => {
        if (event.button !== 0) return;
				suppressDragClick = false;
      
        const carousel = getCarousel(event.target);
        if (!carousel) return;

        disableNativeDrag(carousel);

        drag = {
            carousel,
            startX: event.clientX,
            startY: event.clientY,
            startScroll: carousel.scrollLeft,
            active: false
        };
    }, true);
  
    //for dynamic stop
    document.addEventListener('mousemove', event => {
        if (!drag || !(event.buttons & 1)) return;

        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;

        if (!drag.active) {
            if (Math.abs(dx) < THRESHOLD) return;

            if (Math.abs(dy) > Math.abs(dx)) {
                drag = null;
                return;
            }

            drag.active = true;
            suppressDragClick = true;
            drag.lastX = event.clientX;
            drag.lastTime = performance.now();
            drag.velocity = 0;

            drag.carousel.classList.add('gm-carousel-dragging');
        }

        event.preventDefault();

        const now = performance.now();
        const dt = Math.max(1, now - drag.lastTime);
        const movement = event.clientX - drag.lastX;

        drag.carousel.scrollLeft -= movement;

        const instantVelocity = -movement / dt;

        drag.velocity =
            drag.velocity * 0.65 +
            instantVelocity * 0.35;

        drag.lastX = event.clientX;
        drag.lastTime = now;

    }, true);
  

    function startMomentum(carousel, velocity) {
        if (momentumFrame) {
            cancelAnimationFrame(momentumFrame);
            momentumFrame = null;
        }

        // Keep free scrolling enabled permanently.
        carousel.classList.add('gm-carousel-dragging');

        let lastTime = performance.now();

        function animate(now) {
            const dt = Math.min(now - lastTime, 32);
            lastTime = now;

            if (Math.abs(velocity) < MIN_VELOCITY) {
                momentumFrame = null;

                // IMPORTANT:
                // Do NOT remove gm-carousel-dragging!
                return;
            }

            carousel.scrollLeft += velocity * dt;

            velocity *= Math.pow(FRICTION, dt / 16.67);

            momentumFrame = requestAnimationFrame(animate);
        }

        momentumFrame = requestAnimationFrame(animate);
    }

    document.addEventListener('mouseup', () => {
        if (!drag) return;

        const current = drag;
        drag = null;

        if (!current.active) return;

        // Do NOT remove gm-carousel-dragging here.
        // Momentum needs snapping disabled.

        const stopped =
            performance.now() - current.lastTime > 100;

        if (!stopped && Math.abs(current.velocity) > MIN_VELOCITY) {
            startMomentum(
                current.carousel,
                current.velocity * MOMENTUM * 16.67
            );
        } 

        // Keep the click blocked independently of momentum.
        suppressDragClick = true;
    }, true);

    // Cancel only the click generated by a completed drag.
    document.addEventListener('click', event => {
        if (!suppressDragClick) return;

        if (!getCarousel(event.target)) return;

        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();

    }, true);

    console.log('[X Mouse Carousel] Version 7.0 loaded.');
})();
