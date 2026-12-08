import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { decodeMifotraAdvertisements, getActiveFeeds, normalizeMifotraAdvertisements, normalizeSaveTheChildrenRwanda, parseJobInRwandaPage } from '../worker/feeds.js';

test('direct employer sources are opt-in and restricted to known ATS API hosts', () => {
  const defaults = getActiveFeeds({});
  assert.ok(defaults.some((feed) => feed.kind === 'jobinrwanda' && feed.url === 'https://www.jobinrwanda.com/api/jobs'));
  assert.ok(defaults.some((feed) => feed.kind === 'mifotra' && feed.url === 'https://recruitment.mifotra.gov.rw/api/recruitment/open-advertisements'));
  assert.ok(defaults.some((feed) => feed.kind === 'oracle-careers' && feed.siteNumber === 'CX_1'));
  assert.equal(defaults.some((feed) => ['greenhouse', 'lever', 'ashby'].includes(feed.kind)), false);

  const configured = getActiveFeeds({
    EMPLOYER_JOB_BOARDS: JSON.stringify([
      { provider: 'greenhouse', slug: 'acme-jobs', companyName: 'Acme' },
      { provider: 'lever', slug: 'org', companyName: 'Org', region: 'eu' },
      { provider: 'ashby', slug: 'team', companyName: 'Team' },
      { provider: 'custom', slug: 'x', companyName: 'No' },
      { provider: 'greenhouse', slug: 'evil/path', companyName: 'No' },
    ]),
  });
  const direct = configured.filter((feed) => ['greenhouse', 'lever', 'ashby'].includes(feed.kind));
  assert.equal(direct.length, 3);
  assert.ok(direct.every((feed) => new URL(feed.url).hostname.endsWith('greenhouse.io') || new URL(feed.url).hostname.endsWith('lever.co') || new URL(feed.url).hostname === 'api.ashbyhq.com'));
  assert.equal(direct.find((feed) => feed.kind === 'lever').url, 'https://api.eu.lever.co/v0/postings/org?mode=json');
});

test('MIFOTRA public compressed response decodes and malformed wrappers fail safely', async () => {
  const listings = [{ id: '1', positionName: 'Teacher' }];
  const compressed = deflateSync(Buffer.from(JSON.stringify(listings)));
  const wrapper = { _data_: Object.fromEntries([...compressed].map((byte, index) => [String(index), byte])) };
  assert.deepEqual(await decodeMifotraAdvertisements(wrapper), listings);
  assert.deepEqual(await decodeMifotraAdvertisements(listings), listings);
  await assert.rejects(() => decodeMifotraAdvertisements({ _data_: { 0: 255 } }), /could not be decoded|unsupported|invalid/);
});

test('MIFOTRA importer includes only public, valid, unexpired official roles', () => {
  const now = Date.parse('2026-12-08T10:00:00.000Z');
  const rows = normalizeMifotraAdvertisements([
    { id: '10', positionName: 'Communication Specialist', entityName: 'Rwanda Public Procurement Authority', employeeGroupName: 'Under Contract', reason: 'Public information', jobDescriptions: 'Write and manage content', openingDate: '2026-12-04T15:00:00.000Z', closingDate: '2026-12-14T00:00:00.000Z', closingTimeLeft: Date.parse('2026-12-14T21:59:59.999Z') - now, isInternal: false },
    { id: '11', positionName: 'Internal role', entityName: 'Ministry', closingDate: '2026-12-14T00:00:00.000Z', isInternal: true },
    { id: '12', positionName: 'Closed role', entityName: 'Ministry', closingDate: '2026-12-07T00:00:00.000Z', isInternal: false },
    { id: 'bad/id', positionName: 'Invalid ID', entityName: 'Ministry', closingDate: '2026-12-14T00:00:00.000Z', isInternal: false },
    { id: '13', positionName: '', entityName: 'Ministry', closingDate: '2026-12-14T00:00:00.000Z', isInternal: false },
  ], now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].company, 'Rwanda Public Procurement Authority');
  assert.equal(rows[0].country, 'Rwanda');
  assert.equal(rows[0].sourceType, 'government_direct');
  assert.equal(rows[0].expires_at, '2026-12-14T21:59:59.999Z');
  assert.match(rows[0].url, /recruitment\.mifotra\.gov\.rw\/Applications\/Apply\/10$/);
  assert.match(rows[0].eligibilityNote, /check the original advert/i);
});

test('invalid employer board JSON safely enables no direct employer feeds', () => {
  const feeds = getActiveFeeds({ EMPLOYER_JOB_BOARDS: '{bad json' });
  assert.equal(feeds.some((feed) => ['greenhouse', 'lever', 'ashby'].includes(feed.kind)), false);
});

test('Job in Rwanda detail parser preserves source, employer, location, and exact local deadline', () => {
  const result = parseJobInRwandaPage(
    { nid: '1234', title: 'Office Assistant' },
    `<link rel="canonical" href="https://www.jobinrwanda.com/job/office-assistant">
     <title>Office Assistant | Job in Rwanda</title>
     <div id="block-jobemployerblock"><h5>District of Huye</h5></div>
     <!-- END OUTPUT from 'modules/custom/jix_interface/templates/jix-job-employer.html.twig' -->
     <div id="block-jobsummaryblock"><li><b>Location:</b> Huye, Rwanda</li><li><b>Deadline:</b> Friday, 04/12/2026 23:59</li></div>
     <!-- END OUTPUT from 'modules/custom/jix_interface/templates/jix-job-summary.html.twig' -->
     <div class="clearfix text-formatted field field--name-body"><p>Apply through the original posting.</p></div>
     <!-- END OUTPUT from 'themes/contrib/bootstrap_barrio/templates/field/field--text-with-summary.html.twig' -->`
  );
  assert.equal(result?.sourceName, 'Job in Rwanda');
  assert.equal(result?.company, 'District of Huye');
  assert.equal(result?.country, 'Rwanda');
  assert.equal(result?.expires_at, '2026-12-04T21:59:00.000Z');
  assert.equal(result?.url, 'https://www.jobinrwanda.com/job/office-assistant');
  assert.equal(result?.description, 'Apply through the original posting.');
});

test('Job in Rwanda parser skips tenders and refuses nonnumeric IDs or foreign canonicals', () => {
  const tender = parseJobInRwandaPage({ nid: '1', title: 'Tender' }, '<title>Tender Notice | Job in Rwanda</title>');
  assert.equal(tender, null);
  const procurement = parseJobInRwandaPage(
    { nid: '3', title: 'Terms of Reference for the Supply and Delivery of Materials' },
    '<title>Terms of Reference for the Supply and Delivery of Materials | Job in Rwanda</title>'
  );
  assert.equal(procurement, null);
  const invalid = parseJobInRwandaPage({ nid: '../login' }, '<title>Fake</title>');
  assert.equal(invalid, null);
  const safe = parseJobInRwandaPage(
    { nid: '2', title: 'Security Officer' },
    '<link rel="canonical" href="https://attacker.example/x"><title>Security Officer | Job in Rwanda</title><div id="block-jobemployerblock"><h5>Employer</h5></div><!-- END OUTPUT from \'modules/custom/jix_interface/templates/jix-job-employer.html.twig\' -->'
  );
  assert.equal(safe?.url, 'https://www.jobinrwanda.com/node/2');
});

test('Save the Children integration imports only active-site Rwanda postings', () => {
  const jobs = normalizeSaveTheChildrenRwanda({ items: [{ requisitionList: [
    { Id: '55', Title: 'Rwanda Programme Officer', PrimaryLocationCountry: 'RW', PrimaryLocation: 'Kigali', PostedDate: '2026-12-03', PostingEndDate: '2026-12-31', ShortDescriptionStr: 'Programme work' },
    { Id: '56', Title: 'Kenya Officer', PrimaryLocationCountry: 'KE', PrimaryLocation: 'Nairobi' },
  ] }] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].sourceType, 'employer_direct');
  assert.equal(jobs[0].company, 'Save the Children International');
  assert.equal(jobs[0].country, 'Rwanda');
  assert.match(jobs[0].url, /savethechildren\.net\/careers\/apply\/details\?jid=55/);
});
