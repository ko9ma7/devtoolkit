(() => {
  'use strict';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch {} }
  };
  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  const toast = (msg) => {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  };
  const downloadText = (filename, content, type = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 300);
  };
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(String(text)); toast('클립보드에 복사했습니다.'); }
    catch { toast('복사 권한을 확인해주세요.'); }
  };
  const bytes = (text) => new Blob([text]).size;
  const formatBytes = (n) => n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(2)} MB`;
  const parseJson = (value) => { try { return { ok: true, data: JSON.parse(value) }; } catch (error) { return { ok: false, error }; } };
  const numberValue = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const s = String(v ?? '').trim().replaceAll(',', '');
    return s !== '' && Number.isFinite(Number(s)) ? Number(s) : NaN;
  };
  const median = (values) => {
    const sorted = [...values].sort((a,b) => a-b); if (!sorted.length) return NaN;
    const m = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[m] : (sorted[m-1] + sorted[m]) / 2;
  };

  // Theme
  const savedTheme = storage.get('devtoolkit-theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  const syncThemeIcon = () => $('#themeToggle').textContent = document.documentElement.dataset.theme === 'light' ? '☀' : '☾';
  syncThemeIcon();
  $('#themeToggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next; storage.set('devtoolkit-theme', next); syncThemeIcon();
    if (csvState.data.length) renderCsvChart();
    if (dashboardState.data.length) renderDashboard();
  });

  // Tool routing + filters. No card is selected by default.
  let activeTool = null;
  const openTool = (name, scroll = true) => {
    const view = $(`[data-tool-view="${name}"]`); if (!view) return;
    activeTool = name;
    $('#workspaceEmpty').style.display = 'none';
    $$('.tool-view').forEach(v => v.classList.toggle('active', v.dataset.toolView === name));
    $$('.tool-card').forEach(card => card.classList.toggle('is-active', card.dataset.openTool === name));
    history.replaceState(null, '', `#tool-${name}`);
    if (scroll) $('#workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (name === 'landing') generateLanding();
    if (name === 'readme') generateReadme();
    if (name === 'markdown') renderMarkdown();
    if (name === 'json') renderJsonTree();
    if (name === 'color') analyzeColors();
    if (name === 'yaml') convertYamlToJson(false);
    if (name === 'schema') validateJsonSchema(false);
    if (name === 'cron') calculateCronRuns(false);
    if (name === 'mock') generateMockData(false);
    if (name === 'svg') optimizeSvg(false);
    if (name === 'favicon') renderFavicon();
    if (name === 'headers') buildHeaders(false);
    if (name === 'units') convertCssUnits(false);
  };
  const closeTool = () => {
    activeTool = null;
    $$('.tool-view').forEach(v => v.classList.remove('active'));
    $$('.tool-card').forEach(card => card.classList.remove('is-active'));
    $('#workspaceEmpty').style.display = '';
    history.replaceState(null, '', '#tools');
  };
  $$('[data-open-tool]').forEach(el => el.addEventListener('click', () => openTool(el.dataset.openTool)));
  $$('[data-close-tool]').forEach(el => el.addEventListener('click', closeTool));

  let activeFilter = 'all';
  const filterTools = () => {
    const q = $('#toolSearch').value.trim().toLowerCase(); let shown = 0;
    $$('.tool-card').forEach(card => {
      const byCat = activeFilter === 'all' || card.dataset.category === activeFilter;
      const byText = !q || `${card.dataset.keywords} ${card.textContent}`.toLowerCase().includes(q);
      const visible = byCat && byText; card.style.display = visible ? '' : 'none'; if (visible) shown++;
    });
    $('#toolResultCount').textContent = `${shown}개 표시`;
    $('#noTools').classList.toggle('hidden', shown > 0);
  };
  $('#toolSearch').addEventListener('input', filterTools);
  $$('.filter-chip').forEach(btn => btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter;
    $$('.filter-chip').forEach(b => b.classList.toggle('active', b === btn));
    filterTools();
  }));
  const hashTool = location.hash.startsWith('#tool-') ? location.hash.slice(6) : '';
  if (hashTool && $(`[data-tool-view="${hashTool}"]`)) openTool(hashTool, false);

  $$('[data-copy-target]').forEach(btn => btn.addEventListener('click', () => {
    const target = $('#' + btn.dataset.copyTarget); copyText(target?.value ?? target?.textContent ?? '');
  }));

  // Markdown renderer (dependency-free, supports headings/lists/tasks/tables/code/links/images)
  function inlineMarkdown(s) {
    return escapeHtml(s)
      .replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, '<img src="$2" alt="$1" style="max-width:100%">')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
  }
  function markdownToHtml(md) {
    const lines = md.replace(/\r/g, '').split('\n');
    let html = '', inCode = false, code = [], listType = null, inTable = false;
    const closeList = () => { if (listType) { html += `</${listType}>`; listType = null; } };
    const closeTable = () => { if (inTable) { html += '</tbody></table>'; inTable = false; } };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('```')) {
        closeList(); closeTable();
        if (!inCode) { inCode = true; code = []; } else { html += `<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`; inCode = false; }
        continue;
      }
      if (inCode) { code.push(line); continue; }
      if (!line.trim()) { closeList(); closeTable(); continue; }
      if (/^---+$/.test(line.trim())) { closeList(); closeTable(); html += '<hr>'; continue; }
      const h = line.match(/^(#{1,6})\s+(.+)/);
      if (h) { closeList(); closeTable(); const n = h[1].length; html += `<h${n}>${inlineMarkdown(h[2])}</h${n}>`; continue; }
      if (/^>\s?/.test(line)) { closeList(); closeTable(); html += `<blockquote>${inlineMarkdown(line.replace(/^>\s?/, ''))}</blockquote>`; continue; }
      const task = line.match(/^[-*]\s+\[([ xX])\]\s+(.+)/);
      if (task) { closeTable(); if (listType !== 'ul') { closeList(); html += '<ul>'; listType = 'ul'; } html += `<li><input type="checkbox" disabled ${task[1].toLowerCase() === 'x' ? 'checked' : ''}> ${inlineMarkdown(task[2])}</li>`; continue; }
      const ul = line.match(/^[-*]\s+(.+)/);
      if (ul) { closeTable(); if (listType !== 'ul') { closeList(); html += '<ul>'; listType = 'ul'; } html += `<li>${inlineMarkdown(ul[1])}</li>`; continue; }
      const ol = line.match(/^\d+\.\s+(.+)/);
      if (ol) { closeTable(); if (listType !== 'ol') { closeList(); html += '<ol>'; listType = 'ol'; } html += `<li>${inlineMarkdown(ol[1])}</li>`; continue; }
      const isTableRow = /^\|.*\|\s*$/.test(line);
      const nextIsDivider = lines[i+1] && /^\|?\s*:?-{3,}.*\|/.test(lines[i+1]);
      if (isTableRow && nextIsDivider) {
        closeList(); closeTable();
        const cells = line.split('|').slice(1,-1).map(c => c.trim());
        html += `<table><thead><tr>${cells.map(c => `<th>${inlineMarkdown(c)}</th>`).join('')}</tr></thead><tbody>`; inTable = true; i++; continue;
      }
      if (inTable && isTableRow) {
        const cells = line.split('|').slice(1,-1).map(c => c.trim());
        html += `<tr>${cells.map(c => `<td>${inlineMarkdown(c)}</td>`).join('')}</tr>`; continue;
      }
      closeList(); closeTable(); html += `<p>${inlineMarkdown(line)}</p>`;
    }
    closeList(); closeTable(); if (inCode) html += `<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`;
    return html;
  }

  // Landing builder
  function landingDocument() {
    const name = $('#landingName').value.trim() || 'My Product';
    const desc = $('#landingDesc').value.trim() || '더 나은 경험을 만드는 서비스';
    const cta = $('#landingCta').value.trim() || '지금 시작하기';
    const color = $('#landingColor').value || '#63e6ff';
    const theme = $('#landingTheme').value;
    const centered = $('#landingLayout').value === 'centered';
    const selected = new Set($$('input[name="landingSection"]:checked').map(i => i.value));
    const dark = theme === 'dark';
    const colors = dark ? { bg:'#08111f', surface:'#101d33', text:'#f5f8ff', muted:'#9fb0cf' } : { bg:'#ffffff', surface:'#f5f7fb', text:'#15203a', muted:'#66738e' };
    const blocks = [];
    if (selected.has('nav')) blocks.push(`<header class="nav"><strong>${escapeHtml(name)}</strong><nav><a href="#features">기능</a><a href="#pricing">가격</a><a href="#faq">FAQ</a></nav><a class="btn" href="#cta">${escapeHtml(cta)}</a></header>`);
    if (selected.has('hero')) blocks.push(`<section class="hero ${centered ? 'centered' : ''}"><div><h1>${escapeHtml(name)}으로<br>더 빠르게 시작하세요.</h1><p>${escapeHtml(desc)}</p><div class="actions"><a class="btn" href="#cta">${escapeHtml(cta)}</a><a class="ghost" href="#features">기능 보기</a></div></div><div class="mock"><span>Product Preview</span><strong>${escapeHtml(name)}</strong><small>Fast · Simple · Focused</small></div></section>`);
    if (selected.has('logos')) blocks.push(`<section class="logos"><span>TRUSTED BY</span><b>ACME</b><b>NOVA</b><b>PIXEL</b><b>ORBIT</b></section>`);
    if (selected.has('features')) blocks.push(`<section id="features"><div class="section-title"><h2>핵심 기능</h2><p>사용자가 바로 이해할 수 있는 세 가지 가치를 보여주세요.</p></div><div class="grid three"><article><b>01</b><h3>빠른 시작</h3><p>설치와 복잡한 설정 없이 바로 시작합니다.</p></article><article><b>02</b><h3>단순한 흐름</h3><p>핵심 작업만 남겨 사용 시간을 줄입니다.</p></article><article><b>03</b><h3>쉬운 공유</h3><p>결과를 복사하거나 파일로 내보낼 수 있습니다.</p></article></div></section>`);
    if (selected.has('stats')) blocks.push(`<section class="stats"><div><strong>99.9%</strong><span>Availability</span></div><div><strong>3×</strong><span>Faster workflow</span></div><div><strong>24/7</strong><span>Always ready</span></div></section>`);
    if (selected.has('testimonials')) blocks.push(`<section><div class="section-title"><h2>사용자 후기</h2></div><div class="grid two"><blockquote>“작업 단계가 줄어서 훨씬 빠르게 끝낼 수 있었습니다.”<footer>— Product User</footer></blockquote><blockquote>“기능이 단순하고 바로 이해되어 팀에 적용하기 좋았습니다.”<footer>— Team Lead</footer></blockquote></div></section>`);
    if (selected.has('pricing')) blocks.push(`<section id="pricing"><div class="section-title"><h2>요금제</h2><p>처음에는 단순한 가격 구조가 이해하기 쉽습니다.</p></div><div class="grid three pricing"><article><h3>Free</h3><strong>₩0</strong><p>개인 테스트와 가벼운 사용</p></article><article class="featured"><h3>Pro</h3><strong>₩9,900</strong><p>반복 사용과 고급 기능</p><a class="btn" href="#cta">시작하기</a></article><article><h3>Team</h3><strong>문의</strong><p>팀 공유와 관리 기능</p></article></div></section>`);
    if (selected.has('faq')) blocks.push(`<section id="faq"><div class="section-title"><h2>자주 묻는 질문</h2></div><details><summary>어떻게 시작하나요?</summary><p>첫 번째 CTA를 누른 뒤 핵심 작업을 바로 시작하도록 연결하세요.</p></details><details><summary>데이터는 안전한가요?</summary><p>실제 서비스 정책에 맞게 저장·처리 방식을 명확히 안내하세요.</p></details><details><summary>모바일에서도 사용할 수 있나요?</summary><p>반응형 레이아웃을 적용해 모바일과 데스크톱에서 모두 사용할 수 있습니다.</p></details></section>`);
    if (selected.has('cta')) blocks.push(`<section id="cta" class="cta"><h2>${escapeHtml(name)}을 지금 시작해보세요.</h2><p>${escapeHtml(desc)}</p><a class="btn" href="#">${escapeHtml(cta)}</a></section>`);
    if (selected.has('footer')) blocks.push(`<footer class="footer"><strong>${escapeHtml(name)}</strong><span>© ${new Date().getFullYear()} ${escapeHtml(name)}. All rights reserved.</span></footer>`);
    return `<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${escapeHtml(name)}</title>\n<style>\n:root{--bg:${colors.bg};--surface:${colors.surface};--text:${colors.text};--muted:${colors.muted};--accent:${color};--max:1080px}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:Inter,Pretendard,system-ui,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}a{color:inherit;text-decoration:none}.nav{height:72px;max-width:var(--max);margin:auto;padding:0 20px;display:flex;align-items:center;gap:28px}.nav nav{display:flex;gap:22px;margin-left:auto;color:var(--muted)}.btn,.ghost{display:inline-block;padding:11px 16px;border-radius:11px;font-weight:800}.btn{background:var(--accent);color:#06111d}.ghost{border:1px solid color-mix(in srgb,var(--muted) 30%,transparent)}section{max-width:var(--max);margin:auto;padding:88px 20px}.hero{min-height:620px;display:grid;grid-template-columns:1.08fr .92fr;align-items:center;gap:54px}.hero.centered{display:block;text-align:center;min-height:auto;max-width:820px}.hero h1{font-size:clamp(46px,7vw,78px);line-height:1.02;letter-spacing:-.055em;margin:0}.hero p,.section-title p{color:var(--muted);font-size:18px}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:28px}.centered .actions{justify-content:center}.mock{min-height:340px;border-radius:28px;background:linear-gradient(145deg,var(--surface),color-mix(in srgb,var(--accent) 18%,var(--surface)));border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 30px 90px rgba(0,0,0,.18)}.mock strong{font-size:34px}.mock span,.mock small{color:var(--muted)}.logos{padding:28px 20px;display:flex;justify-content:space-between;gap:24px;align-items:center;color:var(--muted);border-block:1px solid color-mix(in srgb,var(--muted) 18%,transparent)}.section-title{max-width:680px;margin-bottom:28px}.section-title h2{font-size:40px;letter-spacing:-.04em;margin:0}.grid{display:grid;gap:14px}.grid.three{grid-template-columns:repeat(3,1fr)}.grid.two{grid-template-columns:repeat(2,1fr)}article,blockquote,details{background:var(--surface);border:1px solid color-mix(in srgb,var(--muted) 20%,transparent);border-radius:18px;padding:22px;margin:0}article b{color:var(--accent)}article h3{font-size:22px}article p,blockquote footer,details p{color:var(--muted)}.stats{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;padding-block:50px}.stats strong{display:block;font-size:42px}.stats span{color:var(--muted)}.pricing article strong{font-size:32px}.pricing .featured{border-color:var(--accent);transform:translateY(-8px)}details{margin-bottom:10px}summary{cursor:pointer;font-weight:800}.cta{text-align:center;background:color-mix(in srgb,var(--accent) 10%,var(--surface));border-radius:28px;margin-block:60px}.cta h2{font-size:42px;margin:0}.footer{max-width:var(--max);margin:auto;padding:32px 20px;border-top:1px solid color-mix(in srgb,var(--muted) 18%,transparent);display:flex;justify-content:space-between;color:var(--muted)}@media(max-width:760px){.nav nav{display:none}.hero{grid-template-columns:1fr;min-height:auto}.grid.three,.grid.two,.stats{grid-template-columns:1fr}.logos{overflow:auto}.footer{flex-direction:column;gap:8px}}\n</style>\n</head>\n<body>\n${blocks.join('\n')}\n</body>\n</html>`;
  }
  function generateLanding() {
    const output = landingDocument(); $('#landingOutput').value = output; $('#landingCodeInfo').textContent = formatBytes(bytes(output));
    $('#landingPreview').srcdoc = output;
  }
  ['landingName','landingDesc','landingCta','landingTheme','landingLayout','landingColor'].forEach(id => $('#' + id).addEventListener('input', generateLanding));
  $$('input[name="landingSection"]').forEach(el => el.addEventListener('change', generateLanding));
  $('#generateLanding').addEventListener('click', () => { generateLanding(); toast('랜딩페이지를 생성했습니다.'); });
  $('#downloadLanding').addEventListener('click', () => downloadText('landing-page.html', $('#landingOutput').value, 'text/html;charset=utf-8'));

  // README generator
  function generateReadme() {
    const name = $('#readmeName').value.trim() || 'My Project';
    const desc = $('#readmeDesc').value.trim();
    const repo = $('#readmeRepo').value.trim();
    const features = $('#readmeFeatures').value.split('\n').map(v=>v.trim()).filter(Boolean);
    const stack = $('#readmeStack').value.split(',').map(v=>v.trim()).filter(Boolean);
    const license = $('#readmeLicense').value;
    const sections = [];
    sections.push(`# ${name}\n\n${desc}`);
    if ($('#readmeBadges').checked) {
      const badges = [`![Static](https://img.shields.io/badge/type-static-5c4be8)`, `![GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-222)`];
      if (license !== 'Private') badges.push(`![License](https://img.shields.io/badge/license-${encodeURIComponent(license)}-087fa0)`);
      sections.push(badges.join(' '));
    }
    if ($('#readmeToc').checked) sections.push(`## 목차\n\n- [주요 기능](#-주요-기능)\n- [기술 스택](#-기술-스택)\n- [빠른 시작](#-빠른-시작)\n- [사용 방법](#-사용-방법)${$('#readmeDeploy').checked ? '\n- [배포](#-배포)' : ''}${$('#readmeStructure').checked ? '\n- [프로젝트 구조](#-프로젝트-구조)' : ''}`);
    sections.push(`## ✨ 주요 기능\n\n${features.map(v=>`- ${v}`).join('\n') || '- 핵심 기능을 입력하세요.'}`);
    sections.push(`## 🧰 기술 스택\n\n${stack.map(v=>`- ${v}`).join('\n') || '- 기술 스택을 입력하세요.'}`);
    sections.push(`## 🚀 빠른 시작\n\n\`\`\`bash\n${$('#readmeInstall').value.trim()}\n\`\`\``);
    sections.push(`## 📘 사용 방법\n\n${$('#readmeUsage').value.trim()}`);
    if ($('#readmeDeploy').checked) sections.push(`## 🌐 배포\n\nGitHub Pages를 사용하는 경우 저장소의 **Settings → Pages**에서 배포 소스를 설정하거나 포함된 Actions workflow를 사용할 수 있습니다.${repo ? `\n\nRepository: ${repo}` : ''}`);
    if ($('#readmeStructure').checked) sections.push(`## 📁 프로젝트 구조\n\n\`\`\`text\n.\n├── index.html\n├── styles.css\n├── app.js\n├── README.md\n└── docs/\n\`\`\``);
    if ($('#readmeContrib').checked) sections.push(`## 🤝 기여\n\nIssue 또는 Pull Request로 개선 의견을 남겨주세요.`);
    sections.push(`## 📄 라이선스\n\n${license === 'Private' ? 'Private project' : `${license} License`}`);
    const out = sections.join('\n\n');
    $('#readmeOutput').value = out; $('#readmePreview').innerHTML = markdownToHtml(out);
    $('#readmeStats').textContent = `${out.split(/\s+/).filter(Boolean).length}단어 · ${formatBytes(bytes(out))}`;
  }
  ['readmeName','readmeRepo','readmeDesc','readmeFeatures','readmeStack','readmeLicense','readmeInstall','readmeUsage','readmeBadges','readmeToc','readmeStructure','readmeContrib','readmeDeploy'].forEach(id => $('#' + id).addEventListener('input', generateReadme));
  $('#generateReadme').addEventListener('click', () => { generateReadme(); toast('README를 생성했습니다.'); });
  $('#downloadReadme').addEventListener('click', () => downloadText('README.md', $('#readmeOutput').value, 'text/markdown;charset=utf-8'));

  // Markdown editor
  function renderMarkdown() {
    const value = $('#markdownInput').value; $('#markdownPreview').innerHTML = markdownToHtml(value);
    const words = value.trim() ? value.trim().split(/\s+/).length : 0; const lines = value.split('\n').length; const reading = Math.max(1, Math.ceil(words / 250));
    $('#markdownCount').textContent = `${value.length.toLocaleString()}자`;
    $('#markdownStats').innerHTML = `<span>${words.toLocaleString()} 단어</span><span>${lines} 줄</span><span>약 ${reading}분 읽기</span><span>${formatBytes(bytes(value))}</span>`;
  }
  function insertMarkdown(kind) {
    const ta = $('#markdownInput'), start = ta.selectionStart, end = ta.selectionEnd, selected = ta.value.slice(start,end) || '텍스트';
    const templates = {
      h1:`# ${selected}`, h2:`## ${selected}`, bold:`**${selected}**`, italic:`*${selected}*`, code:`\`${selected}\``, link:`[${selected}](https://example.com)`, quote:`> ${selected}`, list:`- ${selected}`, task:`- [ ] ${selected}`,
      table:`| 항목 | 값 |\n| --- | --- |\n| 예시 | 123 |`
    };
    const text = templates[kind]; if (!text) return;
    ta.setRangeText(text, start, end, 'end'); ta.focus(); renderMarkdown();
  }
  $('#markdownInput').addEventListener('input', renderMarkdown);
  $('#markdownToolbar').addEventListener('click', (e) => { const btn=e.target.closest('[data-md]'); if(btn) insertMarkdown(btn.dataset.md); });
  $('#copyMarkdownHtml').addEventListener('click', () => copyText(markdownToHtml($('#markdownInput').value)));
  $('#downloadMarkdown').addEventListener('click', () => downloadText('document.md', $('#markdownInput').value, 'text/markdown;charset=utf-8'));
  $('#downloadMarkdownHtml').addEventListener('click', () => downloadText('document.html', `<!doctype html><meta charset="utf-8"><body>${markdownToHtml($('#markdownInput').value)}</body>`, 'text/html;charset=utf-8'));

  // JSON Studio
  function primitiveSpan(value) {
    const t = value === null ? 'null' : typeof value; const text = typeof value === 'string' ? `"${value}"` : String(value);
    return `<span class="${t}">${escapeHtml(text)}</span>`;
  }
  function treeNode(value, key = null) {
    const keyHtml = key === null ? '' : `<span class="key">${escapeHtml(key)}</span>: `;
    if (value && typeof value === 'object') {
      const entries = Array.isArray(value) ? value.map((v,i)=>[i,v]) : Object.entries(value); const label = Array.isArray(value) ? `Array(${entries.length})` : `Object(${entries.length})`;
      return `<details open data-searchable="${escapeHtml(`${key ?? ''} ${JSON.stringify(value)}`)}"><summary>${keyHtml}${label}</summary>${entries.map(([k,v])=>treeNode(v,String(k))).join('')}</details>`;
    }
    return `<div style="margin-left:14px;padding:3px 0" data-searchable="${escapeHtml(`${key ?? ''} ${String(value)}`)}">${keyHtml}${primitiveSpan(value)}</div>`;
  }
  function jsonMetrics(data) {
    let nodes=0, keys=0, arrays=0, maxDepth=0;
    const walk=(v,d)=>{nodes++; maxDepth=Math.max(maxDepth,d); if(Array.isArray(v)){arrays++; v.forEach(x=>walk(x,d+1));} else if(v&&typeof v==='object'){const entries=Object.entries(v); keys+=entries.length; entries.forEach(([,x])=>walk(x,d+1));}}; walk(data,0); return {nodes,keys,arrays,maxDepth};
  }
  function renderJsonTree() {
    const parsed = parseJson($('#jsonInput').value), status = $('#jsonStatus');
    if (!parsed.ok) { $('#jsonTree').innerHTML = `<p class="diff-removed">${escapeHtml(parsed.error.message)}</p>`; status.textContent='오류'; status.className='status error'; $('#jsonStats').innerHTML=''; return; }
    $('#jsonTree').innerHTML = treeNode(parsed.data); status.textContent='유효함'; status.className='status success'; filterJsonTree();
    const m=jsonMetrics(parsed.data); $('#jsonStats').innerHTML = [['노드',m.nodes],['키',m.keys],['배열',m.arrays],['최대 깊이',m.maxDepth]].map(([l,v])=>`<div class="kpi-card"><span>${l}</span><strong>${v}</strong></div>`).join('');
  }
  function filterJsonTree(){const q=$('#jsonSearch').value.trim().toLowerCase(); $$('[data-searchable]',$('#jsonTree')).forEach(el=>{const ok=!q||el.dataset.searchable.toLowerCase().includes(q);el.style.display=ok?'':'none';if(ok&&q&&el.tagName==='DETAILS')el.open=true;});}
  function deepSort(v){if(Array.isArray(v))return v.map(deepSort);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort((a,b)=>a.localeCompare(b)).map(k=>[k,deepSort(v[k])]));return v;}
  function getJsonPath(data, path){
    const raw=path.trim().replace(/^\$\.?/,''); if(!raw)return data;
    const parts=[]; raw.replace(/\[(?:"([^"]+)"|'([^']+)'|(\d+))\]|([^.\[\]]+)/g,(_,a,b,c,d)=>{parts.push(a??b??c??d);return _;});
    let cur=data; for(const p of parts){if(cur==null || !(p in Object(cur))) throw new Error(`경로를 찾을 수 없습니다: ${p}`); cur=cur[p];} return cur;
  }
  $('#jsonInput').addEventListener('input', renderJsonTree); $('#jsonSearch').addEventListener('input', filterJsonTree);
  $('#jsonFormat').addEventListener('click',()=>{const p=parseJson($('#jsonInput').value);if(p.ok)$('#jsonInput').value=JSON.stringify(p.data,null,2);renderJsonTree();});
  $('#jsonMinify').addEventListener('click',()=>{const p=parseJson($('#jsonInput').value);if(p.ok)$('#jsonInput').value=JSON.stringify(p.data);renderJsonTree();});
  $('#jsonSort').addEventListener('click',()=>{const p=parseJson($('#jsonInput').value);if(p.ok)$('#jsonInput').value=JSON.stringify(deepSort(p.data),null,2);renderJsonTree();});
  $('#jsonDownload').addEventListener('click',()=>{const p=parseJson($('#jsonInput').value);if(!p.ok)return toast('유효한 JSON이 아닙니다.');downloadText('data.json',JSON.stringify(p.data,null,2),'application/json;charset=utf-8');});
  $('#jsonPathRun').addEventListener('click',()=>{const p=parseJson($('#jsonInput').value);if(!p.ok)return;try{const v=getJsonPath(p.data,$('#jsonPath').value);$('#jsonPathOutput').textContent=typeof v==='string'?v:JSON.stringify(v,null,2);}catch(e){$('#jsonPathOutput').textContent=e.message;}});

  // JSON Diff + patch
  function diffJson(a,b,path='$',rows=[]){
    const aObj=a&&typeof a==='object', bObj=b&&typeof b==='object';
    if(aObj&&bObj&&!Array.isArray(a)&&!Array.isArray(b)){const keys=new Set([...Object.keys(a),...Object.keys(b)]);keys.forEach(k=>{if(!(k in a))rows.push({status:'added',path:`${path}.${k}`,a:undefined,b:b[k]});else if(!(k in b))rows.push({status:'removed',path:`${path}.${k}`,a:a[k],b:undefined});else diffJson(a[k],b[k],`${path}.${k}`,rows);});return rows;}
    if(Array.isArray(a)&&Array.isArray(b)){const n=Math.max(a.length,b.length);for(let i=0;i<n;i++){if(i>=a.length)rows.push({status:'added',path:`${path}[${i}]`,a:undefined,b:b[i]});else if(i>=b.length)rows.push({status:'removed',path:`${path}[${i}]`,a:a[i],b:undefined});else diffJson(a[i],b[i],`${path}[${i}]`,rows);}return rows;}
    if(JSON.stringify(a)!==JSON.stringify(b))rows.push({status:'changed',path,a,b}); return rows;
  }
  const valueCell=v=>v===undefined?'—':escapeHtml(typeof v==='string'?v:JSON.stringify(v));
  const patchPath=(path)=>path.replace(/^\$/,'').replace(/\.([^.[\]]+)/g,'/$1').replace(/\[(\d+)\]/g,'/$1');
  let lastPatch=[];
  function runJsonDiff(){
    const a=parseJson($('#diffA').value),b=parseJson($('#diffB').value);if(!a.ok||!b.ok)return toast('두 입력 모두 유효한 JSON이어야 합니다.');
    const rows=diffJson(a.data,b.data),labels={added:'추가',removed:'삭제',changed:'변경'};
    $('#diffTable').innerHTML=rows.length?rows.map(r=>`<tr><td class="diff-${r.status}">${labels[r.status]}</td><td><code>${escapeHtml(r.path)}</code></td><td>${valueCell(r.a)}</td><td>${valueCell(r.b)}</td></tr>`).join(''):'<tr><td colspan="4">차이가 없습니다.</td></tr>';
    const counts=rows.reduce((m,r)=>(m[r.status]=(m[r.status]||0)+1,m),{});$('#diffSummary').textContent=`변경 ${counts.changed||0} · 추가 ${counts.added||0} · 삭제 ${counts.removed||0}`;
    lastPatch=rows.map(r=>r.status==='added'?{op:'add',path:patchPath(r.path),value:r.b}:r.status==='removed'?{op:'remove',path:patchPath(r.path)}:{op:'replace',path:patchPath(r.path),value:r.b});$('#diffPatch').value=JSON.stringify(lastPatch,null,2);
  }
  $('#runDiff').addEventListener('click',runJsonDiff); $('#swapDiff').addEventListener('click',()=>{const a=$('#diffA').value;$('#diffA').value=$('#diffB').value;$('#diffB').value=a;runJsonDiff();}); $('#copyPatch').addEventListener('click',()=>copyText(JSON.stringify(lastPatch,null,2)));

  // CSV helpers
  function detectDelimiter(text){const first=(text.split(/\r?\n/).find(Boolean)||'');const options=[',',';','\t'];return options.map(d=>[d,(first.split(d).length-1)]).sort((a,b)=>b[1]-a[1])[0][0];}
  function parseCSV(text,delimiter='auto'){
    const delim=delimiter==='auto'?detectDelimiter(text):delimiter==='tab'?'\t':delimiter; const rows=[];let row=[],cell='',quote=false;
    for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quote&&n==='"'){cell+='"';i++;}else if(c==='"')quote=!quote;else if(c===delim&&!quote){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quote){if(c==='\r'&&n==='\n')i++;row.push(cell);cell='';if(row.some(v=>v!==''))rows.push(row);row=[];}else cell+=c;}
    row.push(cell);if(row.some(v=>v!==''))rows.push(row);if(!rows.length)return{headers:[],data:[],delimiter:delim};
    const headers=rows[0].map((h,i)=>h.trim()||`column_${i+1}`);const data=rows.slice(1).map(r=>Object.fromEntries(headers.map((h,i)=>[h,(r[i]??'').trim()])));return{headers,data,delimiter:delim};
  }
  function numericColumns(headers,data){return headers.filter(h=>{const vals=data.map(r=>r[h]).filter(v=>String(v).trim()!=='');return vals.length&&vals.filter(v=>Number.isFinite(numberValue(v))).length/vals.length>=.9;});}
  function toCSV(headers,data){
    const enc=(v)=>{const s=String(v??'');return /[",\n\r]/.test(s)?`"${s.replaceAll('"','""')}"`:s;}; return [headers.map(enc).join(','),...data.map(r=>headers.map(h=>enc(r[h])).join(','))].join('\n');
  }
  function renderChart(canvas,labels,values,type='bar'){
    const ratio=window.devicePixelRatio||1,cssW=canvas.clientWidth||600,cssH=Number(canvas.getAttribute('height'))||250; canvas.width=cssW*ratio;canvas.height=cssH*ratio;const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,cssW,cssH);if(!values.length)return;
    const style=getComputedStyle(document.documentElement),text=style.getPropertyValue('--muted').trim(),line=style.getPropertyValue('--line').trim(),p1=style.getPropertyValue('--primary').trim(),p2=style.getPropertyValue('--primary-2').trim();
    if(type==='donut'){const total=values.reduce((a,b)=>a+Math.max(0,b),0)||1,cx=cssW/2,cy=cssH/2,r=Math.min(cssW,cssH)*.32;let angle=-Math.PI/2;values.slice(0,10).forEach((v,i)=>{const part=Math.max(0,v)/total*Math.PI*2;ctx.beginPath();ctx.arc(cx,cy,r,angle,angle+part);ctx.arc(cx,cy,r*.58,angle+part,angle,true);ctx.closePath();ctx.fillStyle=i%2?p2:p1;ctx.globalAlpha=.55+((i%5)*.09);ctx.fill();angle+=part;});ctx.globalAlpha=1;ctx.fillStyle=text;ctx.textAlign='center';ctx.font='12px system-ui';ctx.fillText(`${values.length} groups`,cx,cy+4);return;}
    const pad={l:46,r:14,t:14,b:42},w=cssW-pad.l-pad.r,h=cssH-pad.t-pad.b;let min=Math.min(0,...values),max=Math.max(...values,1);if(max===min)max=min+1;ctx.font='11px system-ui';ctx.fillStyle=text;ctx.strokeStyle=line;ctx.lineWidth=1;ctx.textAlign='left';for(let i=0;i<=4;i++){const y=pad.t+h-h*i/4;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(cssW-pad.r,y);ctx.stroke();const val=min+(max-min)*i/4;ctx.fillText(Math.round(val).toLocaleString(),4,y+4);}const count=Math.min(values.length,18),step=w/count;
    if(type==='line'){ctx.beginPath();values.slice(0,count).forEach((v,i)=>{const x=pad.l+i*step+step/2,y=pad.t+h-(v-min)/(max-min)*h;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.strokeStyle=p1;ctx.lineWidth=3;ctx.stroke();values.slice(0,count).forEach((v,i)=>{const x=pad.l+i*step+step/2,y=pad.t+h-(v-min)/(max-min)*h;ctx.fillStyle=p2;ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();});}else{const grad=ctx.createLinearGradient(0,pad.t,0,pad.t+h);grad.addColorStop(0,p1);grad.addColorStop(1,p2);const barW=Math.max(7,step*.58);values.slice(0,count).forEach((v,i)=>{const bh=(v-min)/(max-min)*h,x=pad.l+i*step+(step-barW)/2,y=pad.t+h-bh;ctx.fillStyle=grad;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,barW,Math.max(1,bh),5);else ctx.rect(x,y,barW,Math.max(1,bh));ctx.fill();});}
    ctx.fillStyle=text;ctx.font='10px system-ui';ctx.textAlign='center';labels.slice(0,count).forEach((lab,i)=>ctx.fillText(String(lab??'').slice(0,10),pad.l+i*step+step/2,cssH-15));
  }
  const csvState={headers:[],data:[],filtered:[],numeric:[]};
  function analyzeCsvText(){
    const text=$('#csvInput').value.trim();if(!text)return toast('CSV 데이터를 입력해주세요.');const parsed=parseCSV(text,$('#csvDelimiter').value);csvState.headers=parsed.headers;csvState.data=parsed.data;csvState.filtered=parsed.data;csvState.numeric=numericColumns(parsed.headers,parsed.data);renderCsvAll();
  }
  function renderCsvAll(){
    const {headers,data,numeric}=csvState;const missing=data.reduce((n,r)=>n+headers.filter(h=>String(r[h]??'')==='').length,0);const sigs=data.map(r=>JSON.stringify(headers.map(h=>r[h]))),duplicates=sigs.length-new Set(sigs).size;
    $('#csvKpis').innerHTML=[['행',data.length],['열',headers.length],['숫자 컬럼',numeric.length],['빈 셀',missing],['중복 행',duplicates]].map(([l,v])=>`<div class="kpi-card"><span>${l}</span><strong>${Number(v).toLocaleString()}</strong></div>`).join('');
    $('#csvStats').innerHTML=numeric.length?numeric.map(h=>{const vs=data.map(r=>numberValue(r[h])).filter(Number.isFinite);const avg=vs.reduce((a,b)=>a+b,0)/vs.length;return `<div class="stat-row"><b>${escapeHtml(h)}</b><span>평균 ${avg.toLocaleString(undefined,{maximumFractionDigits:2})}</span><span>중앙 ${median(vs).toLocaleString(undefined,{maximumFractionDigits:2})}</span><span>최소 ${Math.min(...vs).toLocaleString()}</span><span>최대 ${Math.max(...vs).toLocaleString()}</span></div>`;}).join(''):'<p class="muted">숫자 컬럼이 없습니다.</p>';
    const cats=headers.filter(h=>!numeric.includes(h));$('#csvCategoryStats').innerHTML=cats.length?cats.slice(0,6).map(h=>{const freq={};data.forEach(r=>{const k=r[h]||'(빈 값)';freq[k]=(freq[k]||0)+1;});const top=Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,3);return `<div class="stat-row"><b>${escapeHtml(h)}</b>${top.map(([k,v])=>`<span>${escapeHtml(k)} ${v}</span>`).join('')}</div>`;}).join(''):'<p class="muted">범주형 컬럼이 없습니다.</p>';
    $('#csvChartLabel').innerHTML=headers.map(h=>`<option>${escapeHtml(h)}</option>`).join('');$('#csvChartValue').innerHTML=numeric.map(h=>`<option>${escapeHtml(h)}</option>`).join('');if(cats[0])$('#csvChartLabel').value=cats[0];
    renderCsvTable();renderCsvChart();
  }
  function renderCsvTable(){const q=$('#csvTableSearch').value.trim().toLowerCase();csvState.filtered=!q?csvState.data:csvState.data.filter(r=>csvState.headers.some(h=>String(r[h]).toLowerCase().includes(q)));const preview=csvState.filtered.slice(0,100);$('#csvTable').innerHTML=`<thead><tr>${csvState.headers.map(h=>`<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${preview.map(r=>`<tr>${csvState.headers.map(h=>`<td>${escapeHtml(r[h])}</td>`).join('')}</tr>`).join('')}</tbody>`;$('#csvTableInfo').textContent=`${preview.length} / ${csvState.filtered.length}행`;}
  function renderCsvChart(){const lab=$('#csvChartLabel').value,val=$('#csvChartValue').value;if(!val)return renderChart($('#csvChart'),[],[]);const rows=csvState.data.slice(0,18);renderChart($('#csvChart'),rows.map((r,i)=>r[lab]||i+1),rows.map(r=>numberValue(r[val])||0),'bar');}
  $('#csvFile').addEventListener('change',(e)=>{const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{$('#csvInput').value=String(reader.result);analyzeCsvText();};reader.readAsText(file);});
  $('#loadCsvSample').addEventListener('click',()=>{$('#csvInput').value='month,revenue,orders,channel\n1월,1200,42,검색\n2월,1560,51,검색\n3월,1430,49,SNS\n4월,1890,63,추천\n5월,2100,71,검색\n6월,2380,77,SNS\n6월,2380,77,SNS\n7월,,80,추천';analyzeCsvText();});
  $('#analyzeCsv').addEventListener('click',analyzeCsvText);$('#csvTableSearch').addEventListener('input',renderCsvTable);$('#csvChartLabel').addEventListener('change',renderCsvChart);$('#csvChartValue').addEventListener('change',renderCsvChart);$('#downloadFilteredCsv').addEventListener('click',()=>{if(!csvState.filtered.length)return toast('저장할 CSV 데이터가 없습니다.');downloadText('filtered-data.csv','\ufeff'+toCSV(csvState.headers,csvState.filtered),'text/csv;charset=utf-8');});

  // Dashboard builder
  const dashboardState={headers:[],data:[],numeric:[]};
  function loadDashboardData(){const raw=$('#dashboardInput').value.trim();let headers,data;if(raw.startsWith('[')){const p=parseJson(raw);if(!p.ok||!Array.isArray(p.data))return toast('JSON 배열 형식을 확인해주세요.');data=p.data.filter(v=>v&&typeof v==='object');headers=[...new Set(data.flatMap(o=>Object.keys(o)))];}else({headers,data}=parseCSV(raw,'auto'));if(!data.length)return toast('표시할 데이터가 없습니다.');dashboardState.headers=headers;dashboardState.data=data;dashboardState.numeric=numericColumns(headers,data);const dims=headers.filter(h=>!dashboardState.numeric.includes(h));$('#dashboardDimension').innerHTML=(dims.length?dims:headers).map(h=>`<option>${escapeHtml(h)}</option>`).join('');$('#dashboardMetric').innerHTML=dashboardState.numeric.map(h=>`<option>${escapeHtml(h)}</option>`).join('');$('#dashboardMetric').disabled=!dashboardState.numeric.length;renderDashboard();}
  function aggregateDashboard(){const dim=$('#dashboardDimension').value,metric=$('#dashboardMetric').value,agg=$('#dashboardAgg').value;const groups=new Map();dashboardState.data.forEach(r=>{const k=String(r[dim]??'(빈 값)');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);});const labels=[],values=[];for(const [k,rows] of groups){labels.push(k);const vs=rows.map(r=>numberValue(r[metric])).filter(Number.isFinite);let v;if(agg==='count'||!metric)v=rows.length;else if(!vs.length)v=0;else if(agg==='sum')v=vs.reduce((a,b)=>a+b,0);else if(agg==='avg')v=vs.reduce((a,b)=>a+b,0)/vs.length;else if(agg==='max')v=Math.max(...vs);else v=Math.min(...vs);values.push(v);}return{labels,values,dim,metric,agg};}
  function renderDashboard(){if(!dashboardState.data.length)return;const a=aggregateDashboard();const allMetric=a.metric?dashboardState.data.map(r=>numberValue(r[a.metric])).filter(Number.isFinite):[];const total=allMetric.reduce((x,y)=>x+y,0),avg=allMetric.length?total/allMetric.length:0;$('#dashboardKpis').innerHTML=[['레코드',dashboardState.data.length],['그룹',a.labels.length],[`${a.metric||'레코드'} 합계`,a.metric?total.toLocaleString(undefined,{maximumFractionDigits:2}):dashboardState.data.length],[`${a.metric||'레코드'} 평균`,a.metric?avg.toLocaleString(undefined,{maximumFractionDigits:2}):'—']].map(([l,v])=>`<div class="kpi-card"><span>${escapeHtml(l)}</span><strong>${v}</strong></div>`).join('');const labelsMap={sum:'합계',avg:'평균',count:'개수',max:'최대',min:'최소'};$('#dashboardChartTitle').textContent=`${a.dim} × ${a.metric||'Count'} · ${labelsMap[a.agg]}`;$('#dashboardSummary').textContent=`${a.labels.length}개 그룹`;renderChart($('#dashboardChart'),a.labels,a.values,$('#dashboardChartType').value);}
  $('#loadDashboardData').addEventListener('click',loadDashboardData);$('#buildDashboard').addEventListener('click',renderDashboard);['dashboardDimension','dashboardMetric','dashboardAgg','dashboardChartType'].forEach(id=>$('#'+id).addEventListener('change',()=>dashboardState.data.length&&renderDashboard()));$('#downloadDashboardConfig').addEventListener('click',()=>{const cfg={dimension:$('#dashboardDimension').value,metric:$('#dashboardMetric').value,aggregation:$('#dashboardAgg').value,chart:$('#dashboardChartType').value};downloadText('dashboard-config.json',JSON.stringify(cfg,null,2),'application/json;charset=utf-8');});

  // Image Lab
  let sourceImage=null,sourceFile=null,sourceObjectUrl=null,processedUrl=null;
  $('#imageQuality').addEventListener('input',()=>$('#qualityOutput').textContent=`${$('#imageQuality').value}%`);
  $('#imageFile').addEventListener('change',(e)=>{const file=e.target.files[0];if(!file)return;sourceFile=file;if(sourceObjectUrl)URL.revokeObjectURL(sourceObjectUrl);sourceObjectUrl=URL.createObjectURL(file);const img=new Image();img.onload=()=>{sourceImage=img;$('#imageWidth').value=img.naturalWidth;$('#imageHeight').value=img.naturalHeight;$('#imagePreview').src=img.src;$('#imageInfo').textContent=`${img.naturalWidth}×${img.naturalHeight} · ${formatBytes(file.size)}`;$('#imageStats').innerHTML=`<span>원본 ${formatBytes(file.size)}</span><span>${file.type||'image'}</span>`;};img.src=sourceObjectUrl;});
  function syncRatio(from){if(!sourceImage||!$('#keepRatio').checked)return;if(from==='w')$('#imageHeight').value=Math.max(1,Math.round(Number($('#imageWidth').value)*sourceImage.naturalHeight/sourceImage.naturalWidth));else $('#imageWidth').value=Math.max(1,Math.round(Number($('#imageHeight').value)*sourceImage.naturalWidth/sourceImage.naturalHeight));}
  $('#imageWidth').addEventListener('input',()=>syncRatio('w'));$('#imageHeight').addEventListener('input',()=>syncRatio('h'));
  $('#imagePreset').addEventListener('change',()=>{if(!sourceImage)return;const v=$('#imagePreset').value;if(v==='original'){ $('#imageWidth').value=sourceImage.naturalWidth;$('#imageHeight').value=sourceImage.naturalHeight;return;}const max=Number(v),ratio=Math.min(1,max/Math.max(sourceImage.naturalWidth,sourceImage.naturalHeight));$('#imageWidth').value=Math.round(sourceImage.naturalWidth*ratio);$('#imageHeight').value=Math.round(sourceImage.naturalHeight*ratio);});
  $('#processImage').addEventListener('click',()=>{if(!sourceImage)return toast('먼저 이미지를 선택해주세요.');const w=Math.max(1,Number($('#imageWidth').value)||sourceImage.naturalWidth),h=Math.max(1,Number($('#imageHeight').value)||sourceImage.naturalHeight),rot=Number($('#imageRotate').value),swap=rot===90||rot===270;const canvas=document.createElement('canvas');canvas.width=swap?h:w;canvas.height=swap?w:h;const ctx=canvas.getContext('2d');const type=$('#imageFormat').value;if(type==='image/jpeg'){ctx.fillStyle=$('#imageBg').value;ctx.fillRect(0,0,canvas.width,canvas.height);}ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rot*Math.PI/180);ctx.scale($('#imageFlipX').checked?-1:1,$('#imageFlipY').checked?-1:1);ctx.drawImage(sourceImage,-w/2,-h/2,w,h);canvas.toBlob(blob=>{if(!blob)return toast('변환에 실패했습니다.');if(processedUrl)URL.revokeObjectURL(processedUrl);processedUrl=URL.createObjectURL(blob);$('#imagePreview').src=processedUrl;$('#imageInfo').textContent=`${canvas.width}×${canvas.height} · ${formatBytes(blob.size)}`;const saved=sourceFile?Math.round((1-blob.size/sourceFile.size)*100):0;$('#imageStats').innerHTML=`<span>원본 ${sourceFile?formatBytes(sourceFile.size):'—'}</span><span>결과 ${formatBytes(blob.size)}</span><span>${saved>=0?saved+'% 감소':Math.abs(saved)+'% 증가'}</span>`;const a=$('#downloadImage');a.href=processedUrl;a.download=`optimized-image.${type.split('/')[1]}`;a.classList.remove('hidden');toast('이미지 변환을 완료했습니다.');},type,Number($('#imageQuality').value)/100);});

  // Text Diff (LCS)
  function normalizeLine(s){let v=s;if($('#textDiffWhitespace').checked)v=v.replace(/\s+/g,' ').trim();if($('#textDiffCase').checked)v=v.toLowerCase();return v;}
  function lineDiff(aText,bText){const a=aText.replace(/\r/g,'').split('\n'),b=bText.replace(/\r/g,'').split('\n'),n=a.length,m=b.length,dp=Array.from({length:n+1},()=>new Uint32Array(m+1));for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=normalizeLine(a[i])===normalizeLine(b[j])?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);const out=[];let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&normalizeLine(a[i])===normalizeLine(b[j])){out.push({type:'same',text:a[i],a:i+1,b:j+1});i++;j++;}else if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j])){out.push({type:'add',text:b[j],a:'',b:j+1});j++;}else{out.push({type:'remove',text:a[i],a:i+1,b:''});i++;}}return out;}
  function runTextDiff(){const rows=lineDiff($('#textDiffA').value,$('#textDiffB').value),counts=rows.reduce((m,r)=>(m[r.type]=(m[r.type]||0)+1,m),{});$('#textDiffOutput').innerHTML=rows.map(r=>`<div class="diff-line ${r.type}"><span>${r.a||r.b}</span><span class="sign">${r.type==='add'?'+':r.type==='remove'?'-':' '}</span><code>${escapeHtml(r.text)||' '}</code></div>`).join('');$('#textDiffSummary').textContent=`추가 ${counts.add||0} · 삭제 ${counts.remove||0} · 동일 ${counts.same||0}`;$('#textDiffKpis').innerHTML=[['A 줄',$('#textDiffA').value.split('\n').length],['B 줄',$('#textDiffB').value.split('\n').length],['추가',counts.add||0],['삭제',counts.remove||0]].map(([l,v])=>`<div class="kpi-card"><span>${l}</span><strong>${v}</strong></div>`).join('');}
  $('#runTextDiff').addEventListener('click',runTextDiff);

  // CSV <-> JSON Converter
  function runConverter(){const mode=$('#converterMode').value,input=$('#converterInput').value;if(mode==='csv-json'){const p=parseCSV(input,'auto');$('#converterOutput').value=JSON.stringify(p.data,null,$('#converterPretty').checked?2:0);}else{const p=parseJson(input);if(!p.ok||!Array.isArray(p.data))return toast('JSON 배열을 입력해주세요.');const data=p.data.filter(v=>v&&typeof v==='object'),headers=[...new Set(data.flatMap(o=>Object.keys(o)))];$('#converterOutput').value=toCSV(headers,data);}}
  $('#runConverter').addEventListener('click',runConverter);$('#converterMode').addEventListener('change',()=>{const mode=$('#converterMode').value;if(mode==='csv-json')$('#converterInput').value='name,score,active\nAlice,92,true\nBob,84,false';else $('#converterInput').value='[\n  {"name":"Alice","score":92,"active":true},\n  {"name":"Bob","score":84,"active":false}\n]';$('#converterOutput').value='';});$('#converterSample').addEventListener('click',()=>$('#converterMode').dispatchEvent(new Event('change')));$('#downloadConverter').addEventListener('click',()=>{if(!$('#converterOutput').value)runConverter();const json=$('#converterMode').value==='csv-json';downloadText(json?'converted.json':'converted.csv',$('#converterOutput').value,json?'application/json;charset=utf-8':'text/csv;charset=utf-8');});

  // SEO inspector
  function auditItem(ok,label,detail,warn=false){return `<div class="audit-item ${ok?'good':warn?'warn':'bad'}"><span class="audit-icon">${ok?'✓':warn?'!':'×'}</span><div><strong>${escapeHtml(label)}</strong><br><small>${escapeHtml(detail)}</small></div></div>`;}
  function runSeoAudit(){
    const doc=new DOMParser().parseFromString($('#seoInput').value,'text/html');const checks=[];let score=100;
    const title=doc.querySelector('title')?.textContent.trim()||'';const desc=doc.querySelector('meta[name="description"]')?.content.trim()||'';const h1=doc.querySelectorAll('h1');const canonical=doc.querySelector('link[rel="canonical"]')?.href||'';const viewport=doc.querySelector('meta[name="viewport"]')?.content||'';const ogTitle=doc.querySelector('meta[property="og:title"]')?.content||'';const ogDesc=doc.querySelector('meta[property="og:description"]')?.content||'';const lang=doc.documentElement.getAttribute('lang')||'';const imgs=[...doc.querySelectorAll('img')],missingAlt=imgs.filter(img=>!img.hasAttribute('alt')||!img.getAttribute('alt').trim()).length;
    const add=(ok,label,detail,penalty=10,warn=false)=>{checks.push(auditItem(ok,label,detail,warn));if(!ok)score-=penalty;};
    add(!!title,'Title',title?`${title.length}자 · ${title}`:'title 태그가 없습니다.',15,title&&!(title.length>=20&&title.length<=65)); if(title&&!(title.length>=20&&title.length<=65))score-=3;
    add(!!desc,'Meta description',desc?`${desc.length}자 · ${desc}`:'description이 없습니다.',15,desc&&!(desc.length>=50&&desc.length<=170)); if(desc&&!(desc.length>=50&&desc.length<=170))score-=3;
    add(h1.length===1,'H1',`${h1.length}개 발견${h1[0]?` · ${h1[0].textContent.trim()}`:''}`,12,h1.length>1);
    add(!!viewport,'Viewport',viewport||'모바일 viewport가 없습니다.',8);
    add(!!canonical,'Canonical',canonical||'canonical URL이 없습니다.',8);
    add(!!ogTitle,'Open Graph title',ogTitle||'og:title이 없습니다.',8); add(!!ogDesc,'Open Graph description',ogDesc||'og:description이 없습니다.',6);
    add(!!lang,'HTML lang',lang||'lang 속성이 없습니다.',6); add(missingAlt===0,'Image ALT',imgs.length?`${imgs.length}개 이미지 중 누락 ${missingAlt}개`:'이미지가 없습니다.',10,missingAlt>0&&missingAlt<imgs.length);
    score=Math.max(0,Math.min(100,score));$('#seoChecks').innerHTML=checks.join('');$('#seoScore').textContent=score;$('#seoScore').style.borderColor=score>=85?'var(--success)':score>=65?'var(--warning)':'var(--danger)';const badge=$('#seoScoreBadge');badge.textContent=`${score}점`;badge.className=`status ${score>=85?'success':score>=65?'neutral':'error'}`;
  }
  $('#runSeoAudit').addEventListener('click',runSeoAudit);$('#loadSeoSample').addEventListener('click',()=>{runSeoAudit();});$('#generateMeta').addEventListener('click',()=>{const title=$('#metaTitle').value.trim(),desc=$('#metaDescription').value.trim(),url=$('#metaUrl').value.trim(),img=$('#metaImage').value.trim();$('#metaOutput').value=[title&&`<title>${escapeHtml(title)}</title>`,desc&&`<meta name="description" content="${escapeHtml(desc)}">`,url&&`<link rel="canonical" href="${escapeHtml(url)}">`,title&&`<meta property="og:title" content="${escapeHtml(title)}">`,desc&&`<meta property="og:description" content="${escapeHtml(desc)}">`,url&&`<meta property="og:url" content="${escapeHtml(url)}">`,img&&`<meta property="og:image" content="${escapeHtml(img)}">`].filter(Boolean).join('\n');});

  // Color + WCAG
  function hexToRgb(hex){const h=hex.replace('#','');return{r:parseInt(h.slice(0,2),16),g:parseInt(h.slice(2,4),16),b:parseInt(h.slice(4,6),16)};}
  function rgbToHsl({r,g,b}){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0,l=(max+min)/2;if(max!==min){const d=max-min;s=l>.5?d/(2-max-min):d/(max+min);switch(max){case r:h=(g-b)/d+(g<b?6:0);break;case g:h=(b-r)/d+2;break;default:h=(r-g)/d+4;}h/=6;}return{h:Math.round(h*360),s:Math.round(s*100),l:Math.round(l*100)};}
  function luminance(hex){const {r,g,b}=hexToRgb(hex);const c=[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*c[0]+.7152*c[1]+.0722*c[2];}
  function contrast(a,b){const l1=luminance(a),l2=luminance(b);return(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);}
  function mixHex(hex,target,t){const a=hexToRgb(hex),b=hexToRgb(target);const f=(x,y)=>Math.round(x+(y-x)*t).toString(16).padStart(2,'0');return`#${f(a.r,b.r)}${f(a.g,b.g)}${f(a.b,b.b)}`;}
  function analyzeColors(){const fg=$('#colorFg').value,bg=$('#colorBg').value,ratio=contrast(fg,bg),rgb=hexToRgb(fg),hsl=rgbToHsl(rgb);$('#contrastPreview').style.color=fg;$('#contrastPreview').style.background=bg;$('#contrastRatio').textContent=`${ratio.toFixed(2)} : 1`;const checks=[['일반 텍스트 AA',ratio>=4.5,'4.5:1 이상'],['큰 텍스트 AA',ratio>=3,'3:1 이상'],['일반 텍스트 AAA',ratio>=7,'7:1 이상'],['큰 텍스트 AAA',ratio>=4.5,'4.5:1 이상']];$('#wcagResults').innerHTML=checks.map(([l,ok,d])=>auditItem(ok,l,d,0)).join('');$('#colorValues').textContent=`HEX  ${fg.toUpperCase()}\nRGB  rgb(${rgb.r}, ${rgb.g}, ${rgb.b})\nHSL  hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)\n대비 ${ratio.toFixed(2)}:1`;const shades=[['#000000',.7],['#000000',.45],['#000000',.2],[fg,0],['#ffffff',.2],['#ffffff',.45],['#ffffff',.7]].map(([t,a],i)=>i===3?fg:mixHex(fg,t,a));$('#colorPalette').innerHTML=shades.map(c=>`<button type="button" style="background:${c}" data-color="${c}" title="${c}"><span>${c}</span></button>`).join('');}
  $('#analyzeColor').addEventListener('click',analyzeColors);['colorFg','colorBg'].forEach(id=>$('#'+id).addEventListener('input',analyzeColors));$('#swapColors').addEventListener('click',()=>{const a=$('#colorFg').value;$('#colorFg').value=$('#colorBg').value;$('#colorBg').value=a;analyzeColors();});$('#colorPalette').addEventListener('click',e=>{const b=e.target.closest('[data-color]');if(b)copyText(b.dataset.color);});

  // JWT + Hash + Token
  function base64UrlDecode(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return decodeURIComponent([...atob(s)].map(c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join(''));}
  $('#decodeJwt').addEventListener('click',()=>{try{const parts=$('#jwtInput').value.trim().split('.');if(parts.length<2)throw new Error('JWT는 header.payload.signature 형식이어야 합니다.');const header=JSON.parse(base64UrlDecode(parts[0])),payload=JSON.parse(base64UrlDecode(parts[1]));let info='';if(payload.exp){const d=new Date(payload.exp*1000);info=`\n\n만료: ${d.toLocaleString()} (${d>Date.now()?'유효 시간 범위':'만료됨'})`; }$('#jwtOutput').textContent=`HEADER\n${JSON.stringify(header,null,2)}\n\nPAYLOAD\n${JSON.stringify(payload,null,2)}${info}`;}catch(e){$('#jwtOutput').textContent=`디코드 오류: ${e.message}`;}});
  function sha256Fallback(text){
    const bytes=new TextEncoder().encode(text), bitLen=bytes.length*8, total=Math.ceil((bytes.length+1+8)/64)*64, buf=new Uint8Array(total);buf.set(bytes);buf[bytes.length]=0x80;const view=new DataView(buf.buffer);view.setUint32(total-8,Math.floor(bitLen/4294967296));view.setUint32(total-4,bitLen>>>0);
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let off=0;off<total;off+=64){const w=new Uint32Array(64);for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4);for(let i=16;i<64;i++){const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}let[a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^((~e)&g),t1=(h+S1+ch+K[i]+w[i])>>>0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}H=[(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];}
    return H.map(v=>v.toString(16).padStart(8,'0')).join('');
  }
  $('#makeHash').addEventListener('click',async()=>{const text=$('#hashInput').value;try{if(globalThis.crypto?.subtle){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));$('#hashOutput').textContent=[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');}else $('#hashOutput').textContent=sha256Fallback(text);}catch{$('#hashOutput').textContent=sha256Fallback(text);}});
  $('#makeToken').addEventListener('click',()=>{const len=Math.max(8,Math.min(256,Number($('#tokenLength').value)||32)),chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'+($('#tokenSymbols').checked?'_-!@#$%^&*':'');const arr=new Uint32Array(len);crypto.getRandomValues(arr);$('#tokenOutput').textContent=[...arr].map(v=>chars[v%chars.length]).join('');});

  // Devbox
  $('#base64Encode').addEventListener('click',()=>{try{$('#base64Output').textContent=btoa(unescape(encodeURIComponent($('#base64Input').value)));}catch(e){$('#base64Output').textContent=e.message;}});
  $('#base64Decode').addEventListener('click',()=>{try{$('#base64Output').textContent=decodeURIComponent(escape(atob($('#base64Input').value.trim())));}catch{$('#base64Output').textContent='유효한 Base64 문자열이 아닙니다.';}});
  $('#urlEncode').addEventListener('click',()=>$('#urlOutput').textContent=encodeURIComponent($('#urlInput').value));$('#urlDecode').addEventListener('click',()=>{try{$('#urlOutput').textContent=decodeURIComponent($('#urlInput').value);}catch{$('#urlOutput').textContent='디코딩할 수 없는 문자열입니다.';}});
  $('#makeUuid').addEventListener('click',()=>$('#uuidOutput').textContent=crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0,v=c==='x'?r:(r&3|8);return v.toString(16);}));
  $('#convertTimestamp').addEventListener('click',()=>{const v=$('#timestampInput').value,d=v?new Date(v):new Date();if(Number.isNaN(d.getTime()))return $('#timestampOutput').textContent='유효한 날짜가 아닙니다.';$('#timestampOutput').textContent=`Unix(ms): ${d.getTime()}\nUnix(s): ${Math.floor(d.getTime()/1000)}\nISO: ${d.toISOString()}\nLocal: ${d.toLocaleString()}`;});
  $('#testRegex').addEventListener('click',()=>{try{const flags=$('#regexFlags').value||'g',r=new RegExp($('#regexPattern').value,flags.includes('g')?flags:flags+'g'),text=$('#regexText').value,m=[...text.matchAll(r)];$('#regexOutput').textContent=m.length?m.map((x,i)=>`${i+1}. ${x[0]} @ ${x.index}${x.length>1?` · groups: ${JSON.stringify(x.slice(1))}`:''}`).join('\n'):'일치 항목 없음';}catch(e){$('#regexOutput').textContent=`정규식 오류: ${e.message}`;}});
  $('#parseQuery').addEventListener('click',()=>{try{const raw=$('#queryInput').value.trim(),q=raw.includes('?')?raw.split('?').slice(1).join('?'):raw,params=new URLSearchParams(q),obj={};for(const [k,v] of params){if(k in obj)obj[k]=Array.isArray(obj[k])?[...obj[k],v]:[obj[k],v];else obj[k]=v;}$('#queryOutput').textContent=JSON.stringify(obj,null,2);}catch(e){$('#queryOutput').textContent=e.message;}});
  $('#makeSlug').addEventListener('click',()=>{$('#slugOutput').textContent=$('#slugInput').value.trim().toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu,'').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');});
  $('#entityEncode').addEventListener('click',()=>$('#entityOutput').textContent=escapeHtml($('#entityInput').value));$('#entityDecode').addEventListener('click',()=>{const ta=document.createElement('textarea');ta.innerHTML=$('#entityInput').value;$('#entityOutput').textContent=ta.value;});

  // API request code builder
  let apiActiveTab = 'fetch';
  function shellQuote(value){ return `'${String(value).replaceAll("'", `'\\''`)}'`; }
  function buildApiCode(){
    const method=$('#apiMethod').value, url=$('#apiUrl').value.trim();
    if(!url){ toast('URL을 입력해주세요.'); return; }
    let headers={};
    try{ headers=$('#apiHeaders').value.trim()?JSON.parse($('#apiHeaders').value):{}; if(!headers || Array.isArray(headers) || typeof headers!=='object') throw new Error('object'); }
    catch{ toast('Headers는 JSON 객체 형식으로 입력해주세요.'); return; }
    let body=$('#apiBody').value.trim(), bodyIsJson=false;
    if(body){ const parsed=parseJson(body); if(parsed.ok){ bodyIsJson=true; if($('#apiPrettyBody').checked) body=JSON.stringify(parsed.data,null,2); } }
    const canBody=!['GET','HEAD'].includes(method);
    const fetchOptions=[`method: ${JSON.stringify(method)}`];
    if(Object.keys(headers).length) fetchOptions.push(`headers: ${JSON.stringify(headers,null,2).replace(/^/gm,'  ').trimStart()}`);
    if(canBody && body) fetchOptions.push(`body: ${bodyIsJson?`JSON.stringify(${body})`:JSON.stringify(body)}`);
    const fetchCode=`const response = await fetch(${JSON.stringify(url)}, {\n  ${fetchOptions.join(',\n  ')}\n});\n\nif (!response.ok) {\n  throw new Error(\`HTTP \${response.status}\`);\n}\n\nconst data = await response.json();\nconsole.log(data);`;
    const curl=[`curl -X ${method} ${shellQuote(url)}`];
    Object.entries(headers).forEach(([k,v])=>curl.push(`  -H ${shellQuote(`${k}: ${v}`)}`));
    if(canBody && body) curl.push(`  --data-raw ${shellQuote(body)}`);
    const curlCode=curl.join(' \\\n');
    $('#apiFetchOutput').textContent=fetchCode; $('#apiCurlOutput').textContent=curlCode;
    const checks=[['URL',/^https?:\/\//i.test(url)],['Headers JSON',true],['Body',!body||bodyIsJson?'JSON':'Text'],['요청 Body',canBody?'사용 가능':'GET/HEAD 제외']];
    $('#apiValidation').innerHTML=checks.map(([l,v])=>`<span>${escapeHtml(l)}: ${typeof v==='boolean'?(v?'OK':'확인'):escapeHtml(v)}</span>`).join('');
  }
  $('#buildApiCode').addEventListener('click',buildApiCode);
  ['apiMethod','apiUrl','apiHeaders','apiBody','apiPrettyBody'].forEach(id=>$('#'+id).addEventListener('input',()=>{ if($('#apiUrl').value.trim()) buildApiCode(); }));
  $$('.code-tabs [data-api-tab]').forEach(btn=>btn.addEventListener('click',()=>{apiActiveTab=btn.dataset.apiTab;$$('.code-tabs [data-api-tab]').forEach(b=>b.classList.toggle('active',b===btn));$('#apiFetchOutput').classList.toggle('hidden',apiActiveTab!=='fetch');$('#apiCurlOutput').classList.toggle('hidden',apiActiveTab!=='curl');}));
  $('#copyFetchCode').addEventListener('click',()=>copyText($('#apiFetchOutput').textContent));
  $('#copyCurlCode').addEventListener('click',()=>copyText($('#apiCurlOutput').textContent));

  // SQL formatter (common SQL clauses; quoted strings are preserved)
  function tokenizeSql(sql){
    const out=[]; let buf='', quote=null;
    const flush=()=>{ if(buf){ out.push(buf); buf=''; } };
    for(let i=0;i<sql.length;i++){
      const c=sql[i], n=sql[i+1];
      if(quote){ buf+=c; if(c===quote){ if(n===quote){ buf+=n;i++; } else { flush(); quote=null; } } continue; }
      if(c==="'"||c==='"'||c==='`'){ flush(); quote=c; buf=c; continue; }
      if(c==='-'&&n==='-'){ flush(); let j=i; while(j<sql.length&&sql[j]!=='\n')j++; out.push(sql.slice(i,j)); i=j-1; continue; }
      if(c==='/'&&n==='*'){ flush(); let j=i+2; while(j<sql.length-1&&!(sql[j]==='*'&&sql[j+1]==='/'))j++; j=Math.min(sql.length,j+2); out.push(sql.slice(i,j)); i=j-1; continue; }
      if(/\s/.test(c)){ flush(); continue; }
      if(/[(),;]/.test(c)){ flush(); out.push(c); continue; }
      buf+=c;
    }
    flush(); return out;
  }
  function formatSqlText(sql){
    const tokens=tokenizeSql(sql), major=new Set(['SELECT','FROM','WHERE','GROUP BY','ORDER BY','HAVING','LIMIT','OFFSET','VALUES','SET','RETURNING','UNION','UNION ALL','EXCEPT','INTERSECT']), joins=new Set(['LEFT JOIN','RIGHT JOIN','INNER JOIN','FULL JOIN','CROSS JOIN','JOIN']), logic=new Set(['AND','OR']);
    const combined=[];
    for(let i=0;i<tokens.length;i++){
      const a=tokens[i].toUpperCase(), b=(tokens[i+1]||'').toUpperCase();
      const pair=`${a} ${b}`;
      if(['GROUP BY','ORDER BY','UNION ALL','LEFT JOIN','RIGHT JOIN','INNER JOIN','FULL JOIN','CROSS JOIN'].includes(pair)){ combined.push(pair); i++; }
      else combined.push(tokens[i]);
    }
    let lines=[], line='', depth=0;
    const push=()=>{ if(line.trim()) lines.push(line.trim()); line=''; };
    const add=(t)=>{ if(!line) line=t; else if(t===','||t===')'||t===';') line+=t; else if(t==='(' && /[\w)`\]]$/.test(line)) line+=t; else if(line.endsWith('(')) line+=t; else line+=' '+t; };
    for(const raw of combined){ const upper=raw.toUpperCase();
      if(raw==='('){ add(raw); depth++; }
      else if(raw===')'){ depth=Math.max(0,depth-1); add(raw); }
      else if(raw===','){ add(raw); }
      else if(raw===';'){ add(raw); push(); }
      else if(depth===0 && (major.has(upper)||joins.has(upper))){ push(); add(upper); }
      else if(depth===0 && logic.has(upper)){ push(); add(upper); }
      else add(/^--|^\/\*/.test(raw)?raw:(/^[A-Za-z][A-Za-z ]+$/.test(raw)&&['AS','ON','IN','IS','NOT','NULL','DISTINCT','CASE','WHEN','THEN','ELSE','END'].includes(upper)?upper:raw));
    }
    push(); return lines.join('\n').replace(/\n{3,}/g,'\n\n');
  }
  function updateSqlStats(text){const upper=text.toUpperCase();const statements=(text.match(/;/g)||[]).length|| (text.trim()?1:0);const joins=(upper.match(/\bJOIN\b/g)||[]).length;const tables=[...text.matchAll(/\b(?:FROM|JOIN)\s+([\w.`\[\]-]+)/gi)].map(m=>m[1]);$('#sqlStats').innerHTML=`<span>${statements} statement</span><span>${joins} joins</span><span>${new Set(tables).size} tables</span><span>${text.length} chars</span>`;}
  $('#formatSql').addEventListener('click',()=>{const out=formatSqlText($('#sqlInput').value);$('#sqlOutput').value=out;updateSqlStats(out);});
  $('#minifySql').addEventListener('click',()=>{const out=tokenizeSql($('#sqlInput').value).join(' ').replace(/\s+([,;)])/g,'$1').replace(/\(\s+/g,'(');$('#sqlOutput').value=out;updateSqlStats(out);});

  // CSS Gradient + Shadow Lab
  function renderCssLab(){
    const a=$('#cssColorA').value,b=$('#cssColorB').value,angle=Number($('#cssAngle').value),x=Number($('#shadowX').value)||0,y=Number($('#shadowY').value)||0,blur=Math.max(0,Number($('#shadowBlur').value)||0),spread=Number($('#shadowSpread').value)||0,hex=$('#shadowColor').value,alpha=Number($('#shadowAlpha').value)/100;
    $('#cssAngleOut').textContent=`${angle}°`;$('#shadowAlphaOut').textContent=`${Math.round(alpha*100)}%`;
    const rgb=hexToRgb(hex),shadow=`${x}px ${y}px ${blur}px ${spread}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(2)})`,gradient=`linear-gradient(${angle}deg, ${a}, ${b})`;
    const box=$('#cssLabStage > div'); box.style.background=gradient; box.style.boxShadow=shadow;
    $('#cssLabOutput').value=`background: ${gradient};\nbox-shadow: ${shadow};`;
  }
  ['cssColorA','cssColorB','cssAngle','shadowX','shadowY','shadowBlur','shadowSpread','shadowColor','shadowAlpha'].forEach(id=>$('#'+id).addEventListener('input',renderCssLab));
  $('#copyCssLab').addEventListener('click',()=>copyText($('#cssLabOutput').value));

  // Text Lab
  function textTokens(value){ return (value.match(/[\p{L}\p{N}]+/gu)||[]); }
  function toCaseWords(value){return textTokens(value).map(v=>v.toLowerCase());}
  function textLabStats(){ const value=$('#textLabInput').value, words=textTokens(value), lines=value?value.split(/\r?\n/).length:0, noSpace=value.replace(/\s/g,'').length; $('#textLabKpis').innerHTML=[['문자',value.length],['공백 제외',noSpace],['단어',words.length],['줄',lines]].map(([l,v])=>`<div class="kpi-card"><span>${l}</span><strong>${v.toLocaleString()}</strong></div>`).join(''); $('#textLabSlug').textContent=value.trim().toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu,'').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,''); }
  function runTextAction(action){ const value=$('#textLabInput').value, words=toCaseWords(value); let out=value; if(action==='upper')out=value.toUpperCase(); else if(action==='lower')out=value.toLowerCase(); else if(action==='title')out=value.toLowerCase().replace(/(^|[\s\-_])([\p{L}\p{N}])/gu,(m,s,c)=>s+c.toUpperCase()); else if(action==='camel')out=words.map((w,i)=>i?w.charAt(0).toUpperCase()+w.slice(1):w).join(''); else if(action==='pascal')out=words.map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(''); else if(action==='snake')out=words.join('_'); else if(action==='kebab')out=words.join('-'); else if(action==='spaces')out=value.replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim(); $('#textLabOutput').value=out; textLabStats(); }
  $('#textLabInput').addEventListener('input',textLabStats);$$('[data-text-action]').forEach(btn=>btn.addEventListener('click',()=>runTextAction(btn.dataset.textAction)));


  // ---------------------------------------------------------------------------
  // v3 expansion tools: YAML, JSON Schema, Cron, Mock Data, SVG, Favicon,
  // HTTP Headers/CSP, CSS Units. All processing remains in the browser.
  // ---------------------------------------------------------------------------

  const downloadBlob = (filename, blob) => {
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = filename; a.click(); setTimeout(()=>URL.revokeObjectURL(url),500);
  };

  // YAML <-> JSON (dependency-free practical YAML parser: mappings, sequences, scalars)
  function stripYamlComment(text){
    let quote=null, depth=0;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quote){ if(c===quote && text[i-1]!=="\\") quote=null; continue; }
      if(c==='"'||c==="'"){ quote=c; continue; }
      if(c==='['||c==='{') depth++; else if(c===']'||c==='}') depth=Math.max(0,depth-1);
      else if(c==='#' && depth===0 && (i===0 || /\s/.test(text[i-1]))) return text.slice(0,i).trimEnd();
    }
    return text.trimEnd();
  }
  function splitYamlKey(text){
    let quote=null, depth=0;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quote){ if(c===quote && text[i-1]!=="\\") quote=null; continue; }
      if(c==='"'||c==="'"){ quote=c; continue; }
      if(c==='['||c==='{') depth++; else if(c===']'||c==='}') depth=Math.max(0,depth-1);
      else if(c===':' && depth===0) return [text.slice(0,i).trim(), text.slice(i+1).trim()];
    }
    return null;
  }
  function yamlScalar(raw){
    const v=raw.trim();
    if(v==='') return '';
    if(v==='null'||v==='~') return null;
    if(v==='true'||v==='True'||v==='TRUE') return true;
    if(v==='false'||v==='False'||v==='FALSE') return false;
    if(/^[-+]?\d+$/.test(v)) return Number(v);
    if(/^[-+]?(?:\d+\.\d*|\d*\.\d+)(?:e[-+]?\d+)?$/i.test(v)) return Number(v);
    if(v.startsWith('"')&&v.endsWith('"')){ try{return JSON.parse(v);}catch{} }
    if(v.startsWith("'")&&v.endsWith("'")) return v.slice(1,-1).replace(/''/g,"'");
    if((v.startsWith('[')&&v.endsWith(']'))||(v.startsWith('{')&&v.endsWith('}'))){
      try{return JSON.parse(v);}catch{}
    }
    return v;
  }
  function parseYamlSimple(text){
    const source=text.replace(/\r/g,'').split('\n');
    const lines=[];
    source.forEach((raw,idx)=>{
      const leading=(raw.match(/^[ \t]*/)||[''])[0];
      if(leading.includes('\t')) throw new Error(`Line ${idx+1}: 들여쓰기에 탭을 사용할 수 없습니다.`);
      const indent=leading.length, body=stripYamlComment(raw.slice(indent));
      if(!body.trim() || body.trim()==='---' || body.trim()==='...') return;
      lines.push({indent,text:body.trim(),line:idx+1});
    });
    if(!lines.length) return null;
    function parseBlock(index,indent){
      const isArray=lines[index].text==='-' || lines[index].text.startsWith('- ');
      const out=isArray?[]:{};
      while(index<lines.length){
        const line=lines[index];
        if(line.indent<indent) break;
        if(line.indent>indent) throw new Error(`Line ${line.line}: 예상하지 못한 들여쓰기입니다.`);
        if(isArray){
          if(!(line.text==='-'||line.text.startsWith('- '))) break;
          const rest=line.text.slice(1).trim(); index++;
          if(!rest){
            if(index<lines.length && lines[index].indent>indent){ const r=parseBlock(index,lines[index].indent); out.push(r.value); index=r.next; }
            else out.push(null);
            continue;
          }
          const kv=splitYamlKey(rest);
          if(kv){
            const obj={}, key=yamlScalar(kv[0]); if(typeof key!=='string') throw new Error(`Line ${line.line}: 객체 키는 문자열이어야 합니다.`);
            if(kv[1]===''){
              if(index<lines.length && lines[index].indent>indent){ const r=parseBlock(index,lines[index].indent); obj[key]=r.value; index=r.next; }
              else obj[key]=null;
            } else obj[key]=yamlScalar(kv[1]);
            if(index<lines.length && lines[index].indent>indent){
              const r=parseBlock(index,lines[index].indent);
              if(r.value && !Array.isArray(r.value) && typeof r.value==='object') Object.assign(obj,r.value);
              else throw new Error(`Line ${lines[index]?.line||line.line}: 배열 항목의 추가 속성 형식을 확인해주세요.`);
              index=r.next;
            }
            out.push(obj);
          } else out.push(yamlScalar(rest));
        } else {
          if(line.text==='-'||line.text.startsWith('- ')) break;
          const kv=splitYamlKey(line.text); if(!kv) throw new Error(`Line ${line.line}: key: value 형식이 필요합니다.`);
          let key=kv[0];
          if((key.startsWith('"')&&key.endsWith('"'))||(key.startsWith("'")&&key.endsWith("'"))) key=yamlScalar(key);
          if(!key) throw new Error(`Line ${line.line}: 빈 키는 사용할 수 없습니다.`);
          index++;
          if(kv[1]===''){
            if(index<lines.length && lines[index].indent>indent){ const r=parseBlock(index,lines[index].indent); out[key]=r.value; index=r.next; }
            else out[key]=null;
          } else out[key]=yamlScalar(kv[1]);
        }
      }
      return {value:out,next:index};
    }
    const result=parseBlock(0,lines[0].indent);
    if(result.next!==lines.length) throw new Error(`Line ${lines[result.next].line}: 구조를 해석할 수 없습니다.`);
    return result.value;
  }
  function yamlNeedsQuotes(v){ return v==='' || /^[-?:,\[\]{}#&*!|>'"%@`]/.test(v) || /[:#]\s|\s#/.test(v) || /^(null|true|false|yes|no|on|off|~|[-+]?\d+(?:\.\d+)?)$/i.test(v) || /^\s|\s$/.test(v); }
  function yamlDumpScalar(v){
    if(v===null) return 'null'; if(v===true) return 'true'; if(v===false) return 'false'; if(typeof v==='number') return String(v);
    const str=String(v); return yamlNeedsQuotes(str)?JSON.stringify(str):str;
  }
  function dumpYamlSimple(value, spaces=2, level=0){
    const pad=' '.repeat(level);
    if(Array.isArray(value)){
      if(!value.length) return `${pad}[]`;
      return value.map(v=>{
        if(v && typeof v==='object') return `${pad}-\n${dumpYamlSimple(v,spaces,level+spaces)}`;
        return `${pad}- ${yamlDumpScalar(v)}`;
      }).join('\n');
    }
    if(value && typeof value==='object'){
      const entries=Object.entries(value); if(!entries.length) return `${pad}{}`;
      return entries.map(([k,v])=>{
        const key=yamlNeedsQuotes(k)?JSON.stringify(k):k;
        if(v && typeof v==='object') return `${pad}${key}:\n${dumpYamlSimple(v,spaces,level+spaces)}`;
        return `${pad}${key}: ${yamlDumpScalar(v)}`;
      }).join('\n');
    }
    return `${pad}${yamlDumpScalar(value)}`;
  }
  function yamlObjectStats(data){
    let nodes=0, objects=0, arrays=0, maxDepth=0;
    const walk=(v,d)=>{nodes++;maxDepth=Math.max(maxDepth,d);if(Array.isArray(v)){arrays++;v.forEach(x=>walk(x,d+1));}else if(v&&typeof v==='object'){objects++;Object.values(v).forEach(x=>walk(x,d+1));}}; walk(data,0);
    return {nodes,objects,arrays,maxDepth};
  }
  function convertYamlToJson(notify=true){
    try{
      const data=parseYamlSimple($('#yamlInput').value), out=JSON.stringify(data,null,Number($('#yamlIndent').value)||2); $('#yamlOutput').value=out;
      const st=yamlObjectStats(data); $('#yamlStatus').textContent='VALID'; $('#yamlStatus').className='status success'; $('#yamlError').classList.add('hidden');
      $('#yamlStats').innerHTML=`<span>${st.nodes} nodes</span><span>${st.objects} objects</span><span>${st.arrays} arrays</span><span>depth ${st.maxDepth}</span><span>${formatBytes(bytes(out))}</span>`;
      $('#yamlOutput').dataset.ext='json'; if(notify) toast('YAML을 JSON으로 변환했습니다.'); return data;
    }catch(e){ $('#yamlStatus').textContent='ERROR'; $('#yamlStatus').className='status error'; $('#yamlError').textContent=e.message; $('#yamlError').classList.remove('hidden'); if(notify) toast('YAML 문법을 확인해주세요.'); return null; }
  }
  function convertJsonToYaml(notify=true){
    const p=parseJson($('#yamlInput').value); if(!p.ok){ $('#yamlStatus').textContent='ERROR'; $('#yamlStatus').className='status error'; $('#yamlError').textContent=p.error.message; $('#yamlError').classList.remove('hidden'); if(notify)toast('JSON 문법을 확인해주세요.'); return; }
    const out=dumpYamlSimple(p.data,Number($('#yamlIndent').value)||2); $('#yamlOutput').value=out; const st=yamlObjectStats(p.data);
    $('#yamlStatus').textContent='VALID'; $('#yamlStatus').className='status success'; $('#yamlError').classList.add('hidden'); $('#yamlStats').innerHTML=`<span>${st.nodes} nodes</span><span>${st.objects} objects</span><span>${st.arrays} arrays</span><span>depth ${st.maxDepth}</span><span>${formatBytes(bytes(out))}</span>`; $('#yamlOutput').dataset.ext='yaml'; if(notify)toast('JSON을 YAML로 변환했습니다.');
  }
  $('#yamlToJson').addEventListener('click',()=>convertYamlToJson()); $('#jsonToYaml').addEventListener('click',()=>convertJsonToYaml());
  $('#formatYaml').addEventListener('click',()=>{const data=convertYamlToJson(false);if(data!==null){$('#yamlInput').value=dumpYamlSimple(data,Number($('#yamlIndent').value)||2);convertYamlToJson(false);toast('YAML을 정리했습니다.');}});
  $('#yamlIndent').addEventListener('change',()=>convertYamlToJson(false));
  $('#yamlFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;$('#yamlInput').value=await f.text(); if(f.name.toLowerCase().endsWith('.json'))convertJsonToYaml(false);else convertYamlToJson(false);});
  $('#downloadYamlResult').addEventListener('click',()=>{const ext=$('#yamlOutput').dataset.ext||'txt';downloadText(`converted.${ext}`,$('#yamlOutput').value,ext==='json'?'application/json;charset=utf-8':'text/yaml;charset=utf-8');});

  // JSON Schema validator + generator (common Draft-07 keywords)
  function deepEqual(a,b){try{return JSON.stringify(a)===JSON.stringify(b);}catch{return a===b;}}
  function jsonType(v){if(v===null)return'null';if(Array.isArray(v))return'array';if(typeof v==='number'&&Number.isInteger(v))return'integer';return typeof v;}
  function resolveLocalRef(root,ref){
    if(!ref.startsWith('#')) return null; let cur=root; const path=ref.slice(1); if(!path)return root;
    for(const part of path.split('/').filter(Boolean).map(v=>v.replace(/~1/g,'/').replace(/~0/g,'~'))){if(cur&&Object.prototype.hasOwnProperty.call(cur,part))cur=cur[part];else return null;} return cur;
  }
  function testFormat(value,format){
    if(typeof value!=='string')return true;
    if(format==='email')return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    if(format==='uuid')return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    if(format==='date')return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'));
    if(format==='date-time')return !Number.isNaN(Date.parse(value));
    if(format==='uri'){try{new URL(value);return true;}catch{return false;}}
    if(format==='ipv4'){const p=value.split('.');return p.length===4&&p.every(x=>/^\d+$/.test(x)&&Number(x)>=0&&Number(x)<=255);}
    return true;
  }
  function validateSchemaNode(data,schema,root,path,errors){
    if(!schema||typeof schema!=='object')return;
    if(schema.$ref){const r=resolveLocalRef(root,schema.$ref);if(!r){errors.push({path,keyword:'$ref',message:`참조를 찾을 수 없습니다: ${schema.$ref}`});return;}validateSchemaNode(data,r,root,path,errors);return;}
    if(schema.allOf) schema.allOf.forEach(s=>validateSchemaNode(data,s,root,path,errors));
    if(schema.anyOf){const ok=schema.anyOf.some(s=>{const e=[];validateSchemaNode(data,s,root,path,e);return !e.length;});if(!ok)errors.push({path,keyword:'anyOf',message:'anyOf 조건 중 일치하는 Schema가 없습니다.'});}
    if(schema.oneOf){const count=schema.oneOf.filter(s=>{const e=[];validateSchemaNode(data,s,root,path,e);return !e.length;}).length;if(count!==1)errors.push({path,keyword:'oneOf',message:`oneOf 조건은 정확히 1개가 일치해야 합니다. (${count}개 일치)`});}
    if(schema.not){const e=[];validateSchemaNode(data,schema.not,root,path,e);if(!e.length)errors.push({path,keyword:'not',message:'not Schema와 일치합니다.'});}
    if(schema.if){const e=[];validateSchemaNode(data,schema.if,root,path,e);if(!e.length&&schema.then)validateSchemaNode(data,schema.then,root,path,errors);else if(e.length&&schema.else)validateSchemaNode(data,schema.else,root,path,errors);}
    if('const'in schema&&!deepEqual(data,schema.const))errors.push({path,keyword:'const',message:'const 값과 일치하지 않습니다.'});
    if(schema.enum&&!schema.enum.some(v=>deepEqual(v,data)))errors.push({path,keyword:'enum',message:'허용된 enum 값이 아닙니다.'});
    if(schema.type){const allowed=Array.isArray(schema.type)?schema.type:[schema.type], actual=jsonType(data), typeOk=allowed.some(t=>t===actual||(t==='number'&&actual==='integer'));if(!typeOk){errors.push({path,keyword:'type',message:`예상 타입 ${allowed.join('|')}, 실제 ${actual}`});return;}}
    if(typeof data==='string'){
      if(schema.minLength!=null&&data.length<schema.minLength)errors.push({path,keyword:'minLength',message:`최소 ${schema.minLength}자 이상이어야 합니다.`});
      if(schema.maxLength!=null&&data.length>schema.maxLength)errors.push({path,keyword:'maxLength',message:`최대 ${schema.maxLength}자 이하여야 합니다.`});
      if(schema.pattern){try{if(!new RegExp(schema.pattern).test(data))errors.push({path,keyword:'pattern',message:`패턴 ${schema.pattern}과 일치하지 않습니다.`});}catch{errors.push({path,keyword:'pattern',message:'Schema의 정규표현식이 올바르지 않습니다.'});}}
      if(schema.format&&!testFormat(data,schema.format))errors.push({path,keyword:'format',message:`${schema.format} 형식이 아닙니다.`});
    }
    if(typeof data==='number'&&Number.isFinite(data)){
      if(schema.minimum!=null&&data<schema.minimum)errors.push({path,keyword:'minimum',message:`${schema.minimum} 이상이어야 합니다.`});
      if(schema.maximum!=null&&data>schema.maximum)errors.push({path,keyword:'maximum',message:`${schema.maximum} 이하여야 합니다.`});
      if(schema.exclusiveMinimum!=null&&data<=schema.exclusiveMinimum)errors.push({path,keyword:'exclusiveMinimum',message:`${schema.exclusiveMinimum}보다 커야 합니다.`});
      if(schema.exclusiveMaximum!=null&&data>=schema.exclusiveMaximum)errors.push({path,keyword:'exclusiveMaximum',message:`${schema.exclusiveMaximum}보다 작아야 합니다.`});
      if(schema.multipleOf!=null&&Math.abs(data/schema.multipleOf-Math.round(data/schema.multipleOf))>1e-10)errors.push({path,keyword:'multipleOf',message:`${schema.multipleOf}의 배수가 아닙니다.`});
    }
    if(Array.isArray(data)){
      if(schema.minItems!=null&&data.length<schema.minItems)errors.push({path,keyword:'minItems',message:`최소 ${schema.minItems}개 항목이 필요합니다.`});
      if(schema.maxItems!=null&&data.length>schema.maxItems)errors.push({path,keyword:'maxItems',message:`최대 ${schema.maxItems}개 항목만 허용됩니다.`});
      if(schema.uniqueItems){const sig=data.map(v=>JSON.stringify(v));if(new Set(sig).size!==sig.length)errors.push({path,keyword:'uniqueItems',message:'중복 배열 항목이 있습니다.'});}
      if(schema.items){data.forEach((v,i)=>validateSchemaNode(v,Array.isArray(schema.items)?(schema.items[i]||{}):schema.items,root,`${path}[${i}]`,errors));}
    }
    if(data&&typeof data==='object'&&!Array.isArray(data)){
      const keys=Object.keys(data),props=schema.properties||{};
      if(schema.minProperties!=null&&keys.length<schema.minProperties)errors.push({path,keyword:'minProperties',message:`최소 ${schema.minProperties}개 속성이 필요합니다.`});
      if(schema.maxProperties!=null&&keys.length>schema.maxProperties)errors.push({path,keyword:'maxProperties',message:`최대 ${schema.maxProperties}개 속성만 허용됩니다.`});
      (schema.required||[]).forEach(k=>{if(!Object.prototype.hasOwnProperty.call(data,k))errors.push({path:`${path}.${k}`,keyword:'required',message:`필수 속성 '${k}'이(가) 없습니다.`});});
      keys.forEach(k=>{
        if(props[k]) validateSchemaNode(data[k],props[k],root,`${path}.${k}`,errors);
        else {
          const matched=Object.entries(schema.patternProperties||{}).filter(([pat])=>{try{return new RegExp(pat).test(k);}catch{return false;}});
          if(matched.length)matched.forEach(([,sch])=>validateSchemaNode(data[k],sch,root,`${path}.${k}`,errors));
          else if(schema.additionalProperties===false)errors.push({path:`${path}.${k}`,keyword:'additionalProperties',message:`추가 속성 '${k}'은(는) 허용되지 않습니다.`});
          else if(schema.additionalProperties&&typeof schema.additionalProperties==='object')validateSchemaNode(data[k],schema.additionalProperties,root,`${path}.${k}`,errors);
        }
      });
    }
  }
  function detectStringFormat(v){if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return'email';if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))return'uuid';if(/^\d{4}-\d{2}-\d{2}T/.test(v)&&!Number.isNaN(Date.parse(v)))return'date-time';if(/^https?:\/\//i.test(v))return'uri';return null;}
  function inferSchemaSamples(samples,allRequired=false,noAdditional=false){
    const nonUndef=samples.filter(v=>v!==undefined), types=[...new Set(nonUndef.map(jsonType))];
    if(!types.length)return{};
    if(types.length>1)return{anyOf:types.map(t=>inferSchemaSamples(nonUndef.filter(v=>jsonType(v)===t),allRequired,noAdditional))};
    const t=types[0], schema={type:t};
    if(t==='string'){const formats=[...new Set(nonUndef.map(detectStringFormat).filter(Boolean))];if(formats.length===1)schema.format=formats[0];}
    if(t==='array'){const items=nonUndef.flat().slice(0,100);if(items.length)schema.items=inferSchemaSamples(items,allRequired,noAdditional);}
    if(t==='object'){
      const keys=[...new Set(nonUndef.flatMap(o=>Object.keys(o)))];schema.properties={};keys.forEach(k=>schema.properties[k]=inferSchemaSamples(nonUndef.map(o=>o[k]).filter(v=>v!==undefined),allRequired,noAdditional));
      const required=allRequired?keys:keys.filter(k=>nonUndef.every(o=>Object.prototype.hasOwnProperty.call(o,k)));if(required.length)schema.required=required;if(noAdditional)schema.additionalProperties=false;
    }
    return schema;
  }
  function schemaSummary(schema){let nodes=0,properties=0,required=0,refs=0;const walk=s=>{if(!s||typeof s!=='object')return;nodes++;if(s.$ref)refs++;if(s.properties){properties+=Object.keys(s.properties).length;Object.values(s.properties).forEach(walk);}required+=(s.required||[]).length;if(s.items)walk(s.items);['allOf','anyOf','oneOf'].forEach(k=>(s[k]||[]).forEach(walk));};walk(schema);return{nodes,properties,required,refs};}
  function renderSchemaSummary(schema){const x=schemaSummary(schema);$('#schemaSummary').innerHTML=[['Schema nodes',x.nodes],['Properties',x.properties],['Required',x.required],['$ref',x.refs]].map(([l,v])=>`<div class="kpi-card"><span>${l}</span><strong>${v}</strong></div>`).join('');}
  function validateJsonSchema(notify=true){
    const d=parseJson($('#schemaData').value), s2=parseJson($('#schemaInput').value);if(!d.ok||!s2.ok){$('#schemaStatus').textContent='JSON ERROR';$('#schemaStatus').className='status error';$('#schemaErrors').innerHTML=`<div class="schema-error"><code>$</code><span>${escapeHtml((!d.ok?d.error:s2.error).message)}</span></div>`;return false;}
    const errors=[];validateSchemaNode(d.data,s2.data,s2.data,'$',errors);$('#schemaErrorCount').textContent=`${errors.length} errors`;$('#schemaStatus').textContent=errors.length?'INVALID':'VALID';$('#schemaStatus').className=`status ${errors.length?'error':'success'}`;
    $('#schemaErrors').innerHTML=errors.length?errors.map(e=>`<div class="schema-error"><code>${escapeHtml(e.path)}</code><span><b>${escapeHtml(e.keyword)}</b> · ${escapeHtml(e.message)}</span></div>`).join(''):'<div class="empty-success">✓ 데이터가 Schema를 통과했습니다.</div>';renderSchemaSummary(s2.data);if(notify)toast(errors.length?`${errors.length}개의 검증 오류가 있습니다.`:'Schema 검증을 통과했습니다.');return !errors.length;
  }
  $('#validateSchema').addEventListener('click',()=>validateJsonSchema());
  $('#generateSchema').addEventListener('click',()=>{const d=parseJson($('#schemaData').value);if(!d.ok)return toast('JSON 데이터를 확인해주세요.');const gen=inferSchemaSamples([d.data],$('#schemaAllRequired').checked,$('#schemaNoAdditional').checked);gen.$schema='http://json-schema.org/draft-07/schema#';const ordered={$schema:gen.$schema,...Object.fromEntries(Object.entries(gen).filter(([k])=>k!== '$schema'))};$('#schemaInput').value=JSON.stringify(ordered,null,2);validateJsonSchema(false);toast('샘플 데이터에서 Schema를 생성했습니다.');});
  $('#schemaFormatData').addEventListener('click',()=>{const p=parseJson($('#schemaData').value);if(p.ok)$('#schemaData').value=JSON.stringify(p.data,null,2);});$('#schemaFormatSchema').addEventListener('click',()=>{const p=parseJson($('#schemaInput').value);if(p.ok)$('#schemaInput').value=JSON.stringify(p.data,null,2);});

  // Cron Helper
  const CRON_MONTHS={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
  const CRON_DAYS={SUN:0,MON:1,TUE:2,WED:3,THU:4,FRI:5,SAT:6};
  function cronNumber(token,names){const up=String(token).toUpperCase();return Object.prototype.hasOwnProperty.call(names||{},up)?names[up]:Number(token);}
  function parseCronField(expr,min,max,names={},sunday=false){
    const out=new Set(); const raw=expr.trim(); if(!raw)throw new Error('빈 Cron 필드가 있습니다.');
    for(const part0 of raw.split(',')){
      const [base0,step0]=part0.split('/');const step=step0==null?1:Number(step0);if(!Number.isInteger(step)||step<=0)throw new Error(`잘못된 step: ${part0}`);
      const base=base0.trim();let a,b;
      if(base==='*'){a=min;b=max;} else if(base.includes('-')){const ps=base.split('-');if(ps.length!==2)throw new Error(`잘못된 범위: ${part0}`);a=cronNumber(ps[0],names);b=cronNumber(ps[1],names);} else {a=b=cronNumber(base,names);}
      if(!Number.isInteger(a)||!Number.isInteger(b))throw new Error(`숫자/이름을 확인하세요: ${part0}`);if(sunday&&a===7)a=0;if(sunday&&b===7)b=0;
      if(a<min||a>max||b<min||b>max)throw new Error(`범위를 벗어난 값: ${part0}`);
      if(a<=b){for(let v=a;v<=b;v+=step)out.add(sunday&&v===7?0:v);}else if(sunday){const seq=[];for(let v=a;v<=max;v++)seq.push(v===7?0:v);for(let v=min;v<=b;v++)seq.push(v);seq.filter((_,i)=>i%step===0).forEach(v=>out.add(v));}else throw new Error(`역방향 범위는 지원하지 않습니다: ${part0}`);
    }
    return out;
  }
  function parseCron(expr){const f=expr.trim().split(/\s+/);if(f.length!==5)throw new Error('표준 Cron은 분 시 일 월 요일, 총 5개 필드가 필요합니다.');return{raw:f,minute:parseCronField(f[0],0,59),hour:parseCronField(f[1],0,23),dom:parseCronField(f[2],1,31),month:parseCronField(f[3],1,12,CRON_MONTHS),dow:parseCronField(f[4],0,7,CRON_DAYS,true),domAny:f[2]==='*',dowAny:f[4]==='*'};}
  function cronMatches(d,c){if(!c.minute.has(d.getMinutes())||!c.hour.has(d.getHours())||!c.month.has(d.getMonth()+1))return false;const dm=c.dom.has(d.getDate()),dw=c.dow.has(d.getDay());const day=c.domAny&&c.dowAny?true:c.domAny?dw:c.dowAny?dm:(dm||dw);return day;}
  function nextCronDates(expr,start,count){const c=parseCron(expr),out=[],d=new Date(start);d.setSeconds(0,0);d.setMinutes(d.getMinutes()+1);const max=new Date(d);max.setFullYear(max.getFullYear()+5);let loops=0;while(out.length<count&&d<=max&&loops<2700000){if(cronMatches(d,c))out.push(new Date(d));d.setMinutes(d.getMinutes()+1);loops++;}return{dates:out,parsed:c};}
  function cronExplain(expr,c){const [m,h,dom,mon,dow]=c.raw;if(expr==='* * * * *')return'매분 실행';if(/^\*\/\d+$/.test(m)&&h==='*'&&dom==='*'&&mon==='*'&&dow==='*')return`${m.slice(2)}분마다 실행`;if(m==='0'&&h==='*'&&dom==='*'&&mon==='*'&&dow==='*')return'매시간 정각 실행';if(/^\d+$/.test(m)&&/^\d+$/.test(h)&&dom==='*'&&mon==='*'&&dow==='*')return`매일 ${h.padStart(2,'0')}:${m.padStart(2,'0')} 실행`;if(/^\d+$/.test(m)&&/^\d+$/.test(h)&&dom==='*'&&mon==='*'&&(dow==='1-5'||dow.toUpperCase()==='MON-FRI'))return`월~금 ${h.padStart(2,'0')}:${m.padStart(2,'0')} 실행`;if(/^\d+$/.test(m)&&/^\d+$/.test(h)&&/^\d+$/.test(dom)&&mon==='*'&&dow==='*')return`매월 ${dom}일 ${h.padStart(2,'0')}:${m.padStart(2,'0')} 실행`;return`분=${m}, 시=${h}, 일=${dom}, 월=${mon}, 요일=${dow}`;}
  function localDateTimeValue(d=new Date()){const z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;}
  function calculateCronRuns(notify=true){try{const start=$('#cronStart').value?new Date($('#cronStart').value):new Date(),count=Math.min(20,Math.max(1,Number($('#cronCount').value)||10)),res=nextCronDates($('#cronInput').value,start,count);$('#cronStatus').textContent='VALID';$('#cronStatus').className='status success';$('#cronExplain').textContent=cronExplain($('#cronInput').value.trim(),res.parsed);const fmt=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false});$('#cronRuns').innerHTML=res.dates.length?res.dates.map((d,i)=>`<div class="run-item"><b>${i+1}</b><div><strong>${escapeHtml(fmt.format(d))}</strong><span>${escapeHtml(d.toString().match(/GMT[+-]\d{4}/)?.[0]||'Local')}</span></div><time>${Math.round((d-start)/60000).toLocaleString()}분 후</time></div>`).join(''):'<p class="muted">5년 범위 안에서 실행 시각을 찾지 못했습니다.</p>';if(notify)toast('다음 실행 시각을 계산했습니다.');}catch(e){$('#cronStatus').textContent='ERROR';$('#cronStatus').className='status error';$('#cronExplain').textContent=e.message;$('#cronRuns').innerHTML='';if(notify)toast('Cron 식을 확인해주세요.');}}
  $('#cronStart').value=localDateTimeValue();$('#calculateCron').addEventListener('click',()=>calculateCronRuns());$('#cronInput').addEventListener('change',()=>calculateCronRuns(false));$('#cronCount').addEventListener('change',()=>calculateCronRuns(false));$$('[data-cron]').forEach(b=>b.addEventListener('click',()=>{$('#cronInput').value=b.dataset.cron;calculateCronRuns(false);}));

  // Mock Data Generator
  function mulberry32(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  const MOCK_FIRST=['민준','서준','도윤','하준','지호','지민','서연','서윤','지우','하은','예준','수아','유진','채원','현우','민서'];
  const MOCK_LAST=['김','이','박','최','정','강','조','윤','장','임']; const MOCK_COMP=['Nova Labs','Blue Orbit','Pixel Works','Data Nest','Cloud Pine','Arc Studio','Mono Systems','Flow Stack'];const MOCK_CITY=['서울','부산','인천','대구','대전','광주','수원','창원','성남','고양'];
  const pick=(r,a)=>a[Math.floor(r()*a.length)], randInt=(r,a,b)=>Math.floor(r()*(b-a+1))+a;
  function seededUuid(r){const b=Array.from({length:16},()=>randInt(r,0,255));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=b.map(x=>x.toString(16).padStart(2,'0')).join('');return`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}
  function parseMockFields(text){return text.split(/\r?\n/).map(v=>v.trim()).filter(Boolean).map((line,i)=>{const pos=line.indexOf(':');if(pos<1)throw new Error(`${i+1}행: field:type 형식이 필요합니다.`);return{name:line.slice(0,pos).trim(),spec:line.slice(pos+1).trim()};});}
  function mockValue(spec,r,index){const m=spec.match(/^([a-zA-Z]+)(?:\((.*)\))?$/);if(!m)return spec;const type=m[1].toLowerCase(),args=(m[2]||'').split(',').map(v=>v.trim()).filter(Boolean);const first=pick(r,MOCK_FIRST),last=pick(r,MOCK_LAST);
    if(type==='string')return`item-${index+1}`;if(type==='fullname')return`${pick(r,MOCK_LAST)}${pick(r,MOCK_FIRST)}`;if(type==='firstname')return first;if(type==='email')return`user${index+1}.${randInt(r,100,999)}@example.com`;if(type==='phone')return`010-${randInt(r,1000,9999)}-${randInt(r,1000,9999)}`;if(type==='uuid')return seededUuid(r);if(type==='boolean')return r()>=.5;if(type==='company')return pick(r,MOCK_COMP);if(type==='city')return pick(r,MOCK_CITY);if(type==='url')return`https://example.com/items/${index+1}`;if(type==='color')return'#'+Array.from({length:6},()=>Math.floor(r()*16).toString(16)).join('');if(type==='ip')return`${randInt(r,1,223)}.${randInt(r,0,255)}.${randInt(r,0,255)}.${randInt(r,1,254)}`;
    if(type==='int'){const a=Number(args[0]??0),b=Number(args[1]??100);return randInt(r,Math.min(a,b),Math.max(a,b));}if(type==='float'){const a=Number(args[0]??0),b=Number(args[1]??100),d=Math.max(0,Math.min(8,Number(args[2]??2)));return Number((a+r()*(b-a)).toFixed(d));}if(type==='enum'){const opts=(m[2]||'').split('|').map(v=>v.trim()).filter(Boolean);return opts.length?pick(r,opts):'';}if(type==='date'){const a=Date.parse(args[0]||'2025-01-01'),b=Date.parse(args[1]||'2026-12-31'),t=a+r()*(b-a);return new Date(t).toISOString().slice(0,10);}return`item-${index+1}`;}
  let mockState={rows:[],headers:[]};
  function generateMockData(notify=true){try{const fields=parseMockFields($('#mockSchema').value),n=Math.min(1000,Math.max(1,Number($('#mockRows').value)||25)),seed=Number($('#mockSeed').value)||1,r=mulberry32(seed),rows=Array.from({length:n},(_,i)=>Object.fromEntries(fields.map(f=>[f.name,mockValue(f.spec,r,i)])));mockState={rows,headers:fields.map(f=>f.name)};const format=$('#mockFormat').value,out=format==='csv'?toCSV(mockState.headers,rows):JSON.stringify(rows,null,2);$('#mockOutput').value=out;$('#mockStats').textContent=`${n} rows · ${fields.length} fields · ${format.toUpperCase()} · ${formatBytes(bytes(out))}`;const prev=rows.slice(0,20);$('#mockTable').innerHTML=`<thead><tr>${mockState.headers.map(h=>`<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${prev.map(row=>`<tr>${mockState.headers.map(h=>`<td>${escapeHtml(typeof row[h]==='object'?JSON.stringify(row[h]):row[h])}</td>`).join('')}</tr>`).join('')}</tbody>`;if(notify)toast(`${n}행의 Mock 데이터를 생성했습니다.`);}catch(e){toast(e.message);}}
  $('#generateMock').addEventListener('click',()=>generateMockData());$('#mockFormat').addEventListener('change',()=>generateMockData(false));$('#randomMockSeed').addEventListener('click',()=>{$('#mockSeed').value=crypto.getRandomValues(new Uint32Array(1))[0];generateMockData(false);});$('#downloadMock').addEventListener('click',()=>{if(!mockState.rows.length)generateMockData(false);const f=$('#mockFormat').value,content=$('#mockOutput').value;downloadText(`mock-data.${f==='csv'?'csv':'json'}`,f==='csv'?'\ufeff'+content:content,f==='csv'?'text/csv;charset=utf-8':'application/json;charset=utf-8');});

  // SVG Optimizer
  function prettyXml(xml){let depth=0;return xml.replace(/>\s*</g,'><').replace(/></g,'>\n<').split('\n').map(line=>{const t=line.trim();if(/^<\//.test(t))depth=Math.max(0,depth-1);const out='  '.repeat(depth)+t;if(/^<[^!?/][^>]*[^/]?>$/.test(t)&&!/<\/[^>]+>$/.test(t))depth++;return out;}).join('\n');}
  function optimizeSvg(notify=true){
    const raw=$('#svgInput').value.trim();try{const doc=new DOMParser().parseFromString(raw,'image/svg+xml');const err=doc.querySelector('parsererror');if(err)throw new Error(err.textContent.split('\n')[0]||'SVG XML 문법 오류');const root=doc.documentElement;if(root.nodeName.toLowerCase()!=='svg')throw new Error('루트 요소가 <svg>가 아닙니다.');
      ['script','foreignObject','iframe','object','embed'].forEach(sel=>doc.querySelectorAll(sel).forEach(n=>n.remove()));if($('#svgRemoveMetadata').checked)doc.querySelectorAll('metadata').forEach(n=>n.remove());if($('#svgRemoveComments').checked){const walker=doc.createTreeWalker(doc,NodeFilter.SHOW_COMMENT);const remove=[];while(walker.nextNode())remove.push(walker.currentNode);remove.forEach(n=>n.remove());}if($('#svgRemoveDimensions').checked){root.removeAttribute('width');root.removeAttribute('height');}
      const precision=Math.max(0,Math.min(6,Number($('#svgPrecision').value)||0)),numericAttrs=new Set(['d','points','transform','viewBox','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','stroke-width','stroke-dasharray','stroke-dashoffset','offset']);
      [...doc.querySelectorAll('*')].forEach(el=>{[...el.attributes].forEach(a=>{if(/^on/i.test(a.name)||/^javascript:/i.test(a.value.trim()))el.removeAttribute(a.name);else if(numericAttrs.has(a.name)){const next=a.value.replace(/-?\d*\.\d+(?:e[-+]?\d+)?/gi,m=>{const n=Number(m);return Number.isFinite(n)?String(Number(n.toFixed(precision))):m;}).replace(/\s+/g,' ').trim();el.setAttribute(a.name,next);}});});
      if($('#svgCollapseGroups').checked){let changed=true;while(changed){changed=false;doc.querySelectorAll('g').forEach(g=>{if(!g.attributes.length&&g.children.length===0){g.remove();changed=true;}});}}
      if(!root.getAttribute('xmlns'))root.setAttribute('xmlns','http://www.w3.org/2000/svg');let out=new XMLSerializer().serializeToString(root);out=out.replace(/>\s+</g,'><').replace(/\s{2,}/g,' ').replace(/\s+\/>/g,'/>').trim();if($('#svgOutputMode').value==='pretty')out=prettyXml(out);$('#svgOutput').value=out;const before=bytes(raw),after=bytes(out),saved=before?Math.max(0,(1-after/before)*100):0;$('#svgSavings').textContent=`${saved.toFixed(1)}% 감소`;$('#svgStats').innerHTML=`<span>${formatBytes(before)} → ${formatBytes(after)}</span><span>${doc.querySelectorAll('*').length} elements</span><span>precision ${precision}</span><span>script/event sanitize</span>`;$('#svgPreviewImage').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(out);$('#svgStatus').textContent='VALID';$('#svgStatus').className='status success';if(notify)toast('SVG를 최적화했습니다.');return out;
    }catch(e){$('#svgStatus').textContent='ERROR';$('#svgStatus').className='status error';$('#svgSavings').textContent=e.message;if(notify)toast('SVG 문법을 확인해주세요.');return'';}}
  $('#optimizeSvg').addEventListener('click',()=>optimizeSvg());['svgRemoveComments','svgRemoveMetadata','svgRemoveDimensions','svgCollapseGroups','svgPrecision','svgOutputMode'].forEach(id=>$('#'+id).addEventListener('change',()=>optimizeSvg(false)));$('#svgFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;$('#svgInput').value=await f.text();optimizeSvg(false);});$('#downloadSvg').addEventListener('click',()=>{const out=$('#svgOutput').value||optimizeSvg(false);if(out)downloadText('optimized.svg',out,'image/svg+xml;charset=utf-8');});

  // Favicon Generator
  let faviconImage=null;
  function roundedRectPath(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function renderFavicon(){const canvas=$('#faviconCanvas'),ctx=canvas.getContext('2d'),size=canvas.width,radius=Number($('#faviconRadius').value)||0;$('#faviconRadiusOut').textContent=`${radius}%`;ctx.clearRect(0,0,size,size);if(!$('#faviconTransparent').checked){roundedRectPath(ctx,0,0,size,size,size*radius/100);ctx.fillStyle=$('#faviconBg').value;ctx.fill();}if(faviconImage){const scale=Math.min(size/faviconImage.width,size/faviconImage.height)*.78,w=faviconImage.width*scale,h=faviconImage.height*scale;ctx.drawImage(faviconImage,(size-w)/2,(size-h)/2,w,h);}else{const text=$('#faviconText').value||'D';ctx.fillStyle=$('#faviconFg').value;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${$('#faviconWeight').value} ${Math.max(54,Math.floor(size*(text.length>2?.42:text.length>1?.55:.68)))}px system-ui, sans-serif`;ctx.fillText(text,size/2,size/2+size*.02,size*.82);}$('#faviconLinks').textContent=`<link rel="icon" type="image/x-icon" href="/favicon.ico">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`;}
  function faviconSizedCanvas(size){const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').drawImage($('#faviconCanvas'),0,0,size,size);return c;}
  function canvasBlob(c,type='image/png',quality=1){return new Promise(resolve=>c.toBlob(resolve,type,quality));}
  async function downloadFaviconPng(size){renderFavicon();const blob=await canvasBlob(faviconSizedCanvas(size));if(blob)downloadBlob(size===180?'apple-touch-icon.png':`favicon-${size}x${size}.png`,blob);}
  async function downloadIco(){renderFavicon();const sizes=[16,32],parts=[];for(const size of sizes){const blob=await canvasBlob(faviconSizedCanvas(size));parts.push({size,bytes:new Uint8Array(await blob.arrayBuffer())});}const headerSize=6+16*parts.length,total=headerSize+parts.reduce((n,p)=>n+p.bytes.length,0),buf=new ArrayBuffer(total),view=new DataView(buf);view.setUint16(0,0,true);view.setUint16(2,1,true);view.setUint16(4,parts.length,true);let entry=6,offset=headerSize;parts.forEach(p=>{view.setUint8(entry,p.size===256?0:p.size);view.setUint8(entry+1,p.size===256?0:p.size);view.setUint8(entry+2,0);view.setUint8(entry+3,0);view.setUint16(entry+4,1,true);view.setUint16(entry+6,32,true);view.setUint32(entry+8,p.bytes.length,true);view.setUint32(entry+12,offset,true);new Uint8Array(buf,offset,p.bytes.length).set(p.bytes);entry+=16;offset+=p.bytes.length;});downloadBlob('favicon.ico',new Blob([buf],{type:'image/x-icon'}));}
  function faviconSvg(){const bg=$('#faviconBg').value,fg=$('#faviconFg').value,text=escapeHtml($('#faviconText').value||'D'),r=Number($('#faviconRadius').value)||0;if(faviconImage){const data=$('#faviconCanvas').toDataURL('image/png');return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><image href="${data}" width="256" height="256"/></svg>`;}return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="${2.56*r}" fill="${$('#faviconTransparent').checked?'none':bg}"/><text x="128" y="136" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="${($('#faviconText').value||'D').length>2?108:150}" font-weight="${$('#faviconWeight').value}" fill="${fg}">${text}</text></svg>`;}
  ['faviconText','faviconBg','faviconFg','faviconRadius','faviconWeight','faviconTransparent'].forEach(id=>$('#'+id).addEventListener('input',renderFavicon));$('#renderFavicon').addEventListener('click',renderFavicon);$('#faviconFile').addEventListener('change',e=>{const f=e.target.files?.[0];if(!f)return;const url=URL.createObjectURL(f),img=new Image();img.onload=()=>{faviconImage=img;renderFavicon();URL.revokeObjectURL(url);};img.src=url;});$('#clearFaviconImage').addEventListener('click',()=>{faviconImage=null;$('#faviconFile').value='';renderFavicon();});$$('[data-favicon-size]').forEach(b=>b.addEventListener('click',()=>downloadFaviconPng(Number(b.dataset.faviconSize))));$('#downloadFaviconIco').addEventListener('click',downloadIco);$('#downloadFaviconSvg').addEventListener('click',()=>downloadText('favicon.svg',faviconSvg(),'image/svg+xml;charset=utf-8'));

  // HTTP Headers / CSP Builder
  function buildHeaderPairs(){const headers=[];const origin=$('#headerCorsOrigin').value.trim(),methods=$('#headerMethods').value.trim();if(origin)headers.push(['Access-Control-Allow-Origin',origin]);if(methods)headers.push(['Access-Control-Allow-Methods',methods]);if($('#headerCredentials').checked)headers.push(['Access-Control-Allow-Credentials','true']);const cache={"no-store":'no-store',html:'public, max-age=0, must-revalidate',assets:'public, max-age=86400',immutable:'public, max-age=31536000, immutable'}[$('#headerCache').value];headers.push(['Cache-Control',cache]);if($('#hdrCsp').checked){const csp=[['default-src',$('#cspDefault').value],['script-src',$('#cspScript').value],['style-src',$('#cspStyle').value],['img-src',$('#cspImg').value],['connect-src',$('#cspConnect').value],['font-src',$('#cspFont').value],['object-src',"'none'"],['base-uri',"'self'"],['frame-ancestors',"'none'"]].filter(([,v])=>v.trim()).map(([k,v])=>`${k} ${v.trim()}`).join('; ');headers.push(['Content-Security-Policy',csp]);}if($('#hdrNosniff').checked)headers.push(['X-Content-Type-Options','nosniff']);if($('#hdrFrame').checked)headers.push(['X-Frame-Options','DENY']);if($('#hdrReferrer').checked)headers.push(['Referrer-Policy','strict-origin-when-cross-origin']);if($('#hdrPermissions').checked)headers.push(['Permissions-Policy','camera=(), microphone=(), geolocation=()']);if($('#hdrHsts').checked)headers.push(['Strict-Transport-Security','max-age=31536000; includeSubDomains']);return headers;}
  function buildHeaders(notify=true){const pairs=buildHeaderPairs(),format=$('#headerFormat').value;if($('#headerCredentials').checked&&$('#headerCorsOrigin').value.trim()==='*'&&notify)toast('Credentials 사용 시 CORS Origin * 대신 명시적 Origin을 사용하세요.');let out='';if(format==='generic')out=pairs.map(([k,v])=>`${k}: ${v}`).join('\n');else if(format==='nginx')out=pairs.map(([k,v])=>`add_header ${k} "${v.replaceAll('"','\\"')}" always;`).join('\n');else out=`/*\n${pairs.map(([k,v])=>`  ${k}: ${v}`).join('\n')}`;$('#headerOutput').value=out;if(notify)toast(`${pairs.length}개의 헤더를 생성했습니다.`);return out;}
  $('#buildHeaders').addEventListener('click',()=>buildHeaders());['headerCorsOrigin','headerMethods','headerCredentials','headerCache','cspDefault','cspScript','cspStyle','cspImg','cspConnect','cspFont','hdrCsp','hdrNosniff','hdrFrame','hdrReferrer','hdrPermissions','hdrHsts','headerFormat'].forEach(id=>$('#'+id).addEventListener('input',()=>buildHeaders(false)));$('#downloadHeaders').addEventListener('click',()=>{const f=$('#headerFormat').value,name=f==='netlify'?'_headers':f==='nginx'?'headers.conf':'headers.txt';downloadText(name,$('#headerOutput').value);});

  // CSS Unit Converter + clamp
  function unitToPx(value,unit,root,parent,vw,vh){if(unit==='px')return value;if(unit==='rem')return value*root;if(unit==='em')return value*parent;if(unit==='percent')return value/100*parent;if(unit==='vw')return value/100*vw;if(unit==='vh')return value/100*vh;if(unit==='pt')return value*96/72;return value;}
  function trimNum(n){if(!Number.isFinite(n))return'—';return Number(n.toFixed(6)).toString();}
  function convertCssUnits(notify=true){const value=Number($('#unitValue').value),root=Math.max(.01,Number($('#unitRoot').value)||16),parent=Math.max(.01,Number($('#unitParent').value)||16),vw=Math.max(1,Number($('#unitVw').value)||1440),vh=Math.max(1,Number($('#unitVh').value)||900);if(!Number.isFinite(value))return;const px=unitToPx(value,$('#unitFrom').value,root,parent,vw,vh),vals={px,rem:px/root,em:px/parent,percent:px/parent*100,vw:px/vw*100,vh:px/vh*100,pt:px*72/96},labels={px:'px',rem:'rem',em:'em',percent:'%',vw:'vw',vh:'vh',pt:'pt'};$('#unitResults').innerHTML=Object.entries(vals).map(([k,v])=>`<div class="unit-result"><span>${labels[k]}</span><strong>${trimNum(v)}${labels[k]}</strong></div>`).join('');$('#unitCss').textContent=Object.entries(vals).map(([k,v])=>`/* ${labels[k]} */ ${trimNum(v)}${labels[k]}`).join('\n');if(notify)toast('CSS 단위를 변환했습니다.');return vals;}
  function buildClamp(){const min=Number($('#clampMin').value)||0,pref=Number($('#clampPreferred').value)||0,max=Number($('#clampMax').value)||0,root=Math.max(.01,Number($('#clampRoot').value)||16);const lo=Math.min(min,max),hi=Math.max(min,max),out=`clamp(${trimNum(lo/root)}rem, ${trimNum(pref)}vw, ${trimNum(hi/root)}rem)`;$('#clampOutput').textContent=`font-size: ${out};\n/* ${lo}px → fluid ${pref}vw → ${hi}px, root ${root}px */`;}
  $('#convertUnits').addEventListener('click',()=>convertCssUnits());['unitValue','unitFrom','unitRoot','unitParent','unitVw','unitVh'].forEach(id=>$('#'+id).addEventListener('input',()=>convertCssUnits(false)));$('#copyUnitResults').addEventListener('click',()=>copyText($('#unitCss').textContent));$('#buildClamp').addEventListener('click',buildClamp);['clampMin','clampPreferred','clampMax','clampRoot'].forEach(id=>$('#'+id).addEventListener('input',buildClamp));

  // Initial values without forcing a selected tool
  generateLanding(); generateReadme(); renderMarkdown(); renderJsonTree(); analyzeColors(); renderCssLab(); textLabStats(); buildApiCode(); $('#formatSql').click();
  convertYamlToJson(false); validateJsonSchema(false); calculateCronRuns(false); generateMockData(false); optimizeSvg(false); renderFavicon(); buildHeaders(false); convertCssUnits(false); buildClamp();
})();
