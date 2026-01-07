// let isRunning = false;
// let scrapedData = [];
// let queue = [];
// let currentProcessingLinks = []; // Track which links are active now

// chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
//     if (request.action === "START_LIST_SCRAPE") {
//         isRunning = true;
//         scrapedData = [];
//         queue = [...request.links];
//         chrome.storage.local.set({ isRunning, queue, scrapedData });
//         processQueue();
//         sendResponse({ status: "started" });
//     } else if (request.action === "STOP_SCRAPE") {
//         isRunning = false;
//         chrome.storage.local.set({ isRunning: false });
//     }
//     return true;
// });

// async function processQueue() {
//     const BATCH_SIZE = 3;
//     const total = queue.length + scrapedData.length;

//     while (isRunning && queue.length > 0) {
//         const batch = queue.splice(0, BATCH_SIZE);
//         currentProcessingLinks = batch;

//         // Broadcast current active links to UI
//         updateUI(scrapedData.length, total, batch);

//         const batchResults = await Promise.all(batch.map(url => scrapeDetailPage(url)));
//         scrapedData = scrapedData.concat(batchResults.filter(r => r !== null));

//         // Save progress to storage
//         chrome.storage.local.set({ scrapedData, queue });
//         updateUI(scrapedData.length, total, []);

//         await new Promise(r => setTimeout(r, 2000));
//     }

//     if (isRunning) {
//         isRunning = false;
//         chrome.storage.local.set({ isRunning: false });
//         chrome.runtime.sendMessage({ action: "DONE", data: scrapedData }).catch(() => {
//             chrome.storage.local.set({ lastData: scrapedData });
//         });
//     }
// }

// function updateUI(count, total, active) {
//     chrome.runtime.sendMessage({ action: "UPDATE_PROGRESS", count, total, active }).catch(() => {});
// }

// async function scrapeDetailPage(url) {
//     const tab = await chrome.tabs.create({ url, active: false });
//     return new Promise((resolve) => {
//         let attempts = 0;
//         const checkInterval = setInterval(async () => {
//             attempts++;
//             const tabExists = await chrome.tabs.get(tab.id).catch(() => null);
//             if (!tabExists) { clearInterval(checkInterval); return resolve(null); }

//             const res = await chrome.scripting.executeScript({
//                 target: { tabId: tab.id },
//                 function: universalExtractionLogic
//             }).catch(() => null);

//             const data = res?.[0]?.result;
//             // Success condition: Title found
//             if ((data && data.title !== "N/A") || attempts > 15) {
//                 clearInterval(checkInterval);
//                 chrome.tabs.remove(tab.id).catch(() => {});
//                 resolve(data || null);
//             }
//         }, 1200);
//     });
// }

// function universalExtractionLogic() {
//     const url = window.location.href;
//     const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";
//     const getTxt = (sel) => document.querySelector(sel)?.innerText || "N/A";

//     // --- AMAZON ---
//     if (url.includes("amazon")) {
//         const mfgElement = document.querySelector('#detailBullets_feature_div');
//         const mfgMatch = mfgElement?.innerText.match(/Manufacturer\s*:\s*([^\n|]+)/i);
//         return {
//             platform: "Amazon",
//             pid: url.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "N/A",
//             title: clean(getTxt('#productTitle')),
//             price: clean(getTxt('.a-price-whole')),
//             mrp: clean(getTxt('.basisPrice .a-offscreen')) || clean(getTxt('.a-line-through .a-offscreen')) || clean(getTxt('span[data-a-strike="true"] .a-offscreen')),
//             rating: clean(getTxt('span[data-hook="rating-out-of-text"]')).split(' ')[0],
//             reviews: clean(getTxt('#acrCustomerReviewText')).replace(/[^0-9]/g, ''),
//             img: document.querySelector('#landingImage')?.src || document.querySelector('.imgTagWrapper img')?.src || "N/A",
//             seller: clean(getTxt('#sellerProfileTriggerId')) || "Amazon",
//             seller_link: document.querySelector('#sellerProfileTriggerId')?.href || "N/A",
//             manufacturer: mfgMatch ? clean(mfgMatch[1]) : "N/A",
//             url: url
//         };
//     }
//     // --- MEESHO ---
//     if (url.includes("meesho")) {
//         const moreBtn = Array.from(document.querySelectorAll('span')).find(el => el.innerText.includes("More Information"));
//         if (moreBtn) moreBtn.click();


//             let mfg = "N/A";
//             const boxes = document.querySelectorAll('div[class*="AttributesModal__AttributeBox"]');

//             boxes.forEach(box => {
//                 const label = box.querySelector('span:first-child')?.innerText;
//                 if (label && label.includes("Manufacturer Information")) {
//                     // Get all divs inside the second span to get the full address
//                     const infoSpan = box.querySelector('span:nth-child(2)');
//                     if (infoSpan) {
//                         const divs = Array.from(infoSpan.querySelectorAll('div'))
//                             .map(d => d.innerText.trim());
//                         mfg = divs.join(', '); // Combines "ZEROIC COSMETIC, Surat, 395010"
//                     }
//                 }
//             });
//             return{
//                 platform: "Meesho",
//                 pid: url.match(/\/p\/([a-zA-Z0-9]+)/)?.[1] || "N/A",
//                 title: clean(document.querySelector('h1, #productTitle')?.innerText),
//                 price: clean(document.querySelector('h4, .a-price-whole')?.innerText),
//                 mrp: clean(getTxt('p[class*="StrikeThroughStyled"]')) || clean(getTxt('p[class*="cNzdaW"]')),
//                 rating: clean(getTxt('span[class*="ShippingInfo__RatingsRow"] span[font-size="16px"]')),
//                 reviews: clean(getTxt('span[class*="ShippingInfo__OverlineStyled"]')).match(/(\d+)\s*Reviews/i),
//                 img: document.querySelector('img[class*="ImageWrapper"], #landingImage')?.src || "N/A",
//                 seller: clean(getTxt('span[class*="ShopName"]')) || "N/A",
//                 seller_link: `https://www.meesho.com/${shop.replace(/\s+/g, '')}`,
//                 manufacturer: clean(mfg),
//                 url: url
//             };

//     }
//     return { title: "N/A", price: "N/A" };
// }




let isRunning = false;
let scrapedData = [];
let queue = [];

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
        const batch = queue.splice(0, BATCH_SIZE);
        updateUI(scrapedData.length, total, batch);

        // Process batch and flatten the results (important for Amazon's multiple sellers)
        const batchResults = await Promise.all(batch.map(url => scrapeDetailPage(url)));
        const flatResults = batchResults.filter(r => r !== null).flat();

        scrapedData = scrapedData.concat(flatResults);

        await chrome.storage.local.set({ scrapedData, queue });
        updateUI(scrapedData.length, total, []);

        await new Promise(r => setTimeout(r, 2000));
    }

    if (!isRunning || queue.length === 0) {
        isRunning = false;
        chrome.storage.local.set({ isRunning: false });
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
            // If it's an array (Amazon) check the first item. If object (Meesho) check directly.
            const checkData = Array.isArray(data) ? data[0] : data;

            const isMeesho = url.includes("meesho");
            const hasData = checkData && checkData.title !== "N/A";
            const mfgReady = isMeesho ? (checkData.manufacturer !== "N/A") : true;

            if ((hasData && mfgReady) || attempts > 15) {
                clearInterval(checkInterval);
                chrome.tabs.remove(tab.id).catch(() => { });
                resolve(data || null);
            }
        }, 1500);
    });
}

async function universalExtractionLogic() {
    const url = window.location.href;
    const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";
    const getTxt = (parent = null, sel) => (parent || document).querySelector(sel)?.innerText || "N/A";

    // if (url.includes("amazon")) {
    //     const results = [];
    //     const mfgElement = document.querySelector('#detailBullets_feature_div');
    //     const mfgMatch = mfgElement?.innerText.match(/Manufacturer\s*:\s*([^\n|]+)/i);
    //     return {
    //         platform: "Amazon",
    //         pid: url.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || "N/A",
    //         title: clean(getTxt('#productTitle')),
    //         price: clean(getTxt('.a-price-whole')),
    //         mrp: clean(getTxt('.basisPrice .a-offscreen')) || clean(getTxt('.a-line-through .a-offscreen')),
    //         rating: clean(getTxt('span[data-hook="rating-out-of-text"]')).split(' ')[0],
    //         reviews: clean(getTxt('#acrCustomerReviewText')).replace(/[^0-9]/g, ''),
    //         img: document.querySelector('#landingImage')?.src || "N/A",
    //         seller: clean(getTxt('#sellerProfileTriggerId')) || "Amazon",
    //         seller_link: document.querySelector('#sellerProfileTriggerId')?.href || "N/A",
    //         manufacturer: mfgMatch ? clean(mfgMatch[1]) : "N/A",
    //         url: url
    //     };


    // }
    //  AMAZON
    if (url.includes("amazon")) {
        const results = []; // We will store all sellers here
        const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";


        // 1. SCRAPE THE MAIN PRODUCT (Buy Box Winner)
        const mfgElement = document.querySelector('#detailBullets_feature_div');
        const mfgMatch = mfgElement?.innerText.match(/Manufacturer\s*:\s*([^\n|]+)/i);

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
            seller_link: document.querySelector('#sellerProfileTriggerId')?.href || "N/A",
            manufacturer: mfgMatch ? clean(mfgMatch[1]) : "N/A",
            url: url
        };

        results.push(mainProduct);

        // 2. SCRAPE OTHER SELLERS (If they exist)
        const otherSellersBtn = document.querySelector("#aod-ingress-link") ||
            document.querySelector('[data-action="show-all-offers-display"]');

        if (otherSellersBtn) {
            otherSellersBtn.click();

            // Wait for the side panel to slide out and load
            await new Promise(r => setTimeout(r, 2000));

            const offerBlocks = document.querySelectorAll("#aod-offer");
            offerBlocks.forEach((block) => {
                const sellerNameEl = block.querySelector("#aod-offer-soldBy a");
                const mrpEl = block.querySelector('.centralizedApexBasisPriceCSS .a-offscreen') ||
                    block.querySelector('span[data-a-strike="true"] .a-offscreen');

                // Create a new row based on the main product but with different seller/price
                results.push({
                    ...mainProduct, // Copies title, pid, rating, etc.
                    price: clean(getTxt(block, ".a-price-whole ")),
                    mrp: clean(mrpEl?.innerText) || "N/A",
                    rating: "N/A",
                    reviews: "N/A",
                    seller: clean(sellerNameEl?.innerText) || "Amazon",
                    seller_link: sellerNameEl?.href || "N/A"
                });
            });
        }

        return results; // Returning an Array of objects
    }
    // MEESHO
    if (url.includes("meesho")) {
        // Only click if the modal isn't already open
        const modalOpen = !!document.querySelector('div[class*="AttributesModal__AttributeBox"]');
        if (!modalOpen) {
            const moreBtn = Array.from(document.querySelectorAll('span')).find(el => el.innerText.includes("More Information"));
            if (moreBtn) moreBtn.click();
        }

        let mfg = "N/A";
        const boxes = document.querySelectorAll('div[class*="AttributesModal__AttributeBox"]');
        boxes.forEach(box => {
            const label = box.querySelector('span:first-child')?.innerText;
            if (label && label.includes("Manufacturer Information")) {
                const infoSpan = box.querySelector('span:nth-child(2)');
                if (infoSpan) {
                    mfg = Array.from(infoSpan.querySelectorAll('div')).map(d => d.innerText.trim()).join(', ') || infoSpan.innerText;
                }
            }
        });

        const shopName = clean(getTxt(null, 'span[class*="ShopName"]'));

        return {
            platform: "Meesho",
            pid: url.match(/\/p\/([a-zA-Z0-9]+)/)?.[1] || "N/A",
            title: clean(document.querySelector('h1')?.innerText),
            price: clean(document.querySelector('h4')?.innerText),
            mrp: clean(getTxt(null, 'p[class*="StrikeThroughStyled"]')),
            rating: clean(getTxt(null, 'span[class*="ShippingInfo__RatingsRow"] span[font-size="16px"]')),
            reviews: (getTxt(null, 'span[class*="ShippingInfo__OverlineStyled"]').match(/(\d+)/) || ["", "0"])[1],
            img: document.querySelector('img[class*="ImageWrapper"]')?.src || "N/A",
            seller: shopName,
            seller_link: `https://www.meesho.com/${shopName.replace(/\s+/g, '')}`,
            manufacturer: clean(mfg),
            url: url
        };
    }
    // FLIPKART
    // if (url.includes("flipkart.com")) {
    //     const results = [];
    //     const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";
    //     const getTxt = (p, s) => (p || document).querySelector(s)?.innerText || "N/A";

    //     if (url.includes("flipkart.com") && !url.includes("/sellers?")) {
    //         const readMoreBtn = document.querySelector('button.CQK3NE');
    //         if (readMoreBtn) readMoreBtn.click();
    //         await new Promise(r => setTimeout(r, 800));

    //         const manuBtn = document.querySelector("div.snvDmt") ||
    //             Array.from(document.querySelectorAll('div')).find(el => el.innerText.includes("Manufacturing, Packaging"));
    //         if (manuBtn) manuBtn.click();
    //         await new Promise(r => setTimeout(r, 1200)); // Crucial wait for modal
    //     }

    //     // Now get the text
    //     const mfgText = document.querySelector('.zP5rjg .x_d6hn')?.innerText || "N/A";
    //     const reviewSection = document.querySelector('.PvbNMB');
    //     const reviewMatch = reviewSection?.innerText.match(/(\d+,?\d*)\s*Reviews/i);
    //     const reviewCount = reviewMatch ? reviewMatch[1].replace(/,/g, '') : "0";

    //     // --- STEP 1: Main Product Page ---
    //     if (!url.includes("/sellers?")) {

    //         const mainProduct = {
    //             platform: "Flipkart (Main)",
    //             pid: url.match(/pid=([A-Z0-9]{16})/i)?.[1] || "N/A",
    //             title: clean(getTxt(null, '.LMizgS') || getTxt(null, '.B_NuCI')),
    //             price: clean(getTxt(null, '.hZ3P6w') || getTxt(null, '.Nx9bqj._16Jk6d')),
    //             mrp: clean(getTxt(null, '.kRYCnD') || getTxt(null, '.y9Y99s')),
    //             rating: clean(getTxt(null, '.MKiFS6')),
    //             reviews: reviewCount || "0",
    //             img: document.querySelector('img.UCc1lI')?.src || "N/A",
    //             seller: clean(getTxt(null, '#sellerName span span')),
    //             seller_link: document.querySelector('#sellerName a')?.href || "N/A",
    //             seller_rating:clean(getTxt(null, '#sellerName span div')),
    //             manufacturer: mfgText,
    //             url: url
    //         };
    //         results.push(mainProduct);

    //         // 4. Trigger Redirect to Other Sellers
    //         const otherSellersBtn = document.querySelector('.WCBK0Z a');
    //         if (otherSellersBtn) {
    //             window.location.href = otherSellersBtn.href;
    //             return results; // Return main; polling catches others after redirect
    //         }
    //         return results;
    //     }

    //     // --- STEP 2: Other Sellers Page ---
    //     if (url.includes("/sellers?")) {
    //         const cards = document.querySelectorAll('.QGdlvi');
    //         cards.forEach(card => {
    //             const sName = card.querySelector('.zCSLD9');
    //             const sPrice = card.querySelector('.hZ3P6w');
    //             if (sName && sPrice) {
    //                 results.push({
    //                     platform: "Flipkart (Other)",
    //                     pid: url.match(/pid=([A-Z0-9]{16})/i)?.[1] || "N/A",
    //                     title: "See Main Row",
    //                     price: clean(sPrice.innerText),
    //                     mrp: clean(card.querySelector('.kRYCnD')?.innerText),
    //                     seller: clean(sName.innerText),
    //                     seller_link: "N/A",
    //                     manufacturer: "See Main Row", // Manufacturer is usually the same
    //                     url: url
    //                 });
    //             }
    //         });
    //         return results;
    //     }
    // }
    if (url.includes("flipkart.com")) {
        const clean = (t) => t ? t.trim().replace(/\n/g, ' ').replace(/\s+/g, ' ') : "N/A";
        const getTxt = (p, s) => (p || document).querySelector(s)?.innerText || "N/A";

        // --- SCENARIO A: We are on the SELLER LIST Page ---
        if (url.includes("/sellers?")) {
            const results = [];
            const cards = document.querySelectorAll('.QGdlvi');
            const fsn = url.match(/pid=([A-Z0-9]{16})/i)?.[1] || "N/A";
            
            cards.forEach(card => {
                const sName = card.querySelector('.zCSLD9');
                const sPrice = card.querySelector('.hZ3P6w');
                if (sName && sPrice) {
                    results.push({
                        platform: "Flipkart (Other)",
                        pid: fsn,
                        title: "See Main Product Row",
                        price: clean(sPrice.innerText),
                        mrp: clean(card.querySelector('.kRYCnD')?.innerText),
                        seller: clean(sName.innerText),
                        seller_rating: clean(card.querySelector('.MKiFS6')?.innerText),
                        url: url
                    });
                }
            });
            return results;
        }

        // --- SCENARIO B: We are on the MAIN PRODUCT Page ---
        // Clicks for Manufacturer
        const readMoreBtn = document.querySelector('button.CQK3NE');
        if (readMoreBtn) readMoreBtn.click();
        await new Promise(r => setTimeout(r, 600));
        const manuBtn = Array.from(document.querySelectorAll('div')).find(el => el.innerText.includes("Manufacturing"));
        if (manuBtn) manuBtn.click();
        await new Promise(r => setTimeout(r, 1000));

        const reviewSection = document.querySelector('.PvbNMB');
        const reviewMatch = reviewSection?.innerText.match(/(\d+,?\d*)\s*Reviews/i);

        const data = {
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
            manufacturer: clean(document.querySelector('.zP5rjg .x_d6hn')?.innerText),
            url: url,
            // PASS THE SELLER LINK TO THE BACKGROUND SCRIPT
            nextUrl: document.querySelector('.WCBK0Z a')?.href || null 
        };

        return data;
    }
    return { title: "N/A", price: "N/A" };
}