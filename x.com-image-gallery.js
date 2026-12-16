
// ==UserScript==
// @name         X.com - Images Gallery & Image Downloader
// @namespace    https://x.com/
// @version      1.0.0
// @author       ChatGPT
// @description  Defaults the media button to the image gallery instead of videos. adds a download button to the images (bug: but only downloads the first image)
// @include      https://x.com/*
// @include      https://www.x.com/*
// @grant        GM.xmlHttpRequest
// @grant        unsafeWindow
// @connect      pbs.twimg.com
// @run-at       document-idle
// ==/UserScript==


(function () {
    'use strict';

    const BUTTON_TEXT = '↓';
    const BUTTON_SIZE = '22px';

    // ---------------------------------------------------------
    // 1. Select Images instead of Videos on profile Media pages
    // ---------------------------------------------------------


// new ui 12/2026
  (function () {
    'use strict';

    document.addEventListener('click', function (event) {

        if (event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey) {
            return;
        }

        // Find the clicked tab button.
        const tab = event.target.closest('button[role="tab"]');

        if (!tab) return;

        // Identify the Media tab.
        if (!tab.innerText.trim().startsWith('Media')) return;

        // Only intercept when currently on a profile root page.
        const current = location.pathname.match(
            /^\/([^/]+)\/?$/
        );

        if (!current) return;

        // Build the Media URL for the current profile.
        const url = new URL(
            '/' + current[1] + '/media/',
            location.origin
        );

        url.searchParams.set('filter', 'photo');

        // Stop X's normal tab handling.
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();

        // Navigate directly to photos.
        location.href = url.href;

    }, true);

})();

    // ---------------------------------------------------------
    // 2. Extract post information from a thumbnail
    // ---------------------------------------------------------

    function getPostInfo(anchor) {
        const href = anchor.href || '';

        const match = href.match(
            /\/([^/]+)\/status\/(\d+)/
        );

        if (!match) return null;

        return {
            user: match[1],
            postId: match[2]
        };
    }

    // ---------------------------------------------------------
    // 3. Get original-resolution image URL
    // ---------------------------------------------------------

    function getOriginalImageUrl(img) {
        let url = img.currentSrc || img.src;

        if (!url || !url.includes('pbs.twimg.com/media/')) {
            return null;
        }

        try {
            const parsed = new URL(url);

            // Request the original image size.
            parsed.searchParams.set('name', 'orig');

            return parsed.href;
        } catch (e) {
            return null;
        }
    }

    // ---------------------------------------------------------
    // 4. Find all images belonging to the same post
    // ---------------------------------------------------------

    function getPostImages(anchor, postId) {
        const images = new Set();

        // First try the containing post/article.
        const article = anchor.closest('article');

        if (article) {
            article.querySelectorAll('img').forEach(img => {
                const url = getOriginalImageUrl(img);
                if (url) images.add(url);
            });
        }

        // Also search other thumbnails linked to the same post.
        // This helps when X separates images into individual tiles.
        document.querySelectorAll(
            'a[href*="/status/' + postId + '"] img'
        ).forEach(img => {
            const url = getOriginalImageUrl(img);
            if (url) images.add(url);
        });

        // Ensure at least the clicked thumbnail is included.
        anchor.querySelectorAll('img').forEach(img => {
            const url = getOriginalImageUrl(img);
            if (url) images.add(url);
        });

        return Array.from(images);
    }

    // ---------------------------------------------------------
    // 5. Download an image using Greasemonkey
    // ---------------------------------------------------------

    function downloadImage(url, filename) {
        return new Promise((resolve, reject) => {
            GM.xmlHttpRequest({
                method: 'GET',
                url: url,
                responseType: 'blob',

                onload: function (response) {
                    if (response.status !== 200) {
                        reject(new Error(
                            'HTTP error: ' + response.status
                        ));
                        return;
                    }

                    const blob = response.response;
                    const objectUrl = URL.createObjectURL(blob);

                    const link = document.createElement('a');
                    link.href = objectUrl;
                    link.download = filename;

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    setTimeout(() => {
                        URL.revokeObjectURL(objectUrl);
                    }, 30000);

                    resolve();
                },

                onerror: function (error) {
                    reject(error);
                }
            });
        });
    }

    // ---------------------------------------------------------
    // 6. Generate filename and download all post images
    // ---------------------------------------------------------

    async function downloadPost(anchor, button) {
        const post = getPostInfo(anchor);

        if (!post) {
            alert('Could not identify the post.');
            return;
        }

        const images = getPostImages(anchor, post.postId);

        if (!images.length) {
            alert('No images found in this post.');
            return;
        }

        button.textContent = '…';
        button.disabled = true;

        let downloaded = 0;

        try {
            for (let i = 0; i < images.length; i++) {
                const url = images[i];

                let extension = 'jpg';

                try {
                    const parsed = new URL(url);
                    const format = parsed.searchParams.get('format');

                    if (format && /^[a-z0-9]+$/i.test(format)) {
                        extension = format.toLowerCase();
                    }
                } catch (e) {
                    // Keep default extension.
                }

                const filename =
                    `${post.user}-${post.postId}-img${i + 1}.${extension}`;

                await downloadImage(url, filename);

                downloaded++;

                // Small delay between downloads.
                await new Promise(resolve =>
                    setTimeout(resolve, 300)
                );
            }

            button.textContent = '✓';

            setTimeout(() => {
                button.textContent = BUTTON_TEXT;
                button.disabled = false;
            }, 2000);

        } catch (error) {
            console.error(
                '[X Image Downloader] Download failed:',
                error
            );

            button.textContent = '!';
            button.disabled = false;

            alert(
                `Downloaded ${downloaded} of ${images.length} images. ` +
                'Check the browser console for errors.'
            );
        }
    }

    // ---------------------------------------------------------
    // 7. Add a download button to each image thumbnail
    // ---------------------------------------------------------

    function addDownloadButton(anchor) {
        if (anchor.dataset.imageDownloaderInstalled) return;

        const img = anchor.querySelector('img');

        if (!img || !getOriginalImageUrl(img)) return;

        if (!getPostInfo(anchor)) return;

        anchor.dataset.imageDownloaderInstalled = 'true';

        const wrapper = img.parentElement;

        if (!wrapper) return;

        const style = getComputedStyle(wrapper);

        if (style.position === 'static') {
            wrapper.style.position = 'relative';
        }

        const button = document.createElement('button');

        button.type = 'button';
        button.textContent = BUTTON_TEXT;
        button.title = 'Download all images in this post';

        Object.assign(button.style, {
            position: 'absolute',
            top: '5px',
            right: '5px',
            width: BUTTON_SIZE,
            height: BUTTON_SIZE,
            padding: '0',
            border: '1px solid rgba(255,255,255,0.5)',
            borderRadius: '50%',
            background: 'rgba(0,0,0,0.75)',
            color: '#fff',
            fontSize: '16px',
            fontWeight: 'bold',
            lineHeight: '20px',
            textAlign: 'center',
            cursor: 'pointer',
            zIndex: '9999'
        });

        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            downloadPost(anchor, button);
        });

        wrapper.appendChild(button);
    }

    // ---------------------------------------------------------
    // 8. Scan X's dynamically generated content
    // ---------------------------------------------------------



function scanPage() {

    // Only operate on profile Media pages.
    const isMediaPage =
        /^\/[^/]+\/media\/?$/.test(location.pathname);

    if (!isMediaPage) {

        // Remove old download buttons when leaving the gallery.
        document.querySelectorAll('.gm-download-button')
            .forEach(button => button.remove());

        return;
    }

    // Add download buttons to gallery thumbnails.
    document.querySelectorAll(
        'a[href*="/status/"]'
    ).forEach(addDownloadButton);

    // Mark liked posts.
}


    // Initial scan.
    scanPage();

    // X uses a dynamic SPA interface, so monitor DOM changes.
    const observer = new MutationObserver(() => {
        scanPage();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // Handle navigation between X profile pages.
    let lastUrl = location.href;

    setInterval(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            scanPage();
        }
    }, 1000);

})();
