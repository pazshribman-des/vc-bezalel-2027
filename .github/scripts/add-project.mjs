// Turns a "main-project" issue into an entry in main.json, with a screenshot
// cover in covers/. Run by .github/workflows/add-project.yml.
//
// The issue is untrusted input: it arrives as JSON in the ISSUE environment
// variable and is only ever parsed here, never pasted into a shell command.
// The reply to post on the issue is written to reply.md; ok.txt says whether
// the project was added.
import fs from 'node:fs';

const issue = JSON.parse(process.env.ISSUE || '{}');
const reply = (text, ok) => {
  fs.writeFileSync('reply.md', text);
  fs.writeFileSync('ok.txt', ok ? 'yes' : 'no');
};

// An issue form body is a series of "### Label\n\nvalue" sections.
const sections = {};
for (const part of String(issue.body || '').split(/^### /m).slice(1)) {
  const nl = part.indexOf('\n');
  const label = (nl < 0 ? part : part.slice(0, nl)).trim();
  const value = (nl < 0 ? '' : part.slice(nl + 1)).trim();
  sections[label] = value === '_No response_' ? '' : value;
}
const field = (label, max) => String(sections[label] || '').replace(/\r/g, '').trim().slice(0, max);

const names = field('Your name(s)', 120);
const title = field('Project title', 80);
/* people often type "mysite.netlify.app" or an http:// link: make it https */
const url = (() => {
  let u = field('Public link to your project', 600).replace(/^<|>$/g, '');
  if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7);
  else if (!/^[a-z]+:\/\//i.test(u) && /^[\w-]+(\.[\w-]+)+([\/?#].*)?$/.test(u)) u = 'https://' + u;
  return u;
})();
const desc = field('Short description (optional)', 500);

const problems = [];
if (!names) problems.push('your name');
if (!title) problems.push('the project title');
if (!/^https:\/\/[^\s<>"']+$/i.test(url)) problems.push('a link that starts with https://');
if (problems.length) {
  reply(`I couldn't add this project yet: it needs ${problems.join(', ')}.\n\nEdit this form (⋯ menu → Edit) to fix it, and I'll try again.`, false);
  process.exit(0);
}

const id = 'i' + issue.number;
const coverFile = `covers/${id}.jpg`;
let cover = '';
let shotNote = '';
let embed = true;   // false when the site refuses to be shown inside another page
try {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const res = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  const h = res ? res.headers() : {};
  const xfo = String(h['x-frame-options'] || '').toLowerCase();
  const fa = (String(h['content-security-policy'] || '').match(/frame-ancestors([^;]*)/i) || [])[1];
  if (/deny|sameorigin/.test(xfo) || (fa !== undefined && !/\*|pazshribman-des\.github\.io/.test(fa))) embed = false;
  await page.waitForTimeout(5000);           // let animations and fonts settle
  fs.mkdirSync('covers', { recursive: true });
  await page.screenshot({ path: coverFile, type: 'jpeg', quality: 72 });
  await browser.close();
  cover = `${coverFile}?v=${Date.now()}`;
} catch (e) {
  shotNote = '\n\nI couldn\'t take a screenshot of the link, so the card shows a colored cover. Check that the link opens for anyone.';
}

const list = fs.existsSync('main.json') ? JSON.parse(fs.readFileSync('main.json', 'utf8')) : [];
const old = list.find((p) => p.id === id);
const entry = {
  id, names, title, url, desc, embed,
  ...(old && old.mobile ? { mobile: true } : {}),   // set by the teacher: show at phone size
  cover: cover || (old && old.cover) || '',
  createdAt: (old && old.createdAt) || Date.parse(issue.created_at) || Date.now(),
};
const next = old ? list.map((p) => (p.id === id ? entry : p)) : [...list, entry];
fs.writeFileSync('main.json', JSON.stringify(next, null, 2) + '\n');

reply(
  `${old ? 'Updated' : 'Added'} **${title}** on the gallery's Main project tab. It shows up within a couple of minutes:\n` +
  `https://pazshribman-des.github.io/vc-bezalel-2027/#main${shotNote}` +
  (embed ? '' : '\n\nThis site doesn\'t allow being shown inside other pages, so "Try it" opens it in a new tab.') + '\n\n' +
  'To change it later, edit this form and the gallery updates.',
  true,
);
