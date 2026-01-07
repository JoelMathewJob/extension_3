let isRunning = false;
let scrapedData = [];
let queue = [];
let parentDataMap = {};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "START_LIST_SCRAPE") {
        isRunning = true;
        scrapedData = [];
        queue = [...request.links];
        chrome.storage.local.set({ isRunning, queue, scrapedData });
        processQueue();
        sendResponse({ status: "started" });
    } else if (request.action === "STOP_SCRAPE") {
        isRunning = false;
        chrome.storage.local.set({ isRunning: false });
    }
    return true;
});

async function processQueue() {
    const BATCH_SIZE = 3;
    const stored = await chrome.storage.local.get(['queue', 'scrapedData']);
    queue = stored.queue || [];
    scrapedData = stored.scrapedData || [];
    const total = queue.length + scrapedData.length;

    while (isRunning && queue.length > 0) {
        const url = queue.shift();
        updateUI(scrapedData.length, total, [url]);

        const result = await scrapeDetailPage(url);

        if (result) {
            const resultsArray = Array.isArray(result) ? result : [result];

            resultsArray.forEach(item => {
                // 1. If it's a MAIN product, save its details to the map
                if (item.platform.includes("Main") || item.platform === "Amazon") {
                    parentDataMap[item.pid] = {
                        title: item.title,
                        url: item.url,
                        img: item.img,
                        manufacturer: item.manufacturer
                    };
                }

                // 2. If it's an OTHER seller, pull details from the map
                if (item.platform.includes("Other") && parentDataMap[item.pid]) {
                    const parent = parentDataMap[item.pid];
                    item.title = parent.title;
                    item.url = parent.url; // Use the main product URL
                    item.img = parent.img;
                    
                }

                // 3. Handle Flipkart Redirect
                if (item.nextUrl && item.nextUrl !== "N/A") {
                    if (!queue.includes(item.nextUrl)) queue.unshift(item.nextUrl);
                    delete item.nextUrl;
                }
                scrapedData.push(item);
            });
        }

        await chrome.storage.local.set({ scrapedData, queue });
        updateUI(scrapedData.length, total, []);
        await new Promise(r => setTimeout(r, 2000));
    }

    if (!isRunning || queue.length === 0) {
        isRunning = false;
        chrome.storage.local.set({ isRunning: false });
        triggerBackgroundDownload(scrapedData);
        chrome.runtime.sendMessage({ action: "DONE", data: scrapedData }).catch(() => { });
    }
}

function updateUI(count, total, active) {
    chrome.runtime.sendMessage({ action: "UPDATE_PROGRESS", count, total, active }).catch(() => { });
}

async function scrapeDetailPage(url) {
    const tab = await chrome.tabs.create({ url: url, active: false });
    return new Promise((resolve) => {
        let attempts = 0;
        const checkInterval = setInterval(async () => {
            attempts++;
            const tabExists = await chrome.tabs.get(tab.id).catch(() => null);
            if (!tabExists) { clearInterval(checkInterval); resolve(null); return; }

            const res = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                function: universalExtractionLogic
            }).catch(() => null);

            const data = res?.[0]?.result;
            const checkData = Array.isArray(data) ? data[0] : data;

            // Success condition
            const hasData = checkData && checkData.title !== "N/A";

            // Wait longer for Flipkart to ensure modal clicks finish
            const waitTime = url.includes("flipkart") ? 10 : 5;

            if ((hasData && attempts > waitTime) || attempts > 25) {
                clearInterval(checkInterval);
                chrome.tabs.remove(tab.id).catch(() => { });
                resolve(data || null);
            }
        }, 1500);
    });
}

function triggerBackgroundDownload(data) {
    if (!data || data.length === 0) return;
    const headers = ["Platform","Product Code", "Title", "Price","MRP","Ratings","Reviews", "Image URL", "Seller", "Seller Link","Seller Rating", "Manufacturer", "URL"];
    const keys = ["platform", "pid", "title", "price", "mrp", "rating", "reviews","img", "seller","seller_link", "seller_rating", "manufacturer", "url"];
    const esc = (s) => `"${String(s || "N/A").replace(/"/g, '""')}"`;
    let csv = "\ufeff" + headers.join(",") + "\n" + data.map(r => keys.map(k => esc(r[k])).join(",")).join("\n");
    const base64 = btoa(unescape(encodeURIComponent(csv)));
    chrome.downloads.download({
        url: "data:text/csv;charset=utf-8;base64," + base64,
        filename: `Scrape_Results_${Date.now()}.csv`
    });
}

async function universalExtractionLogic() {
    const url = window.location.href;
    const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";
    const getTxt = (parent, sel) => (parent || document).querySelector(sel)?.innerText || "N/A";

    // --- AMAZON ---
    if (url.includes("amazon")) {
        const results = [];
        const mfgMatch = document.querySelector('#detailBullets_feature_div')?.innerText.match(/Manufacturer\s*:\s*([^\n|]+)/i);
        const sellerLinkEl = document.querySelector('#sellerProfileTriggerId') ||
            document.querySelector('#merchant-info a:last-of-type');
        const mainProduct = {
            platform: "Amazon",
            pid: url.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "N/A",
            title: clean(getTxt(null, '#productTitle')),
            price: clean(getTxt(null, '.a-price-whole')),
            mrp: clean(getTxt(null, '.basisPrice .a-offscreen')) || clean(getTxt(null, '.a-line-through .a-offscreen')),
            rating: clean(getTxt(null, 'span[data-hook="rating-out-of-text"]')).split(' ')[0],
            reviews: clean(getTxt(null, '#acrCustomerReviewText')).replace(/[^0-9]/g, ''),
            img: document.querySelector('#landingImage')?.src || "N/A",
            seller: clean(getTxt(null, '#sellerProfileTriggerId')) || "Amazon",
            seller_rating: "N/A",
            seller_link: sellerLinkEl ? sellerLinkEl.href : "N/A",
            manufacturer: mfgMatch ? clean(mfgMatch[1]) : "N/A",
            url: url
        };
        results.push(mainProduct);

        const otherBtn = document.querySelector("#aod-ingress-link") || document.querySelector('[data-action="show-all-offers-display"]');
        if (otherBtn) {
            otherBtn.click();
            await new Promise(r => setTimeout(r, 2000));
            document.querySelectorAll("#aod-offer").forEach((block) => {
                const sName = block.querySelector("#aod-offer-soldBy a");
                const mrpEl = block.querySelector('.centralizedApexBasisPriceCSS .a-offscreen') || block.querySelector('span[data-a-strike="true"] .a-offscreen');
                results.push({
                    ...mainProduct,
                    platform: "Amazon (Other)",
                    price: clean(getTxt(block, ".a-price-whole")),
                    mrp: clean(mrpEl?.innerText) || "N/A",
                    seller: clean(sName?.innerText) || "N/A",
                    seller_link:clean(sName?.href) || "N/A",
                    url: url
                });
            });
        }
        return results;
    }

    // --- MEESHO ---
    if (url.includes("meesho")) {
        const modalOpen = !!document.querySelector('div[class*="AttributesModal__AttributeBox"]');
        if (!modalOpen) {
            const moreBtn = Array.from(document.querySelectorAll('span')).find(el => el.innerText.includes("More Information"));
            if (moreBtn) moreBtn.click();
        }
        let mfg = "N/A";
        document.querySelectorAll('div[class*="AttributesModal__AttributeBox"]').forEach(box => {
            if (box.innerText.includes("Manufacturer Information")) {
                const info = box.querySelector('span:nth-child(2)');
                if (info) mfg = Array.from(info.querySelectorAll('div')).map(d => d.innerText.trim()).join(', ') || info.innerText;
            }
        });
        const sellerRatingContainer = document.querySelector('div[class*="ShopCardstyled__ValuePropCard"]');
        let sellerRating = "N/A";


        if (sellerRatingContainer) {
            // We look for the first span that usually contains the numeric rating (e.g., 4.0)
            const ratingElement = sellerRatingContainer.querySelector('span[font-size="16px"]');
            if (ratingElement) {
                sellerRating = clean(ratingElement.innerText);
            }
        }
        const shopName = clean(getTxt(null, 'span[class*="ShopName"]'));
        const formattedShopName = shopName !== "N/A" ? shopName.replace(/\s+/g, '') : "";
        const generatedSellerLink = formattedShopName ? `https://www.meesho.com/${formattedShopName}` : "N/A";
        return {
            platform: "Meesho",
            pid: url.match(/\/p\/([a-zA-Z0-9]+)/)?.[1] || "N/A",
            title: clean(getTxt(null, 'h1')),
            price: clean(getTxt(null, 'h4')),
            mrp: clean(getTxt(null, 'p[class*="StrikeThroughStyled"]')),
            rating: clean(getTxt(null, 'span[class*="ShippingInfo__RatingsRow"] span[font-size="16px"]')),
            reviews: (getTxt(null, 'span[class*="ShippingInfo__OverlineStyled"]').match(/(\d+)/) || ["", "0"])[1],
            img: document.querySelector('img[class*="ImageWrapper"]')?.src || "N/A",
            seller: shopName,
            seller_rating: sellerRating,
            seller_link: generatedSellerLink,
            manufacturer: clean(mfg),
            url: url
        };
    }

    // --- FLIPKART ---
    if (url.includes("flipkart.com")) {
        if (url.includes("/sellers?")) {
            const results = [];
            const cards = document.querySelectorAll('.QGdlvi');
            const fsn = url.match(/pid=([A-Z0-9]{16})/i)?.[1] || "N/A";
            cards.forEach(card => {
                const sName = card.querySelector('.zCSLD9');
                const sPrice = card.querySelector('.hZ3P6w');
                if (sName && sPrice) {
                    results.push({
                        platform: "Flipkart (Other)", pid: fsn, title: "N/A",
                        price: clean(sPrice.innerText), mrp: clean(card.querySelector('.kRYCnD')?.innerText),
                        seller: clean(sName.innerText), seller_rating: clean(card.querySelector('.MKiFS6')?.innerText),
                        url: "N/A"
                    });
                }
            });
            return results;
        }

        const readMoreBtn = document.querySelector('button.CQK3NE');
        if (readMoreBtn) readMoreBtn.click();
        await new Promise(r => setTimeout(r, 600));
        const manuBtn = document.querySelector('div.snvDmt');
        if (manuBtn) manuBtn.click();
        await new Promise(r => setTimeout(r, 1000));
        const mfgText = document.querySelector('.zP5rjg .x_d6hn')?.innerText || "N/A";
        const reviewSection = document.querySelector('.PvbNMB');
        const reviewMatch = reviewSection?.innerText.match(/(\d+,?\d*)\s*Reviews/i);

        return {
            platform: "Flipkart (Main)",
            pid: url.match(/pid=([A-Z0-9]{16})/i)?.[1] || "N/A",
            title: clean(getTxt(null, '.LMizgS') || getTxt(null, '.B_NuCI')),
            price: clean(getTxt(null, '.hZ3P6w') || getTxt(null, '.Nx9bqj._16Jk6d')),
            mrp: clean(getTxt(null, '.kRYCnD') || getTxt(null, '.y9Y99s')),
            rating: clean(getTxt(null, '.MKiFS6')),
            reviews: reviewMatch ? reviewMatch[1].replace(/,/g, '') : "0",
            img: document.querySelector('img.UCc1lI')?.src || "N/A",
            seller: clean(getTxt(null, '#sellerName span span')),
            seller_rating: clean(getTxt(null, '#sellerName span div')),
            manufacturer: mfgText || "N/A",
            url: url,
            nextUrl: document.querySelector('.WCBK0Z a')?.href || null
        };
    }
    return { title: "N/A", price: "N/A" };
}