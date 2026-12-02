<template>
  <div class="md-body" ref="mdContainer">
    <template v-for="(chunk, idx) in chunks" :key="idx">
      <div v-if="chunk.type === 'html'" v-html="chunk.html"></div>
      <FigureEmbed v-else-if="chunk.type === 'fig'" :figId="chunk.figId" :caption="chunk.caption" :num="chunk.num" />
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, onUpdated, ref, nextTick } from 'vue';
import { marked } from 'marked';
import FigureEmbed from './FigureEmbed.vue';
import reportData from '../generated/reportData.json';

const props = defineProps({
  markdown: { type: String, required: true },
  figures: { type: Array, default: () => [] },
});

const mdContainer = ref(null);

const figNumMap = computed(() => {
  const m = {};
  (props.figures || []).forEach(f => { m[f.id] = f.num; });
  return m;
});

function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function decorateHtml(html) {
  // Add IDs on h2/h3 for scroll-spy
  let out = html.replace(/<(h[23])>(.*?)<\/\1>/gi, (_, tag, inner) => {
    const clean = inner.replace(/<[^>]+>/g, '');
    return `<${tag} id="${slugify(clean)}">${inner}</${tag}>`;
  });

  // Wrap provenance badges distinctly
  out = out.replace(/\[measured by us\]/gi, '<span class="prov-badge prov-measured">✓ measured by us</span>');
  out = out.replace(/\[reported by (?:the )?(?:training )?notebook\]/gi, '<span class="prov-badge prov-notebook">ⓘ reported by notebook</span>');

  // Wrap tables cleanly inside horizontal scroll wrappers
  out = out.replace(/<table>/g, '<div class="table-scroll"><table>').replace(/<\/table>/g, '</table></div>');

  // Wrap "What could go wrong" & "Deep dive" subsections in collapsible details
  out = out.replace(
    /<h3 id="what-could-go-wrong">What could go wrong<\/h3>([\s\S]*?)(?=<h[23]|$)/i,
    '<details class="deep-dive"><summary>Deep Dive: What could go wrong (Failure Modes)</summary><div>$1</div></details>'
  );

  // Auto-wrap first occurrence of glossary terms inside paragraph <p> tags
  const seenTerms = new Set();
  const terms = Object.keys(reportData.glossary || {}).sort((a, b) => b.length - a.length);
  out = out.replace(/<p>([\s\S]*?)<\/p>/g, (full, inner) => {
    let pText = inner;
    for (const term of terms) {
      if (seenTerms.has(term) || term.length < 4) continue;
      const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?<!<[^>]*)\\b(${esc})\\b(?![^<]*>)`, '');
      if (re.test(pText)) {
        seenTerms.add(term);
        const def = (reportData.glossary[term] || '').replace(/"/g, '&quot;');
        pText = pText.replace(re, `<span class="gloss-term" tabindex="0" data-def="${def}">$1</span>`);
      }
    }
    return `<p>${pText}</p>`;
  });

  return out;
}

const chunks = computed(() => {
  // Split markdown on ![Caption](fig:id) lines so figures mount as live interactive Vue components
  const lines = (props.markdown || '').split('\n');
  const res = [];
  let buf = [];
  const figRe = /^!\[([^\]]*)\]\(fig:([^)]+)\)\s*$/;

  for (const line of lines) {
    const m = line.match(figRe);
    if (m) {
      if (buf.length) {
        res.push({ type: 'html', html: decorateHtml(marked.parse(buf.join('\n'))) });
        buf = [];
      }
      res.push({ type: 'fig', caption: m[1], figId: m[2], num: figNumMap.value[m[2]] || '' });
    } else {
      buf.push(line);
    }
  }
  if (buf.length) {
    res.push({ type: 'html', html: decorateHtml(marked.parse(buf.join('\n'))) });
  }
  return res;
});

function attachCopyButtons() {
  nextTick(() => {
    if (!mdContainer.value) return;
    mdContainer.value.querySelectorAll('pre').forEach(pre => {
      if (pre.querySelector('.copy-code-btn')) return;
      const btn = document.createElement('button');
      btn.className = 'copy-code-btn';
      btn.textContent = 'Copy';
      btn.onclick = async () => {
        const txt = pre.querySelector('code')?.innerText || pre.innerText;
        try {
          await navigator.clipboard.writeText(txt);
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
        } catch {
          btn.textContent = 'Copy Ready';
        }
      };
      pre.appendChild(btn);
    });
  });
}

onMounted(attachCopyButtons);
onUpdated(attachCopyButtons);
</script>
