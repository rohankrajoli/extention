'use strict';

async function fetchWithHeaders(url, method = 'GET', noBody = false) {
	try {
		const resp = await fetch(url, { method, redirect: 'follow', mode: 'cors' });
		const headersObj = {};
		resp.headers.forEach((v, k) => { headersObj[k.toLowerCase()] = v; });
		let text = undefined;
		if (!noBody && method !== 'HEAD') {
			try { text = await resp.text(); } catch {}
		}
		return { ok: true, status: resp.status, url: resp.url, headers: headersObj, body: text };
	} catch (e) {
		return { ok: false, error: String(e) };
	}
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
	if (msg?.type === 'FETCH_URL_INFO') {
		const { url, method, noBody } = msg;
		fetchWithHeaders(url, method || 'GET', !!noBody).then(sendResponse);
		return true; // async
	}
});
