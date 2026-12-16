// ==UserScript==
// @name         X.com Image Downloader & Auto-Action
// @namespace    https://github.com
// @version      1.7
// @description  Downloads images in original quality, auto-likes the post if not liked, and removes the bookmark if it exists.
// @author       ChatGPT
// @include      https://x.com*
// @include      https://twitter.com*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    // Injects the custom button to the left of the Bookmark container

function injectButton(tweet) {
    if (!tweet || tweet.tagName !== 'ARTICLE') return;
    if (tweet.querySelector('.x-download-btn')) return;

    // Detect tweet images
    const images = tweet.querySelectorAll(
        'img[src*="/media/"], img[src*="pbs.twimg.com/media"]'
    );

    if (images.length === 0) return;

    // Find the tweet action bar without depending on bookmark selectors
    const actionBar = tweet.querySelector('[role="group"]');

    if (!actionBar) return;

    const btn = document.createElement('div');
    btn.className = 'x-download-btn';

    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('aria-label', 'Download tweet images');
    btn.title = 'Download images';

    btn.style.cssText = `
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        min-width: 36px;
        min-height: 36px;
        border-radius: 9999px;
        transition: background-color 0.2s;
        margin-right: 4px;
        color: rgb(113, 118, 123);
        flex-shrink: 0;
    `;

    btn.innerHTML = `
        <svg viewBox="0 0 24 24"
             width="18"
             height="18"
             fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10
            10 10 10-4.48 10-10S17.52 2 12 2zm1
            11h3l-4 4-4-4h3V8h2v5z"/>
        </svg>
    `;

    btn.addEventListener('mouseenter', () => {
        btn.style.backgroundColor = 'rgba(29,155,240,0.1)';
        btn.style.color = 'rgb(29,155,240)';
    });

    btn.addEventListener('mouseleave', () => {
        btn.style.backgroundColor = 'transparent';
        btn.style.color = 'rgb(113,118,123)';
    });


btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();

    console.log('[X Downloader] BUTTON CLICKED');
    console.log('[X Downloader] Tweet:', tweet);

    handleAutomation(tweet);

    processDownload(tweet);
});

    // Insert at the beginning of the action bar
    // Find the Like action container
		const likeContainer = tweet.querySelector(
	    'div[data-engagement-action="like"]'
		);

		if (!likeContainer) return;

		// Align the download button to the far right
		likeContainer.style.display = 'flex';
		likeContainer.style.alignItems = 'center';

		btn.style.marginLeft = 'auto';
		btn.style.marginRight = '0';
		btn.style.flexShrink = '0';

		likeContainer.appendChild(btn);
  
		}



function handleAutomation(tweet) {

    console.log('[X Downloader] Automation started', tweet);

    // 1. LIKE
    const likeContainer = tweet.querySelector(
        '[data-engagement-action="like"]'
    );

    console.log('[X Downloader] Like container:', likeContainer);

    if (likeContainer) {
        const likeButton = likeContainer.querySelector('button');

        console.log('[X Downloader] Like button:', likeButton);

        if (likeButton) {
            const state = likeButton.getAttribute('aria-pressed');

            console.log('[X Downloader] Like state:', state);

            if (state === 'false') {
                likeButton.click();
                console.log('[X Downloader] Like click dispatched');
            }
        }
    }

    // 2. BOOKMARK
    // Re-query after a delay because React may rerender
    // the action bar after the Like operation.

    setTimeout(() => {

        const bookmarkContainer = tweet.querySelector(
            '[data-engagement-action="bookmark"]'
        );

        console.log('[X Downloader] Bookmark container:',
            bookmarkContainer);

        if (!bookmarkContainer) return;

        const bookmarkButton =
            bookmarkContainer.querySelector('button');

        console.log('[X Downloader] Bookmark button:',
            bookmarkButton);

        if (!bookmarkButton) return;

        const state = bookmarkButton.getAttribute('aria-pressed');

        console.log('[X Downloader] Bookmark state:', state);

        if (state === 'true') {
            bookmarkButton.click();
            console.log('[X Downloader] Bookmark click dispatched');
        }

    }, 500);
}


    // Native implementation bypassing security sandboxing
    async function triggerNativeDownload(url, filename) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Network error');
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            
            // Cleanup memory context
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
        } catch (err) {
            console.error('Blob fetch routing block, opening in new tab instead:', err);
            window.open(url, '_blank');
        }
    }

    // Handles original-quality conversion mapping and strict naming patterns
    function processDownload(tweet) {
        let userHandle = "unknown_user";
        let postId = "unknown_id";

        // Try extracting tokens safely via permanent string patterns
        const permalinkAnchor = tweet.querySelector('a[href*="/status/"]');
        if (permalinkAnchor) {
            const hrefAttr = permalinkAnchor.getAttribute('href');
            const cleanHref = hrefAttr.split('?')[0]; // Strip analytics trackers
            const tokens = cleanHref.split('/').filter(Boolean);
            // Expected tokens structure: ["username", "status", "123456789"]
            if (tokens.length >= 3) {
                userHandle = tokens[0];
                postId = tokens[2];
            }
        } else if (window.location.href.includes('/status/')) {
            const windowTokens = window.location.pathname.split('/').filter(Boolean);
            if (windowTokens.length >= 3) {
                userHandle = windowTokens[0];
                postId = windowTokens[2];
            }
        }

        // Clean user handle parameters for folder management sanity
        userHandle = userHandle.replace(/[\\/:*?"<>|]/g, "_");

        const postImages = tweet.querySelectorAll('img[src*="/media/"]');
        const downloadedUrls = new Set();
        let imageNumber = 1;

        postImages.forEach((imgElement) => {
            let cleanSrc = imgElement.src;
            if (!cleanSrc || cleanSrc.includes('/profile_images/')) return;

            // Enforce the master uncompressed original resolution parameters
            if (cleanSrc.includes('?')) {
                const urlObj = new URL(cleanSrc);
                urlObj.searchParams.set('name', 'orig');
                cleanSrc = urlObj.toString();
            } else if (cleanSrc.includes('&')) {
                cleanSrc = cleanSrc.replace(/name=[^&]+/, 'name=orig');
            }

            if (!downloadedUrls.has(cleanSrc)) {
                downloadedUrls.add(cleanSrc);

                const formatMatch = cleanSrc.match(/format=([^&]+)/);
                const fileExtension = formatMatch ? formatMatch[1] : 'jpg';

                // Formatted pattern mapping: <userhandle>-<postid>-img<imagenumber>.<extension>
                const finalFileName = `${userHandle}-${postId}-img${imageNumber}.${fileExtension}`;
                imageNumber++;

                triggerNativeDownload(cleanSrc, finalFileName);
            }
        });
    }

    // Watch for dynamic insertions and ongoing React DOM tree hydration shifts
    const runtimeObserver = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    const article = node.tagName === 'ARTICLE' ? node : (node.querySelector('article') || node.closest('article'));
                    if (article) {
                        injectButton(article);
                    }
                }
            }
        }
    });

    // Fallback lookups against dynamically shifting Single Page Application trees
    setInterval(() => {
        document.querySelectorAll('article').forEach(injectButton);
    }, 1500);

    runtimeObserver.observe(document.body, { childList: true, subtree: true });
})();
