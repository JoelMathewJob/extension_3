// chrome.storage.local.get(['isRunning', 'scrapedData', 'queue'], (res) => {
//     if (res.isRunning) {
//         const total = (res.queue?.length || 0) + (res.scrapedData?.length || 0);
//         updateUI(res.scrapedData?.length || 0, total);
//         document.getElementById('status').innerText = "Resuming scrape...";
//     }
// });

// document.getElementById('startBtn').addEventListener('click', () => {
//     const input = document.getElementById('linksInput');
//     if (!input) return;

//     const links = input.value.split('\n')
//         .map(l => l.trim())
//         .filter(l => l.startsWith('http'));

//     if (links.length === 0) return alert("Paste links!");

//     // Check if chrome.storage is defined before using it
//     if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
//         chrome.storage.local.set({ isRunning: true, queue: links, scrapedData: [] }, () => {
//             // Only send message AFTER storage is set
//             chrome.runtime.sendMessage({ action: "START_LIST_SCRAPE", links }, (response) => {
//                 if (chrome.runtime.lastError) {
//                     console.warn("Background not ready yet, but data is saved in storage.");
//                     document.getElementById('status').innerText = "Waking up engine... try clicking again in 2s.";
//                 } else {
//                     document.getElementById('status').innerText = "Scrape Started!";
//                 }
//             });
//         });
//     } else {
//         alert("Extension Error: Storage permission missing. Please reload the extension.");
//     }
// });

// // Add this under your startBtn listener
// document.getElementById('stopBtn').addEventListener('click', () => {
//     chrome.runtime.sendMessage({ action: "STOP_SCRAPE" }, (response) => {
//         document.getElementById('status').innerText = "Stopping... Saving current data.";
//     });
// });

// chrome.runtime.onMessage.addListener((msg) => {
//     if (msg.action === "UPDATE_PROGRESS") {
//         updateUI(msg.count, msg.total);
//         if (msg.active) {
//             document.getElementById('status').innerText = `Scraping: ${msg.active.length} links...`;
//         }
//     }
//     if (msg.action === "DONE") {
//         downloadCSV(msg.data);
//     }
// });

// function updateUI(count, total) {
//     const fill = document.getElementById('progressFill');
//     const counter = document.getElementById('counter');
    
//     // Only update if the elements actually exist in the current window
//     if (fill && counter) {
//         const percent = Math.floor((count / total) * 100) || 0;
//         fill.style.width = percent + "%";
//         counter.innerText = `Scraped: ${count} / ${total}`;
//     }
// }

// // Utility to download CSV
// function downloadCSV(data) {
//     const headers = ["Platform","Product Code", "Title", "Price","MRP","Ratings","Reviews", "Image URL", "Seller", "Seller Link", "Manufacturer", "URL"];
//     const esc = (s) => `"${String(s || "").replace(/"/g, '""')}"`;
//     let csv = "\ufeff" + headers.join(",") + "\n" + data.map(r => 
//         [esc(r.platform),esc(r.pid), esc(r.title), esc(r.price),esc(r.mrp), esc(r.rating), esc(r.reviews), esc(r.img), esc(r.seller), esc(r.seller_link), esc(r.manufacturer), esc(r.url)].join(",")
//     ).join("\n");
//     const a = document.createElement('a');
//     a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
//     a.download = `combined_ecommerce_data.csv`;
//     a.click();
// }




// 1. Load data on open
chrome.storage.local.get(['isRunning', 'scrapedData', 'queue', 'isDone'], (res) => {
    const input = document.getElementById('linksInput');
    
    // Repopulate textarea if it's empty and we have a queue
    if (res.queue && res.queue.length > 0 && input.value === "") {
        input.value = res.queue.join('\n');
    }

    if (res.isRunning) {
        const total = (res.queue?.length || 0) + (res.scrapedData?.length || 0);
        updateUI(res.scrapedData?.length || 0, total);
        document.getElementById('status').innerText = "Scraping in background...";
    }

    if (res.isDone && res.scrapedData) {
        document.getElementById('status').innerText = "Last scrape finished!";
        // Optionally show a "Download Results" button
        // downloadCSV(res.scrapedData)
    }
});

document.getElementById('startBtn').addEventListener('click', () => {
    const input = document.getElementById('linksInput');
    const links = input.value.split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));

    if (links.length === 0) return alert("Paste links!");

    chrome.runtime.sendMessage({ action: "START_LIST_SCRAPE", links }, (response) => {
        document.getElementById('status').innerText = "Scrape Started!";
    });
});

document.getElementById('stopBtn').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: "STOP_SCRAPE" });
    document.getElementById('status').innerText = "Stopped.";
    chrome.storage.local.get(['scrapedData'], (res) => {
        if (res.scrapedData) downloadCSV(res.scrapedData);
    });
});


chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === "UPDATE_PROGRESS") {
        updateUI(msg.count, msg.total);
    }
    if (msg.action === "DONE") {
        downloadCSV(msg.data);
    }
});

function updateUI(count, total) {
    const fill = document.getElementById('progressFill');
    const counter = document.getElementById('counter');
    if (fill && counter) {
        const percent = Math.floor((count / total) * 100) || 0;
        fill.style.width = percent + "%";
        counter.innerText = `Scraped: ${count} / ${total}`;
    }
}

function downloadCSV(data) {
    if (!data || data.length === 0) return;
    const headers = ["Platform","Product Code", "Title", "Price","MRP","Ratings","Reviews", "Image URL", "Seller", "Seller Link","Seller Rating", "Manufacturer", "URL"];
    const esc = (s) => `"${String(s || "N/A").replace(/"/g, '""')}"`;
    
    let csv = "\ufeff" + headers.join(",") + "\n" + data.map(r => 
        [esc(r.platform), esc(r.pid), esc(r.title), esc(r.price), esc(r.mrp), esc(r.rating), esc(r.reviews), esc(r.img), esc(r.seller), esc(r.seller_link),esc(r.seller_rating), esc(r.manufacturer), esc(r.url)].join(",")
    ).join("\n");

    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `scraped_data_${new Date().getTime()}.csv`;
    a.click();
}