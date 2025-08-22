'use strict';

const runBtn = document.getElementById('run');
const exportJsonBtn = document.getElementById('exportJson');
const exportCsvBtn = document.getElementById('exportCsv');
const exportPdfBtn = document.getElementById('exportPdf');
const shareLinkBtn = document.getElementById('shareLink');
const btnSecurity = document.getElementById('btnSecurity');
const btnPerformance = document.getElementById('btnPerformance');
const btnSEO = document.getElementById('btnSEO');
const btnA11y = document.getElementById('btnA11y');
const themeToggle = document.getElementById('themeToggle');
const liveToggle = document.getElementById('liveToggle');
const urlEl = document.getElementById('url');
const secFill = document.getElementById('secFill');
const perfFill = document.getElementById('perfFill');
const seoFill = document.getElementById('seoFill');
const secVal = document.getElementById('secVal');
const perfVal = document.getElementById('perfVal');
const seoVal = document.getElementById('seoVal');
const outputEl = document.getElementById('output');
const issuesEl = document.getElementById('issues');
const chartSec = document.getElementById('chartSec');
const chartPerf = document.getElementById('chartPerf');
const chartSeo = document.getElementById('chartSeo');
const badgesEl = document.getElementById('badges');
const viewBullets = document.getElementById('viewBullets');
const viewParas = document.getElementById('viewParas');
const viewBoth = document.getElementById('viewBoth');
// Force paragraph-only rendering
let viewMode = 'paras';

// Add a11y outputs
const a11yFill = document.getElementById('a11yFill');
const a11yVal = document.getElementById('a11yVal');

// Remove PDF export binding if present
try { if (exportPdfBtn) exportPdfBtn.remove(); } catch {}

function updateBars(res){
	secFill.style.width = res.security_score + '%'; secVal.textContent = res.security_score + '%';
	perfFill.style.width = res.performance_score + '%'; perfVal.textContent = res.performance_score + '%';
	seoFill.style.width = res.seo_score + '%'; seoVal.textContent = res.seo_score + '%';
	if (typeof res.a11y_score === 'number') { a11yFill.style.width = res.a11y_score + '%'; a11yVal.textContent = res.a11y_score + '%'; }
}

// Wrap existing render to call updateBars
const __oldRender = typeof render === 'function' ? render : null;
render = function(res){
	updateBars(res);
	if (__oldRender) __oldRender(res);
};

// When running section-specific, update a11y score too
const __oldAnalyzeInPage = typeof analyzeInPage === 'function' ? analyzeInPage : null;
if (__oldAnalyzeInPage) {
	analyzeInPage = async function(tabId){
		const base = await __oldAnalyzeInPage(tabId);
		// derive a11y score from accessibility issues (simple heuristic)
		const a11yIssues = (base.issues||[]).filter(i => i.category === 'accessibility');
		let aScore = 100 - (a11yIssues.filter(i=>i.severity==='high').length*8 + a11yIssues.filter(i=>i.severity==='medium').length*4 + a11yIssues.filter(i=>i.severity==='low').length*1);
		base.a11y_score = Math.max(0, Math.min(100, aScore));
		return base;
	};
}

function renderIssuesBlock(result){
	issuesEl.innerHTML = '';
	const list = result.issues || [];
	if (!list.length) {
		const p = document.createElement('p');
		p.className = 'small';
		p.textContent = 'No issues detected on this page based on the current checks.';
		issuesEl.appendChild(p);
		return;
	}
	const groups = list.reduce((acc, it) => { (acc[it.category] ||= []).push(it); return acc; }, {});
	for (const [cat, arr] of Object.entries(groups)) {
		const h = document.createElement('h4');
		h.textContent = cat.toUpperCase() + ` (${arr.length})`;
		issuesEl.appendChild(h);
		for (const it of arr) {
			const p = document.createElement('p');
			p.className = 'small';
			p.textContent = `${it.severity.toUpperCase()} - ${it.message}. Recommendation: ${it.recommendation || 'N/A'}`;
			issuesEl.appendChild(p);
		}
	}
}

function hideNonIssueOutputs(){
	// Hide charts
	try { document.querySelector('.charts').style.display = 'none'; } catch {}
	// Hide badges
	try { badgesEl.style.display = 'none'; } catch {}
	// Hide URL row (first `.row.small`)
	try { const urlRow = document.querySelector('.row.small'); if (urlRow) urlRow.style.display = 'none'; } catch {}
	// Hide bars (rows containing sec/perf/seo fills)
	try { const secRow = secFill.closest('.row'); if (secRow) secRow.style.display = 'none'; } catch {}
	try { const perfRow = perfFill.closest('.row'); if (perfRow) perfRow.style.display = 'none'; } catch {}
	try { const seoRow = seoFill.closest('.row'); if (seoRow) seoRow.style.display = 'none'; } catch {}
	// Hide JSON output
	try { outputEl.textContent = ''; outputEl.style.display = 'none'; } catch {}
}

// Patch render to use the block above
render = function(res){
	// Still compute scores internally in case needed elsewhere, but do not display non-issue outputs
	urlEl.textContent = res.url;
	secFill.style.width = res.security_score + '%';
	perfFill.style.width = res.performance_score + '%';
	seoFill.style.width = res.seo_score + '%';
	secVal.textContent = res.security_score;
	perfVal.textContent = res.performance_score;
	seoVal.textContent = res.seo_score;

	renderIssuesBlock(res);
	hideNonIssueOutputs();

	// Keep overlay updates
	try { if (typeof sendOverlaySafe==='function') sendOverlaySafe({ issues: res.issues||[] }); } catch {}
};

function setViewMode(mode){
	viewMode = mode;
	[viewBullets, viewParas, viewBoth].forEach(b => b?.classList.remove('active'));
	if (mode==='bullets') viewBullets?.classList.add('active');
	if (mode==='paras') viewParas?.classList.add('active');
	if (mode==='both') viewBoth?.classList.add('active');
	if (lastResult) render(lastResult); // re-render
}

viewBullets?.addEventListener('click', ()=>setViewMode('bullets'));
viewParas?.addEventListener('click', ()=>setViewMode('paras'));
viewBoth?.addEventListener('click', ()=>setViewMode('both'));

let lastResult = null;
let liveMode = false;
let liveInterval = null;

// --- Dynamic UI helpers ---
const THEMES = ['light', 'dark', 'metal'];
function applyTheme(theme) {
	document.body.classList.remove('theme-dark', 'theme-metal');
	if (theme === 'dark') document.body.classList.add('theme-dark');
	if (theme === 'metal') document.body.classList.add('theme-metal');
	try { chrome.storage && chrome.storage.sync.set({ insta_audit_theme: theme }); } catch {}
}
async function loadTheme() {
	try {
		if (!chrome.storage?.sync) return applyTheme('light');
		chrome.storage.sync.get('insta_audit_theme', (res) => applyTheme(res.insta_audit_theme || 'light'));
	} catch { applyTheme('light'); }
}
function cycleTheme() {
	const current = document.body.classList.contains('theme-metal') ? 'metal'
		: document.body.classList.contains('theme-dark') ? 'dark'
		: 'light';
	const idx = THEMES.indexOf(current);
	const next = THEMES[(idx + 1) % THEMES.length];
	applyTheme(next);
}
function setAnalyzing(isOn) {
	document.body.classList.toggle('analyzing', !!isOn);
	if (outputEl) outputEl.classList.toggle('skeleton', !!isOn);
}
function setActiveButton(btn) {
	[runBtn, btnSecurity, btnPerformance, btnSEO, btnA11y].forEach(b => b?.classList.remove('active'));
	btn?.classList.add('active');
}
function attachRipples() {
	document.querySelectorAll('button').forEach(button => {
		button.addEventListener('click', (e) => {
			const circle = document.createElement('span');
			circle.className = 'ripple';
			const rect = button.getBoundingClientRect();
			const size = Math.max(rect.width, rect.height);
			circle.style.width = circle.style.height = `${size}px`;
			const x = e.clientX - rect.left - size / 2;
			const y = e.clientY - rect.top - size / 2;
			circle.style.left = `${x}px`;
			circle.style.top = `${y}px`;
			button.appendChild(circle);
			setTimeout(() => circle.remove(), 600);
		}, { passive: true });
	});
}

// --- Core helpers ---
async function getActiveTab() {
	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	return tab;
}

function toCsv(result) {
	const headers = ['category','severity','message','recommendation'];
	const rows = (result.issues||[]).map(i => [i.category, i.severity, i.message.replace(/\n/g,' '), i.recommendation.replace(/\n/g,' ')]);
	return [headers.join(','), ...rows.map(r => r.map(v => '"' + (v||'').replace(/"/g,'""') + '"').join(','))].join('\n');
}

function download(filename, content, type='application/json') {
	const blob = new Blob([content], { type });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 0);
}

function render(result) {
	urlEl.textContent = result.url;
	secFill.style.width = result.security_score + '%';
	perfFill.style.width = result.performance_score + '%';
	seoFill.style.width = result.seo_score + '%';
	secVal.textContent = result.security_score;
	perfVal.textContent = result.performance_score;
	seoVal.textContent = result.seo_score;
	
	issuesEl.innerHTML = '';
	const groups = (result.issues||[]).reduce((acc, it) => { (acc[it.category] ||= []).push(it); return acc; }, {});
	for (const [cat, arr] of Object.entries(groups)) {
		const h = document.createElement('h4');
		h.textContent = cat.toUpperCase() + ` (${arr.length})`;
		issuesEl.appendChild(h);
		if (viewMode === 'bullets' || viewMode === 'both') {
			const ul = document.createElement('ul');
			for (const it of arr) {
				const li = document.createElement('li');
				li.textContent = `${it.severity}: ${it.message}`;
				ul.appendChild(li);
			}
			issuesEl.appendChild(ul);
		}
		if (viewMode === 'paras' || viewMode === 'both') {
			for (const it of arr) {
				const p = document.createElement('p');
				p.className = 'small';
				p.textContent = `${it.severity.toUpperCase()} - ${it.message}. Recommendation: ${it.recommendation || 'N/A'}`;
				issuesEl.appendChild(p);
			}
		}
	}
	outputEl.textContent = JSON.stringify(result, null, 2);
}

function renderSection(category, partial) {
	if (category === 'security' && typeof partial.security_score === 'number') {
		secFill.style.width = partial.security_score + '%';
		secVal.textContent = partial.security_score;
	}
	if (category === 'performance' && typeof partial.performance_score === 'number') {
		perfFill.style.width = partial.performance_score + '%';
		perfVal.textContent = partial.performance_score;
	}
	if (category === 'seo' && typeof partial.seo_score === 'number') {
		seoFill.style.width = partial.seo_score + '%';
		seoVal.textContent = partial.seo_score;
	}
	issuesEl.innerHTML = '';
	const arr = partial.issues || [];
	const h = document.createElement('h4');
	h.textContent = category.toUpperCase() + ` (${arr.length})`;
	issuesEl.appendChild(h);
	const ul = document.createElement('ul');
	for (const it of arr) {
		const li = document.createElement('li');
		li.textContent = `${it.severity}: ${it.message}`;
		ul.appendChild(li);
	}
	issuesEl.appendChild(ul);
	outputEl.textContent = JSON.stringify(lastResult, null, 2);
}

// --- Analyzer code (unchanged functional core below) ---
async function analyzeInPage(tabId) {
	const [{ result } = {}] = await chrome.scripting.executeScript({
		target: { tabId },
		func: () => {
			function clamp01(x){ return Math.max(0, Math.min(1, x)); }
			function clamp100(x){ return Math.max(0, Math.min(100, Math.round(x))); }
			function lowerIsBetter(val, good, meh, poor){ if (val == null || isNaN(val)) return 50; if (val <= good) return 100; if (val <= meh) { const t = (val - good) / (meh - good); return Math.round(100 - 30*t); } if (val <= poor) { const t = (val - meh) / (poor - meh); return Math.round(70 - 40*t); } return 10; }
			function coverageScore(passed, total){ if (!total) return 100; return clamp100(100 * clamp01(passed/total)); }
			function collectSEO(doc){ const issues=[]; let titleScore=0,descScore=0,h1Score=0,robotsScore=0,canonicalScore=0,altScore=0; const title=doc.querySelector('title'); if(!title||!title.textContent.trim()){ issues.push({category:'seo',severity:'medium',message:'Missing or empty <title>',recommendation:'Add a descriptive title (50-60 chars).'}); titleScore=0; } else { const len=title.textContent.trim().length; titleScore=(len>=30&&len<=65)?100:60; if(len<30) issues.push({category:'seo',severity:'low',message:'Title too short',recommendation:'Increase to 50-60 characters ideally.'}); if(len>65) issues.push({category:'seo',severity:'low',message:'Title too long',recommendation:'Shorten to 50-60 characters ideally.'}); } const metaDesc=doc.querySelector('meta[name="description"]'); if(!metaDesc||!metaDesc.getAttribute('content')){ issues.push({category:'seo',severity:'medium',message:'Missing meta description',recommendation:'Add a concise description (150-160 chars).'}); descScore=0; } else { const len=(metaDesc.getAttribute('content')||'').trim().length; descScore=(len>=70&&len<=160)?100:60; if(len<70) issues.push({category:'seo',severity:'low',message:'Meta description short',recommendation:'Aim for 150-160 characters.'}); if(len>160) issues.push({category:'seo',severity:'low',message:'Meta description long',recommendation:'Keep under 160 characters.'}); } if(!doc.querySelector('h1')){ issues.push({category:'seo',severity:'low',message:'Missing H1',recommendation:'Include one H1 that describes the page topic.'}); h1Score=0; } else { h1Score=100; } const robots=doc.querySelector('meta[name="robots"]'); if(robots&&(robots.getAttribute('content')||'').toLowerCase().includes('noindex')){ issues.push({category:'seo',severity:'high',message:'robots noindex present',recommendation:'Remove noindex for pages that should rank.'}); robotsScore=0; } else { robotsScore=100; } const canonical=doc.querySelector('link[rel="canonical"]'); canonicalScore=canonical?100:0; if(!canonical) issues.push({category:'seo',severity:'low',message:'Missing canonical link',recommendation:'Add <link rel="canonical" href="..."> to preferred URL.'}); const imgs=Array.from(doc.querySelectorAll('img')).filter(img => (img.getAttribute('role')||'').toLowerCase()!=='presentation'&&(img.getAttribute('aria-hidden')||'').toLowerCase()!=='true'); const imgsWithAlt=imgs.filter(i=>(i.getAttribute('alt')||'').trim().length>0).length; altScore=coverageScore(imgsWithAlt,imgs.length); if(imgs.length&&imgsWithAlt<imgs.length) issues.push({category:'seo',severity:'low',message:'Some images missing alt',recommendation:'Provide descriptive alt text for all images (decorative may use role=presentation).'}); const seoScore=Math.round(0.20*titleScore+0.20*descScore+0.15*h1Score+0.15*robotsScore+0.15*canonicalScore+0.15*altScore); return { issues, seoScore }; }
			function collectPerformance(win){ const issues=[]; const metrics={}; let nav=win.performance.getEntriesByType('navigation')[0]; if(!nav&&win.performance.timing){ const t=win.performance.timing; nav={ responseStart:Math.max(0,t.responseStart - t.startTime - t.navigationStart), domContentLoadedEventEnd:Math.max(0,t.domContentLoadedEventEnd - t.navigationStart), loadEventEnd:Math.max(0,t.loadEventEnd - t.navigationStart) }; } if(nav){ metrics.ttfb_ms=Math.round(nav.responseStart||0); metrics.domContentLoaded_ms=Math.round(nav.domContentLoadedEventEnd||0); metrics.load_ms=Math.round(nav.loadEventEnd||0); if(metrics.ttfb_ms>1800) issues.push({category:'performance',severity:'high',message:'High TTFB (>1.8s)',recommendation:'Optimize server, caching, CDN.'}); if(metrics.load_ms>5000) issues.push({category:'performance',severity:'medium',message:'Slow page load (>5s)',recommendation:'Code-split, optimize images, lazy load.'}); } const transfer=win.performance.getEntriesByType('resource').filter(r=>r.transferSize).reduce((s,r)=>s+r.transferSize,0); metrics.transfer_kb=Math.round(transfer/1024); if(metrics.transfer_kb>3000) issues.push({category:'performance',severity:'medium',message:'Large transfer (>3MB)',recommendation:'Compress assets, reduce bundle size.'}); const ttfbScore=lowerIsBetter(metrics.ttfb_ms,800,1800,3500), loadScore=lowerIsBetter(metrics.load_ms,2500,4000,8000), transferScore=lowerIsBetter(metrics.transfer_kb,700,1500,3000); const perfScore=Math.round(0.4*ttfbScore+0.4*loadScore+0.2*transferScore); return { issues, metrics, perfScore }; }
			function collectSecurity(doc){ const issues=[]; const isHttps=location.protocol==='https:'; if(!isHttps) issues.push({category:'security',severity:'high',message:'Page not served over HTTPS',recommendation:'Serve over HTTPS and redirect HTTP to HTTPS.'}); const forms=Array.from(doc.querySelectorAll('form')); const insecureForms=forms.filter(f => (f.getAttribute('action')||'').startsWith('http:')).length; if(insecureForms>0) issues.push({category:'security',severity:'high',message:'Forms submit over HTTP',recommendation:'Use HTTPS form actions.'}); const extLinks=Array.from(doc.querySelectorAll('a[target="_blank"]')); const withNoopener=extLinks.filter(a => (a.getAttribute('rel')||'').includes('noopener')).length; if(extLinks.length&&withNoopener<extLinks.length) issues.push({category:'security',severity:'low',message:'External links missing rel=noopener',recommendation:'Add rel="noopener" to external target=_blank links.'}); const httpsScore=isHttps?100:0; const formScore=Math.round(100*(forms.length?(1-(insecureForms/forms.length)):1)); const noopenerScore=Math.round(100*(extLinks.length?(withNoopener/extLinks.length):1)); const secScore=Math.round(0.6*httpsScore+0.25*formScore+0.15*noopenerScore); return { issues, secScore }; }
			function collectA11y(doc){ const issues=[]; const headings=Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')); let lastLevel=0; if(!doc.querySelector('h1')){ issues.push({category:'accessibility',severity:'low',message:'No H1 found',recommendation:'Add a single H1 describing the main content.'}); } headings.forEach(h=>{ const level=parseInt(h.tagName.substring(1),10); if(lastLevel&&level-lastLevel>1){ issues.push({category:'accessibility',severity:'low',message:`Heading level jumps from H${lastLevel} to H${level}`,recommendation:'Do not skip heading levels; nest sequentially.'}); } lastLevel=level; }); const controls=Array.from(doc.querySelectorAll('input,select,textarea')).filter(el => (el.getAttribute('type')||'').toLowerCase()!=='hidden'&&(el.getAttribute('aria-hidden')||'').toLowerCase()!=='true'); controls.forEach(el=>{ const hasWrappedLabel=!!el.closest('label'); const ariaLabel=(el.getAttribute('aria-label')||'').trim(); const id=el.getAttribute('id'); const ariaLabelledby=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean); const hasForLabel=id?!!doc.querySelector(`label[for="${CSS.escape(id)}"]`):false; const hasLabelledby=ariaLabelledby.length?ariaLabelledby.every(ref=>!!doc.getElementById(ref)):false; if(!(hasWrappedLabel||ariaLabel||hasForLabel||hasLabelledby)){ issues.push({category:'accessibility',severity:'low',message:'Form control without accessible label',recommendation:'Add <label>, aria-label, or aria-labelledby for form controls.'}); } }); function parseColor(str){ try{ if(!str) return null; str=str.trim(); if(str.startsWith('rgb')){ const nums=str.match(/rgba?\(([^)]+)\)/i)[1].split(',').map(s=>s.trim()); const r=parseFloat(nums[0]), g=parseFloat(nums[1]), b=parseFloat(nums[2]); const a=nums[3]!==undefined?parseFloat(nums[3]):1; return {r,g,b,a}; } if(str.startsWith('#')){ let hex=str.slice(1); if(hex.length===3) hex=hex.split('').map(c=>c+c).join(''); const r=parseInt(hex.slice(0,2),16), g=parseInt(hex.slice(2,4),16), b=parseInt(hex.slice(4,6),16); return {r,g,b,a:1}; } return null; } catch{ return null; } } function luminance({r,g,b}){ const srgb=[r,g,b].map(v=>v/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)); return 0.2126*srgb[0]+0.7152*srgb[1]+0.0722*srgb[2]; } function contrastRatio(c1,c2){ const L1=luminance(c1), L2=luminance(c2); const light=Math.max(L1,L2), dark=Math.min(L1,L2); return (light+0.05)/(dark+0.05); } function isLargeText(cs){ const sizePx=parseFloat(cs.fontSize); const weight=parseInt(cs.fontWeight,10)||400; return sizePx>=24||(sizePx>=18.66&&weight>=700); } function getEffectiveBg(el){ let e=el; while(e){ const bg=getComputedStyle(e).backgroundColor; const c=parseColor(bg); if(c&&(c.a==null||c.a>0.01)) return c; e=e.parentElement; } return parseColor('#ffffff'); } function visible(el,cs){ if(cs.display==='none'||cs.visibility==='hidden') return false; if(el.offsetParent===null&&cs.position!=='fixed') return false; return true; } const all=Array.from(doc.querySelectorAll('*')); let checked=0; for(const el of all){ if(checked>600) break; const cs=getComputedStyle(el); if(!visible(el,cs)) continue; const text=(el.textContent||'').trim(); if(!text) continue; const color=parseColor(cs.color); if(!color) continue; const bg=getEffectiveBg(el); const ratio=contrastRatio(color,bg); const large=isLargeText(cs); const minReq=large?3.0:4.5; if(ratio<minReq){ issues.push({category:'accessibility',severity:ratio<(large?2.5:3.5)?'high':'medium',message:`Low contrast (${ratio.toFixed(2)}:1) for text \"${text.slice(0,40)}\"`,recommendation:`Increase contrast to ${(minReq).toFixed(1)}:1 for ${large?'large':'normal'} text.`}); } checked++; } return { issues }; }
			const url=location.href; const { issues: seoIssues, seoScore } = collectSEO(document); const { issues: perfIssues, metrics, perfScore } = collectPerformance(window); const { issues: secIssues, secScore } = collectSecurity(document); const { issues: a11yIssues } = collectA11y(document); const issues = [...seoIssues, ...perfIssues, ...secIssues, ...a11yIssues]; return { url, security_score: clamp100(secScore), performance_score: clamp100(perfScore), seo_score: clamp100(seoScore), issues, metrics };
		}
	});
	return result;
}

async function analyzeSection(tabId, section) {
	const [{ result } = {}] = await chrome.scripting.executeScript({
		target: { tabId },
		args: [section],
		func: (section) => {
			function clamp01(x){ return Math.max(0, Math.min(1, x)); }
			function clamp100(x){ return Math.max(0, Math.min(100, Math.round(x))); }
			function lowerIsBetter(val, good, meh, poor){ if (val == null || isNaN(val)) return 50; if (val <= good) return 100; if (val <= meh) { const t = (val - good) / (meh - good); return Math.round(100 - 30*t); } if (val <= poor) { const t = (val - meh) / (poor - meh); return Math.round(70 - 40*t); } return 10; }
			function coverageScore(passed, total){ if (!total) return 100; return clamp100(100 * clamp01(passed/total)); }
			function collectSEO(doc){ const issues=[]; let titleScore=0,descScore=0,h1Score=0,robotsScore=0,canonicalScore=0,altScore=0; const title=doc.querySelector('title'); if(!title||!title.textContent.trim()){ issues.push({category:'seo',severity:'medium',message:'Missing or empty <title>',recommendation:'Add a descriptive title (50-60 chars).'}); titleScore=0; } else { const len=title.textContent.trim().length; titleScore=(len>=30&&len<=65)?100:60; if(len<30) issues.push({category:'seo',severity:'low',message:'Title too short',recommendation:'Increase to 50-60 characters ideally.'}); if(len>65) issues.push({category:'seo',severity:'low',message:'Title too long',recommendation:'Shorten to 50-60 characters ideally.'}); } const metaDesc=doc.querySelector('meta[name=\"description\"]'); if(!metaDesc||!metaDesc.getAttribute('content')){ issues.push({category:'seo',severity:'medium',message:'Missing meta description',recommendation:'Add a concise description (150-160 chars).'}); descScore=0; } else { const len=(metaDesc.getAttribute('content')||'').trim().length; descScore=(len>=70&&len<=160)?100:60; if(len<70) issues.push({category:'seo',severity:'low',message:'Meta description short',recommendation:'Aim for 150-160 characters.'}); if(len>160) issues.push({category:'seo',severity:'low',message:'Meta description long',recommendation:'Keep under 160 characters.'}); } if(!doc.querySelector('h1')){ issues.push({category:'seo',severity:'low',message:'Missing H1',recommendation:'Include one H1 that describes the page topic.'}); h1Score=0; } else { h1Score=100; } const robots=doc.querySelector('meta[name=\"robots\"]'); if(robots&&(robots.getAttribute('content')||'').toLowerCase().includes('noindex')){ issues.push({category:'seo',severity:'high',message:'robots noindex present',recommendation:'Remove noindex for pages that should rank.'}); robotsScore=0; } else { robotsScore=100; } const canonical=doc.querySelector('link[rel=\"canonical\"]'); canonicalScore=canonical?100:0; if(!canonical) issues.push({category:'seo',severity:'low',message:'Missing canonical link',recommendation:'Add <link rel=\"canonical\" href=\"...\"> to preferred URL.'}); const imgs=Array.from(doc.querySelectorAll('img')).filter(img => (img.getAttribute('role')||'').toLowerCase()!=='presentation'&&(img.getAttribute('aria-hidden')||'').toLowerCase()!=='true'); const imgsWithAlt=imgs.filter(i=>(i.getAttribute('alt')||'').trim().length>0).length; altScore=coverageScore(imgsWithAlt,imgs.length); if(imgs.length&&imgsWithAlt<imgs.length) issues.push({category:'seo',severity:'low',message:'Some images missing alt',recommendation:'Provide descriptive alt text (decorative images can be role=presentation).'}); const seoScore=Math.round(0.20*titleScore+0.20*descScore+0.15*h1Score+0.15*robotsScore+0.15*canonicalScore+0.15*altScore); return { issues, seoScore }; }
			function collectPerformance(win){ const issues=[]; const metrics={}; let nav=win.performance.getEntriesByType('navigation')[0]; if(!nav&&win.performance.timing){ const t=win.performance.timing; nav={ responseStart:Math.max(0,t.responseStart - t.startTime - t.navigationStart), domContentLoadedEventEnd:Math.max(0,t.domContentLoadedEventEnd - t.navigationStart), loadEventEnd:Math.max(0,t.loadEventEnd - t.navigationStart) }; } if(nav){ metrics.ttfb_ms=Math.round(nav.responseStart||0); metrics.domContentLoaded_ms=Math.round(nav.domContentLoadedEventEnd||0); metrics.load_ms=Math.round(nav.loadEventEnd||0); if(metrics.ttfb_ms>1800) issues.push({category:'performance',severity:'high',message:'High TTFB (>1.8s)',recommendation:'Optimize server, caching, CDN.'}); if(metrics.load_ms>5000) issues.push({category:'performance',severity:'medium',message:'Slow page load (>5s)',recommendation:'Code-split, optimize images, lazy load.'}); } const transfer=win.performance.getEntriesByType('resource').filter(r=>r.transferSize).reduce((s,r)=>s+r.transferSize,0); metrics.transfer_kb=Math.round(transfer/1024); if(metrics.transfer_kb>3000) issues.push({category:'performance',severity:'medium',message:'Large transfer (>3MB)',recommendation:'Compress assets, reduce bundle size.'}); const ttfbScore=lowerIsBetter(metrics.ttfb_ms,800,1800,3500), loadScore=lowerIsBetter(metrics.load_ms,2500,4000,8000), transferScore=lowerIsBetter(metrics.transfer_kb,700,1500,3000); const perfScore=Math.round(0.4*ttfbScore+0.4*loadScore+0.2*transferScore); return { issues, metrics, perfScore }; }
			function collectSecurity(doc){ const issues=[]; const isHttps=location.protocol==='https:'; if(!isHttps) issues.push({category:'security',severity:'high',message:'Page not served over HTTPS',recommendation:'Serve over HTTPS and redirect HTTP to HTTPS.'}); const forms=Array.from(doc.querySelectorAll('form')); const insecureForms=forms.filter(f => (f.getAttribute('action')||'').startsWith('http:')).length; if(insecureForms>0) issues.push({category:'security',severity:'high',message:'Forms submit over HTTP',recommendation:'Use HTTPS form actions.'}); const extLinks=Array.from(doc.querySelectorAll('a[target=\"_blank\"]')); const withNoopener=extLinks.filter(a => (a.getAttribute('rel')||'').includes('noopener')).length; if(extLinks.length&&withNoopener<extLinks.length) issues.push({category:'security',severity:'low',message:'External links missing rel=noopener',recommendation:'Add rel=\"noopener\" to external target=_blank links.'}); const httpsScore=isHttps?100:0; const formScore=Math.round(100*(forms.length?(1-(insecureForms/forms.length)):1)); const noopenerScore=Math.round(100*(extLinks.length?(withNoopener/extLinks.length):1)); const secScore=Math.round(0.6*httpsScore+0.25*formScore+0.15*noopenerScore); return { issues, secScore }; }
			function collectA11y(doc){ const issues=[]; const headings=Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')); let lastLevel=0; if(!doc.querySelector('h1')){ issues.push({category:'accessibility',severity:'low',message:'No H1 found',recommendation:'Add a single H1 describing the main content.'}); } headings.forEach(h=>{ const level=parseInt(h.tagName.substring(1),10); if(lastLevel&&level-lastLevel>1){ issues.push({category:'accessibility',severity:'low',message:`Heading level jumps from H${lastLevel} to H${level}`,recommendation:'Do not skip heading levels; nest sequentially.'}); } lastLevel=level; }); const controls=Array.from(doc.querySelectorAll('input,select,textarea')).filter(el => (el.getAttribute('type')||'').toLowerCase()!=='hidden'&&(el.getAttribute('aria-hidden')||'').toLowerCase()!=='true'); controls.forEach(el=>{ const hasWrappedLabel=!!el.closest('label'); const ariaLabel=(el.getAttribute('aria-label')||'').trim(); const id=el.getAttribute('id'); const ariaLabelledby=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean); const hasForLabel=id?!!doc.querySelector(`label[for=\"${CSS.escape(id)}\"]`):false; const hasLabelledby=ariaLabelledby.length?ariaLabelledby.every(ref=>!!doc.getElementById(ref)):false; if(!(hasWrappedLabel||ariaLabel||hasForLabel||hasLabelledby)){ issues.push({category:'accessibility',severity:'low',message:'Form control without accessible label',recommendation:'Add <label>, aria-label, or aria-labelledby for form controls.'}); } }); function parseColor(str){ try{ if(!str) return null; str=str.trim(); if(str.startsWith('rgb')){ const nums=str.match(/rgba?\(([^)]+)\)/i)[1].split(',').map(s=>s.trim()); const r=parseFloat(nums[0]), g=parseFloat(nums[1]), b=parseFloat(nums[2]); const a=nums[3]!==undefined?parseFloat(nums[3]):1; return {r,g,b,a}; } if(str.startsWith('#')){ let hex=str.slice(1); if(hex.length===3) hex=hex.split('').map(c=>c+c).join(''); const r=parseInt(hex.slice(0,2),16), g=parseInt(hex.slice(2,4),16), b=parseInt(hex.slice(4,6),16); return {r,g,b,a:1}; } return null; } catch{ return null; } } function luminance({r,g,b}){ const srgb=[r,g,b].map(v=>v/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)); return 0.2126*srgb[0]+0.7152*srgb[1]+0.0722*srgb[2]; } function contrastRatio(c1,c2){ const L1=luminance(c1), L2=luminance(c2); const light=Math.max(L1,L2), dark=Math.min(L1,L2); return (light+0.05)/(dark+0.05); } function isLargeText(cs){ const sizePx=parseFloat(cs.fontSize); const weight=parseInt(cs.fontWeight,10)||400; return sizePx>=24||(sizePx>=18.66&&weight>=700); } function getEffectiveBg(el){ let e=el; while(e){ const bg=getComputedStyle(e).backgroundColor; const c=parseColor(bg); if(c&&(c.a==null||c.a>0.01)) return c; e=e.parentElement; } return parseColor('#ffffff'); } function visible(el,cs){ if(cs.display==='none'||cs.visibility==='hidden') return false; if(el.offsetParent===null&&cs.position!=='fixed') return false; return true; } const all=Array.from(doc.querySelectorAll('*')); let checked=0; for(const el of all){ if(checked>600) break; const cs=getComputedStyle(el); if(!visible(el,cs)) continue; const text=(el.textContent||'').trim(); if(!text) continue; const color=parseColor(cs.color); if(!color) continue; const bg=getEffectiveBg(el); const ratio=contrastRatio(color,bg); const large=isLargeText(cs); const minReq=large?3.0:4.5; if(ratio<minReq){ issues.push({category:'accessibility',severity:ratio<(large?2.5:3.5)?'high':'medium',message:`Low contrast (${ratio.toFixed(2)}:1) for text \"${text.slice(0,40)}\"`,recommendation:`Increase contrast to ${(minReq).toFixed(1)}:1 for ${large?'large':'normal'} text.`}); } checked++; } return { issues }; }
			if (section==='security'){ const { issues, secScore } = collectSecurity(document); return { url: location.href, section, security_score: clamp100(secScore), issues }; }
			if (section==='performance'){ const { issues, metrics, perfScore } = collectPerformance(window); return { url: location.href, section, performance_score: clamp100(perfScore), metrics, issues }; }
			if (section==='seo'){ const { issues, seoScore } = collectSEO(document); return { url: location.href, section, seo_score: clamp100(seoScore), issues }; }
			if (section==='accessibility'){ const { issues } = collectA11y(document); return { url: location.href, section, issues }; }
			return { url: location.href, section };
		}
	});
	return result;
}

// New helper to message background
function fetchUrlInfo(url) {
	return new Promise((resolve) => {
		chrome.runtime.sendMessage({ type: 'FETCH_URL_INFO', url }, resolve);
	});
}

// Extend performance: requests/weight/heavy images/render-blockers, and SEO advanced: multiple H1, word count, broken links
async function deepDive(tabId) {
	const [{ result } = {}] = await chrome.scripting.executeScript({
		target: { tabId },
		func: async () => {
			const issues = [];
			const resources = performance.getEntriesByType('resource');
			const requestCount = resources.length;
			const totalBytes = resources.reduce((s, r) => s + (r.transferSize || 0), 0);
			const images = Array.from(document.images).map(img => ({ src: img.currentSrc || img.src, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight }));
			const heavyImages = [];
			// try to guess size by fetching headers is in bg; here we only flag by data URLs and dimension
			images.forEach(img => {
				if ((img.naturalWidth * img.naturalHeight) > (1920*1080)) {
					heavyImages.push(img.src);
				}
			});
			// Render blocking scripts: sync scripts in head without defer/async
			const blockers = Array.from(document.querySelectorAll('head script[src]'))
				.filter(s => !s.defer && !s.async)
				.map(s => s.src);
			if (blockers.length) issues.push({category:'performance', severity:'medium', message:`Render-blocking scripts: ${blockers.length}`, recommendation:'Add defer/async where safe or move to end of body.'});
			// SEO advanced: multiple H1
			const h1s = document.querySelectorAll('h1');
			if (h1s.length > 1) issues.push({category:'seo', severity:'low', message:`Multiple H1 tags (${h1s.length})`, recommendation:'Ensure only one H1 represents the main heading.'});
			// Word count
			const text = document.body.innerText || '';
			const wordCount = (text.match(/\b\w+\b/g) || []).length;
			if (wordCount < 250) issues.push({category:'seo', severity:'low', message:`Thin content (${wordCount} words)`, recommendation:'Consider adding more relevant content to reach ~500+ words.'});
			// Collect links for 404 check (checked in background)
			const links = Array.from(document.querySelectorAll('a[href]')).map(a => a.href);
			return { requestCount, totalBytes, heavyImages, blockers, links, issues, wordCount };
		}
	});
	return result;
}

async function checkBrokenLinks(links) {
	const unique = Array.from(new Set(links)).slice(0, 40); // limit
	const broken = [];
	for (const url of unique) {
		try {
			const res = await fetchUrlInfo(url);
			if (!res?.ok || (res.status >= 400)) broken.push(url);
		} catch {}
	}
	return broken;
}

async function securityHeaders(url) {
	const res = await fetchUrlInfo(url);
	const issues = [];
	let score = 100;
	if (!res?.ok) return { issues: [{category:'security', severity:'high', message:'Could not fetch headers', recommendation:'Check network and CORS.'}], score: 50 };
	const h = res.headers || {};
	function expect(name, sev, msg, rec){ if (!h[name]) { issues.push({category:'security', severity:sev, message:msg, recommendation:rec}); score -= (sev==='high'?10:5); } }
	expect('content-security-policy','high','Missing Content-Security-Policy','Add a CSP to mitigate XSS.');
	expect('strict-transport-security','high','Missing Strict-Transport-Security','Add HSTS to enforce HTTPS.');
	expect('x-frame-options','medium','Missing X-Frame-Options','Add DENY or SAMEORIGIN to prevent clickjacking.');
	expect('x-content-type-options','medium','Missing X-Content-Type-Options','Add nosniff to prevent MIME sniffing.');
	expect('referrer-policy','low','Missing Referrer-Policy','Add a strict referrer policy, e.g., no-referrer-when-downgrade or strict-origin-when-cross-origin.');
	return { issues, score: Math.max(0, score) };
}

// --- Event wiring ---
loadTheme();
attachRipples();

themeToggle?.addEventListener('click', (e) => {
	cycleTheme();
});

// Append to existing analyzeInPage flow by merging deepDive, securityHeaders, and broken links
const originalAnalyzeInPage = analyzeInPage;

async function analyzeAllEnhanced() {
	const tab = await getActiveTab();
	if (!tab?.id) throw new Error('No active tab');
	const base = await originalAnalyzeInPage(tab.id);
	const url = base.url;
	// headers
	const headersRes = await securityHeaders(url);
	// deep dive (requests/weight/images/blockers/word count + link list)
	const dive = await deepDive(tab.id);
	// broken links
	const broken = await checkBrokenLinks(dive.links || []);
	if (broken.length) {
		base.issues.push({ category:'seo', severity:'medium', message:`Broken links (${broken.length})`, recommendation:'Fix or remove links returning 4xx/5xx.' });
	}
	// merge issues
	base.issues = [...base.issues, ...headersRes.issues, ...dive.issues];
	// adjust security score with header score (average)
	base.security_score = Math.round((base.security_score + headersRes.score) / 2);
	// adjust performance score considering request count and total bytes
	const reqPenalty = Math.max(0, Math.min(20, Math.floor((dive.requestCount - 80) / 5))); // >80 requests penalize
	const bytesMB = (dive.totalBytes || 0) / (1024*1024);
	const sizePenalty = Math.max(0, Math.min(25, Math.floor((bytesMB - 2) * 8))); // >2MB penalize progressively
	base.performance_score = Math.max(0, base.performance_score - reqPenalty - sizePenalty);
	// add metrics
	base.metrics = {
		...(base.metrics||{}),
		request_count: dive.requestCount,
		page_weight_kb: Math.round((dive.totalBytes||0)/1024),
		heavy_images: dive.heavyImages,
		render_blocking_scripts: dive.blockers,
		word_count: dive.wordCount,
		broken_links: broken
	};
	return base;
}

// Override Analyze All button to use enhanced analyzer
runBtn.addEventListener('click', async () => {
	setActiveButton(runBtn);
	setAnalyzing(true);
	issuesEl.innerHTML = '';
	try {
		lastResult = await analyzeAllEnhanced();
		render(lastResult);
	} catch (e) {
		outputEl.textContent = 'Error: ' + e;
	} finally {
		setAnalyzing(false);
	}
}, { once: true });

// Re-bind subsequent clicks to enhanced as well
runBtn.addEventListener('click', async () => {
	setActiveButton(runBtn);
	setAnalyzing(true);
	issuesEl.innerHTML = '';
	try {
		lastResult = await analyzeAllEnhanced();
		render(lastResult);
	} catch (e) {
		outputEl.textContent = 'Error: ' + e;
	} finally {
		setAnalyzing(false);
	}
});

btnSecurity?.addEventListener('click', async (e) => {
	setActiveButton(btnSecurity);
	setAnalyzing(true);
	issuesEl.innerHTML = 'Analyzing security...';
	const tab = await getActiveTab(); if (!tab?.id) { setAnalyzing(false); return; }
	try {
		const partial = await analyzeSection(tab.id, 'security');
		const headersRes = await securityHeaders(partial.url);
		const mergedIssues = [ ...(partial.issues||[]), ...headersRes.issues ];
		const mergedScore = Math.round(((partial.security_score ?? 0) + headersRes.score) / 2);
		if (!lastResult) lastResult = { url: partial.url, security_score: 0, performance_score: 0, seo_score: 0, issues: [], metrics: {} };
		lastResult.url = partial.url;
		lastResult.security_score = mergedScore;
		lastResult.issues = [...(lastResult.issues||[]).filter(i=>i.category!=='security'), ...mergedIssues];
		renderSection('security', { security_score: mergedScore, issues: mergedIssues });
	} finally { setAnalyzing(false); }
});

btnPerformance?.addEventListener('click', async () => {
	setActiveButton(btnPerformance);
	setAnalyzing(true);
	issuesEl.innerHTML = 'Analyzing performance...';
	const tab = await getActiveTab(); if (!tab?.id) { setAnalyzing(false); return; }
	try {
		const partial = await analyzeSection(tab.id, 'performance');
		const dive = await deepDive(tab.id);
		const reqPenalty = Math.max(0, Math.min(20, Math.floor((dive.requestCount - 80) / 5)));
		const bytesMB = (dive.totalBytes || 0) / (1024*1024);
		const sizePenalty = Math.max(0, Math.min(25, Math.floor((bytesMB - 2) * 8)));
		const mergedScore = Math.max(0, (partial.performance_score ?? 0) - reqPenalty - sizePenalty);
		const mergedIssues = [ ...(partial.issues||[]), ...dive.issues ];
		if (!lastResult) lastResult = { url: partial.url, security_score: 0, performance_score: 0, seo_score: 0, issues: [], metrics: {} };
		lastResult.url = partial.url;
		lastResult.performance_score = mergedScore;
		lastResult.metrics = { ...(lastResult.metrics||{}), request_count: dive.requestCount, page_weight_kb: Math.round((dive.totalBytes||0)/1024), heavy_images: dive.heavyImages, render_blocking_scripts: dive.blockers };
		lastResult.issues = [...(lastResult.issues||[]).filter(i=>i.category!=='performance'), ...mergedIssues];
		renderSection('performance', { performance_score: mergedScore, issues: mergedIssues });
	} finally { setAnalyzing(false); }
});

btnSEO?.addEventListener('click', async () => {
	setActiveButton(btnSEO);
	setAnalyzing(true);
	issuesEl.innerHTML = 'Analyzing SEO...';
	const tab = await getActiveTab(); if (!tab?.id) { setAnalyzing(false); return; }
	try {
		const partial = await analyzeSection(tab.id, 'seo');
		const dive = await deepDive(tab.id);
		const broken = await checkBrokenLinks(dive.links || []);
		const seoIssues = [ ...(partial.issues||[]), ...dive.issues.filter(i=>i.category==='seo') ];
		if (broken.length) seoIssues.push({category:'seo', severity:'medium', message:`Broken links (${broken.length})`, recommendation:'Fix or remove links returning 4xx/5xx.'});
		if (!lastResult) lastResult = { url: partial.url, security_score: 0, performance_score: 0, seo_score: 0, issues: [], metrics: {} };
		lastResult.url = partial.url;
		lastResult.seo_score = partial.seo_score ?? lastResult.seo_score;
		lastResult.issues = [...(lastResult.issues||[]).filter(i=>i.category!=='seo'), ...seoIssues];
		renderSection('seo', { seo_score: lastResult.seo_score, issues: seoIssues });
	} finally { setAnalyzing(false); }
});

btnA11y?.addEventListener('click', async () => {
	setActiveButton(btnA11y);
	setAnalyzing(true);
	issuesEl.innerHTML = 'Analyzing accessibility...';
	const tab = await getActiveTab(); if (!tab?.id) { setAnalyzing(false); return; }
	try {
		const partial = await analyzeSection(tab.id, 'accessibility');
		if (!lastResult) lastResult = { url: partial.url, security_score: 0, performance_score: 0, seo_score: 0, issues: [], metrics: {} };
		lastResult.url = partial.url;
		lastResult.issues = [...(lastResult.issues||[]).filter(i=>i.category!=='accessibility'), ...partial.issues||[]];
		renderSection('accessibility', { issues: partial.issues||[] });
	} finally { setAnalyzing(false); }
});

exportJsonBtn.addEventListener('click', () => {
	if (!lastResult) return;
	download('audit.json', JSON.stringify(lastResult, null, 2), 'application/json');
});

exportCsvBtn.addEventListener('click', () => {
	if (!lastResult) return;
	download('audit.csv', toCsv(lastResult), 'text/csv');
});

// Hook up PDF/share/live/competitor
function openReportWindow(){
	if (!lastResult) return;
	const data = encodeURIComponent(JSON.stringify(lastResult));
	const url = chrome.runtime.getURL(`report.html?data=${data}`);
	window.open(url, '_blank');
}

exportPdfBtn?.addEventListener('click', openReportWindow);

// Whenever we render or live refresh, also send overlay payload
const _origRender2 = render;
render = function(res){ _origRender2(res); updateBars(res); };
