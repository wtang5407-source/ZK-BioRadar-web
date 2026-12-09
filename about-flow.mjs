const stages = [
  ['采集原件', '每条蓝线对应交底文件列出的一条来源或采集栏目。白色光点代表原件记录。'],
  ['关联对象', '以试验登记号为线索，将分散的记录关联到同一项试验。'],
  ['识别变化', '对照两版登记，发现预计主要完成日期从 2025 年 12 月推迟至 2026 年 12 月。'],
  ['整理成刊', '把已确认的变化写入情报卡。研究员可以打开版本对照和原件，核对变化与证据。']
];

const sources = [
  ['临床登记', '试验登记号、申办方、分期、招募状态和计划日期。登记更新可按编号关联前后版本。'],
  ['监管公告', '药品审评、批准、风险通告和监管名单等文件。可按机构、产品和公告日期追溯。'],
  ['企业披露', '公司公告、管线进展和交易披露等材料。保留发布主体及材料出处。'],
  ['研究文献', '期刊论文和预印本的公开信息。保留文献标识与出处，明确区分材料类型。']
];
const sourceLevels = [.18, .39, .61, .82];
// Count collection channels in the briefing, grouping filings and company/media under disclosures.
const streamLabels = [
  ['ClinicalTrials.gov', 'AACT 历史快照', 'ChiCTR', 'CDE 临床试验登记', 'WHO ICTRP'],
  ['CDE 信息公开', 'CDE 化学药目录集', 'CDE 品种公示', 'CDE 附条件批准', 'CDE 指导原则', 'CDE 工作动态',
    ...Array.from({ length: 6 }, (_, i) => 'NMPA 药品栏目 ' + (i + 1)),
    'FDA 说明书', 'FDA 橙皮书', 'Drugs@FDA', 'FDA 召回', 'FDA 完整回应函', 'FDA 警告信',
    'FDA 新闻稿', 'FDA 安全通讯', 'EMA 药品总表', 'EMA 新闻'],
  ['巨潮资讯', '港交所公告', '港交所定期报告', 'SEC 临时公告', 'SEC 财报', '江苏药企官网',
    ...Array.from({ length: 4 }, (_, i) => '中国医药创新促进会栏目 ' + (i + 1)),
    '医药魔方', '动脉网', '罗氏新闻稿', '药企新闻 RSS'],
  ['PubMed', 'Europe PMC', 'bioRxiv', 'medRxiv', 'arXiv']
];
const sourceStreams = streamLabels.map(labels => labels.length);
const atlasLinks = [
  [-.35, -.45, -1], [.41, -.36, -1], [.24, .47, -1], [-.36, .25, -1],
  [-.72, -.31, 0], [-.52, -.72, 0], [.72, -.6, 1], [.78, -.12, 1],
  [.53, .71, 2], [-.39, .69, 3], [-.76, .22, 3]
];
const systems = [
  ['Fabric', '存原件与版本', 0], ['Atlas', '关联研究对象', 1],
  ['BioCheck', '核对事实与出处', 2], ['MechEvidence', '评估机制证据', 2],
  ['BioRadar', '识别变化与成刊', 3]
];
const radarData = Array.from({ length: 23 }, (_, index) => ({
  distance: .16 + (index * 31 % 76) / 100,
  direction: index * 2.39996,
  selected: [3, 10, 17].includes(index)
}));

export function createAboutFlow({ node, button, signal, onReport }) {
  const canvas = node('canvas', 'evidence-flow-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const stage = node('div', 'evidence-flow-stage', canvas);
  const tooltip = node('div', 'evidence-flow-tooltip');
  tooltip.hidden = true;
  let pointer;
  stage.addEventListener('pointermove', event => {
    const rect = stage.getBoundingClientRect();
    pointer = event.target === canvas ? [event.clientX - rect.left, event.clientY - rect.top] : undefined;
    draw();
  });
  stage.addEventListener('pointerleave', () => { pointer = undefined; tooltip.hidden = true; });
  const note = node('p', 'evidence-flow-note');
  const noteText = node('span');
  const noteTitle = node('strong');
  note.append(noteTitle, noteText);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches;
  let tracing = false;
  let showEvidence = false;
  let complete = false;
  let selectedSource = 0;
  let exploring = false;
  let index = 0;
  let elapsed = 0;
  let lastFrame;
  let frame;
  let visible = false;
  let width = 0;
  let height = 0;

  const systemsMap = node('div', 'evidence-flow-systems', ...systems.map(([name, role]) =>
    node('div', '', node('strong', '', name), node('span', '', role))));
  const inputs = sources.map(([title], value) => {
    const source = button(title, 'evidence-flow-input', () => {
      selectedSource = value; exploring = true; tracing = showEvidence = complete = false; index = 0; elapsed = 0;
      reflect(); syncPlayback(); draw();
    });
    source.style.top = (sourceLevels[value] * 100) + '%';
    return source;
  });
  const object = node('div', 'evidence-flow-object');
  object.append(node('span', 'evidence-flow-orbit'), node('strong', '', '试验资料'), node('small', '', 'NCT07028268'));
  const atlasLabel = node('span', 'evidence-flow-atlas-label', '同一试验');
  const change = node('div', 'evidence-flow-change', '发现变更');
  change.hidden = true;
  const output = button('', 'evidence-flow-result', () => {
    if (!complete) return;
    if (showEvidence) { onReport(); return; }
    showEvidence = true; tracing = !reduced.matches; elapsed = 0;
    reflect(); draw(); syncPlayback();
  });
  output.setAttribute('aria-label', '资讯卡，查看成卡与证据卷宗');
  const cardIcon = node('span', 'evidence-flow-card-icon', node('i'), node('i'), node('i'));
  cardIcon.setAttribute('aria-hidden', 'true');
  output.append(cardIcon);
  stage.append(...inputs, object, atlasLabel, change, output, tooltip);
  const details = node('div', 'evidence-flow-details');
  const references = [
    ['上一版', '2025 年 12 月'],
    ['当前版', '2026 年 12 月']
  ];

  function reflect() {
    stage.dataset.step = String(index);
    stage.dataset.exploring = String(exploring);
    stage.dataset.evidence = String(showEvidence);
    stage.dataset.complete = String(complete);
    inputs.forEach((input, value) => input.setAttribute('aria-pressed', String(exploring && value === selectedSource)));
    [...systemsMap.children].forEach((item, value) => {
      item.dataset.active = String(!exploring && index === systems[value][2]);
    });
    [noteTitle.textContent, noteText.textContent] = exploring ? sources[selectedSource] : stages[index];
    if (exploring) noteText.textContent += ' 图中展示 ' + sourceStreams[selectedSource] + ' 条采集通道。';
    if (showEvidence) {
      noteTitle.textContent = '证据回溯';
      noteText.textContent = '沿引用回到同一试验的两版原件。登记材料未说明推迟的原因。';
    }
    output.title = showEvidence ? '打开证据卷宗' : complete ? '回溯证据' : '查看成卡';
    output.setAttribute('aria-label', output.title);
    details.replaceChildren(...(index === 2 || showEvidence ?
      references.map(([label, value]) => node('div', '', node('span', '', label), node('strong', '', value))) :
      exploring ? [node('div', '', node('span', '', 'Fabric'), node('strong', '', '保存原件与版本')),
        node('div', '', node('span', '', 'Atlas'), node('strong', '', '识别对象与关联记录'))] :
      complete ? [node('div', '', node('span', '', '命中原因'), node('strong', '', '登记版本差异')),
        node('div', '', node('span', '', '证据状态'), node('strong', '', '可对照两版登记'))] : []));
    details.hidden = !details.childElementCount;
  }

  const ctx = canvas.getContext('2d');
  function draw() {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const atlasX = width * .43;
    const atlasY = height * .35;
    const radX = atlasX;
    const radY = atlasY;
    const joining = index === 1 && !exploring;
    const joinTime = playing && !reduced.matches ? elapsed : 2800;
    const reveal = joining ? Math.max(0, Math.min(1, (joinTime - 950) / 600)) : 1;
    const radius = Math.min(height * .50, width * .235) * reveal;
    const tilt = .59;
    const scanning = index === 2 && !exploring && !showEvidence;
    const moving = scanning && playing && !reduced.matches;
    const wave = scanning ? (moving ? elapsed / 1930 : .80) : -1;
    const hit = scanning && radarData.some(point => point.selected && wave >= point.distance);
    stage.dataset.hit = String(hit);
    change.hidden = !hit;
    stage.dataset.atlasPoint = String(!exploring && !showEvidence && (index > 1 || joining && joinTime >= 950));
    stage.dataset.atlasLabel = String(joining && joinTime >= 2260);
    const arrivals = [3, 10, 17].map(n => n * 24 + 1700);
    stage.dataset.arrival = String(index === 3 && !showEvidence &&
      arrivals.some(time => elapsed >= time && elapsed <= time + 300));

    function dot(x, y, color, size, glow) {
      ctx.fillStyle = ctx.shadowColor = color;
      ctx.shadowBlur = glow;
      ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    function curve(startX, startY, endX, endY, t) {
      const u = 1 - t;
      return [u ** 3 * startX + 3 * u * t * (startX + endX) / 2 + t ** 3 * endX,
        u * u * (1 + 2 * t) * startY + t * t * (3 - 2 * t) * endY];
    }

    let nearest;
    function trace(startX, startY, endX, endY, color, lit, offset = 0, label) {
      const mid = (startX + endX) / 2;
      ctx.strokeStyle = color; ctx.lineWidth = lit ? 1.1 : .8;
      ctx.beginPath(); ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(mid, startY, mid, endY, endX, endY);
      ctx.stroke();
      if (pointer && label && pointer[0] >= startX && pointer[0] < endX - 12) {
        let lower = 0, upper = 1;
        for (let step = 0; step < 12; step++) {
          const middle = (lower + upper) / 2;
          if (curve(startX, startY, endX, endY, middle)[0] < pointer[0]) lower = middle;
          else upper = middle;
        }
        const distance = Math.abs(curve(startX, startY, endX, endY, (lower + upper) / 2)[1] - pointer[1]);
        if (distance < (nearest?.distance ?? 5)) nearest = { label, distance };
      }
      if (!lit) return;
      const progress = reduced.matches ? .65 : (elapsed / 1800 + offset) % 1;
      const t = showEvidence ? 1 - progress : progress;
      const [x, y] = curve(startX, startY, endX, endY, t);
      dot(x, y, '#ffffff', 1.75, 7);
    }

    sourceLevels.forEach((level, source) => {
      const lit = showEvidence ? source === 0 : exploring ? source === selectedSource : index === 0 || joining && joinTime < 950;
      for (let lane = 0; lane < sourceStreams[source]; lane++) {
        const offset = (lane / (sourceStreams[source] - 1) - .5) * Math.min(62, height * .17);
        trace(width * .13, height * level + offset, atlasX, atlasY + offset * .08,
          lit ? 'rgba(103,137,190,.86)' : 'rgba(103,137,190,.24)', lit, source / 5 + lane / 7, streamLabels[source][lane]);
      }
    });
    const reportX = width * .88;
    const reportY = height * .5;
    trace(radX, radY, reportX, reportY, showEvidence ? '#eb4425' : 'rgba(103,137,190,.62)', showEvidence);
    tooltip.hidden = !nearest;
    if (nearest) {
      tooltip.textContent = nearest.label;
      tooltip.style.left = Math.min(pointer[0] + 10, width * .67) + 'px';
      tooltip.style.top = Math.max(pointer[1] - 34, 0) + 'px';
    }
    if (index === 0 || exploring || reveal === 0) return;

    function project(x, y) {
      const gap = Math.hypot(x, y) - wave;
      const lift = moving ? Math.exp(-gap * gap * 70) * Math.sin(gap * 20) * 8 : 0;
      return [radX + x * radius, radY + y * radius * tilt - lift];
    }
    ctx.lineWidth = .85;
    if (index < 3) for (const flip of [false, true]) {
      for (let line = -6; line <= 6; line++) {
        const fixed = line / 7;
        const end = Math.sqrt(1 - fixed * fixed);
        let previous;
        for (let step = 0; step <= 24; step++) {
          const along = -end + end * step / 12;
          const point = flip ? project(along, fixed) : project(fixed, along);
          if (previous) {
            const distance = Math.hypot(fixed, along - end / 24);
            const fade = Math.max(0, Math.min(1, (1 - distance) / .43));
            ctx.strokeStyle = 'rgba(103,137,190,' + (.72 * fade * fade) + ')';
            ctx.beginPath(); ctx.moveTo(...previous); ctx.lineTo(...point); ctx.stroke();
          }
          previous = point;
        }
      }
    }
    if (joining) {
      const growth = Math.max(0, Math.min(1, (joinTime - 1420) / 700));
      const fade = Math.max(0, Math.min(1, (2800 - joinTime) / 380));
      ctx.save();
      ctx.globalAlpha = playing && !reduced.matches ? fade : 1;
      const points = atlasLinks.map(([x, y]) => project(x * (1.55 - .55 * growth), y * (1.55 - .55 * growth)));
      ctx.strokeStyle = 'rgba(103,137,190,.84)'; ctx.lineWidth = 1.15;
      if (growth >= 1) for (const [i, [, , parent]] of atlasLinks.entries()) {
        ctx.beginPath(); ctx.moveTo(...points[i]); ctx.lineTo(...(points[parent] || [atlasX, atlasY])); ctx.stroke();
      }
      if (growth > 0) for (const point of points) dot(...point, '#ffffff', 2.4, 7);
      if (growth >= 1) dot(atlasX, atlasY, '#eb4425', 5, 15);
      ctx.restore();
    }
    if (scanning) {
      ctx.save();
      ctx.translate(radX, radY); ctx.scale(1, tilt);
      const outer = (wave + .14) * radius;
      const inner = Math.max(0, (wave - .17) * radius);
      const glow = ctx.createRadialGradient(0, 0, inner, 0, 0, outer);
      const opacity = moving ? Math.max(0, 1 - wave / 1.45) ** 1.2 : .55;
      glow.addColorStop(0, 'rgba(235,68,37,0)');
      glow.addColorStop(.46, 'rgba(235,68,37,' + opacity * .78 + ')');
      glow.addColorStop(1, 'rgba(235,68,37,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-outer, -outer, outer * 2, outer * 2);
      ctx.restore();
    }

    if (index >= 2) for (const [n, point] of radarData.entries()) {
      if (index === 3 && !point.selected) continue;
      const [x, y] = project(Math.cos(point.direction) * point.distance, Math.sin(point.direction) * point.distance);
      const swept = scanning && Math.abs(wave - point.distance) < .10;
      const selected = point.selected && (index === 3 || scanning && wave >= point.distance);
      if (selected && index === 3 && !showEvidence) {
        const t = Math.max(0, Math.min(1, (elapsed - n * 24) / 1700));
        if (t < .25) {
          const merge = 1 - (1 - t / .25) ** 2;
          dot(x + (radX - x) * merge, y + (radY - y) * merge, '#ffff00', 3.2, 15);
        } else {
          dot(...curve(radX, radY, reportX, reportY, (t - .25) / .75), '#ffff00', 3.2, 15);
        }
      } else {
        dot(x, y, selected ? '#ffff00' : swept ? '#ffffff' : 'rgba(255,255,255,.77)',
          selected || swept ? 2.85 : 1.55, selected || swept ? 12 : 0);
      }
    }
  }

  function measure() {
    ({ width, height } = stage.getBoundingClientRect());
    if (!ctx || !width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); draw();
  }
  function tick(now) {
    frame = undefined;
    const delta = lastFrame == null ? 0 : now - lastFrame;
    if (lastFrame == null || delta >= 32) {
      lastFrame = now;
      elapsed += Math.min(delta, 100);
      if (tracing && elapsed >= 1500) { tracing = false; elapsed = 0; }
      if (playing && elapsed >= (complete ? 4000 : 2800)) {
        elapsed = 0;
        exploring = showEvidence = tracing = false;
        index = (index + 1) % stages.length;
        complete = index === stages.length - 1;
        reflect();
      }
      draw();
    }
    syncPlayback();
  }
  function syncPlayback() {
    if ((playing || tracing) && visible && !document.hidden && !signal.aborted) {
      frame ??= requestAnimationFrame(tick);
    } else {
      if (frame != null) cancelAnimationFrame(frame);
      frame = lastFrame = undefined;
    }
  }
  const resize = new ResizeObserver(measure);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) stage.dataset.revealed = 'true';
    syncPlayback();
  });
  resize.observe(stage); intersection.observe(stage);
  document.addEventListener('visibilitychange', syncPlayback, { signal });
  reduced.addEventListener('change', () => {
    playing = !reduced.matches;
    if (!playing) tracing = false;
    reflect(); syncPlayback(); draw();
  }, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); intersection.disconnect(); syncPlayback(); }, { once: true });
  reflect();

  return node('section', 'about-workflow-section',
    node('div', 'about-flow', node('h1', '', '发现重要变化，把依据交给研究员'),
      node('p', 'evidence-flow-example', 'BioRadar 全景图 · 点击信源探索数据底座，观看一张资讯卡如何生成。'),
      stage, systemsMap, note, details));
}
