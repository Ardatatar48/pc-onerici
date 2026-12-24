// Arama akışı: veri çek → ayrıştır → puanla → filtrele → öner
import { scrapeAll } from './scraper.js';
import { parseListing } from '../engine/parse.js';
import { scoreListing, applyFilters, dedupe, recommend } from '../engine/score.js';
import { DEMO_LISTINGS } from '../data/demo.js';

export function toEngineFilters(f) {
  return {
    min: +f.min || 0, max: +f.max || 0, type: f.type, purpose: f.purpose, minRam: f.minRam, minSsd: f.minSsd,
    brands: f.brands, screen: f.screen, noRefurb: f.noRefurb, minGpu: f.minGpu,
  };
}

export async function runSearch(uiFilters, { plan, useDemo, onStatus }) {
  const f = toEngineFilters(uiFilters);
  const sources = { trendyol: plan.sources.includes('trendyol'), hepsiburada: plan.sources.includes('hepsiburada') && uiFilters.hepsiburada };
  let raw = [], status = {}, demo = !!useDemo;
  if (!useDemo) {
    try {
      const r = await scrapeAll(f, { pages: plan.pages, sources }, onStatus);
      raw = r.items; status = r.status;
    } catch (e) { status = { hata: { label: 'Bağlantı', count: 0, errors: [String(e && e.message || e)] } }; }
  }
  let parsed = dedupe(raw.map(parseListing).filter(Boolean));
  if (!parsed.length) { demo = true; parsed = DEMO_LISTINGS.map(parseListing).filter(Boolean); }
  const list = applyFilters(parsed.map(p => scoreListing(p, f.purpose)), f).sort((a, b) => b.perf - a.perf);
  return { rec: recommend(list), list, status, demo, manualDemo: !!useDemo, parsed: parsed.length, purpose: f.purpose };
}
