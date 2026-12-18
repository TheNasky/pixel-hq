// A small, safe markdown renderer for Claude's messages: everything is escaped first, then only a
// fixed set of constructs becomes HTML. Links open outside (http/https only).
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const FENCE = /^\s*(```+|~~~+)\s*([\w+#.-]*)\s*$/;
const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;

export function md(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  return blocks(lines);
}

function blocks(lines) {
  let out = '';
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }

    let m = l.match(FENCE);
    if (m) {
      const fence = m[1];
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) code.push(lines[i++]);
      i++;
      out += `<pre class="code"${m[2] ? ` data-lang="${esc(m[2])}"` : ''}><button class="cpy" data-act="copycode" title="Copy">Copy</button><code>${esc(dedent(code).join('\n'))}</code></pre>`;
      continue;
    }

    m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (m) { const lv = Math.min(6, m[1].length + 2); out += `<h${lv} class="mh">${inline(m[2])}</h${lv}>`; i++; continue; }

    if (HR.test(l)) { out += '<hr>'; i++; continue; }

    if (l.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      const rows = [];
      const head = cells(l);
      const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : ''));
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      const td = (c, k, tag) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ''}>${inline(c)}</${tag}>`;
      out += `<div class="tbl"><table><thead><tr>${head.map((c, k) => td(c, k, 'th')).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, k) => td(r[k] || '', k, 'td')).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }

    if (/^\s{0,3}>/.test(l)) {
      const q = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) q.push(lines[i++].replace(/^\s{0,3}>\s?/, ''));
      out += `<blockquote>${blocks(q)}</blockquote>`;
      continue;
    }

    m = l.match(LIST);
    if (m) { const r = list(lines, i); out += r.html; i = r.next; continue; }

    // Paragraph: runs until a blank line or another block starts.
    const para = [];
    while (i < lines.length && lines[i].trim() && !FENCE.test(lines[i]) && !LIST.test(lines[i]) && !/^\s{0,3}(#{1,6}\s|>)/.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) { para.push(lines[i++].trim()); }
    out += `<p>${para.map(inline).join('<br>')}</p>`;
  }
  return out;
}

function list(lines, i) {
  const first = lines[i].match(LIST);
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  while (i < lines.length) {
    const m = lines[i].match(LIST);
    if (m && m[1].length === indent && /\d/.test(m[2]) === ordered) {
      const body = [m[3]];
      i++;
      // The item's own lines: anything indented deeper, and blank lines followed by deeper lines.
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          const nx = lines.slice(i + 1).find((x) => x.trim());
          if (nx !== undefined && nx.match(/^\s*/)[0].length > indent) { body.push(''); i++; continue; }
          break;
        }
        const ind = l.match(/^\s*/)[0].length;
        if (ind > indent) { body.push(l); i++; continue; }
        break;
      }
      items.push(body);
      continue;
    }
    break;
  }
  const li = items.map((body) => {
    const rest = dedent(body.slice(1));
    const inner = rest.some((x) => x.trim()) ? blocks([body[0], ...rest]) : `<p>${inline(body[0])}</p>`;
    const task = body[0].match(/^\[( |x|X)\]\s+/);
    return task ? `<li class="task ${task[1] === ' ' ? '' : 'done'}">${inner.replace(/^<p>\[( |x|X)\]\s+/, '<p>')}</li>` : `<li>${inner}</li>`;
  }).join('');
  return { html: ordered ? `<ol${startNum !== 1 ? ` start="${startNum}"` : ''}>${li}</ol>` : `<ul>${li}</ul>`, next: i };
}

function cells(l) {
  return l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function dedent(ls) {
  const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
  return Number.isFinite(ind) && ind > 0 ? ls.map((l) => l.slice(ind)) : ls;
}

// Inline: code spans are protected first, then links, emphasis and bare URLs.
export function inline(s) {
  const keep = [];
  const hold = (html) => `\u0000${keep.push(html) - 1}\u0000`;
  let t = String(s).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => hold(`<code>${esc(code.trim())}</code>`));
  t = t.replace(/\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, href) => hold(link(href, inlineText(label))));
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g, (_, pre, url) => pre + hold(link(url, esc(url))));
  t = esc(t);
  t = t.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<b>$1</b>').replace(/__(?=\S)([\s\S]*?\S)__/g, '<b>$1</b>');
  t = t.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\w)/g, '$1<i>$2</i>').replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<i>$2</i>');
  t = t.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, k) => keep[+k]);
}

function inlineText(s) { return inline(s); }

function link(href, html) {
  if (/^https?:\/\//i.test(href)) return `<a href="${esc(href)}" target="_blank" rel="noreferrer">${html}</a>`;
  if (/^claude:\/\/claude\.ai\/epitaxy\/local_[\w-]+$/.test(href)) return `<a href="${esc(href)}">${html}</a>`;
  return `<span class="lk" title="${esc(href)}">${html}</span>`; // local paths: shown, not followed
}

// Plain text (your own messages): escaped, links clickable, line breaks kept.
export function plain(s) {
  return String(s || '').split('\n').map((l) => inlinePlain(l)).join('<br>');
}
function inlinePlain(l) {
  const keep = [];
  const t = l.replace(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g, (u) => `\u0000${keep.push(link(u, esc(u))) - 1}\u0000`);
  return esc(t).replace(/\u0000(\d+)\u0000/g, (_, k) => keep[+k]);
}
