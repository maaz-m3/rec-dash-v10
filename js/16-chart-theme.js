// Chart.js presentation only. Keep the datasets, axis scales and tooltip callbacks intact.
(() => {
  if (!window.Chart) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.family = family;
  Chart.defaults.color = '#59534f';
  Object.assign(Chart.defaults.plugins.tooltip, {
    backgroundColor: 'rgba(43,36,32,.96)', padding: 12, cornerRadius: 10,
    boxPadding: 5, usePointStyle: true, bodySpacing: 5
  });

  function tint(color, ratio) {
    const channels = color.slice(1).match(/../g).map(n => parseInt(n, 16));
    return 'rgb(' + channels.map(n => Math.round(n + (255 - n) * ratio)).join(',') + ')';
  }

  function barFill(colors) {
    return context => {
      const color = Array.isArray(colors) ? colors[context.dataIndex ?? 0] : colors;
      const {ctx, chartArea: area, options} = context.chart;
      if (!area || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return color;
      const horizontal = options.indexAxis === 'y';
      const gradient = horizontal
        ? ctx.createLinearGradient(area.left, 0, area.right, 0)
        : ctx.createLinearGradient(0, area.bottom, 0, area.top);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, tint(color, .29));
      return gradient;
    };
  }

  Chart.register({
    id: 'talentLensGlass',
    beforeInit(chart) {
      const {type, options} = chart.config;
      if (reduced.matches) chart.options.animation = false;
      else if (options.animation !== false) {
        chart.options.animation = { duration: 720, easing: 'easeOutQuart' };
        if (type === 'bar') chart.options.animation.delay = context =>
          context.type === 'data' && context.mode === 'default' ? Math.min(context.dataIndex * 38, 240) : 0;
      }
      for (const dataset of chart.data.datasets) {
        if (type === 'bar') {
          dataset.backgroundColor = barFill(dataset.backgroundColor);
          dataset.maxBarThickness ??= 42;
          dataset.borderRadius ??= 7;
          dataset.hoverBorderWidth = 1;
          dataset.hoverBorderColor = '#8d390c';
        } else if (type === 'doughnut') {
          dataset.borderRadius = 5;
          dataset.spacing = 2;
          dataset.hoverOffset = 6;
        } else if (type === 'scatter') {
          dataset.pointHoverBackgroundColor = '#c7450b';
          dataset.pointHoverBorderWidth = 2;
        } else if (type === 'radar' && dataset.pointRadius) {
          dataset.pointBorderColor = '#fff';
          dataset.pointBorderWidth = 1.5;
          dataset.pointHoverRadius = 6;
        }
      }
    },
    afterDatasetsDraw(chart) {
      if (chart.config.type !== 'doughnut') return;
      const arc = chart.getDatasetMeta(0).data[0];
      if (!arc || arc.innerRadius < 28) return;
      const total = chart.data.datasets[0].data.reduce((sum, v, i) =>
        sum + (chart.getDataVisibility(i) ? v : 0), 0);
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#302b27';
      ctx.font = '650 ' + Math.min(26, arc.innerRadius * .5) + 'px ' + family;
      ctx.fillText(String(total), arc.x, arc.y - 7, arc.innerRadius * 1.5);
      ctx.fillStyle = '#675e56';
      ctx.font = '500 11px ' + family;
      ctx.fillText('Shown', arc.x, arc.y + 13, arc.innerRadius * 1.55);
      ctx.restore();
    }
  });
})();
