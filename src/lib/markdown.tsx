import { useMemo } from 'react';
import { marked } from 'marked';
import hljs from 'highlight.js/lib/core';
import cpp from 'highlight.js/lib/languages/cpp';
import python from 'highlight.js/lib/languages/python';
import bash from 'highlight.js/lib/languages/bash';
import typescript from 'highlight.js/lib/languages/typescript';
import css from 'highlight.js/lib/languages/css';
import json from 'highlight.js/lib/languages/json';

hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c++', cpp);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('zsh', bash);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('css', css);
hljs.registerLanguage('json', json);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const renderer = new marked.Renderer();
renderer.code = ({ text, lang }) => {
  const cleanLang = (lang ?? '').trim().toLowerCase();
  const hasLang = cleanLang && hljs.getLanguage(cleanLang);
  const highlighted = hasLang
    ? hljs.highlight(text, { language: cleanLang }).value
    : escapeHtml(text);
  const label = cleanLang ? `<span class="code-lang">${escapeHtml(cleanLang)}</span>` : '';
  return `<div class="code-block">${label}<pre><code class="hljs">${highlighted}</code></pre></div>`;
};

marked.setOptions({
  renderer,
  gfm: true,
  breaks: false,
});

export function MarkdownView({ content }: { content: string }) {
  const html = useMemo(() => marked.parse(content, { async: false }) as string, [content]);
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
