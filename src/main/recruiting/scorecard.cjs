'use strict';
// College facts from the College Scorecard, the US Department of Education's public data service.
const { clip, nowIso } = require('../core/util.cjs');
const URL_BASE = 'https://api.data.gov/ed/collegescorecard/v1/schools', MAJORS = { business_marketing: 'Business', engineering: 'Engineering', computer: 'Computer science', biological: 'Biology', health: 'Health', psychology: 'Psychology', social_science: 'Economics and social science', communication: 'Communication', education: 'Education', parks_recreation_fitness: 'Sports and exercise', history: 'History', english: 'English', mathematics: 'Math', physical_science: 'Physics and chemistry', visual_performing: 'Art and design', architecture: 'Architecture', security_law_enforcement: 'Criminal justice', multidiscipline: 'Mixed programs' };
const F = { id: 'id', name: 'school.name', city: 'school.city', state: 'school.state', site: 'school.school_url', kind: 'school.ownership', men: 'school.men_only', women: 'school.women_only', size: 'latest.student.size', admit: 'latest.admissions.admission_rate.overall', sat: 'latest.admissions.sat_scores.average.overall', netPublic: 'latest.cost.avg_net_price.public', netPrivate: 'latest.cost.avg_net_price.private', cost: 'latest.cost.attendance.academic_year', tuitionIn: 'latest.cost.tuition.in_state', tuitionOut: 'latest.cost.tuition.out_of_state', grad: 'latest.completion.completion_rate_4yr_150nt' };
const REGIONS = { 1: 'New England', 2: 'Mid Atlantic', 3: 'Great Lakes', 4: 'Plains', 5: 'Southeast', 6: 'Southwest', 7: 'Rocky Mountains', 8: 'Far West' };
const MAJOR = k => 'latest.academics.program_percentage.' + k, num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
class Scorecard {
  constructor({ vault, fetcher }) { Object.assign(this, { vault, fetcher }); }
  async get(params, signal) {
    const q = new URLSearchParams({ ...params, fields: [...Object.values(F), ...Object.keys(MAJORS).map(MAJOR)].join(','), api_key: this.vault.get('scorecard-key') || 'DEMO_KEY' }); let r;
    try { r = await this.fetcher(URL_BASE + '?' + q, { signal: AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]), redirect: 'error', headers: { Accept: 'application/json' } }); } catch (e) { if (signal?.aborted) throw e; throw new Error('The College Scorecard could not be reached.'); }
    if (r.status === 429) throw new Error('The College Scorecard limit is used up for now. A free key in the college search settings raises it.'); if (r.status === 403) throw new Error('The College Scorecard refused the key.'); if (!r.ok) throw new Error(`The College Scorecard could not search (error ${r.status}).`);
    const d = await r.json(); return { total: d.metadata?.total || 0, page: d.metadata?.page || 0, schools: (Array.isArray(d.results) ? d.results : []).map(row).filter(x => x.id && x.name) };
  }
  search({ name = '', states = [], region = 0, sizeMin, sizeMax, admitMin, admitMax, major = '', page = 0 } = {}, signal) {
    const p = { 'school.operating': '1', 'school.degrees_awarded.predominant': '2,3', per_page: '20', page: String(page), sort: name ? 'school.name' : 'latest.student.size:desc' };
    if (name) p['school.name'] = name; if (states.length) p['school.state'] = states.join(','); if (region) p['school.region_id'] = String(region); if (sizeMin || sizeMax) p['latest.student.size__range'] = `${sizeMin || 0}..${sizeMax || ''}`; if (admitMin || admitMax) p['latest.admissions.admission_rate.overall__range'] = `${(admitMin || 0) / 100}..${(admitMax || 100) / 100}`; if (major && MAJORS[major]) p[MAJOR(major) + '__range'] = '0.01..1';
    return this.get(p, signal);
  }
  async one(id, signal) { return (await this.get({ id: String(id) }, signal)).schools[0] || null; }
}
function row(x) { const v = k => x[F[k]], site = String(v('site') || '').trim(); return { id: num(v('id')), name: clip(String(v('name') || ''), 160), city: clip(String(v('city') || ''), 80), state: clip(String(v('state') || ''), 4), site: site ? (/^https?:/i.test(site) ? site : 'https://' + site).slice(0, 300) : '', kind: { 1: 'Public', 2: 'Private', 3: 'For profit' }[v('kind')] || '', only: v('men') === 1 ? 'men' : v('women') === 1 ? 'women' : '', size: num(v('size')), admit: num(v('admit')), sat: num(v('sat')), net: num(v('netPublic')) ?? num(v('netPrivate')), cost: num(v('cost')), tuitionIn: num(v('tuitionIn')), tuitionOut: num(v('tuitionOut')), grad: num(v('grad')), majors: Object.keys(MAJORS).filter(k => x[MAJOR(k)] > 0), source: `https://collegescorecard.ed.gov/school/?${num(v('id'))}`, checked: nowIso() }; }
module.exports = { Scorecard, MAJORS, REGIONS };
