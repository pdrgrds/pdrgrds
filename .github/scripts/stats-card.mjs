// Genera una tarjeta SVG con las contribuciones del último año (incluye las privadas
// que GitHub muestra en el perfil). Uso: node stats-card.mjs <usuario> <salida.svg>
// Sin GITHUB_TOKEN usa datos de ejemplo (para previsualizar localmente).
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const [user = "pdrgrds", out = "dist/stats.svg"] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;

const QUERY = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

async function fetchData() {
  if (!token) {
    const days = Array.from({ length: 365 }, (_, i) => ({
      date: new Date(Date.now() - (364 - i) * 864e5).toISOString().slice(0, 10),
      contributionCount: Math.random() < 0.55 ? Math.ceil(Math.random() * 6) : 0,
    }));
    return {
      totalCommitContributions: 120, totalPullRequestContributions: 14,
      totalPullRequestReviewContributions: 3, restrictedContributionsCount: 390,
      contributionCalendar: { totalContributions: 553, weeks: [{ contributionDays: days }] },
    };
  }
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "stats-card" },
    body: JSON.stringify({ query: QUERY, variables: { login: user } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data.user.contributionsCollection;
}

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) {
    run = d.contributionCount > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // La racha actual no se rompe si hoy todavía no hay contribuciones.
  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--;
  for (; i >= 0 && days[i].contributionCount > 0; i--) current++;
  return { longest, current };
}

const fmt = (n) => n.toLocaleString("es-PE");
const dias = (n) => `${n} ${n === 1 ? "día" : "días"}`;

function render(c) {
  const days = c.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  const total = c.contributionCalendar.totalContributions;
  const { longest, current } = streaks(days);
  const active = days.filter((d) => d.contributionCount > 0).length;
  const best = days.reduce((a, d) => (d.contributionCount > a.contributionCount ? d : a), days[0]);

  // Mini gráfico de barras: contribuciones por semana de las últimas 52 semanas.
  const weeks = [];
  for (let i = Math.max(0, days.length - 364); i < days.length; i += 7)
    weeks.push(days.slice(i, i + 7).reduce((s, d) => s + d.contributionCount, 0));
  const max = Math.max(1, ...weeks);
  const bw = 5, gap = 2, chartH = 46, cx = 40, cy = 222;
  const bars = weeks.map((v, i) => {
    const h = Math.max(2, Math.round((v / max) * chartH));
    const o = v === 0 ? 0.18 : 0.45 + 0.55 * (v / max);
    return `<rect x="${cx + i * (bw + gap)}" y="${cy - h}" width="${bw}" height="${h}" rx="2" fill="#a78bfa" fill-opacity="${o.toFixed(2)}"/>`;
  }).join("");

  const stats = [
    ["Racha actual", dias(current)],
    ["Racha más larga", dias(longest)],
    ["Días activos", fmt(active)],
    ["Mejor día", `${best.contributionCount}`],
  ];
  const statsSvg = stats.map(([label, value], i) => {
    const x = 470 + (i % 2) * 190, y = 62 + Math.floor(i / 2) * 78;
    return `<text x="${x}" y="${y}" class="label">${label}</text><text x="${x}" y="${y + 34}" class="value">${value}</text>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="250" viewBox="0 0 860 250">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
    .eyebrow { font-size: 13px; font-weight: 600; fill: #a78bfa; letter-spacing: 1.5px; }
    .big { font-size: 64px; font-weight: 800; fill: #ffffff; }
    .sub { font-size: 15px; fill: #c0caf5; }
    .pill { font-size: 12px; font-weight: 600; fill: #9ece6a; }
    .label { font-size: 13px; fill: #9aa5ce; }
    .value { font-size: 26px; font-weight: 700; fill: #ffffff; }
  </style>
  <rect width="860" height="250" rx="16" fill="#1a1b26"/>
  <rect x="0.5" y="0.5" width="859" height="249" rx="16" fill="none" stroke="#7c3aed" stroke-opacity="0.35"/>
  <text x="40" y="48" class="eyebrow">CONTRIBUCIONES · ÚLTIMO AÑO</text>
  <text x="38" y="118" class="big">${fmt(total)}</text>
  <text x="40" y="146" class="sub">${fmt(c.restrictedContributionsCount)} en repositorios privados</text>
  ${bars}
  <line x1="430" y1="36" x2="430" y2="214" stroke="#7c3aed" stroke-opacity="0.3"/>
  ${statsSvg}
</svg>`;
}

const svg = render(await fetchData());
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`Tarjeta escrita en ${out}`);
