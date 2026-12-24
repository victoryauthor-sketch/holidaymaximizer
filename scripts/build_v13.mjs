import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TODAY = new Date().toISOString().slice(0, 10);
const GSC_VERIFICATION_DOMAIN = 'uBlwh9aRM-wKTubHzWG6-WVt3_PWccE_kHOQRorzKEE';
const GSC_VERIFICATION_PREFIX = 'V69vlpwt85gEERXZkf1Q3sLFK4hflUZS1b0B4oyi1Tk';
const INDEXNOW_KEY = '4f8b9c2d1e6a7f3b5c8d9e0f1a2b3c4d';

const REGION_SLUGS = {
  'DK': 'denmark',
  'GB-ENG': 'united-kingdom-england-wales',
  'GB-SCT': 'united-kingdom-scotland',
  'GB-NIR': 'united-kingdom-northern-ireland',
  'IE': 'ireland',
  'DE-BE': 'germany-berlin',
  'DE-BY': 'germany-bavaria',
  'DE-NW': 'germany-north-rhine-westphalia',
  'DE-HH': 'germany-hamburg',
  'DE-SN': 'germany-saxony',
  'FR': 'france',
  'IT': 'italy',
  'NL': 'netherlands',
  'BE': 'belgium',
  'AT': 'austria',
  'SE': 'sweden',
  'NO': 'norway',
  'FI': 'finland',
  'US': 'united-states-federal',
  'CA': 'canada-federal',
  'AU-NSW': 'australia-new-south-wales',
  'AU-VIC': 'australia-victoria',
  'AU-QLD': 'australia-queensland'
};

// Multi-region or federal-specific slugs stay self-canonical for 2027; single-calendar slugs canonicalize 2027 to /country/<iso2>/ to eliminate keyword cannibalization
const SELF_CANONICAL_2027_REGIONS = new Set([
  'GB-ENG', 'GB-SCT', 'GB-NIR',
  'DE-BE', 'DE-BY', 'DE-NW', 'DE-HH', 'DE-SN',
  'AU-NSW', 'AU-VIC', 'AU-QLD',
  'US', 'CA'
]);

const DACH_DE_COUNTRIES = new Set(['DE', 'AT', 'CH']);

const FLAGSHIP_CFG = {
  DK: {
    name: 'Denmark',
    nameFr: 'Danemark',
    nameDe: 'Dänemark',
    key: 'DK',
    nativeTerm: 'Ferieplanlægger & Fridage 2027',
    seoTitleEn: 'Denmark Leave Maximizer & Ferieplanlægger 2027 | HolidayMaximizer',
    seoTitleFr: 'Danemark : Ponts 2027, Jours Fériés & Congés | HolidayMaximizer',
    scope: 'National calendar',
    scopeFr: 'Calendrier national',
    url: 'https://www.nationalbanken.dk/en/what-we-do/stable-prices-monetary-policy-and-the-danish-economy/bank-holidays',
    authority: 'Danmarks Nationalbank',
    note: 'Bank closure dates are not all statutory general days off. This model excludes 5 June (Constitution Day / Grundlovsdag), 24 December, 31 December and the Friday after Ascension, as well as the abolished Store bededag holiday. Many Danish collective agreements grant 5 extra contract leave days (feriefridage) and paid time off on 24 December; toggle them in the interactive mini-calendar.',
    noteFr: 'Les fermetures bancaires ne sont pas toutes des jours fériés légaux chômés. Ce modèle exclut le 5 juin (Grundlovsdag), les 24 et 31 décembre ainsi que le vendredi suivant l’Ascension. De nombreuses conventions collectives accordent 5 jours supplémentaires (feriefridage) ; activez-les en 1 clic dans le calendrier.',
    focus: 'Easter combines three weekday public holidays in 2027 (Maundy Thursday 25 March, Good Friday 26 March and Easter Monday 29 March). Ascension Day on Thursday 6 May and Whit Monday on 17 May create high-multiplier May bridge windows.',
    focusFr: 'En 2027, Pâques réunit trois jours fériés en semaine (jeudi saint 25 mars, vendredi saint 26 mars et lundi de Pâques 29 mars). L’Ascension (jeudi 6 mai) et le lundi de Pentecôte (17 mai) offrent deux ponts majeurs au printemps.'
  },
  GB: {
    name: 'UK',
    nameFr: 'Royaume-Uni',
    nameDe: 'Vereinigtes Königreich',
    key: 'GB-ENG',
    nativeTerm: 'Bank Holiday Hacks 2027',
    seoTitleEn: 'UK Bank Holiday Hacks 2027 & Annual Leave Maximizer',
    seoTitleFr: 'Royaume-Uni : Bank Holidays & Ponts 2027 | HolidayMaximizer',
    scope: 'England and Wales (plus Scotland & NI)',
    scopeFr: 'Angleterre et Pays de Galles (Écosse et Irlande du Nord liées)',
    url: 'https://www.gov.uk/bank-holidays',
    authority: 'GOV.UK',
    note: 'These baseline examples use the England and Wales bank-holiday calendar (8 bank holidays). Compare Scotland (9 bank holidays) and Northern Ireland (10 bank holidays) in the regional comparison table below or switch regions in the planner. Under UK law, statutory minimum leave is 5.6 weeks (28 days) which may include bank holidays depending on your employment contract—enter only your bookable leave allowance.',
    noteFr: 'Ces exemples utilisent le calendrier d’Angleterre et du Pays de Galles (8 bank holidays). Comparez l’Écosse (9) et l’Irlande du Nord (10) ci-dessous ou dans le planificateur. Le minimum légal britannique de 28 jours peut inclure les jours fériés selon votre contrat.',
    focus: 'In 2027, Good Friday (26 March) and Easter Monday (29 March) turn 4 leave days into a 10-day spring break, while official substitute bank holidays for Christmas Day and Boxing Day fall on Monday 27 and Tuesday 28 December 2027.',
    focusFr: 'En 2027, le Vendredi saint (26 mars) et le lundi de Pâques (29 mars) transforment 4 jours posés en 10 jours de repos, tandis que les jours fériés de substitution pour Noël et Boxing Day tombent les lundi 27 et mardi 28 décembre 2027.'
  },
  IE: {
    name: 'Ireland',
    nameFr: 'Irlande',
    key: 'IE',
    nativeTerm: 'Bank Holiday Hacks 2027',
    seoTitleEn: 'Ireland Bank Holiday Hacks 2027 & Annual Leave Planner',
    seoTitleFr: 'Irlande : Jours Fériés & Ponts 2027 | HolidayMaximizer',
    scope: 'National calendar',
    scopeFr: 'Calendrier national',
    url: 'https://www.workplacerelations.ie/en/what_you_should_know/public-holidays/',
    authority: 'Workplace Relations Commission',
    note: 'Good Friday is a bank/school closure in some sectors but is not a statutory public holiday in Ireland. When a public holiday falls on a weekend, there is no automatic legal right to the next Monday off, though employers must provide a paid day off within a month, an additional day of annual leave, or an additional day’s pay.',
    noteFr: 'Le Vendredi saint n’est pas un jour férié légal en Irlande. Lorsqu’un jour férié tombe le week-end, le lundi suivant n’est pas automatiquement chômé de plein droit, mais l’employeur doit accorder une contrepartie légale.',
    focus: 'St Brigid’s Day (Monday 1 February), St Patrick’s Day (Wednesday 17 March), and Easter Monday (29 March) provide three distinct spring leverage windows in 2027.',
    focusFr: 'La Sainte-Brigitte (lundi 1er février), la Saint-Patrick (mercredi 17 mars) et le lundi de Pâques (29 mars) offrent trois fenêtres d’optimisation au printemps 2027.'
  },
  DE: {
    name: 'Germany',
    nameFr: 'Allemagne',
    nameDe: 'Deutschland',
    key: 'DE-BE',
    nativeTerm: 'Brückentage 2027',
    seoTitleEn: 'Germany Brückentage 2027 & Annual Leave Maximizer',
    seoTitleFr: 'Allemagne : Brückentage & Ponts 2027 par Land | HolidayMaximizer',
    seoTitleDe: 'Brückentage 2027 Deutschland: Urlaubstage verdoppeln',
    seoDescDe: 'Brückentage 2027 in Deutschland optimal nutzen: Beste Urlaubstage für 10 & 20 Tage Urlaub, Feiertage nach Bundesland (Bayern, NRW, Berlin) und .ics-Export.',
    scope: 'Berlin & Bundesländer calendars',
    scopeFr: 'Berlin et calendriers des Länder',
    scopeDe: 'Alle Bundesländer (Basisbeispiel Berlin + Ländervergleich)',
    url: 'https://www.bmi.bund.de/DE/themen/verfassung/staatliche-symbole/nationale-feiertage/nationale-feiertage-node.html',
    authority: 'Bundesministerium des Innern / Landesportale',
    note: 'German public holidays (Feiertage) are governed by state (Land) law. Baseline tables below use Berlin (which observes International Women’s Day on Monday 8 March 2027), alongside a state comparison for Bavaria, North Rhine-Westphalia, Hamburg and Saxony. Germany does not grant substitute weekday holidays when a statutory holiday falls on a weekend.',
    noteFr: 'Les jours fériés allemands relèvent des Länder. Ces calculs utilisent Berlin (incluant le 8 mars), avec un comparatif pour la Bavière, la Rhénanie-du-Nord-Westphalie, Hambourg et la Saxe. Les jours fériés tombant un week-end ne sont pas reportés.',
    noteDe: 'Gesetzliche Feiertage sind in Deutschland Ländersache. Die Beispielrechnung nutzt Berlin (inkl. Frauentag am Montag, 8. März 2027); im Ländervergleich unten finden Sie Bayern, NRW, Hamburg und Sachsen (u. a. Heilige Drei Könige, Fronleichnam, Reformationstag, Allerheiligen, Buß- und Bettag). Fällt ein Feiertag auf ein Wochenende, gibt es in Deutschland keinen Nachholtag. Heiligabend (24.12.) und Silvester (31.12.) können im Kalender per Klick als freie Firmentage aktiviert werden.',
    focus: 'Good Friday (26 March), Easter Monday (29 March), Ascension Day / Christi Himmelfahrt (Thursday 6 May) and Whit Monday / Pfingstmontag (17 May) unlock Germany’s highest-leverage Brückentage 2027.',
    focusFr: 'Le Vendredi saint (26 mars), le lundi de Pâques (29 mars), l’Ascension (jeudi 6 mai) et la Pentecôte (17 mai) créent les meilleurs Brückentage 2027 en Allemagne.',
    focusDe: 'Karfreitag (26. März), Ostermontag (29. März), Christi Himmelfahrt (Donnerstag, 6. Mai – klassischer Brückentag am Freitag, 7. Mai!) und Pfingstmontag (17. Mai) bieten im Frühjahr 2027 maximale Urlaubs-Effizienz.'
  },
  FR: {
    name: 'France',
    nameFr: 'France',
    key: 'FR',
    nativeTerm: 'Ponts 2027',
    seoTitleEn: 'France Ponts 2027 & Annual Leave Maximizer | HolidayMaximizer',
    seoTitleFr: 'Ponts 2027 France : Calendrier Jours Fériés & Congés Payés',
    scope: 'Metropolitan national calendar',
    scopeFr: 'Calendrier national métropolitain',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2405',
    authority: 'Service-Public.fr',
    note: 'In France, only 1 May (Labour Day) is statutorily required to be non-working for all employees, though most collective agreements treat the other 10 national public holidays as paid days off. Whit Monday may be worked as the solidarity day (journée de solidarité). Alsace-Moselle (Good Friday and 26 December) and overseas departments have additional statutory holidays. Enter your 5-day-week congés payés or RTT allowance.',
    noteFr: 'En France, seul le 1er mai est légalement chômé pour tous, mais la quasi-totalité des conventions collectives chôment les 10 autres jours fériés nationaux. Le lundi de Pentecôte peut correspondre à la journée de solidarité. L’Alsace-Moselle (Vendredi saint et 26 décembre) dispose de 2 jours supplémentaires.',
    focus: 'Ascension Day (Thursday 6 May 2027), Bastille Day (Wednesday 14 July) and Armistice Day (Thursday 11 November) provide prime French “faire le pont” bridge opportunities in 2027.',
    focusFr: 'Le pont de l’Ascension (jeudi 6 mai 2027), le 14 juillet (mercredi) et le pont du 11 novembre (jeudi) offrent les meilleurs « Ponts 2027 » pour démultiplier vos congés payés et RTT.'
  },
  NL: {
    name: 'Netherlands',
    nameFr: 'Pays-Bas',
    key: 'NL',
    nativeTerm: 'Brugdagen 2027',
    seoTitleEn: 'Netherlands Public Holidays & Brugdagen 2027 Leave Planner',
    seoTitleFr: 'Pays-Bas : Ponts 2027 & Jours Fériés | HolidayMaximizer',
    scope: 'National public holidays',
    scopeFr: 'Jours fériés nationaux',
    url: 'https://www.government.nl/themes/work/working-hours/question-and-answer/work/public-holidays-in-the-netherlands',
    authority: 'Government.nl',
    note: 'Under Dutch law, there is no automatic statutory right to a paid day off on a public holiday; your collective labour agreement (CAO) or employment contract determines which holidays are off. This calendar includes King’s Day (27 April), Liberation Day (5 May) and Ascension Day (6 May), and excludes Good Friday (often worked in the private sector). Verify your CAO before booking.',
    noteFr: 'Aux Pays-Bas, votre convention collective (CAO) ou contrat détermine quels jours fériés sont effectivement chômés (notamment le 5 mai et le Vendredi saint). Vérifiez votre CAO avant de poser vos congés.',
    focus: 'King’s Day falls on Tuesday 27 April 2027 (a 4-day Brugdag break for Monday 26 April), followed the next week by Liberation Day (Wednesday 5 May) and Ascension Day (Thursday 6 May).',
    focusFr: 'La Fête du Roi tombe le mardi 27 avril 2027, suivie la semaine suivante par le Jour de la Libération (mercredi 5 mai) et l’Ascension (jeudi 6 mai).'
  },
  IT: {
    name: 'Italy',
    nameFr: 'Italie',
    key: 'IT',
    nativeTerm: 'Ponti 2027',
    seoTitleEn: 'Italy Ponti 2027 & Public Holidays Annual Leave Planner',
    seoTitleFr: 'Italie : Ponti 2027, Jours Fériés & Congés | HolidayMaximizer',
    scope: 'National calendar',
    scopeFr: 'Calendrier national',
    url: 'https://www.italia.it/en/italy/practical-information/time-zones-and-public-holidays-italy',
    authority: 'Italia.it',
    extra: 'https://www.normattiva.it/eli/id/2025/10/10/25G00153/CONSOLIDATED',
    note: 'Local municipal patron-saint holidays (such as 29 June in Rome or 7 December in Milan) are not included in the national baseline. The calendar includes 4 October, the restored national public holiday for St Francis of Assisi effective from 2026 under Law 151/2025. In Italy, public holidays falling on Sunday usually confer additional pay (festività non goduta) rather than a replacement Monday off.',
    noteFr: 'Les fêtes patronales municipales ne sont pas incluses dans le calendrier national. Le calendrier intègre le 4 octobre (Saint François d’Assise), rétabli comme jour férié national par la loi 151/2025.',
    focus: 'Epiphany falls on Wednesday 6 January 2027, Republic Day on Wednesday 2 June, St Francis of Assisi on Monday 4 October, and Immaculate Conception on Wednesday 8 December—creating strong Italian “Ponti 2027”.',
    focusFr: 'L’Épiphanie (mercredi 6 janvier 2027), la Fête de la République (mercredi 2 juin), la Saint-François (lundi 4 octobre) et l’Immaculée Conception (mercredi 8 décembre) permettent d’excellents ponts en 2027.'
  },
  US: {
    name: 'United States',
    nameFr: 'États-Unis',
    key: 'US',
    nativeTerm: 'How to Maximize PTO in 2027',
    seoTitleEn: 'How to Maximize PTO in 2027: US Federal Holiday Hacks',
    seoTitleFr: 'États-Unis : Optimiser ses PTO & Jours Fériés 2027',
    scope: 'Federal observed calendar, Monday–Friday schedule',
    scopeFr: 'Calendrier fédéral observé (horaire Lun–Ven)',
    url: 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/',
    authority: 'U.S. Office of Personnel Management',
    note: 'The United States has no federal statutory paid vacation minimum for private-sector workers, and OPM federal holidays apply by law only to federal employees. Many private employers grant the Friday after Thanksgiving (Black Friday) off while not observing Columbus Day or Veterans Day—toggle Black Friday in 1 click on the interactive calendar.',
    noteFr: 'Les États-Unis n’imposent pas de congé payé légal fédéral dans le secteur privé. Beaucoup d’entreprises accordent le Black Friday (lendemain de Thanksgiving) : activez-le en 1 clic dans le calendrier.',
    focus: 'In 2027, OPM observed federal holidays include Friday 18 June (Juneteenth observed), Monday 5 July (Independence Day observed), Thursday 11 November (Veterans Day), Thursday 25 November (Thanksgiving) and Friday 24 December (Christmas Day observed).',
    focusFr: 'En 2027, les jours fériés fédéraux observés incluent le vendredi 18 juin (Juneteenth), le lundi 5 juillet, le jeudi 11 novembre, Thanksgiving (jeudi 25 novembre) et le vendredi 24 décembre.'
  },
  AT: {
    name: 'Austria',
    nameFr: 'Autriche',
    nameDe: 'Österreich',
    key: 'AT',
    nativeTerm: 'Fenstertage & Brückentage 2027',
    seoTitleEn: 'Austria Fenstertage & Brückentage 2027 Leave Maximizer',
    seoTitleFr: 'Autriche : Ponts (Fenstertage) & Jours Fériés 2027',
    seoTitleDe: 'Fenstertage & Brückentage 2027 Österreich: Urlaubsplaner',
    seoDescDe: 'Fenstertage 2027 in Österreich optimal nutzen: Alle 13 gesetzlichen Feiertage, 10- und 20-Tage-Urlaubspläne ohne Überschneidung & .ics-Kalender-Export.',
    scope: 'National calendar (13 statutory holidays)',
    scopeFr: 'Calendrier national (13 jours fériés)',
    scopeDe: 'Nationaler Kalender (13 gesetzliche Feiertage)',
    url: 'https://www.oesterreich.gv.at/themen/arbeit_beruf_und_pension/urlaub_und_feiertage/Seite.3370010.html',
    authority: 'oesterreich.gv.at / Arbeitsruhegesetz',
    note: 'These examples use Austria’s 13 statutory national public holidays under the Arbeitsruhegesetz. State patron-saint days (Landesfeiertage) and collective-agreement half-days on 24 and 31 December are not assumed off by default (toggle them in the planner if your KV grants them). Weekend public holidays do not shift to Monday in Austria.',
    noteFr: 'Ces exemples utilisent les 13 jours fériés nationaux autrichiens (Arbeitsruhegesetz). Les fêtes régionales et les 24/31 décembre ne sont pas présumés chômés par défaut.',
    noteDe: 'Berechnung auf Basis der 13 bundesweiten gesetzlichen Feiertage nach dem Arbeitsruhegesetz (Mindesturlaub: 25 Arbeitstage bei 5-Tage-Woche). Landesfeiertage sowie kollektivvertraglich freie Tage am 24. und 31. Dezember können im Kalender per Klick ergänzt werden.',
    focus: 'Austria’s 2027 calendar features Epiphany on Wednesday 6 January, Ascension on Thursday 6 May, Corpus Christi on Thursday 27 May, National Day on Tuesday 26 October (classic “Fenstertag” on Monday 25 October) and Immaculate Conception on Wednesday 8 December.',
    focusFr: 'Le calendrier autrichien 2027 compte l’Épiphanie (mercredi 6 janvier), l’Ascension (jeudi 6 mai), la Fête-Dieu (jeudi 27 mai), la Fête nationale (mardi 26 octobre, parfait pour un « Fenstertag ») et le mercredi 8 décembre.',
    focusDe: 'Perfekte Fenstertage 2027 in Österreich: Heilige Drei Könige (Mittwoch, 6. Jänner), Christi Himmelfahrt (Donnerstag, 6. Mai), Fronleichnam (Donnerstag, 27. Mai), Nationalfeiertag (Dienstag, 26. Oktober – Fenstertag am Montag, 25. Oktober!) und Mariä Empfängnis (Mittwoch, 8. Dezember).'
  },
  BE: {
    name: 'Belgium',
    nameFr: 'Belgique',
    key: 'BE',
    nativeTerm: 'Ponts 2027 / Brugdagen 2027',
    seoTitleEn: 'Belgium Public Holidays & Bridge Days 2027 Leave Planner',
    seoTitleFr: 'Ponts 2027 Belgique : Jours Fériés & Congés Légaux',
    scope: 'National dates before employer replacement days',
    scopeFr: 'Dates nationales avant jours de remplacement',
    url: 'https://employment.belgium.be/en/themes/international/posting/working-conditions-be-respected-case-posting-belgium/public-holidays',
    authority: 'Belgian FPS Employment',
    note: 'Under Belgian law, when one of the 10 statutory public holidays falls on a Sunday or a normal non-working day (in 2027 on a Mon–Fri schedule: 1 May, 15 August and 25 December), it must be replaced by a working day. Because joint committees or employers often fix replacement days onto bridge Fridays (such as Friday 7 May after Ascension), toggle your company’s posted replacement dates in the interactive mini-calendar.',
    noteFr: 'En Belgique, lorsqu’un des 10 jours fériés légaux tombe un dimanche ou un jour habituellement non travaillé (en 2027 : 1er mai, 15 août et 25 décembre), il est remplacé par un jour ouvrable fixé par l’entreprise. Ajoutez vos jours de remplacement en 1 clic dans le planificateur.',
    focus: 'Ascension Day (Thursday 6 May 2027), Whit Monday (17 May), Belgian National Day (Wednesday 21 July) and Armistice Day (Thursday 11 November) anchor Belgium’s highest-value 2027 bridge combinations.',
    focusFr: 'L’Ascension (jeudi 6 mai 2027), le lundi de Pentecôte (17 mai), la Fête nationale belge (mercredi 21 juillet) et le pont du 11 novembre (jeudi) offrent les meilleurs Ponts 2027 en Belgique.'
  },
  CA: {
    name: 'Canada',
    nameFr: 'Canada',
    key: 'CA',
    nativeTerm: 'How to Maximize PTO & Stat Holidays 2027',
    seoTitleEn: 'Canada Stat Holidays 2027: How to Maximize Vacation & PTO',
    seoTitleFr: 'Ponts et Jours Fériés 2027 Canada : Optimiser ses Vacances',
    scope: 'Federal holiday calendar (provincial selector in planner)',
    scopeFr: 'Calendrier fédéral (provinces sélectionnables dans l’outil)',
    url: 'https://www.canada.ca/en/services/jobs/workplace/federal-labour-standards/vacations-holidays.html',
    authority: 'Government of Canada',
    note: 'Most Canadian employees are governed by provincial or territorial employment standards rather than the federal Canada Labour Code. Provincial statutory holidays differ (for example Family Day, Victoria Day, St-Jean-Baptiste Day in Quebec, Civic Holiday and Boxing Day in Ontario). Select your province in the interactive planner.',
    noteFr: 'La majorité des salariés au Canada relèvent des normes provinciales (Québec, Ontario, Colombie-Britannique, etc.) plutôt que du Code canadien du travail fédéral. Sélectionnez votre province dans le planificateur.',
    focus: 'Canada Day falls on Thursday 1 July 2027, National Day for Truth and Reconciliation on Thursday 30 September, Remembrance Day on Thursday 11 November, and the federal Christmas substitute day on Monday 27 December.',
    focusFr: 'La Fête du Canada tombe le jeudi 1er juillet 2027, la Journée de la vérité et de la réconciliation le jeudi 30 septembre, le Jour du Souvenir le jeudi 11 novembre et Noël observé le lundi 27 décembre.'
  },
  AU: {
    name: 'Australia',
    nameFr: 'Australie',
    key: 'AU-NSW',
    nativeTerm: 'Public Holiday Hacks 2027',
    seoTitleEn: 'Australia Public Holiday Hacks 2027 & Annual Leave Planner',
    seoTitleFr: 'Australie : Jours Fériés & Ponts 2027 par État',
    scope: 'New South Wales & state calendars (VIC, QLD compared)',
    scopeFr: 'Nouvelle-Galles du Sud et comparatif des États (VIC, QLD)',
    url: 'https://www.fairwork.gov.au/employment-conditions/public-holidays',
    authority: 'Fair Work Ombudsman',
    note: 'Australian public holidays are declared at the state and territory level alongside the National Employment Standards (minimum 4 weeks paid annual leave for full-time workers). Baseline examples use New South Wales; compare Victoria and Queensland in the state comparison table below.',
    noteFr: 'Les jours fériés australiens sont fixés par chaque État et territoire (minimum fédéral de 4 semaines de congés payés). Comparez la Nouvelle-Galles du Sud, le Victoria et le Queensland ci-dessous.',
    focus: 'Australia Day falls on Tuesday 26 January 2027 (a 4-day long weekend for 1 leave day on Monday 25 January), Easter runs 26–29 March, and substitute days for Christmas and Boxing Day fall on Monday 27 and Tuesday 28 December 2027.',
    focusFr: 'Australia Day tombe le mardi 26 janvier 2027 (pont de 4 jours en posant le lundi 25 janvier), Pâques s’étend du 26 au 29 mars, et les jours de substitution de Noël tombent les 27 et 28 décembre 2027.'
  },
  SE: {
    name: 'Sweden',
    nameFr: 'Suède',
    key: 'SE',
    nativeTerm: 'Klämdagar 2027',
    seoTitleEn: 'Sweden Klämdagar 2027 & Annual Leave Maximizer',
    seoTitleFr: 'Suède : Klämdagar, Ponts & Jours Fériés 2027',
    scope: 'National public holidays (röda dagar)',
    scopeFr: 'Jours fériés nationaux (röda dagar)',
    url: 'https://www.government.se/contentassets/eaf3467d4f484c9fb7274a067484c759/1977_480-annual-leave-act.pdf',
    authority: 'Government Offices of Sweden (Semesterlagen)',
    note: 'Sweden’s Annual Leave Act (Semesterlagen) provides at least 25 vacation days per year. Many collective agreements also treat Midsummer Eve, Christmas Eve (Julafton) and New Year’s Eve as paid days off and grant “klämdagar” (squeeze days such as Friday 7 May after Ascension). Toggle those free company days in the planner.',
    noteFr: 'La loi suédoise (Semesterlagen) prévoit au moins 25 jours de congés payés. De nombreuses conventions accordent la veille de Noël (24 déc.) et des « klämdagar » (ponts).',
    focus: 'Epiphany (Trettondedag jul) falls on Wednesday 6 January 2027 (9 days off for 4 leave days), Easter runs 26–29 March, and Ascension Day on Thursday 6 May creates Sweden’s classic Klämdag on Friday 7 May.',
    focusFr: 'L’Épiphanie (mercredi 6 janvier 2027), Pâques (26–29 mars) et l’Ascension (jeudi 6 mai) offrent les meilleurs Klämdagar 2027 en Suède.'
  },
  NO: {
    name: 'Norway',
    nameFr: 'Norvège',
    key: 'NO',
    nativeTerm: 'Inneklemte dager 2027',
    seoTitleEn: 'Norway Inneklemte Dager 2027 & Holiday Leave Planner',
    seoTitleFr: 'Norvège : Ponts (Inneklemte dager) & Jours Fériés 2027',
    scope: 'National public holidays',
    scopeFr: 'Jours fériés nationaux',
    url: 'https://www.arbeidstilsynet.no/en/working-hours-and-organisation-of-work/holiday/',
    authority: 'Norwegian Labour Inspection Authority (Arbeidstilsynet)',
    note: 'Norway’s Holiday Act (Ferieloven) expresses statutory leave as 25 working days (virkedager) including Saturdays (= 4 weeks + 1 day, or ~21 Mon–Fri workdays), while most collective agreements grant 5 weeks (25 Mon–Fri workdays). Enter your 5-day-week equivalent in the planner.',
    noteFr: 'La loi norvégienne (Ferieloven) décompte 25 jours ouvrables samedis compris, et la plupart des conventions collectives accordent 5 semaines (25 jours Lun–Ven).',
    focus: 'Easter 2027 in Norway includes Maundy Thursday (25 March), Good Friday (26 March) and Easter Monday (29 March), turning 3 leave days (22–24 March) into 10 days off, while Ascension Day (Thursday 6 May) creates a prime inneklemte dag on Friday 7 May.',
    focusFr: 'Pâques 2027 en Norvège inclut les 25, 26 et 29 mars (10 jours de repos pour 3 jours posés), suivi du pont de l’Ascension le jeudi 6 mai.'
  },
  FI: {
    name: 'Finland',
    nameFr: 'Finlande',
    key: 'FI',
    nativeTerm: 'Arkipyhät & Välipäivät 2027',
    seoTitleEn: 'Finland Public Holidays (Arkipyhät) & Leave Planner 2027',
    seoTitleFr: 'Finlande : Jours Fériés & Ponts 2027 | HolidayMaximizer',
    scope: 'National public holidays',
    scopeFr: 'Jours fériés nationaux',
    url: 'https://www.suomi.fi/citizen/work-unemployment-and-finances/rules-of-working-life/guide/working-time-annual-holidays-and-time-off/earning-annual-holiday',
    authority: 'Suomi.fi',
    note: 'Under Finland’s Annual Holidays Act, holiday accrual is counted in 6-day Mon–Sat working days (arkipäivä: up to 30 arkipäivää = 5 weeks / 25 Mon–Fri days after one year). Collective agreements frequently treat Midsummer Eve and Christmas Eve as paid days off. Enter your Mon–Fri workday equivalent in the planner.',
    noteFr: 'En Finlande, les congés légaux sont exprimés en jours ouvrables du lundi au samedi (30 arkipäivää = 25 jours du lundi au vendredi).',
    focus: 'Epiphany (Wednesday 6 January 2027), Easter (26–29 March), Ascension Day (Thursday 6 May) and Independence Day (Monday 6 December) create four high-leverage breaks across the Finnish 2027 calendar.',
    focusFr: 'L’Épiphanie (mercredi 6 janvier 2027), Pâques (26–29 mars), l’Ascension (jeudi 6 mai) et l’Indépendance (lundi 6 décembre) offrent quatre grands ponts en Finlande.'
  },
  PT: {
    name: 'Portugal',
    nameFr: 'Portugal',
    key: 'PT',
    nativeTerm: 'Pontes e Feriados 2027',
    seoTitleEn: 'Portugal Pontes e Feriados 2027: Annual Leave Maximizer',
    seoTitleFr: 'Portugal : Ponts et Jours Fériés 2027 | HolidayMaximizer',
    scope: '13 mandatory national holidays (Código do Trabalho)',
    scopeFr: '13 jours fériés nationaux obligatoires (Código do Trabalho)',
    url: 'https://www2.gov.pt/guias/trabalhar-em-portugal',
    authority: 'gov.pt / Código do Trabalho Art. 234',
    note: 'Portugal’s Labour Code establishes at least 22 working days of paid annual leave plus 13 mandatory national public holidays. Carnival Tuesday (Terça-feira de Carnaval) and municipal holidays (such as Santo António on 13 June in Lisbon or São João on 24 June in Porto) depend on collective agreements or municipality—toggle yours in 1 click on the interactive calendar.',
    noteFr: 'Le Code du travail portugais garantit au moins 22 jours ouvrés de congés payés et 13 jours fériés nationaux obligatoires. Le mardi de Carnaval et les fêtes municipales (Lisbonne 13 juin, Porto 24 juin) peuvent être ajoutés en 1 clic dans le calendrier.',
    focus: 'Portugal’s 2027 calendar is packed with classic “Pontes”: Corpus Christi (Thursday 27 May), Portugal Day (Thursday 10 June), Republic Day (Tuesday 5 October), All Saints’ Day (Monday 1 November), and twin Wednesday holidays on 1 and 8 December.',
    focusFr: 'Le calendrier portugais 2027 regorge de « Pontes » : Fête-Dieu (jeudi 27 mai), Jour du Portugal (jeudi 10 juin), République (mardi 5 octobre), Toussaint (lundi 1er novembre) et les mercredis 1er et 8 décembre.'
  },
  PL: {
    name: 'Poland',
    nameFr: 'Pologne',
    key: 'PL',
    nativeTerm: 'Długie weekendy 2027 & Wigilia wolna',
    seoTitleEn: 'Poland Public Holidays & Long Weekends (Długie Weekendy) 2027',
    seoTitleFr: 'Pologne : Jours Fériés (Wigilia) & Ponts 2027',
    scope: '14 statutory holidays including 24 Dec Wigilia',
    scopeFr: '14 jours fériés légaux incluant le 24 décembre (Wigilia)',
    url: 'https://www.pip.gov.pl/en/for-employees/leave-regulations',
    authority: 'State Labour Inspection (Państwowa Inspekcja Pracy)',
    note: 'Polish statutory paid leave is 20 working days (under 10 years of qualifying service/education) or 26 working days (10+ years). Poland observes 14 statutory public holidays—including Christmas Eve (24 December Wigilia, a statutory public holiday since 2025). Crucially, under Art. 130 § 2 of the Polish Labour Code, any public holiday falling on a Saturday (in 2027: 1 May and 25 December) entitles Mon–Fri employees to an additional day off in the settlement period—toggle your employer’s chosen lieu days in the mini-calendar!',
    noteFr: 'Le congé légal polonais est de 20 ou 26 jours ouvrés selon l’ancienneté, avec 14 jours fériés légaux incluant désormais la veille de Noël (24 décembre Wigilia). En Pologne, tout jour férié tombant un samedi (1er mai et 25 décembre en 2027) ouvre droit à un jour de récupération : ajoutez-le dans le calendrier !',
    focus: 'Epiphany (Wednesday 6 January 2027), Majówka (1–3 May), Corpus Christi / Boże Ciało (Thursday 27 May), Independence Day (Thursday 11 November) and statutory Christmas Eve (Friday 24 December) create superb Polish Długie weekendy in 2027.',
    focusFr: 'L’Épiphanie (mercredi 6 janvier 2027), Majówka (3 mai), la Fête-Dieu (jeudi 27 mai), le jeudi 11 novembre et le vendredi 24 décembre (Wigilia férié) offrent d’excellents ponts en Pologne.'
  },
  ES: {
    name: 'Spain',
    nameFr: 'Espagne',
    key: 'ES',
    nativeTerm: 'Puentes 2027 & Calendario Laboral',
    seoTitleEn: 'Spain Puentes 2027 & Public Holidays Leave Maximizer',
    seoTitleFr: 'Espagne : Puentes 2027, Jours Fériés & Congés',
    scope: 'National BOE baseline (autonomous community holidays selectable)',
    scopeFr: 'Base nationale BOE (communautés autonomes dans l’outil)',
    url: 'https://administracion.gob.es/pag_Home/Tu-espacio-europeo/derechos-obligaciones/trabajadores/condiciones-trabajo/jornada-vacaciones-permisos.html',
    authority: 'Boletín Oficial del Estado (BOE) / Administración General del Estado',
    note: 'Spanish statutory minimum vacation is 30 calendar days (~22 working days on a 5-day week), plus 14 public holidays per municipality (up to 12 national/autonomous-community holidays + 2 local municipal holidays). This baseline models the common national BOE holidays; choose your Autonomous Community (e.g. Madrid, Catalonia, Andalusia) in the planner or click to toggle Maundy Thursday (25 March) and local Monday transfers.',
    noteFr: 'Le minimum légal espagnol est de 30 jours calendaires (~22 jours ouvrés) et 14 jours fériés (nationaux, autonomiques et 2 locaux). Sélectionnez votre communauté autonome dans le planificateur.',
    focus: 'Spain’s flagship 2027 bridge is the December “Macropuente de la Constitución e Inmaculada”: with Monday 6 December and Wednesday 8 December both off, booking just Tuesday 7 December gives 5 days off (4–8 December), alongside Epiphany (Wednesday 6 January) and Fiesta Nacional (Tuesday 12 October).',
    focusFr: 'Le grand « Puente de Diciembre » 2027 combine le lundi 6 décembre et le mercredi 8 décembre (5 jours de repos en posant le seul mardi 7 décembre), en plus du 6 janvier et du mardi 12 octobre.'
  },
  CH: {
    name: 'Switzerland',
    nameFr: 'Suisse',
    nameDe: 'Schweiz',
    key: 'CH',
    nativeTerm: 'Brückentage 2027 / Ponts 2027',
    seoTitleEn: 'Switzerland Public Holidays & Brückentage 2027 Leave Planner',
    seoTitleFr: 'Ponts 2027 Suisse : Jours Fériés par Canton & Vacances',
    seoTitleDe: 'Brückentage 2027 Schweiz: Feiertage & Ferien optimal planen',
    seoDescDe: 'Brückentage 2027 in der Schweiz optimal nutzen: Auffahrt, Ostern & Pfingsten, 10- und 20-Tage-Ferienplan ohne Überschneidung (Basis Zürich + Kantonsauswahl).',
    scope: 'Canton of Zurich baseline (canton selector in planner)',
    scopeFr: 'Base Canton de Zurich (sélecteur cantonal dans l’outil)',
    scopeDe: 'Basis Kanton Zürich (alle Kantone im Rechner wählbar)',
    url: 'https://www.ch.ch/en/work/working-hours/public-holidays/',
    authority: 'ch.ch (Swiss Authorities Online)',
    note: 'In Switzerland, statutory minimum vacation is 4 weeks (20 workdays on a 5-day week; 5 weeks up to age 20), and only 1 August (Swiss National Day) is a federal holiday nationwide—all other public holidays are set by each canton. Baseline tables below use Canton of Zurich (10 statutory holidays); choose Geneva, Vaud, Bern, Basel, Zug or Ticino in the interactive planner.',
    noteFr: 'En Suisse, le minimum légal est de 4 semaines de vacances (20 jours sur 5 jours/semaine), et seul le 1er août est fédéral : chaque canton fixe ses propres jours fériés. Ces tableaux utilisent Zurich ; sélectionnez Genève, Vaud, Berne ou le Valais dans le planificateur.',
    noteDe: 'In der Schweiz beträgt der gesetzliche Mindesturlaub 4 Wochen (20 Arbeitstage bei 5-Tage-Woche; 5 Wochen bis 20 Jahre). Nur der 1. August ist bundesweit einheitlich geregelt – alle weiteren Feiertage bestimmen die Kantone. Die Tabellen unten zeigen den Kanton Zürich (10 Feiertage); wählen Sie im Rechner Ihren Kanton (z. B. Bern, Luzern, Aargau, St. Gallen, Basel).',
    focus: 'Good Friday (26 March), Easter Monday (29 March), Ascension Day / Auffahrt (Thursday 6 May) and Whit Monday / Pfingstmontag (17 May) create high-multiplier spring bridges across almost all Swiss cantons in 2027.',
    focusFr: 'Le Vendredi saint (26 mars), le lundi de Pâques (29 mars), le jeudi de l’Ascension (6 mai) et le lundi de Pentecôte (17 mai) offrent les meilleurs Ponts 2027 en Suisse.',
    focusDe: 'Karfreitag (26. März), Ostermontag (29. März), Auffahrt (Donnerstag, 6. Mai – idealer Brückentag am Freitag, 7. Mai!) und Pfingstmontag (17. Mai) ermöglichen im Frühling 2027 maximale Ferien-Ausbeute.'
  },
  JP: {
    name: 'Japan',
    nameFr: 'Japon',
    key: 'JP',
    nativeTerm: 'Golden Week & Renkyū (連休) 2027',
    seoTitleEn: 'Japan Golden Week & Public Holidays 2027 PTO Maximizer',
    seoTitleFr: 'Japon : Golden Week, Jours Fériés & Congés 2027',
    scope: '16 national holidays + statutory substitute Mondays (Cabinet Office)',
    scopeFr: '16 jours fériés nationaux + lundis de substitution (Cabinet Office)',
    url: 'https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html',
    authority: 'Cabinet Office of Japan (内閣府)',
    note: 'Japan’s Labour Standards Act grants 10 paid leave days (nenkyū) after 6 months of continuous service, rising to 20 days after 6.5 years. Under Japan’s National Holiday Act, when a national holiday falls on Sunday (such as Vernal Equinox Day on Sunday 21 March 2027), the next weekday becomes a statutory substitute holiday (Furikae Kyūjitsu, Monday 22 March 2027).',
    noteFr: 'Le Japon compte 16 jours fériés nationaux (Shukujitsu) plus les lundis de substitution légaux (Furikae Kyūjitsu, comme le lundi 22 mars 2027). Les congés payés légaux vont de 10 à 20 jours selon l’ancienneté.',
    focus: 'Golden Week 2027 is extraordinarily efficient: Shōwa Day falls on Thursday 29 April and Constitution/Greenery/Children’s Days run Monday 3 May–Wednesday 5 May—booking Friday 30 April alone creates 7 consecutive days off (or book 30 Apr + 6–7 May for an 11-day Golden Week!).',
    focusFr: 'La Golden Week 2027 est exceptionnelle : Shōwa Day tombe le jeudi 29 avril suivi des 3, 4 et 5 mai — poser le seul vendredi 30 avril donne 7 jours consécutifs (ou 11 jours en ajoutant les 6 et 7 mai) !'
  }
};

async function walkHtml(dir) {
  let out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (['.git', '.github', '.wrangler', 'functions', 'scripts', 'node_modules', 'migrations', 'reports', 'src', 'workers'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walkHtml(p)));
    else if (e.name.endsWith('.html') && !e.name.startsWith('google')) out.push(p);
  }
  return out;
}

const esc = s => String(s || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmtDate = (s, lang = 'en') => new Date(s + 'T12:00:00').toLocaleDateString(lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtWeekday = (s, lang = 'en') => new Date(s + 'T12:00:00').toLocaleDateString(lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB', { weekday: 'long' });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortHash = content => crypto.createHash('sha256').update(content).digest('hex').slice(0, 8);

function buildHreflangTags(ccLower, hasDe = false, hasEs = false) {
  const tags = [
    `<link rel="alternate" hreflang="en" href="https://holidaymaximizer.com/country/${ccLower}/"/>`,
    `<link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com/fr/country/${ccLower}/"/>`
  ];
  if (hasDe) {
    tags.push(`<link rel="alternate" hreflang="de" href="https://holidaymaximizer.com/de/country/${ccLower}/"/>`);
  }
  if (hasEs) {
    tags.push(`<link rel="alternate" hreflang="es" href="https://holidaymaximizer.com/es/country/${ccLower}/"/>`);
  }
  tags.push(`<link rel="alternate" hreflang="x-default" href="https://holidaymaximizer.com/country/${ccLower}/"/>`);
  return tags.join('');
}

async function main() {
  console.log('1. Loading verified holiday, statutory leave, affiliate & SEO override configs...');
  const data = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'holidays-v13.json'), 'utf8'));
  const verifiedLeave = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'leave-verified.json'), 'utf8'));
  const affiliateCfg = JSON.parse(await fs.readFile(path.join(ROOT, 'src', 'config', 'affiliate-config.json'), 'utf8'));
  let seoOverrides = { pages: {} };
  try {
    seoOverrides = JSON.parse(await fs.readFile(path.join(ROOT, 'src', 'config', 'seo-overrides.json'), 'utf8'));
  } catch (_) {}

  let lastmodManifest = {};
  const manifestPath = path.join(ROOT, 'src', 'config', 'lastmod-manifest.json');
  try {
    lastmodManifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch (_) {}

  console.log('2. Compiling content-hashed JS & CSS bundles...');
  let appSrc = await fs.readFile(path.join(ROOT, 'scripts', 'client_bundle_src.js'), 'utf8');
  // Inject affiliate-config.json settings cleanly
  const originAirportsMap = affiliateCfg.originAirports || {};
  function buildStaticFlightUrl(startIso, endIso, ccCode = 'GB') {
    const baseCc = String(ccCode || 'GB').split('-')[0].toUpperCase();
    const iata = originAirportsMap[baseCc] || 'LON';
    const target = encodeURIComponent(`https://www.aviasales.com/?origin_iata=${iata}&depart_date=${startIso}&return_date=${endIso}`);
    return `https://tp.media/r?campaign_id=${affiliateCfg.flightCampaignId || '100'}&marker=${affiliateCfg.affiliateId || '826873'}&p=${affiliateCfg.flightProgramId || '4114'}&trs=${affiliateCfg.trsId || '621892'}&u=${target}`;
  }
  function buildStaticHotelUrl() {
    const target = encodeURIComponent('https://www.klook.com/hotels/');
    return `https://tp.media/r?campaign_id=${affiliateCfg.hotelCampaignId || '137'}&marker=${affiliateCfg.affiliateId || '826873'}&p=${affiliateCfg.hotelProgramId || '4110'}&trs=${affiliateCfg.trsId || '621892'}&u=${target}`;
  }

  const affiliateJsObj = `{
  enabled: ${Boolean(affiliateCfg.enabled)},
  provider: ${JSON.stringify(affiliateCfg.provider || 'travelpayouts')},
  partnerConfigured: ${Boolean(affiliateCfg.partnerConfigured && affiliateCfg.affiliateId)},
  affiliateId: ${JSON.stringify(affiliateCfg.affiliateId || '826873')},
  trsId: ${JSON.stringify(affiliateCfg.trsId || '621892')},
  originAirports: ${JSON.stringify(originAirportsMap)},
  templates: ${JSON.stringify(affiliateCfg.templates || {})},
  buildUrl(countryName, startIso, endIso, originCode = '') {
    const q = encodeURIComponent(\`\${countryName} \${startIso} to \${endIso}\`);
    if (this.partnerConfigured && this.affiliateId) {
      const baseCc = String(originCode || 'GB').split('-')[0].toUpperCase();
      const iata = this.originAirports[baseCc] || 'LON';
      const target = encodeURIComponent(\`https://www.aviasales.com/?origin_iata=\${iata}&depart_date=\${startIso}&return_date=\${endIso}\`);
      return \`https://tp.media/r?campaign_id=100&marker=\${encodeURIComponent(this.affiliateId)}&p=4114&trs=\${encodeURIComponent(this.trsId || '621892')}&u=\${target}\`;
    }
    return \`https://www.google.com/travel/flights?q=\${q}\`;
  },
  buildHotelUrl() {
    if (this.partnerConfigured && this.affiliateId) {
      const target = encodeURIComponent('https://www.klook.com/hotels/');
      return \`https://tp.media/r?campaign_id=137&marker=\${encodeURIComponent(this.affiliateId)}&p=4110&trs=\${encodeURIComponent(this.trsId || '621892')}&u=\${target}\`;
    }
    return 'https://www.klook.com/hotels/';
  }
}`;
  appSrc = appSrc.replace(/\/\*__AFFILIATE_CONFIG_START__\*\/[\s\S]*?\/\*__AFFILIATE_CONFIG_END__\*\//, `/*__AFFILIATE_CONFIG_START__*/ ${affiliateJsObj} /*__AFFILIATE_CONFIG_END__*/`);

  const baseCss = await fs.readFile(path.join(ROOT, 'src', 'base', 'style-v12.css'), 'utf8');
  const v14CssExtra = `
/* V14 Combined Annual Plan, 12-Month Visual Mini-Calendar, Custom Closures, Zero-CLS Ads & Consent */
html,body{overflow-x:hidden;max-width:100%}
body.has-consent-banner{padding-bottom:130px}
.seasonal-urgency-banner{background:linear-gradient(90deg,#fff7ed 0%,#ecfdf5 100%);border:1.5px solid #f59e0b;border-radius:16px;padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13.5px;color:#1f2937}
.seasonal-banner-text strong{color:#173c2e}
.annual-plan-card{background:linear-gradient(135deg,#eef7f0 0%,#ffffff 100%);border:2px solid #2b6b4f;border-radius:22px;padding:22px;margin-bottom:22px;box-shadow:0 12px 30px rgba(23,60,46,.08)}
.annual-plan-top{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
.annual-plan-card h4{font-size:21px;font-weight:900;letter-spacing:-.03em;margin:10px 0 4px;color:#173c2e}
.annual-plan-sub{margin:0;font-size:13px;color:#4a5d52;font-weight:600}
.annual-plan-list{margin:14px 0;padding-left:18px;font-size:14px;color:#24352c;line-height:1.65}
.annual-plan-list li{margin-bottom:8px}
.mini-cal-wrap{background:#ffffff;border:1px solid #d4e2d8;border-radius:16px;padding:16px;margin:16px 0}
.mini-cal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px}
.mini-cal-head h5{margin:0 0 3px;font-size:15px;font-weight:850;color:#173c2e}
.mini-cal-head p{margin:0;font-size:12px;color:#52665b}
.preset-toggles{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}
.preset-chip{border:1px solid #cbd9cf;background:#f8fbf9;color:#1e3a2f;border-radius:999px;padding:5px 11px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:.15s}
.preset-chip:hover{background:#e7f4ec;border-color:#7fb396}
.preset-chip.active{background:#15803d;color:#fff;border-color:#15803d}
.mc-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;color:#46594f;margin:8px 0 12px;font-weight:650}
.mc-legend span{display:inline-flex;align-items:center;gap:5px}
.mc-dot{width:11px;height:11px;border-radius:3px;display:inline-block}
.mc-dot.mc-leave{background:#fef3c7;border:1.5px solid #d97706}
.mc-dot.mc-hol{background:#dcfce7;border:1.5px solid #15803d}
.mc-dot.mc-rest-trip{background:#e0f2fe;border:1.5px solid #0284c7}
.mc-dot.mc-blackout{background:#fee2e2;border:1.5px solid #dc2626}
.mc-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.mc-month{border:1px solid #e5ede7;border-radius:10px;padding:8px;background:#fbfdfb}
.mc-month-title{font-size:11.5px;font-weight:800;color:#173c2e;text-transform:capitalize;margin-bottom:4px;text-align:center}
.mc-weekdays,.mc-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;text-align:center}
.mc-weekdays span{font-size:9.5px;font-weight:750;color:#74867c;padding:2px 0}
.mc-empty{height:20px}
.mc-day{border:0;background:transparent;border-radius:5px;height:21px;padding:0;font:inherit;font-size:10.5px;font-weight:650;color:#2c3e34;cursor:pointer;line-height:21px;text-align:center}
.mc-day:hover{background:#e6efe9}
.mc-day.mc-rest{color:#64748b;background:#f1f5f9}
.mc-day.mc-rest-trip{color:#0c4a6e;background:#e0f2fe;font-weight:750}
.mc-day.mc-hol{background:#dcfce7;color:#14532d;font-weight:850;box-shadow:inset 0 0 0 1px #16a34a}
.mc-day.mc-custom-free::after{content:'★';font-size:7px;vertical-align:super}
.mc-day.mc-leave{background:#fef3c7;color:#92400e;font-weight:900;box-shadow:inset 0 0 0 1.5px #d97706}
.mc-day.mc-blackout{background:#fee2e2;color:#991b1b;text-decoration:line-through}
.plan-meta-notes{background:#f5f9f6;border:1px solid #d5e2d8;border-radius:12px;padding:10px 14px;margin:12px 0;font-size:13px;color:#2b3d34;line-height:1.5}
.plan-note-item{margin:4px 0}
.single-breaks-header{margin:24px 0 12px;padding-top:16px;border-top:2px solid #dce5dd}
.single-breaks-header h4{margin:0 0 4px;font-size:18px;font-weight:850;color:#173c2e}
.single-breaks-header p{margin:0;font-size:13px;color:#4a5d52}
.rest-holiday-note{margin:6px 0 10px;color:#5a6b60;font-size:12px}
.trip-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;padding-top:12px;border-top:1px dashed #dce5dd}
.chip-btn{border:1px solid #cdd8cf;background:#f7faf7;color:#173c2e;border-radius:10px;padding:7px 12px;font:inherit;font-size:12px;font-weight:750;cursor:pointer;transition:.15s;display:inline-flex;align-items:center;gap:6px;text-decoration:none}
.chip-btn:hover{background:#e8f5ec;border-color:#9fc5ac}
.chip-btn.primary{background:#173c2e;color:#fff;border-color:#173c2e}
.chip-btn.primary:hover{background:#215440}
.chip-btn.referral-link{background:#fff8f3;border-color:#f0cbb4;color:#7a3410}
.chip-btn.referral-link:hover{background:#ffefe5}
.chip-btn.whatsapp-btn{background:#ecfdf5;border-color:#86efac;color:#14532d}
.chip-btn.whatsapp-btn:hover{background:#dcfce7;border-color:#4ade80}
.guide-share-strip{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}
.hero-region-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0 6px;font-size:12.5px}
.hero-region-pills a{padding:5px 11px;border-radius:999px;background:#ffffff;border:1px solid #cbd9cf;color:#173c2e;text-decoration:none;font-weight:750}
.hero-region-pills a:hover{background:#173c2e;color:#ffffff;border-color:#173c2e}
.hr-summary-box{margin-top:12px;border-top:1px solid #dce5dd;padding-top:10px;font-size:13px}
.hr-summary-box summary{cursor:pointer;font-weight:750;color:#173c2e}
.hr-summary-pre{background:#fff;border:1px solid #d5e0d7;border-radius:10px;padding:12px;margin-top:8px;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;color:#1e2d24}
.year-pills{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
.year-pills a{padding:9px 15px;border-radius:999px;background:#fff;border:1px solid #d5e0d7;text-decoration:none;font-weight:800;font-size:13px;color:#2b3d34;transition:.15s}
.year-pills a:hover,.year-pills a.active{background:#173c2e;color:#fff;border-color:#173c2e}
.faq-list details{background:#fff;border:1px solid #dce5dd;border-radius:14px;padding:14px 18px;margin-bottom:10px}
.faq-list summary{cursor:pointer;font-weight:800;color:#173c2e;font-size:15px}
.faq-list p{margin:8px 0 0;color:#33463c;font-size:14px;line-height:1.6}
.ad-slot{display:none;margin:24px auto;text-align:center;max-width:100%;overflow:hidden;box-sizing:border-box}
.ad-slot.ad-active{display:block;padding:10px 0}
.ad-slot.ad-active.ad-size-728{min-height:116px}
.ad-slot.ad-active.ad-size-320{min-height:76px}
.ad-slot.ad-active.ad-size-300{min-height:276px}
.ad-slot-label{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#76837b;margin-bottom:6px;font-weight:700}
.consent-banner{position:fixed;bottom:0;left:0;right:0;z-index:99;background:#112e23;color:#fff;border-top:3px solid #f59e0b;padding:16px 0;box-shadow:0 -14px 36px rgba(0,0,0,.32)}
.consent-inner{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
.consent-text{margin:0;font-size:13.5px;line-height:1.5;color:#f0fdf4;max-width:760px}
.consent-text a{color:#fde68a;text-decoration:underline;font-weight:700}
.consent-actions{display:flex;gap:10px;flex-wrap:wrap;flex:0 0 auto}
.consent-btn-accept{width:auto;min-height:42px;padding:10px 18px;font-size:13.5px;font-weight:800;background:#f1783e;color:#fff}
.consent-btn-decline{width:auto;min-height:42px;padding:10px 18px;font-size:13.5px;font-weight:700;background:rgba(255,255,255,.08);color:#fff;border:1.5px solid #a7d7bf;box-shadow:none}
@media(max-width:960px){.mc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:680px){.mc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.annual-plan-top{display:block}.consent-inner{flex-direction:column;align-items:stretch}.consent-actions button{width:100%}}
@media(max-width:380px){.mc-grid{grid-template-columns:1fr}.wrap{padding:0 12px}.ad-slot{margin:16px -12px}}
`;
  const fullCss = baseCss + v14CssExtra;

  const jsHash = shortHash(appSrc);
  const cssHash = shortHash(fullCss);
  const jsAssetName = `app-v13-${jsHash}.js`;
  const cssAssetName = `style-v13-${cssHash}.css`;

  const assetsDir = path.join(ROOT, 'assets');
  for (const existing of await fs.readdir(assetsDir)) {
    if (/^app-v13-[0-9a-f]{8}\.js$/.test(existing) && existing !== jsAssetName) {
      await fs.unlink(path.join(assetsDir, existing)).catch(() => {});
    }
    if (/^style-v13-[0-9a-f]{8}\.css$/.test(existing) && existing !== cssAssetName) {
      await fs.unlink(path.join(assetsDir, existing)).catch(() => {});
    }
  }

  await fs.writeFile(path.join(assetsDir, jsAssetName), appSrc);
  await fs.writeFile(path.join(assetsDir, 'app-v13.js'), appSrc);
  await fs.writeFile(path.join(assetsDir, 'app-v13-2.js'), appSrc);
  await fs.writeFile(path.join(assetsDir, cssAssetName), fullCss);
  await fs.writeFile(path.join(assetsDir, 'style-v13.css'), fullCss);
  await fs.writeFile(path.join(assetsDir, 'style-v13-2.css'), fullCss);

  // Create VM context to execute the exact optimizer and annual plan builder for static guides
  const ctx = vm.createContext({
    document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } },
    window: { addEventListener() {}, location: { search: '', href: 'https://holidaymaximizer.com/' }, innerWidth: 1280 },
    localStorage: { getItem() { return null; }, setItem() {} },
    navigator: {},
    location: { search: '', pathname: '/', protocol: 'https:' },
    console,
    Intl,
    Date,
    Map,
    Set,
    URL,
    URLSearchParams,
    Float64Array,
    Uint8Array
  });
  vm.runInContext(appSrc, ctx);

  function getCombinedHolidays(localKey, year) {
    return [year - 1, year, year + 1].flatMap(y => data.holidays[localKey]?.[String(y)] || []);
  }

  function calcTrips(localKey, year, budget = 20, min = 3, max = 16, lang = 'en') {
    ctx.window.HM.lang = lang;
    return ctx.optimize(getCombinedHolidays(localKey, year), year, budget, min, max, null, 'mon-fri');
  }

  function calcAnnualPlan(localKey, year, budget = 20, lang = 'en') {
    ctx.window.HM.lang = lang;
    return ctx.buildAnnualPlan(getCombinedHolidays(localKey, year), year, budget, null, 'mon-fri');
  }

  function tripsOverlap(a, b) {
    return Math.max(a.start.getTime(), b.start.getTime()) <= Math.min(a.end.getTime(), b.end.getTime());
  }

  function pickShowcaseSingleBreaks(localKey, year, lang = 'en', strictlyWithinYear = true, precomputedAll = null) {
    ctx.window.HM.lang = lang;
    const allSorted = precomputedAll || [...ctx.generateCandidates(getCombinedHolidays(localKey, year), year, 20, 3, 16, null, 'mon-fri')]
      .sort((a, b) => b.score - a.score || b.total - a.total || a.leave - b.leave);
    const inYear = t => strictlyWithinYear
      ? (t.start.getFullYear() === year && t.end.getFullYear() === year)
      : (t.start.getFullYear() === year || t.end.getFullYear() === year);
    const buckets = [
      { min: 3, max: 4, filter: () => true },
      { min: 5, max: 5, filter: t => t.isTrueBridge && t.leave <= 2 },
      { min: 6, max: 9, filter: () => true },
      { min: 10, max: 16, filter: () => true }
    ];
    const picked = [];
    for (const b of buckets) {
      const cands = allSorted.filter(t => t.total >= b.min && t.total <= b.max && inYear(t) && b.filter(t));
      if (!cands.length) continue;
      const nonOverlapTrue = cands.find(t => t.isTrueBridge && !picked.some(p => tripsOverlap(p, t)));
      const nonOverlapAny = cands.find(t => !picked.some(p => tripsOverlap(p, t)));
      const distinctWindow = cands.find(t => !picked.some(p => p.start.getTime() === t.start.getTime() && p.end.getTime() === t.end.getTime()));
      const chosen = nonOverlapTrue || nonOverlapAny || (b.min === 5 ? null : distinctWindow);
      if (chosen) picked.push(chosen);
    }
    return picked;
  }

  function pickRegionalTopBreaks(localKey, year, lang = 'en') {
    ctx.window.HM.lang = lang;
    const allSorted = [...ctx.generateCandidates(getCombinedHolidays(localKey, year), year, 20, 3, 16, null, 'mon-fri')]
      .filter(t => t.start.getFullYear() === year || t.end.getFullYear() === year)
      .sort((a, b) => b.score - a.score || b.total - a.total || a.leave - b.leave);
    const seeded = pickShowcaseSingleBreaks(localKey, year, lang, false, allSorted);
    const out = [...seeded];
    for (const c of allSorted) {
      if (out.length >= 6) break;
      if (!out.some(o => tripsOverlap(o, c))) out.push(c);
    }
    out.sort((a, b) => b.score - a.score || b.total - a.total || a.leave - b.leave);
    return out.slice(0, 6);
  }

  function renderStaticTripCard(t, lang = 'en', ccCode = 'GB') {
    const fr = lang === 'fr';
    const de = lang === 'de';
    const es = lang === 'es';
    const startIso = iso(t.start);
    const endIso = iso(t.end);
    const flightHref = buildStaticFlightUrl(startIso, endIso, ccCode);
    const hotelHref = buildStaticHotelUrl();
    const flightBtnLabel = fr
      ? '✈️ Comparer les vols (lien affilié)'
      : de
        ? '✈️ Flüge für diesen Zeitraum (Affiliate-Link)'
        : es
          ? '✈️ Ver vuelos para estas fechas (afiliado)'
          : '✈️ Check flights for these dates (affiliate link)';
    const hotelBtnLabel = fr
      ? '🏨 Hôtels & séjours (affilié)'
      : de
        ? '🏨 Hotels & Kurztrips (Affiliate)'
        : es
          ? '🏨 Hoteles y escapadas (afiliado)'
          : '🏨 Weekend hotels & stays (affiliate)';
    const leaveDates = t.days.filter(x => x.type === 'work').map(x => fmtDate(iso(x.date), lang)).join('; ');
    const usedHols = t.days.filter(x => x.type === 'holiday').map(x => `${esc(x.name)} (${fmtDate(iso(x.date), lang)})`).join('; ');
    const retDate = t.returnDate ? fmtDate(iso(t.returnDate), lang) : '';
    const yearSplit = Object.entries(t.leaveByYear || {}).map(([y, c]) => `${c} ${fr || es ? 'en' : 'in'} ${y}`).join(' + ');
    const hasCrossYearLeave = Object.keys(t.leaveByYear || {}).length > 1 || t.crossesPrev || t.crossesNext;
    const h3Text = fr
      ? `${t.leave} jour${t.leave === 1 ? '' : 's'} posé${t.leave === 1 ? '' : 's'} → ${t.total} jours de repos consécutifs`
      : de
        ? `${t.leave} Urlaubstag${t.leave === 1 ? '' : 'e'} → ${t.total} freie Tage am Stück`
        : es
          ? `${t.leave} día${t.leave === 1 ? '' : 's'} de vacaciones → ${t.total} días libres seguidos`
          : `${t.leave} leave ${t.leave === 1 ? 'day' : 'days'} → ${t.total} consecutive days off`;
    const multLabel = fr ? 'multiplicateur' : de ? 'Effizienz-Faktor' : es ? 'multiplicador' : 'multiplier';
    const bookPill = fr
      ? `Poser ${t.leave} jour${t.leave === 1 ? '' : 's'}`
      : de
        ? `${t.leave} Urlaubstag${t.leave === 1 ? '' : 'e'}`
        : es
          ? `Pedir ${t.leave} día${t.leave === 1 ? '' : 's'}`
          : `Book ${t.leave} leave ${t.leave === 1 ? 'day' : 'days'}`;
    const holPill = fr
      ? `${t.hol} jour${t.hol === 1 ? '' : 's'} férié${t.hol === 1 ? '' : 's'} ouvré${t.hol === 1 ? '' : 's'}`
      : de
        ? `${t.hol} Werktags-Feiertag${t.hol === 1 ? '' : 'e'}`
        : es
          ? `${t.hol} festivo${t.hol === 1 ? '' : 's'} entre semana`
          : `${t.hol} workday public ${t.hol === 1 ? 'holiday' : 'holidays'}`;
    const restPill = fr
      ? `${t.weekend} jours de week-end (Sam–Dim)`
      : de
        ? `${t.weekend} Wochenendtage (Sa–So)`
        : es
          ? `${t.weekend} días de fin de semana (Sáb–Dom)`
          : `${t.weekend} weekend days (Sat–Sun)`;

    return `<article class="trip-card">
      <div class="trip-top">
        <div>
          <h3>${h3Text}</h3>
          <p class="trip-sub"><strong>${fmtDate(iso(t.start), lang)} – ${fmtDate(iso(t.end), lang)}</strong></p>
        </div>
        <div class="score"><strong>${t.efficiency.toFixed(2)}×</strong><span>${multLabel}</span></div>
      </div>
      <div class="trip-metrics">
        <span class="pill orange">${bookPill}</span>
        <span class="pill green">${holPill}</span>
        <span class="pill">${restPill}</span>
        ${hasCrossYearLeave ? `<span class="pill">${fr ? `Exercice : ${yearSplit}` : de ? `Urlaubsjahr: ${yearSplit}` : es ? `Año de devengo: ${yearSplit}` : `Leave year: ${yearSplit}`}</span>` : ''}
      </div>
      <p class="book-dates"><strong>${fr ? 'Jours ouvrés à poser :' : de ? 'Einzureichende Urlaubstage:' : es ? 'Días laborables a pedir:' : 'Request leave on:'}</strong> ${leaveDates}.${retDate ? ` <strong>${fr ? 'Reprise du travail :' : de ? 'Erster Arbeitstag danach:' : es ? 'Vuelta al trabajo:' : 'Return to work:'}</strong> ${retDate}.` : ''}</p>
      <p><strong>${fr ? 'Jours fériés utilisés :' : de ? 'Genutzte Feiertage:' : es ? 'Festivos aprovechados:' : 'Holidays used:'}</strong> ${usedHols}.</p>
      <div class="trip-actions">
        <a class="chip-btn referral-link" href="${esc(flightHref)}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click" data-share-cc="${esc(ccCode)}">${flightBtnLabel}</a>
        <a class="chip-btn referral-link" href="${esc(hotelHref)}" target="_blank" rel="nofollow sponsored noopener" data-action="referral-click" data-share-cc="${esc(ccCode)}">${hotelBtnLabel}</a>
      </div>
    </article>`;
  }

  function renderGuideViralShareBar(countryLabel, plan20, cc, lang = 'en') {
    const summary = lang === 'fr'
      ? `🗓️ Ponts 2027 (${countryLabel}) : comment transformer ${plan20.usedLeave} jours posés en ${plan20.totalOff} jours de repos (${plan20.multiplier.toFixed(2)}×) — dates exactes :`
      : lang === 'de'
        ? `🗓️ Brückentage 2027 (${countryLabel}): Aus ${plan20.usedLeave} Urlaubstagen ${plan20.totalOff} freie Tage machen (${plan20.multiplier.toFixed(2)}×) — alle Termine:`
        : lang === 'es'
          ? `🗓️ Puentes 2027 (${countryLabel}): Cómo convertir ${plan20.usedLeave} días de vacaciones en ${plan20.totalOff} días libres (${plan20.multiplier.toFixed(2)}×) — fechas exactas:`
          : `🗓️ ${countryLabel} 2027 Holiday Hack: How to turn ${plan20.usedLeave} leave days into ${plan20.totalOff} days off (${plan20.multiplier.toFixed(2)}×) — exact dates:`;
    const waLabel = lang === 'fr' ? '🟢 Partager sur WhatsApp' : lang === 'de' ? '🟢 Per WhatsApp teilen' : lang === 'es' ? '🟢 Compartir por WhatsApp' : '🟢 Share to WhatsApp';
    const copyLabel = lang === 'fr' ? '💬 Copier mémo collègues' : lang === 'de' ? '💬 Team-Spickzettel kopieren' : lang === 'es' ? '💬 Copiar resumen compañeros' : '💬 Copy coworker cheat-sheet';
    return `<div class="guide-share-strip">
      <button type="button" class="chip-btn whatsapp-btn" data-guide-share="whatsapp" data-share-cc="${esc(cc)}" data-share-summary="${esc(summary)}">${waLabel}</button>
      <button type="button" class="chip-btn" data-guide-share="copy" data-share-cc="${esc(cc)}" data-share-summary="${esc(summary)}">${copyLabel}</button>
      <button type="button" class="chip-btn" data-guide-share="linkedin" data-share-cc="${esc(cc)}" data-share-summary="${esc(summary)}">💼 LinkedIn</button>
    </div>`;
  }

  function renderHeroRegionalQuickPills(cc, lang = 'en') {
    const multiRegs = Object.entries(REGION_SLUGS).filter(([k]) => SELF_CANONICAL_2027_REGIONS.has(k) && (k === cc || k.startsWith(cc + '-')));
    if (!multiRegs.length) return '';
    const lead = lang === 'fr' ? 'Calendriers régionaux 2027 :' : lang === 'de' ? 'Bundesländer 2027 direkt öffnen:' : '2027 regional calendars:';
    return `<nav class="hero-region-pills" aria-label="${lead}"><strong>${lead}</strong>${multiRegs.map(([k, slug]) => `<a href="/${slug}/2027/">${esc(data.locales[k]?.label || k)} 2027</a>`).join('')}</nav>`;
  }

  function renderRegionalComparisonTable(cc, lang = 'en') {
    const related = Object.entries(REGION_SLUGS).filter(([k]) => k.startsWith(cc + '-'));
    if (related.length < 2) return '';
    const fr = lang === 'fr';
    const de = lang === 'de';
    const rows = related.map(([regKey, slug]) => {
      const lbl = data.locales[regKey]?.label || regKey;
      const holCount = data.holidays[regKey]?.['2027']?.length || 0;
      const plan20 = calcAnnualPlan(regKey, 2027, 20, lang);
      return `<tr>
        <td><a href="/${slug}/2027/"><strong>${esc(lbl)}</strong></a></td>
        <td>${holCount}</td>
        <td>${plan20.usedLeave} / 20 → <strong>${plan20.totalOff} ${fr ? 'jours' : de ? 'Tage' : 'days off'}</strong> (${plan20.multiplier.toFixed(2)}×)</td>
        <td><a href="/${slug}/2027/">${fr ? 'Calendrier 2027 →' : de ? 'Kalender 2027 →' : '2027 regional guide →'}</a></td>
      </tr>`;
    }).join('');
    return `<div class="table-scroll" style="margin:16px 0 24px">
      <table class="calendar-table">
        <caption>${fr ? 'Comparatif régional 2027 (budget de 20 jours)' : de ? 'Bundesländer- & Regionen-Vergleich 2027 (20 Urlaubstage)' : '2027 Regional Calendar Comparison (20-day leave budget)'}</caption>
        <thead><tr>
          <th scope="col">${fr ? 'Région / État' : de ? 'Bundesland / Region' : 'Region / State / Nation'}</th>
          <th scope="col">${fr ? 'Jours fériés 2027' : de ? 'Feiertage 2027' : '2027 Holidays'}</th>
          <th scope="col">${fr ? 'Plan annuel 20 jours' : de ? 'Jahresplan (20 Tage)' : '20-Day Full-Year Plan'}</th>
          <th scope="col">${fr ? 'Guide dédié' : de ? 'Detailseite' : 'Dedicated Guide'}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function buildCountryFaqItems(v, annual10, annual20, holCount, entitlementText, lang = 'en') {
    const topBreak = annual20.picks[0];
    const topDesc = topBreak
      ? `${fmtDate(iso(topBreak.start), lang)} – ${fmtDate(iso(topBreak.end), lang)} (${topBreak.total} ${lang === 'fr' ? 'jours de repos pour' : lang === 'de' ? 'freie Tage mit' : 'days off for'} ${topBreak.leave})`
      : '';
    if (lang === 'fr') {
      return [
        {
          q: `Quels sont les meilleurs ponts 2027 (${v.nameFr}) pour poser ses congés ?`,
          a: `Avec un budget de 20 jours sur une semaine Lun–Ven, le plan annuel sans chevauchement combine ${annual20.picks.length} périodes pour atteindre ${annual20.totalOff} jours de repos avec ${annual20.usedLeave} jours posés (${annual20.multiplier.toFixed(2)}×), dès la première fenêtre ${topDesc}.`
        },
        {
          q: `Combien de jours fériés compte ${v.nameFr} en 2027 ?`,
          a: `Le calendrier de référence 2027 (${v.scopeFr.toLowerCase()}) comprend ${holCount} jours fériés officiels. Le droit légal de référence est : ${entitlementText}.`
        },
        {
          q: `Les 24 et 31 décembre ou les ponts d’entreprise sont-ils inclus automatiquement ?`,
          a: `${v.noteFr} Vous pouvez activer ou désactiver les jours offerts par votre employeur directement sur le calendrier visuel de 12 mois.`
        }
      ];
    }
    if (lang === 'de') {
      return [
        {
          q: `Wie viele freie Tage bringen die Brückentage 2027 in ${v.nameDe || v.name}?`,
          a: `Mit einem Budget von 20 Urlaubstagen (Mo–Fr-Woche) erreicht der überschneidungsfreie Jahresplan ${annual20.totalOff} freie Tage bei ${annual20.usedLeave} eingesetzten Urlaubstagen (${annual20.multiplier.toFixed(2)}× Effizienz) über ${annual20.picks.length} Zeiträume – beginnend mit ${topDesc}.`
        },
        {
          q: `Wie unterscheidet sich der 10-Tage-Plan vom 20-Tage-Urlaubsplan 2027?`,
          a: `Der 10-Tage-Plan nutzt ${annual10.usedLeave} Urlaubstage für ${annual10.totalOff} freie Tage (${annual10.multiplier.toFixed(2)}×), während der 20-Tage-Plan ${annual20.usedLeave} Urlaubstage auf ${annual20.picks.length} überschneidungsfreie Brückentag-Fenster für insgesamt ${annual20.totalOff} freie Tage verteilt.`
        },
        {
          q: `Was gilt für Heiligabend (24.12.), Silvester (31.12.) und regionale Feiertage?`,
          a: `${v.noteDe || v.note}`
        }
      ];
    }
    return [
      {
        q: `How do I maximize annual leave and ${v.nativeTerm} in ${v.name} in 2027?`,
        a: `Using our Dynamic Programming full-year schedule on a Monday–Friday workweek, ${annual20.usedLeave} of 20 leave days unlock ${annual20.totalOff} total days off (${annual20.multiplier.toFixed(2)}× multiplier) across ${annual20.picks.length} non-overlapping breaks, starting with ${topDesc}.`
      },
      {
        q: `What is the difference between a 10-day and 20-day leave budget in ${v.name} for 2027?`,
        a: `A 10-day allowance uses ${annual10.usedLeave} leave days across ${annual10.picks.length} breaks for ${annual10.totalOff} days off (${annual10.multiplier.toFixed(2)}×), leaving ${annual10.left} day(s) unused. Expanding to a 20-day allowance captures ${annual20.picks.length} non-overlapping breaks using ${annual20.usedLeave} leave days for ${annual20.totalOff} days off.`
      },
      {
        q: `How many public holidays and statutory leave days apply in ${v.name} in 2027?`,
        a: `This 2027 calculation includes ${holCount} official public holidays (${v.scope.toLowerCase()}), alongside a statutory annual leave baseline of: ${entitlementText}. ${v.note}`
      }
    ];
  }

  console.log('3. Generating 20 Flagship Country Worked Guides in EN & FR + 3 Native German DACH Guides...');
  for (const [cc, v] of Object.entries(FLAGSHIP_CFG)) {
    const ccLower = cc.toLowerCase();
    const hasDe = DACH_DE_COUNTRIES.has(cc);
    const hasEs = cc === 'ES';
    const lv = verifiedLeave[cc];
    const bestEn = pickShowcaseSingleBreaks(v.key, 2027, 'en');
    const yearEndEn = calcTrips(v.key, 2027, 10, 6, 16, 'en').filter(t => t.start.getMonth() === 11 && t.start.getFullYear() === 2027)[0];
    const annualEn = [10, 20].map(budget => calcAnnualPlan(v.key, 2027, budget, 'en'));
    const holCount = data.holidays[v.key]['2027'].length;

    const relatedRegions = Object.entries(REGION_SLUGS).filter(([k]) => k === cc || k.startsWith(cc + '-'));
    const plannerLinkEn = `/?country=${cc}&amp;year=2027&amp;leave=20&amp;range=10-16${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner`;
    const plannerLinkFr = `/fr/?country=${cc}&amp;year=2027&amp;leave=20&amp;range=10-16${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner`;
    const plannerLinkDe = `/de/?country=${cc}&amp;year=2027&amp;leave=20&amp;range=10-16${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner`;
    const ogCardUrl = fsSync.existsSync(path.join(ROOT, 'assets', 'og', `og-${ccLower}-2027.png`))
      ? `https://holidaymaximizer.com/assets/og/og-${ccLower}-2027.png`
      : 'https://holidaymaximizer.com/assets/og-card.png';

    // 3a. English Flagship Guide (/country/<cc>/)
    {
      const f = path.join(ROOT, 'country', ccLower, 'index.html');
      let h = await fs.readFile(f, 'utf8');
      const relUrl = `/country/${ccLower}/`;
      const ov = seoOverrides.pages?.[relUrl] || {};
      const entitlementText = lv ? lv.display : 'See the official national employment authority';
      const faqsEn = [...buildCountryFaqItems(v, annualEn[0], annualEn[1], holCount, entitlementText, 'en'), ...(ov.extraFaqs || [])];

      const authorityBox = lv && lv.url
        ? `<div class="sourcebox"><strong>Official statutory leave source:</strong> ${esc(lv.source || v.authority)}. <a class="official-link" href="${esc(lv.url)}" rel="nofollow noopener" target="_blank">Open official guidance ↗</a></div>`
        : '';
      const regionalComparisonHtml = renderRegionalComparisonTable(cc, 'en');
      const regionalLinksHtml = relatedRegions.length
        ? `<h2>${relatedRegions.length > 1 ? 'Regional &amp; State Calendars (2026–2027)' : 'Year-by-Year Calendars (2026–2027)'}</h2>
           ${regionalComparisonHtml}
           <p>Open active and upcoming year holiday tables and worked date combinations for ${v.name}:</p>
           <div class="featured-guides">
             ${relatedRegions.flatMap(([k, slug]) => {
               const regLabel = data.locales[k]?.label || v.name;
               return [2027, 2026].map(yr => `<a href="/${slug}/${yr}/">${esc(regLabel)} (${yr})</a>`);
             }).join('')}
           </div>`
        : '';

      const titleEn = ov.title || v.seoTitleEn || `${v.name} 2027 Annual Leave Maximizer & ${v.nativeTerm}`;
      const descEn = ov.description || `Turn ${annualEn[1].usedLeave} leave days into ${annualEn[1].totalOff} days off in ${v.name} in 2027 (${annualEn[1].multiplier.toFixed(2)}×). Verified ${v.nativeTerm} dates, 10d vs 20d plans & .ics export.`;

      const schemaEn = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            name: titleEn,
            description: descEn,
            url: `https://holidaymaximizer.com/country/${ccLower}/`,
            dateModified: TODAY
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://holidaymaximizer.com/' },
              { '@type': 'ListItem', position: 2, name: 'Countries', item: 'https://holidaymaximizer.com/countries/' },
              { '@type': 'ListItem', position: 3, name: `${v.name} 2027`, item: `https://holidaymaximizer.com/country/${ccLower}/` }
            ]
          },
          {
            '@type': 'FAQPage',
            mainEntity: faqsEn.map(item => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a }
            }))
          }
        ]
      };

      const mainHtml = `<main id="main-content">
      <section class="country-hero">
        <div class="wrap">
          <nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/countries/">Countries</a> / ${v.name}</nav>
          <p class="eyebrow">2027 leave planning · ${esc(v.nativeTerm)} · ${esc(v.scope)}</p>
          <h1>${v.name}: ${esc(v.nativeTerm)} &amp; Best Days to Book Off</h1>
          <p class="section-intro">Turn <strong>${annualEn[1].usedLeave} leave days into ${annualEn[1].totalOff} days off (${annualEn[1].multiplier.toFixed(2)}×)</strong> in 2027 — exact workdays to request, verified public holidays, and non-overlapping 10-day vs. 20-day annual schedules.</p>
          <p>${esc(v.focus)}</p>
          <div class="country-note"><strong>Statutory leave, public holidays &amp; local rules:</strong> ${esc(v.note)}</div>
          <p><a class="btn" href="${plannerLinkEn}">Interactive 12-month ${v.name} 2027 planner + .ics export →</a>${hasDe ? ` <a class="chip-btn" style="margin-left:8px" href="/de/country/${ccLower}/">🇩🇪 Auf Deutsch (${esc(v.nameDe)}) →</a>` : ''}${hasEs ? ` <a class="chip-btn" style="margin-left:8px" href="/es/country/es/">🇪🇸 En Español (España 2027) →</a>` : ''}</p>
          ${renderGuideViralShareBar(v.name, annualEn[1], cc, 'en')}
          ${renderHeroRegionalQuickPills(cc, 'en')}
          <p class="method-note">Calculations verified ${TODAY}. Default examples below assume a Monday–Friday workweek (Saturday–Sunday rest days) and that listed public holidays are non-working days; use the interactive planner to switch to a 4-day Mon–Thu, Sun–Thu or Tue–Sat workweek or toggle custom company days.</p>
        </div>
      </section>
      <section class="section guide-section">
        <div class="wrap">
          <h2>High-value single breaks in 2027 (${esc(v.nativeTerm)})</h2>
          <p>Compare standalone long-weekend bridges (3–5 days), a one-week break (6–9 days) and an extended break (10–16 days) across distinct public holidays. Each card is an independent single-break option ranked by total days off per leave day booked.</p>
          ${bestEn.map(t => renderStaticTripCard(t, 'en', cc)).join('')}
          <h2>Christmas and New Year 2027/2028</h2>
          ${yearEndEn ? renderStaticTripCard(yearEndEn, 'en', cc) : '<p>No holiday-assisted 6–16 day year-end break was returned within a ten-day leave allowance because the relevant holidays fall on weekends. Toggle Dec 24 or Dec 31 as company free days in the interactive planner if your employer closes.</p>'}
          <p><strong>Leave-year boundary rule:</strong> When a December/January break crosses calendar years, check whether your employer deducts January workdays from your 2027 carry-over or your 2028 leave allowance.</p>
          <div class="ad-slot" data-ad-slot="H1"></div>
          <h2>Full-year non-overlapping schedules: 10-day vs. 20-day allowance</h2>
          <p>Unlike the standalone single-break alternatives above, the schedules below optimize a combined, non-overlapping full-year plan across 2027 for a <strong>10-day</strong> versus a <strong>20-day</strong> bookable leave allowance.</p>
          ${annualEn.map(plan => `<article class="trip-card">
            <h3>${plan.budget}-day leave allowance → ${plan.totalOff} total days off (${plan.multiplier.toFixed(2)}× combined multiplier)</h3>
            <p><strong>${plan.usedLeave} of ${plan.budget} leave days used across ${plan.picks.length} non-overlapping breaks · ${plan.left} leave day${plan.left === 1 ? '' : 's'} unused · ${plan.totalHol} workday public holidays leveraged.</strong></p>
            <ul>${plan.picks.map(t => `<li><strong>${fmtDate(iso(t.start), 'en')} – ${fmtDate(iso(t.end), 'en')}</strong> (${t.total} days off using ${t.leave} leave day${t.leave === 1 ? '' : 's'}): Book <strong>${t.days.filter(x => x.type === 'work').map(x => fmtDate(iso(x.date), 'en')).join('; ')}</strong>.${t.returnDate ? ` Return to work: ${fmtDate(iso(t.returnDate), 'en')}.` : ''}</li>`).join('')}</ul>
            <p><strong>Unused allowance:</strong> ${esc(plan.unusedReason)}</p>
            <p><small>${esc(plan.boundaryNote)}</small></p>
            <a href="/?country=${cc}&amp;year=2027&amp;leave=${plan.budget}&amp;range=6-9${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner">Open this ${plan.budget}-day schedule in the 12-month visual planner (export .ics or PNG card) →</a>
          </article>`).join('')}
          <div class="ad-slot" data-ad-slot="M1"></div>
          <h2>2027 public holiday dates used in this calculation</h2>
          <p>This table lists the ${holCount} public holidays in the model’s 2027 calendar for ${esc(v.scope.toLowerCase())}. Bank closures, employer-specific days and unannounced replacement days are not silently added.</p>
          <div class="table-scroll">
            <table class="calendar-table">
              <caption>${v.name} · 2027 public holidays &amp; Mon–Fri workday impact</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Day</th><th scope="col">Holiday</th><th scope="col">Saves a Mon–Fri workday?</th></tr></thead>
              <tbody>${data.holidays[v.key]['2027'].map(x => `<tr><td>${fmtDate(x.date, 'en')}</td><td>${fmtWeekday(x.date, 'en')}</td><td>${esc(x.name)}</td><td>${[0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) ? 'No — falls on weekend (unless replacement day applies)' : 'Yes — weekday (if a non-working day under your contract)'}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <p>Official calendar source: <a href="${v.url}" rel="noopener" target="_blank">${esc(v.authority)} ↗</a>${v.extra ? ` · <a href="${v.extra}" rel="noopener" target="_blank">Law 151/2025 establishing 4 October holiday ↗</a>` : ''}.</p>
          ${regionalLinksHtml}
          <h2>Statutory leave vs. public holidays, bank closures &amp; replacement days</h2>
          <p><strong>Statutory paid annual leave baseline:</strong> ${esc(entitlementText)}. Statutory annual leave is distinct from public holidays: public holidays are calendar dates designated by law or collective agreement, whereas annual leave is your personal bookable allowance.</p>
          ${authorityBox}
          <h2>Frequently asked questions (${v.name} 2027)</h2>
          <div class="faq-list">
            ${faqsEn.map(item => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
          </div>
          <p><a href="/how-it-works/">Read the calculation methodology</a> · <a href="/compare/">Compare ${v.name} with another country</a> · <a href="/ranking/">Global annual-leave ranking</a></p>
        </div>
      </section>
      <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
    </main>`;

      h = h.replace(/<meta[^>]*name="robots"[^>]*>/g, '');
      h = h.replace(/<link[^>]*hreflang=[^>]*>/g, '');
      h = h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
      h = h.replace(/(<link[^>]*rel="canonical"[^>]*>)/i, `$1${buildHreflangTags(ccLower, hasDe, hasEs)}<script type="application/ld+json">${JSON.stringify(schemaEn)}</script>`);
      if (hasDe) {
        h = h.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/country/${ccLower}/">EN</a><a href="/fr/country/${ccLower}/">FR</a><a href="/de/country/${ccLower}/">DE</a></div>`);
      } else if (hasEs) {
        h = h.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/country/${ccLower}/">EN</a><a href="/fr/country/${ccLower}/">FR</a><a href="/es/country/${ccLower}/">ES</a></div>`);
      }
      h = h.replace(/<main[^>]*>[\s\S]*?<\/main>/, mainHtml);
      h = h.replace(/<title>.*?<\/title>/, `<title>${esc(titleEn)}</title>`);
      h = h.replace(/<meta[^>]*name="description"[^>]*>/, `<meta name="description" content="${esc(descEn)}"/>`);
      h = h.replace(/<meta[^>]*property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(titleEn)}"/>`);
      h = h.replace(/<meta[^>]*property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(descEn)}"/>`);
      h = h.replaceAll('https://holidaymaximizer.com/assets/og-card.png', ogCardUrl);
      await fs.writeFile(f, h);
    }

    // 3b. French Flagship Guide (/fr/country/<cc>/)
    {
      const fFr = path.join(ROOT, 'fr', 'country', ccLower, 'index.html');
      let hf = await fs.readFile(fFr, 'utf8');
      const relUrlFr = `/fr/country/${ccLower}/`;
      const ovFr = seoOverrides.pages?.[relUrlFr] || {};
      const bestFr = pickShowcaseSingleBreaks(v.key, 2027, 'fr');
      const yearEndFr = calcTrips(v.key, 2027, 10, 6, 16, 'fr').filter(t => t.start.getMonth() === 11 && t.start.getFullYear() === 2027)[0];
      const annualFr = [10, 20].map(budget => calcAnnualPlan(v.key, 2027, budget, 'fr'));
      const entitlementFr = lv ? (lv.display_fr || lv.display) : 'Consultez l’autorité nationale du travail';
      const faqsFr = [...buildCountryFaqItems(v, annualFr[0], annualFr[1], holCount, entitlementFr, 'fr'), ...(ovFr.extraFaqs || [])];
      const authorityBoxFr = lv && lv.url
        ? `<div class="sourcebox"><strong>Source officielle sur les congés :</strong> ${esc(lv.source || v.authority)}. <a class="official-link" href="${esc(lv.url)}" rel="nofollow noopener" target="_blank">Ouvrir la source officielle ↗</a></div>`
        : '';
      const regionalComparisonFr = renderRegionalComparisonTable(cc, 'fr');

      const titleFr = ovFr.title || v.seoTitleFr || `Ponts 2027 ${v.nameFr} : Calendrier Jours Fériés & Congés`;
      const descFr = ovFr.description || `Ponts 2027 (${v.nameFr}) : transformez ${annualFr[1].usedLeave} jours posés en ${annualFr[1].totalOff} jours de repos (${annualFr[1].multiplier.toFixed(2)}×). Calendrier officiel 2027 & export .ics.`;

      const schemaFr = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            name: titleFr,
            description: descFr,
            url: `https://holidaymaximizer.com/fr/country/${ccLower}/`,
            inLanguage: 'fr',
            dateModified: TODAY
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Accueil', item: 'https://holidaymaximizer.com/fr/' },
              { '@type': 'ListItem', position: 2, name: 'Pays', item: 'https://holidaymaximizer.com/fr/countries/' },
              { '@type': 'ListItem', position: 3, name: `Ponts 2027 ${v.nameFr}`, item: `https://holidaymaximizer.com/fr/country/${ccLower}/` }
            ]
          },
          {
            '@type': 'FAQPage',
            mainEntity: faqsFr.map(item => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a }
            }))
          }
        ]
      };

      const mainHtmlFr = `<main id="main-content">
      <section class="country-hero">
        <div class="wrap">
          <nav aria-label="Fil d’Ariane"><a href="/fr/">Accueil</a> / <a href="/fr/countries/">Pays</a> / ${v.nameFr}</nav>
          <p class="eyebrow">Ponts 2027 &amp; Congés Payés · ${esc(v.scopeFr)}</p>
          <h1>${v.nameFr} : optimiser vos congés annuels et Ponts 2027</h1>
          <p class="section-intro">Transformez <strong>${annualFr[1].usedLeave} jours posés en ${annualFr[1].totalOff} jours de repos (${annualFr[1].multiplier.toFixed(2)}×)</strong> : calendrier des jours fériés 2027 et plannings annuels sans chevauchement (10 jours vs 20 jours).</p>
          <p>${esc(v.focusFr)}</p>
          <div class="country-note"><strong>Congé légal, jours fériés et règles locales :</strong> ${esc(v.noteFr)}</div>
          <p><a class="btn" href="${plannerLinkFr}">Ouvrir le calendrier visuel 12 mois (${v.nameFr} 2027) →</a>${hasEs ? ` <a class="chip-btn" style="margin-left:8px" href="/es/country/es/">🇪🇸 En Español →</a>` : ''}</p>
          ${renderGuideViralShareBar(v.nameFr, annualFr[1], cc, 'fr')}
          ${renderHeroRegionalQuickPills(cc, 'fr')}
          <p class="method-note">Calculs vérifiés le ${TODAY}. Ces exemples reposent sur une semaine du lundi au vendredi (repos samedi–dimanche) ; utilisez le planificateur pour passer à une semaine de 4 jours (Lun–Jeu), Dim–Jeu, Mar–Sam ou activer vos RTT/jours offerts.</p>
        </div>
      </section>
      <section class="section guide-section">
        <div class="wrap">
          <h2>Ponts et coupures individuelles à fort multiplicateur en 2027</h2>
          <p>Comparez des week-ends prolongés (3–5 jours), une coupure d’une semaine (6–9 jours) et un séjour long (10–16 jours) sur différents jours fériés. Chaque carte est une option individuelle indépendante.</p>
          ${bestFr.map(t => renderStaticTripCard(t, 'fr', cc)).join('')}
          <h2>Noël et Nouvel An 2027/2028</h2>
          ${yearEndFr ? renderStaticTripCard(yearEndFr, 'fr', cc) : '<p>Aucun pont de fin d’année de 6 à 16 jours n’est disponible par défaut car les fêtes tombent le week-end. Si votre employeur offre le 24 ou le 31 décembre, activez-les dans le calendrier interactif.</p>'}
          <p><strong>Frontière d’exercice :</strong> Lorsqu’une coupure de fin d’année chevauche 2027 et 2028, vérifiez sur quel exercice de congés votre employeur impute les jours de janvier.</p>
          <div class="ad-slot" data-ad-slot="H1"></div>
          <h2>Plannings annuels combinés sans chevauchement : 10 jours vs 20 jours</h2>
          <p>Contrairement aux coupures individuelles ci-dessus, ces deux plannings combinent les meilleurs ponts 2027 sans aucun chevauchement sur l’ensemble de l’année pour un budget de <strong>10 jours</strong> contre <strong>20 jours</strong>.</p>
          ${annualFr.map(plan => `<article class="trip-card">
            <h3>Budget de ${plan.budget} jours de congé → ${plan.totalOff} jours de repos au total (multiplicateur combiné ${plan.multiplier.toFixed(2)}×)</h3>
            <p><strong>${plan.usedLeave} jours posés sur ${plan.budget} · ${plan.totalOff} jours de repos répartis sur ${plan.picks.length} séjours sans chevauchement · ${plan.left} jour(s) non utilisé(s) · ${plan.totalHol} jours fériés ouvrés mobilisés.</strong></p>
            <ul>${plan.picks.map(t => `<li><strong>${fmtDate(iso(t.start), 'fr')} – ${fmtDate(iso(t.end), 'fr')}</strong> (${t.total} jours de repos avec ${t.leave} jour${t.leave === 1 ? '' : 's'} posé${t.leave === 1 ? '' : 's'}) : Poser <strong>${t.days.filter(x => x.type === 'work').map(x => fmtDate(iso(x.date), 'fr')).join('; ')}</strong>.${t.returnDate ? ` Reprise : ${fmtDate(iso(t.returnDate), 'fr')}.` : ''}</li>`).join('')}</ul>
            <p><strong>Solde restant :</strong> ${esc(plan.unusedReason)}</p>
            <p><small>${esc(plan.boundaryNote)}</small></p>
            <a href="/fr/?country=${cc}&amp;year=2027&amp;leave=${plan.budget}&amp;range=6-9${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner">Ouvrir ce planning de ${plan.budget} jours dans le planificateur (.ics / image PNG) →</a>
          </article>`).join('')}
          <div class="ad-slot" data-ad-slot="M1"></div>
          <h2>Dates des jours fériés 2027 prises en compte (${v.nameFr})</h2>
          <p>Ce tableau présente les ${holCount} jours fériés du calendrier 2027 (${esc(v.scopeFr.toLowerCase())}).</p>
          <div class="table-scroll">
            <table class="calendar-table">
              <caption>${v.nameFr} · Jours fériés 2027 et impact sur une semaine Lun–Ven</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Jour</th><th scope="col">Jour férié</th><th scope="col">Économise un jour ouvré (Lun–Ven) ?</th></tr></thead>
              <tbody>${data.holidays[v.key]['2027'].map(x => `<tr><td>${fmtDate(x.date, 'fr')}</td><td>${fmtWeekday(x.date, 'fr')}</td><td>${esc(x.name)}</td><td>${[0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) ? 'Non — tombe le week-end (sauf jour de remplacement)' : 'Oui — jour de semaine (si chômé selon votre contrat)'}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <p>Source officielle du calendrier : <a href="${v.url}" rel="noopener" target="_blank">${esc(v.authority)} ↗</a>.</p>
          ${regionalComparisonFr ? `<h2>Comparatif régional 2027 (${v.nameFr})</h2>${regionalComparisonFr}` : ''}
          <h2>Congé annuel légal, jours fériés et règles de remplacement</h2>
          <p><strong>Base légale des congés payés :</strong> ${esc(entitlementFr)}. Le congé annuel payé est distinct des jours fériés : saisissez votre solde réel de congés à poser dans le planificateur.</p>
          ${authorityBoxFr}
          <h2>Questions fréquentes — Ponts 2027 (${v.nameFr})</h2>
          <div class="faq-list">
            ${faqsFr.map(item => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
          </div>
          <p><a href="/fr/how-it-works/">Lire la méthodologie</a> · <a href="/fr/compare/">Comparer ${v.nameFr} avec un autre pays</a> · <a href="/fr/ranking/">Classement mondial des congés</a></p>
        </div>
      </section>
      <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
    </main>`;

      hf = hf.replace(/<meta[^>]*name="robots"[^>]*>/g, '');
      hf = hf.replace(/<link[^>]*hreflang=[^>]*>/g, '');
      hf = hf.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
      hf = hf.replace(/(<link[^>]*rel="canonical"[^>]*>)/i, `$1${buildHreflangTags(ccLower, hasDe, hasEs)}<script type="application/ld+json">${JSON.stringify(schemaFr)}</script>`);
      if (hasDe) {
        hf = hf.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/country/${ccLower}/">EN</a><a href="/fr/country/${ccLower}/">FR</a><a href="/de/country/${ccLower}/">DE</a></div>`);
      } else if (hasEs) {
        hf = hf.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/country/${ccLower}/">EN</a><a href="/fr/country/${ccLower}/">FR</a><a href="/es/country/${ccLower}/">ES</a></div>`);
      }
      hf = hf.replace(/<main[^>]*>[\s\S]*?<\/main>/, mainHtmlFr);
      hf = hf.replace(/<title>.*?<\/title>/, `<title>${esc(titleFr)}</title>`);
      hf = hf.replace(/<meta[^>]*name="description"[^>]*>/, `<meta name="description" content="${esc(descFr)}"/>`);
      hf = hf.replace(/<meta[^>]*property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(titleFr)}"/>`);
      hf = hf.replace(/<meta[^>]*property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(descFr)}"/>`);
      hf = hf.replaceAll('https://holidaymaximizer.com/assets/og-card.png', ogCardUrl);
      await fs.writeFile(fFr, hf);
    }

    // 3c. Native German Flagship Guide (/de/country/<cc>/) for DE, AT, CH (Zero mixed-language strings!)
    if (hasDe) {
      const deDir = path.join(ROOT, 'de', 'country', ccLower);
      await fs.mkdir(deDir, { recursive: true });
      const bestDe = pickShowcaseSingleBreaks(v.key, 2027, 'de');
      const yearEndDe = calcTrips(v.key, 2027, 10, 6, 16, 'de').filter(t => t.start.getMonth() === 11 && t.start.getFullYear() === 2027)[0];
      const annualDe = [10, 20].map(budget => calcAnnualPlan(v.key, 2027, budget, 'de'));
      const faqsDe = buildCountryFaqItems(v, annualDe[0], annualDe[1], holCount, v.noteDe || '', 'de');
      const regionalComparisonDe = renderRegionalComparisonTable(cc, 'de');
      const pageUrlDe = `https://holidaymaximizer.com/de/country/${ccLower}/`;
      const titleDe = v.seoTitleDe;
      const descDe = v.seoDescDe;

      const schemaDe = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            name: titleDe,
            description: descDe,
            url: pageUrlDe,
            inLanguage: 'de',
            dateModified: TODAY
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Brückentage-Rechner', item: 'https://holidaymaximizer.com/de/' },
              { '@type': 'ListItem', position: 2, name: `${v.nameDe} 2027`, item: pageUrlDe }
            ]
          },
          {
            '@type': 'FAQPage',
            mainEntity: faqsDe.map(item => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a }
            }))
          }
        ]
      };

      const deHtml = `<!DOCTYPE html>
<html lang="de"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/>
<title>${esc(titleDe)}</title>
<meta name="description" content="${esc(descDe)}"/>
<link rel="canonical" href="${pageUrlDe}"/>
${buildHreflangTags(ccLower, true)}
<meta property="og:title" content="${esc(titleDe)}"/>
<meta property="og:description" content="${esc(descDe)}"/>
<meta property="og:type" content="website"/>
<meta property="og:locale" content="de_DE"/>
<meta property="og:url" content="${pageUrlDe}"/>
<meta property="og:site_name" content="HolidayMaximizer"/>
<meta property="og:image" content="${ogCardUrl}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${ogCardUrl}"/>
<meta name="theme-color" content="#173c2e"/>
<link rel="icon" href="/assets/logo.svg"/>
<link rel="stylesheet" href="/assets/${cssAssetName}"/>
<script defer src="/assets/${jsAssetName}"></script>
<script type="application/ld+json">${JSON.stringify(schemaDe)}</script>
</head><body>
<a class="skip-link" href="#main-content">Zum Inhalt springen</a>
<header class="site-header"><div class="wrap nav"><a class="brand" href="/de/"><span class="brand-mark">✓</span><span>HolidayMaximizer</span></a><nav aria-label="Hauptnavigation" class="navlinks"><a href="/de/#planner">Brückentage-Rechner</a><a href="/de/country/de/">Deutschland 2027</a><a href="/de/country/at/">Österreich 2027</a><a href="/de/country/ch/">Schweiz 2027</a></nav><button aria-expanded="false" aria-label="Menü öffnen" class="menu-toggle" type="button">Menü</button><div class="lang-switch"><a href="/country/${ccLower}/">EN</a><a href="/fr/country/${ccLower}/">FR</a><a href="/de/country/${ccLower}/">DE</a></div></div></header>
<main id="main-content">
  <section class="country-hero">
    <div class="wrap">
      <nav aria-label="Brotkrümelnavigation"><a href="/de/">Brückentage 2027</a> / ${esc(v.nameDe)}</nav>
      <p class="eyebrow">Urlaubsplanung 2027 · ${esc(v.scopeDe)}</p>
      <h1>${esc(v.nativeTerm)} ${esc(v.nameDe)}: Urlaubstage optimal nutzen</h1>
      <p class="section-intro">Aus <strong>${annualDe[1].usedLeave} Urlaubstagen bis zu ${annualDe[1].totalOff} freie Tage (${annualDe[1].multiplier.toFixed(2)}× Faktor)</strong> herausholen – mit exakten Einreichtagen, allen gesetzlichen Feiertagen 2027 und überschneidungsfreien 10- und 20-Tage-Jahresplänen.</p>
      <p>${esc(v.focusDe)}</p>
      <div class="country-note"><strong>Gesetzlicher Urlaub, Feiertage &amp; Sonderregeln:</strong> ${esc(v.noteDe)}</div>
      <p><a class="btn" href="${plannerLinkDe}">${esc(v.nameDe)} 2027 im interaktiven 12-Monats-Kalender öffnen →</a></p>
      ${renderGuideViralShareBar(v.nameDe, annualDe[1], cc, 'de')}
      ${renderHeroRegionalQuickPills(cc, 'de')}
      <p class="method-note">Berechnungen geprüft am ${TODAY}. Basis ist eine Montag–Freitag-Arbeitswoche (Samstag–Sonntag frei); im Rechner können Sie auf eine 4-Tage-Woche (Mo–Do) wechseln oder Heiligabend/Silvester als freie Firmentage markieren.</p>
    </div>
  </section>
  <section class="section guide-section">
    <div class="wrap">
      <h2>Besonders ergiebige Brückentag-Fenster 2027 (${esc(v.nameDe)})</h2>
      <p>Vergleich von langen Wochenenden (3–5 Tage), einer Urlaubswoche (6–9 Tage) und einem längeren Urlaub (10–16 Tage). Jede Karte ist eine eigenständige Einzeloption.</p>
      ${bestDe.map(t => renderStaticTripCard(t, 'de', cc)).join('')}
      <h2>Weihnachten und Neujahr 2027/2028</h2>
      ${yearEndDe ? renderStaticTripCard(yearEndDe, 'de', cc) : '<p>Da der 25. und 26. Dezember 2027 auf das Wochenende fallen, entsteht ohne freie Firmentage kein feiertagsgestütztes Brückentag-Fenster. Falls Ihr Arbeitgeber Heiligabend (24.12.) oder Silvester (31.12.) frei gibt, aktivieren Sie diese Tage mit einem Klick im interaktiven Kalender.</p>'}
      <div class="ad-slot" data-ad-slot="H1"></div>
      <h2>Überschneidungsfreie Jahrespläne 2027: 10 Tage vs. 20 Tage Urlaubsbudget</h2>
      <p>Im Gegensatz zu den Einzeloptionen oben kombinieren diese Jahrespläne überschneidungsfreie Brückentage über das gesamte Kalenderjahr 2027.</p>
      ${annualDe.map(plan => `<article class="trip-card">
        <h3>${plan.budget} Tage Urlaubsbudget → ${plan.totalOff} freie Tage insgesamt (${plan.multiplier.toFixed(2)}× Jahres-Faktor)</h3>
        <p><strong>${plan.usedLeave} von ${plan.budget} Urlaubstagen genutzt über ${plan.picks.length} überschneidungsfreie Zeiträume · ${plan.left} Tag(e) frei verfügbar · ${plan.totalHol} Werktags-Feiertage genutzt.</strong></p>
        <ul>${plan.picks.map(t => `<li><strong>${fmtDate(iso(t.start), 'de')} – ${fmtDate(iso(t.end), 'de')}</strong> (${t.total} Tage frei mit ${t.leave} Urlaubstag${t.leave === 1 ? '' : 'en'}): Einreichen am <strong>${t.days.filter(x => x.type === 'work').map(x => fmtDate(iso(x.date), 'de')).join('; ')}</strong>.${t.returnDate ? ` Erster Arbeitstag: ${fmtDate(iso(t.returnDate), 'de')}.` : ''}</li>`).join('')}</ul>
        <p><strong>Resturlaub:</strong> ${esc(plan.unusedReason)}</p>
        <p><small>${esc(plan.boundaryNote)}</small></p>
        <a href="/de/?country=${cc}&amp;year=2027&amp;leave=${plan.budget}&amp;range=6-9${v.key.includes('-') ? '&amp;region=' + v.key : ''}#planner">Diesen ${plan.budget}-Tage-Plan im Kalender öffnen (.ics-Export &amp; PNG-Spickzettel) →</a>
      </article>`).join('')}
      <div class="ad-slot" data-ad-slot="M1"></div>
      <h2>Gesetzliche Feiertage 2027 (${esc(v.nameDe)})</h2>
      <p>Übersicht der ${holCount} berücksichtigten Feiertage 2027 (${esc(v.scopeDe)}).</p>
      <div class="table-scroll">
        <table class="calendar-table">
          <caption>${esc(v.nameDe)} · Feiertage 2027 und Werktags-Effekt (Mo–Fr)</caption>
          <thead><tr><th scope="col">Datum</th><th scope="col">Wochentag</th><th scope="col">Feiertag</th><th scope="col">Spart Arbeitstag (Mo–Fr)?</th></tr></thead>
          <tbody>${data.holidays[v.key]['2027'].map(x => `<tr><td>${fmtDate(x.date, 'de')}</td><td>${fmtWeekday(x.date, 'de')}</td><td>${esc(x.name)}</td><td>${[0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) ? 'Nein — fällt auf ein Wochenende' : 'Ja — Werktag'}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <p>Offizielle Quelle: <a href="${v.url}" rel="noopener" target="_blank">${esc(v.authority)} ↗</a>.</p>
      ${regionalComparisonDe ? `<h2>Bundesländer-Vergleich 2027</h2>${regionalComparisonDe}` : ''}
      <h2>Häufige Fragen zu den Brückentagen 2027 (${esc(v.nameDe)})</h2>
      <div class="faq-list">
        ${faqsDe.map(item => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
      </div>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
</main>
<footer class="footer"><div class="wrap footer-grid"><div><strong>HolidayMaximizer.com</strong><div>Brückentage &amp; Urlaubsplaner 2027</div></div><div><a href="/de/">Rechner</a><a href="/de/country/de/">Deutschland</a><a href="/de/country/at/">Österreich</a><a href="/de/country/ch/">Schweiz</a><a href="/privacy/">Datenschutz</a><a href="#" data-open-consent>Cookie-Einstellungen</a><a href="/contact/">Kontakt</a><a href="/legal/">Impressum</a></div><div class="legal">Planungshilfe: Bitte prüfen Sie regionale Feiertage und betriebliche Regelungen vor der Urlaubseinreichung.</div><div class="business-mini">Betrieben von Kattegat Studio · CVR 46761952</div></div></footer>
</body></html>`;
      await fs.writeFile(path.join(deDir, 'index.html'), deHtml);
    }

    // 3c-es. Native Spanish Flagship Guide (/es/country/es/) to capture Spain's 1,555+ GSC monthly impressions!
    if (hasEs) {
      const esDir = path.join(ROOT, 'es', 'country', 'es');
      await fs.mkdir(esDir, { recursive: true });
      const bestEs = pickShowcaseSingleBreaks(v.key, 2027, 'es');
      const yearEndEs = calcTrips(v.key, 2027, 10, 6, 16, 'es').filter(t => t.start.getMonth() === 11 && t.start.getFullYear() === 2027)[0];
      const annualEs = [10, 20].map(budget => calcAnnualPlan(v.key, 2027, budget, 'es'));
      const pageUrlEs = 'https://holidaymaximizer.com/es/country/es/';
      const titleEs = `Puentes 2027 España: Convierte ${annualEs[1].usedLeave} Días en ${annualEs[1].totalOff} Libres (BOE)`;
      const descEs = `Calendario laboral España 2027 (BOE) y calculadora de Puentes 2027: transforma ${annualEs[1].usedLeave} días de vacaciones en ${annualEs[1].totalOff} días libres (${annualEs[1].multiplier.toFixed(2)}×), Macropuente de Diciembre y exportar .ics.`;
      const faqsEs = [
        {
          q: '¿Cuáles son los mejores puentes de 2027 en España para pedir vacaciones?',
          a: `Con un presupuesto de 20 días laborables (jornada lunes–viernes), el plan anual sin solapamientos combina ${annualEs[1].picks.length} periodos para conseguir ${annualEs[1].totalOff} días libres gastando ${annualEs[1].usedLeave} días de vacaciones (${annualEs[1].multiplier.toFixed(2)}×), destacando Reyes (miércoles 6 de enero), Semana Santa (26 de marzo), el 12 de octubre (martes), Todos los Santos (lunes 1 de noviembre) y el Macropuente de Diciembre (lunes 6 y miércoles 8 de diciembre).`
        },
        {
          q: '¿Cómo funciona el Macropuente de Diciembre 2027 en España?',
          a: 'En diciembre de 2027, el Día de la Constitución cae en lunes 6 de diciembre y la Inmaculada Concepción en miércoles 8 de diciembre. Pidiendo únicamente el martes 7 de diciembre disfrutas de 5 días libres seguidos (4 al 8 de diciembre), o pidiendo 7, 9 y 10 de diciembre sumas 9 días libres seguidos con solo 3 días de vacaciones.'
        },
        {
          q: '¿Cuántos días de vacaciones y festivos corresponden en España en 2027?',
          a: 'El Estatuto de los Trabajadores garantiza al menos 30 días naturales de vacaciones pagadas (~22 días laborables en semana de 5 días) más 14 días festivos al año (nacionales BOE, autonómicos y 2 festivos locales). En la calculadora interactiva de 12 meses puedes elegir tu Comunidad Autónoma o marcar Nochebuena (24 dic), Nochevieja (31 dic) y Jueves Santo (25 mar).'
        }
      ];

      const schemaEs = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            name: titleEs,
            description: descEs,
            url: pageUrlEs,
            inLanguage: 'es',
            dateModified: TODAY
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Calculadora de Puentes 2027', item: 'https://holidaymaximizer.com/es/' },
              { '@type': 'ListItem', position: 2, name: 'Puentes 2027 España', item: pageUrlEs }
            ]
          },
          {
            '@type': 'FAQPage',
            mainEntity: faqsEs.map(item => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a }
            }))
          }
        ]
      };

      const esHtml = `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/>
<title>${esc(titleEs)}</title>
<meta name="description" content="${esc(descEs)}"/>
<link rel="canonical" href="${pageUrlEs}"/>
${buildHreflangTags('es', false, true)}
<meta property="og:title" content="${esc(titleEs)}"/>
<meta property="og:description" content="${esc(descEs)}"/>
<meta property="og:type" content="website"/>
<meta property="og:locale" content="es_ES"/>
<meta property="og:url" content="${pageUrlEs}"/>
<meta property="og:site_name" content="HolidayMaximizer"/>
<meta property="og:image" content="${ogCardUrl}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${ogCardUrl}"/>
<meta name="theme-color" content="#173c2e"/>
<link rel="icon" href="/assets/logo.svg"/>
<link rel="stylesheet" href="/assets/${cssAssetName}"/>
<script defer src="/assets/${jsAssetName}"></script>
<script type="application/ld+json">${JSON.stringify(schemaEs)}</script>
</head><body>
<a class="skip-link" href="#main-content">Saltar al contenido</a>
<header class="site-header"><div class="wrap nav"><a class="brand" href="/es/"><span class="brand-mark">✓</span><span>HolidayMaximizer</span></a><nav aria-label="Navegación principal" class="navlinks"><a href="/es/#planner">Calculadora 2027</a><a href="/es/country/es/">España 2027</a><a href="/compare/">Comparar países</a><a href="/ranking/">Ranking mundial</a></nav><button aria-expanded="false" aria-label="Abrir menú" class="menu-toggle" type="button">Menú</button><div class="lang-switch"><a href="/country/es/">EN</a><a href="/fr/country/es/">FR</a><a href="/es/country/es/">ES</a></div></div></header>
<main id="main-content">
  <section class="country-hero">
    <div class="wrap">
      <nav aria-label="Migas de pan"><a href="/es/">Calculadora de Puentes 2027</a> / España</nav>
      <p class="eyebrow">Calendario Laboral 2027 · Festivos BOE y Comunidades Autónomas</p>
      <h1>Puentes 2027 España: Mejores Días para Pedir Vacaciones</h1>
      <p class="section-intro">Convierte <strong>${annualEs[1].usedLeave} días laborables de vacaciones en ${annualEs[1].totalOff} días libres (${annualEs[1].multiplier.toFixed(2)}×)</strong> en 2027: fechas exactas para solicitar, Macropuente de Diciembre, festivos oficiales BOE y planes anuales de 10 vs. 20 días.</p>
      <p>El calendario laboral de España en 2027 ofrece un <strong>Macropuente de la Constitución e Inmaculada</strong> excepcional (lunes 6 y miércoles 8 de diciembre festivos: pidiendo solo el martes 7 consigues 5 días seguidos), además del Día de Reyes (miércoles 6 de enero), Viernes Santo (26 de marzo), Fiesta Nacional (martes 12 de octubre) y Todos los Santos (lunes 1 de noviembre).</p>
      <div class="country-note"><strong>Vacaciones legales y festivos autonómicos:</strong> En España corresponden al menos 30 días naturales (~22 laborables) y 14 festivos anuales (nacionales, autonómicos y 2 locales). Selecciona tu Comunidad Autónoma (Madrid, Cataluña, Andalucía, Comunidad Valenciana, Galicia, País Vasco, Canarias…) o marca el Jueves Santo (25 de marzo), 24 y 31 de diciembre en el calendario interactivo.</div>
      <p><a class="btn" href="/es/?country=ES&amp;year=2027&amp;leave=20&amp;range=10-16#planner">Abrir España 2027 en el calendario interactivo de 12 meses (.ics) →</a></p>
      ${renderGuideViralShareBar('España', annualEs[1], 'ES', 'es')}
      <p class="method-note">Cálculos verificados el ${TODAY} para jornada lunes–viernes (sábado y domingo libres). En la calculadora puedes cambiar a semana de 4 días o activar festivos locales.</p>
    </div>
  </section>
  <section class="section guide-section">
    <div class="wrap">
      <h2>Puentes y escapadas de máxima eficiencia en 2027 (España)</h2>
      <p>Compara puentes cortos (3–5 días), una semana completa (6–9 días) y unas vacaciones largas (10–16 días) en distintos festivos.</p>
      ${bestEs.map(t => renderStaticTripCard(t, 'es', 'ES')).join('')}
      <h2>Navidad y Año Nuevo 2027/2028</h2>
      ${yearEndEs ? renderStaticTripCard(yearEndEs, 'es', 'ES') : '<p>Como el 25 de diciembre de 2027 y el 1 de enero de 2028 caen en sábado, marca en un clic el 24 o 31 de diciembre (o lunes de traslado autonómico) en el calendario interactivo si tu convenio los concede libres.</p>'}
      <div class="ad-slot" data-ad-slot="H1"></div>
      <h2>Planes anuales completos sin solapamientos: 10 días vs. 20 días de vacaciones</h2>
      <p>A diferencia de las opciones individuales anteriores, estos dos calendarios combinan los mejores puentes de todo 2027 sin ningún solapamiento:</p>
      ${annualEs.map(plan => `<article class="trip-card">
        <h3>Presupuesto de ${plan.budget} días laborables → ${plan.totalOff} días libres en total (multiplicador ${plan.multiplier.toFixed(2)}×)</h3>
        <p><strong>${plan.usedLeave} de ${plan.budget} días utilizados en ${plan.picks.length} puentes sin solapamiento · ${plan.left} día(s) libres restantes para verano · ${plan.totalHol} festivos entre semana aprovechados.</strong></p>
        <ul>${plan.picks.map(t => `<li><strong>${fmtDate(iso(t.start), 'es')} – ${fmtDate(iso(t.end), 'es')}</strong> (${t.total} días libres pidiendo ${t.leave} día${t.leave === 1 ? '' : 's'}): Solicitar <strong>${t.days.filter(x => x.type === 'work').map(x => fmtDate(iso(x.date), 'es')).join('; ')}</strong>.${t.returnDate ? ` Vuelta al trabajo: ${fmtDate(iso(t.returnDate), 'es')}.` : ''}</li>`).join('')}</ul>
        <a href="/es/?country=ES&amp;year=2027&amp;leave=${plan.budget}&amp;range=6-9#planner">Abrir este plan de ${plan.budget} días en el calendario visual (exportar .ics o imagen PNG) →</a>
      </article>`).join('')}
      <div class="ad-slot" data-ad-slot="M1"></div>
      <h2>Festivos nacionales de España en 2027 incluidos en el cálculo (BOE)</h2>
      <p>Tabla de los ${holCount} festivos nacionales comunes del calendario base 2027 (añade tus festivos autonómicos y locales en la calculadora):</p>
      <div class="table-scroll">
        <table class="calendar-table">
          <caption>España · Festivos nacionales 2027 e impacto en jornada Lun–Vie</caption>
          <thead><tr><th scope="col">Fecha</th><th scope="col">Día</th><th scope="col">Festivo</th><th scope="col">¿Ahorra día laborable (Lun–Vie)?</th></tr></thead>
          <tbody>${data.holidays[v.key]['2027'].map(x => `<tr><td>${fmtDate(x.date, 'es')}</td><td>${fmtWeekday(x.date, 'es')}</td><td>${esc(x.name)}</td><td>${[0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) ? 'No — cae en fin de semana (salvo traslado autonómico al lunes)' : 'Sí — día entre semana'}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <p>Fuente oficial: <a href="${v.url}" rel="noopener" target="_blank">${esc(v.authority)} ↗</a>.</p>
      <h2>Preguntas frecuentes sobre los Puentes 2027 en España</h2>
      <div class="faq-list">
        ${faqsEs.map(item => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
      </div>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
</main>
<footer class="footer"><div class="wrap footer-grid"><div><strong>HolidayMaximizer.com</strong><div>Calculadora de Puentes y Vacaciones 2027</div></div><div><a href="/es/">Calculadora</a><a href="/es/country/es/">España 2027</a><a href="/privacy/">Privacidad</a><a href="#" data-open-consent>Preferencias de cookies</a><a href="/contact/">Contacto</a><a href="/legal/">Aviso legal</a></div><div class="legal">Herramienta orientativa: confirma siempre los festivos autonómicos/locales y tu convenio colectivo antes de reservar.</div><div class="business-mini">Operado por Kattegat Studio · CVR 46761952</div></div></footer>
</body></html>`;
      await fs.writeFile(path.join(esDir, 'index.html'), esHtml);
    }
  }

  console.log('3d. Building Native German Interactive Planner Hub (/de/index.html)...');
  {
    const deHubDir = path.join(ROOT, 'de');
    await fs.mkdir(deHubDir, { recursive: true });
    const deHubUrl = 'https://holidaymaximizer.com/de/';
    const deHubTitle = 'Brückentage 2027 Rechner & Urlaubsplaner | HolidayMaximizer';
    const deHubDesc = 'Brückentage 2027 optimal nutzen: Interaktiver 12-Monats-Urlaubsplaner für Deutschland (alle Bundesländer), Österreich & Schweiz mit .ics-Export.';
    const deOgUrl = fsSync.existsSync(path.join(ROOT, 'assets', 'og', 'og-de.png'))
      ? 'https://holidaymaximizer.com/assets/og/og-de.png'
      : 'https://holidaymaximizer.com/assets/og-card.png';
    const deHubSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'HolidayMaximizer Brückentage 2027 Rechner',
      url: deHubUrl,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      inLanguage: 'de',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }
    };

    const deHubHtml = `<!DOCTYPE html>
<html lang="de"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/>
<title>${esc(deHubTitle)}</title>
<meta name="description" content="${esc(deHubDesc)}"/>
<link rel="canonical" href="${deHubUrl}"/>
<link rel="alternate" hreflang="en" href="https://holidaymaximizer.com/"/>
<link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com/fr/"/>
<link rel="alternate" hreflang="de" href="https://holidaymaximizer.com/de/"/>
<link rel="alternate" hreflang="es" href="https://holidaymaximizer.com/es/"/>
<link rel="alternate" hreflang="x-default" href="https://holidaymaximizer.com/"/>
<meta property="og:title" content="${esc(deHubTitle)}"/>
<meta property="og:description" content="${esc(deHubDesc)}"/>
<meta property="og:type" content="website"/>
<meta property="og:locale" content="de_DE"/>
<meta property="og:url" content="${deHubUrl}"/>
<meta property="og:site_name" content="HolidayMaximizer"/>
<meta property="og:image" content="${deOgUrl}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${deOgUrl}"/>
<meta name="theme-color" content="#173c2e"/>
<link rel="icon" href="/assets/logo.svg"/>
<link rel="stylesheet" href="/assets/${cssAssetName}"/>
<script defer src="/assets/${jsAssetName}"></script>
<script type="application/ld+json">${JSON.stringify(deHubSchema)}</script>
</head><body>
<a class="skip-link" href="#main-content">Zum Inhalt springen</a>
<header class="site-header"><div class="wrap nav"><a class="brand" href="/de/"><span class="brand-mark">✓</span><span>HolidayMaximizer</span></a><nav aria-label="Hauptnavigation" class="navlinks"><a href="/de/#planner">Brückentage-Rechner</a><a href="/de/country/de/">Deutschland 2027</a><a href="/de/country/at/">Österreich 2027</a><a href="/de/country/ch/">Schweiz 2027</a></nav><button aria-expanded="false" aria-label="Menü öffnen" class="menu-toggle" type="button">Menü</button><div class="lang-switch"><a href="/">EN</a><a href="/fr/">FR</a><a href="/de/">DE</a><a href="/es/">ES</a></div></div></header>
<main id="main-content">
  <section class="utility-first" id="planner">
    <div class="wrap">
      <span class="eyebrow">✦ Brückentage-Rechner 2027</span>
      <h1 class="section-title">Brückentage 2027 optimal nutzen &amp; Urlaub verdoppeln</h1>
      <p class="section-intro">Kombinieren Sie gesetzliche Feiertage, Wochenenden und freie Firmentage (z. B. Heiligabend &amp; Silvester) für maximale freie Tage am Stück.</p>
      <div class="trustline">✓ Offizielle Feiertagskalender nach Bundesland &amp; Kanton · ✓ Visueller 12-Monats-Kalender · ✓ Kostenloser .ics-Export ohne Anmeldung</div>
      <div class="planner-top">
        <form class="controls compact" id="plannerForm">
          <div class="field"><label for="locale">Land</label><select data-default="DE" id="locale"></select></div>
          <div class="field"><label for="region">Bundesland / Kanton / Region</label><select id="region"><option value="">—</option></select><small>Wählen Sie Ihr Bundesland oder Ihren Kanton für regionale Feiertage.</small></div>
          <div class="field"><label for="year">Jahr</label><select id="year"></select></div>
          <div class="field"><label for="leave">Verfügbare Urlaubstage</label><input id="leave" max="90" min="1" type="number" value="20"/></div>
          <div class="field"><label for="tripRange">Gewünschte Urlaubsdauer</label><select id="tripRange"><option value="3-5">Langes Wochenende (3–5 Tage)</option><option value="6-9">Eine Woche (6–9 Tage)</option><option selected value="10-16">Bis zu zwei Wochen (10–16 Tage)</option><option value="17-30">Großer Urlaub (17–30 Tage)</option><option value="3-30">Alle sinnvollen Zeiträume</option></select><small>Wählen Sie Ihre bevorzugte Dauer pro Urlaubsfenster.</small></div>
          <button class="btn" type="submit">Beste Brückentage berechnen →</button>
        </form>
        <div class="results">
          <div class="country-note" data-note="Planungshilfe: Bitte prüfen Sie bundeslandspezifische Feiertage und betriebliche Regelungen mit Ihrem Arbeitgeber." id="countryNote"></div>
          <div class="results-head"><div><h3 id="resultsTitle">Beste Urlaubskombinationen</h3><p id="resultsMeta"></p></div></div>
          <div aria-busy="false" aria-live="polite" id="results"></div>
          <div class="legend"><span class="lg-leave">Einzureichende Urlaubstage</span><span class="lg-holiday">Werktags-Feiertage</span><span>Wochenendtage</span></div>
        </div>
      </div>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="H1"></div></div>
  <section class="section guide-section">
    <div class="wrap">
      <h2>Detaillierte Brückentage-Guides 2027 (DACH-Region)</h2>
      <p>Direktzugriff auf unsere geprüften Jahrespläne (10 Tage vs. 20 Tage Urlaubsbudget) inklusive Bundesländer-Vergleich:</p>
      <nav class="featured-guides" aria-label="DACH Brückentage Guides 2027">
        <a href="/de/country/de/">🇩🇪 Brückentage 2027 Deutschland</a>
        <a href="/de/country/at/">🇦🇹 Fenstertage 2027 Österreich</a>
        <a href="/de/country/ch/">🇨🇭 Brückentage 2027 Schweiz</a>
      </nav>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
</main>
<footer class="footer"><div class="wrap footer-grid"><div><strong>HolidayMaximizer.com</strong><div>Brückentage &amp; Urlaubsplaner 2027</div></div><div><a href="/de/">Rechner</a><a href="/de/country/de/">Deutschland</a><a href="/de/country/at/">Österreich</a><a href="/de/country/ch/">Schweiz</a><a href="/privacy/">Datenschutz</a><a href="#" data-open-consent>Cookie-Einstellungen</a><a href="/contact/">Kontakt</a><a href="/legal/">Impressum</a></div><div class="legal">Planungshilfe: Bitte prüfen Sie Feiertagsdaten und Urlaubsansprüche vor der Buchung.</div><div class="business-mini">Betrieben von Kattegat Studio · CVR 46761952</div></div></footer>
</body></html>`;
    await fs.writeFile(path.join(deHubDir, 'index.html'), deHubHtml);
  }

  console.log('3d-es. Building Native Spanish Interactive Planner Hub (/es/index.html)...');
  {
    const esHubDir = path.join(ROOT, 'es');
    await fs.mkdir(esHubDir, { recursive: true });
    const esHubUrl = 'https://holidaymaximizer.com/es/';
    const esHubTitle = 'Puentes 2027 y Calculadora de Vacaciones | HolidayMaximizer';
    const esHubDesc = 'Multiplica tus vacaciones y Puentes 2027 en España (todas las Comunidades Autónomas) y Latinoamérica: calendario visual de 12 meses y exportación .ics gratis.';
    const esOgUrl = fsSync.existsSync(path.join(ROOT, 'assets', 'og', 'og-es-2027.png'))
      ? 'https://holidaymaximizer.com/assets/og/og-es-2027.png'
      : 'https://holidaymaximizer.com/assets/og-card.png';
    const esHubSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'HolidayMaximizer — Calculadora de Puentes y Vacaciones 2027',
      url: esHubUrl,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      inLanguage: 'es',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }
    };

    const esHubHtml = `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/>
<title>${esc(esHubTitle)}</title>
<meta name="description" content="${esc(esHubDesc)}"/>
<link rel="canonical" href="${esHubUrl}"/>
<link rel="alternate" hreflang="en" href="https://holidaymaximizer.com/"/>
<link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com/fr/"/>
<link rel="alternate" hreflang="de" href="https://holidaymaximizer.com/de/"/>
<link rel="alternate" hreflang="es" href="https://holidaymaximizer.com/es/"/>
<link rel="alternate" hreflang="x-default" href="https://holidaymaximizer.com/"/>
<meta property="og:title" content="${esc(esHubTitle)}"/>
<meta property="og:description" content="${esc(esHubDesc)}"/>
<meta property="og:type" content="website"/>
<meta property="og:locale" content="es_ES"/>
<meta property="og:url" content="${esHubUrl}"/>
<meta property="og:site_name" content="HolidayMaximizer"/>
<meta property="og:image" content="${esOgUrl}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${esOgUrl}"/>
<meta name="theme-color" content="#173c2e"/>
<link rel="icon" href="/assets/logo.svg"/>
<link rel="stylesheet" href="/assets/${cssAssetName}"/>
<script defer src="/assets/${jsAssetName}"></script>
<script type="application/ld+json">${JSON.stringify(esHubSchema)}</script>
</head><body>
<a class="skip-link" href="#main-content">Saltar al contenido</a>
<header class="site-header"><div class="wrap nav"><a class="brand" href="/es/"><span class="brand-mark">✓</span><span>HolidayMaximizer</span></a><nav aria-label="Navegación principal" class="navlinks"><a href="/es/#planner">Calculadora 2027</a><a href="/es/country/es/">España 2027</a><a href="/compare/">Comparar países</a><a href="/ranking/">Ranking mundial</a></nav><button aria-expanded="false" aria-label="Abrir menú" class="menu-toggle" type="button">Menú</button><div class="lang-switch"><a href="/">EN</a><a href="/fr/">FR</a><a href="/de/">DE</a><a href="/es/">ES</a></div></div></header>
<main id="main-content">
  <section class="utility-first" id="planner">
    <div class="wrap">
      <span class="eyebrow">✦ Calculadora de Puentes y Días Libres 2027</span>
      <h1 class="section-title">Multiplica tus Vacaciones y Puentes 2027</h1>
      <p class="section-intro">Combina festivos oficiales (BOE y Comunidades Autónomas), fines de semana y días libres de empresa (24 y 31 de diciembre) para conseguir más del doble de días de descanso.</p>
      <div class="trustline">✓ Festivos por Comunidad Autónoma y país · ✓ Calendario visual interactivo de 12 meses · ✓ Exportación gratuita a Google/Apple/Outlook (.ics)</div>
      <div class="planner-top">
        <form class="controls compact" id="plannerForm">
          <div class="field"><label for="locale">País</label><select data-default="ES" id="locale"></select></div>
          <div class="field"><label for="region">Comunidad Autónoma / Región</label><select id="region"><option value="">—</option></select><small>Elige Madrid, Cataluña, Andalucía, Comunidad Valenciana, Galicia, País Vasco, Canarias, etc.</small></div>
          <div class="field"><label for="year">Año</label><select id="year"></select></div>
          <div class="field"><label for="leave">Días laborables de vacaciones</label><input id="leave" max="90" min="1" type="number" value="22"/></div>
          <div class="field"><label for="tripRange">Duración deseada por puente</label><select id="tripRange"><option value="3-5">Puente corto (3–5 días)</option><option value="6-9">Una semana (6–9 días)</option><option selected value="10-16">Hasta dos semanas (10–16 días)</option><option value="17-30">Gran viaje (17–30 días)</option><option value="3-30">Todas las combinaciones</option></select><small>Selecciona la duración ideal de tus escapadas.</small></div>
          <button class="btn" type="submit">Calcular mejores puentes 2027 →</button>
        </form>
        <div class="results">
          <div class="country-note" data-note="Herramienta de planificación: confirma siempre los festivos autonómicos/locales y tu convenio colectivo antes de solicitar tus días." id="countryNote"></div>
          <div class="results-head"><div><h3 id="resultsTitle">Mejores combinaciones de vacaciones</h3><p id="resultsMeta"></p></div></div>
          <div aria-busy="false" aria-live="polite" id="results"></div>
          <div class="legend"><span class="lg-leave">Días de vacaciones a pedir</span><span class="lg-holiday">Festivos entre semana</span><span>Fines de semana</span></div>
        </div>
      </div>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="H1"></div></div>
  <section class="section guide-section">
    <div class="wrap">
      <h2>Guía completa de Puentes 2027 en España (BOE)</h2>
      <p>Consulta el análisis completo con el Macropuente de Diciembre 2027 (6 y 8 de diciembre), Semana Santa y planes anuales sin solapamientos de 10 y 20 días:</p>
      <nav class="featured-guides" aria-label="Guías de Puentes 2027 en español">
        <a href="/es/country/es/">🇪🇸 Puentes 2027 España: Calendario Laboral y Mejores Días (19d → 46d)</a>
        <a href="/country/pt/">🇵🇹 Portugal Pontes e Feriados 2027</a>
        <a href="/country/it/">🇮🇹 Italia Ponti 2027</a>
        <a href="/country/fr/">🇫🇷 Francia Ponts 2027</a>
      </nav>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
</main>
<footer class="footer"><div class="wrap footer-grid"><div><strong>HolidayMaximizer.com</strong><div>Calculadora de Puentes y Vacaciones 2027</div></div><div><a href="/es/">Calculadora</a><a href="/es/country/es/">España 2027</a><a href="/privacy/">Privacidad</a><a href="#" data-open-consent>Preferencias de cookies</a><a href="/contact/">Contacto</a><a href="/legal/">Aviso legal</a></div><div class="legal">Herramienta orientativa: confirma siempre los festivos locales y tu convenio antes de reservar viajes.</div><div class="business-mini">Operado por Kattegat Studio · CVR 46761952</div></div></footer>
</body></html>`;
    await fs.writeFile(path.join(esHubDir, 'index.html'), esHubHtml);
  }

  console.log('3e. Setting non-worked directory country pages (/country/<iso2>/) to noindex,follow with reciprocal hreflang...');
  const nonWorkedTasks = [];
  for (const [cc] of Object.entries(verifiedLeave)) {
    if (FLAGSHIP_CFG[cc]) continue;
    const ccLower = cc.toLowerCase();
    for (const prefix of ['', 'fr/']) {
      nonWorkedTasks.push(async () => {
        const f = path.join(ROOT, prefix, 'country', ccLower, 'index.html');
        try {
          await fs.stat(f);
        } catch {
          return;
        }
        let h = await fs.readFile(f, 'utf8');
        h = h.replace(/<meta[^>]*name="robots"[^>]*>/g, '');
        h = h.replace('</head>', '<meta name="robots" content="noindex,follow"/></head>');
        h = h.replace(/<link[^>]*hreflang=[^>]*>/g, '');
        h = h.replace(/(<link[^>]*rel="canonical"[^>]*>)/i, `$1${buildHreflangTags(ccLower, false)}`);
        await fs.writeFile(f, h);
      });
    }
  }
  for (let i = 0; i < nonWorkedTasks.length; i += 32) {
    await Promise.all(nonWorkedTasks.slice(i, i + 32).map(fn => fn()));
  }

  console.log('4. Rebuilding all 138 Regional/Year pages (2026–2031) & resolving single-calendar 2027 cannibalization...');
  for (const [localKey, slug] of Object.entries(REGION_SLUGS)) {
    const locMeta = data.locales[localKey];
    const baseCC = localKey.split('-')[0];
    const years = data.years;

    for (const yr of years) {
      const topTrips = pickRegionalTopBreaks(localKey, yr, 'en');
      const hols = data.holidays[localKey][String(yr)] || [];
      const plannerUrl = `/?country=${baseCC}&amp;year=${yr}&amp;leave=20&amp;range=3-16${localKey.includes('-') ? '&amp;region=' + localKey : ''}#planner`;
      const frPlannerUrl = `/fr/?country=${baseCC}&amp;year=${yr}&amp;leave=20&amp;range=3-16${localKey.includes('-') ? '&amp;region=' + localKey : ''}#planner`;
      const pageUrl = `https://holidaymaximizer.com/${slug}/${yr}/`;

      // Anti-cannibalization: single-calendar 2027 pages consolidate canonical authority into /country/<cc>/ while staying 100% live (HTTP 200)
      const isSingleCalendar2027 = yr === 2027 && !SELF_CANONICAL_2027_REGIONS.has(localKey) && Boolean(FLAGSHIP_CFG[baseCC]);
      const canonicalUrl = isSingleCalendar2027
        ? `https://holidaymaximizer.com/country/${baseCC.toLowerCase()}/`
        : pageUrl;

      const isRegionalUkOrAu = localKey.startsWith('GB-') || localKey.startsWith('AU-');
      const isRegionalDe = localKey.startsWith('DE-');
      const title = isRegionalDe
        ? `${locMeta.label} Public Holidays & Brückentage ${yr} — Leave Maximizer`
        : isRegionalUkOrAu
          ? `${locMeta.label} Bank Holidays ${yr} & Leave Maximizer — Best Dates Off`
          : localKey === 'US'
            ? `US Federal Holidays ${yr} PTO Hacks — Exact Days to Book Off`
            : localKey === 'CA'
              ? `Canada Federal Holidays ${yr} Vacation & PTO Maximizer`
              : `${locMeta.label} Annual Leave Maximizer ${yr} — Best Days Off`;
      const desc = `Best days to take annual leave in ${locMeta.label} in ${yr}. Combine ${hols.length} official public holidays and weekends into longer breaks using fewer leave days.`;

      const robotsDirective = (yr === 2026 || yr === 2027)
        ? 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'
        : 'noindex,follow';

      const yearPills = `<nav class="year-pills" aria-label="Select planning year">${years.map(y => `<a href="/${slug}/${y}/" class="${y === yr ? 'active' : ''}">${y}</a>`).join('')}</nav>`;
      const ogCardUrl = fsSync.existsSync(path.join(ROOT, 'assets', 'og', `og-${baseCC.toLowerCase()}-2027.png`))
        ? `https://holidaymaximizer.com/assets/og/og-${baseCC.toLowerCase()}-2027.png`
        : 'https://holidaymaximizer.com/assets/og-card.png';

      const pageHtml = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>
<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>
<meta name="robots" content="${robotsDirective}"/>
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"/>
<link rel="canonical" href="${canonicalUrl}"/>
<link rel="alternate" hreflang="en" href="${canonicalUrl}"/>
<link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com${frPlannerUrl.replaceAll('&amp;', '&').replace(/#.*$/, '')}"/>
<link rel="alternate" hreflang="x-default" href="${canonicalUrl}"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(desc)}"/>
<meta property="og:type" content="website"/>
<meta property="og:url" content="${canonicalUrl}"/>
<meta property="og:site_name" content="HolidayMaximizer"/>
<meta property="og:image" content="${ogCardUrl}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="theme-color" content="#173c2e"/>
<link rel="icon" href="/assets/logo.svg"/>
<link rel="stylesheet" href="/assets/${cssAssetName}"/>
<script defer src="/assets/${jsAssetName}"></script>
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: title, description: desc, url: canonicalUrl },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://holidaymaximizer.com/' },
        { '@type': 'ListItem', position: 2, name: 'Countries', item: 'https://holidaymaximizer.com/countries/' },
        { '@type': 'ListItem', position: 3, name: locMeta.country, item: `https://holidaymaximizer.com/country/${baseCC.toLowerCase()}/` },
        { '@type': 'ListItem', position: 4, name: `${locMeta.label} (${yr})`, item: pageUrl }
      ]
    }
  ]
})}</script>
</head><body>
<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header"><div class="wrap nav"><a class="brand" href="/"><span class="brand-mark">✓</span><span>HolidayMaximizer</span></a><nav aria-label="Primary navigation" class="navlinks"><a href="/#planner">Planner</a><a href="/countries/">Countries</a><a href="/compare/">Compare</a><a href="/ranking/">Global ranking</a><a href="/how-it-works/">How it works</a></nav><button aria-expanded="false" aria-label="Open navigation" class="menu-toggle" type="button">Menu</button><div class="lang-switch"><a href="/${slug}/${yr}/">EN</a><a href="${frPlannerUrl}">FR</a></div></div></header>
<main id="main-content">
  <section class="country-hero">
    <div class="wrap">
      <nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/countries/">Countries</a> / <a href="/country/${baseCC.toLowerCase()}/">${esc(locMeta.country)}</a> / ${esc(locMeta.label)} ${yr}</nav>
      <p class="eyebrow">${esc(locMeta.region)} · ${yr} Regional Calendar</p>
      <h1>Best days to take annual leave in ${esc(locMeta.label)} in ${yr}</h1>
      <p class="section-intro">Use public holidays and weekends to stretch your ${yr} annual leave further in ${esc(locMeta.label)}. Below are the highest-value date combinations and the exact workdays to request.</p>
      ${yearPills}
      <div class="country-note"><strong>Coverage &amp; rules note:</strong> ${esc(locMeta.note)} Always confirm statutory leave entitlement, bank closures and replacement days with official/local sources and your employer.</div>
      <p><a class="btn" href="${plannerUrl}">Open ${esc(locMeta.label)} ${yr} in the 12-month visual planner →</a></p>
    </div>
  </section>
  <section class="section guide-section">
    <div class="wrap">
      <h2>Top ${yr} leave combinations for ${esc(locMeta.label)}</h2>
      <p>Each recommendation below is a standalone break option assuming a Monday–Friday workweek (Saturday–Sunday rest days). Open the interactive planner above to build a combined non-overlapping annual schedule, toggle company closures, switch workweek patterns, or export a <code>.ics</code> calendar file.</p>
      ${topTrips.map(t => renderStaticTripCard(t, 'en', baseCC)).join('')}
      <div class="ad-slot" data-ad-slot="H1"></div>
      <h2>${yr} public holidays in ${esc(locMeta.label)}</h2>
      <p>These ${hols.length} public-holiday dates feed the ${yr} optimization above.</p>
      <div class="table-scroll">
        <table class="calendar-table">
          <caption>${esc(locMeta.label)} · ${yr} public holidays</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Day</th><th scope="col">Holiday</th><th scope="col">Saves a Mon–Fri workday?</th></tr></thead>
          <tbody>${hols.map(x => `<tr><td>${fmtDate(x.date, 'en')}</td><td>${fmtWeekday(x.date, 'en')}</td><td>${esc(x.name)}</td><td>${[0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) ? 'No — falls on weekend' : 'Yes — weekday (if off work)'}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="ad-slot" data-ad-slot="M1"></div>
      <p style="margin-top:20px"><a href="/country/${baseCC.toLowerCase()}/">← Back to ${esc(locMeta.country)} 2027 national guide &amp; 10d/20d annual plans</a> · <a href="${plannerUrl}">Open interactive planner →</a></p>
    </div>
  </section>
  <div class="wrap"><div class="ad-slot" data-ad-slot="B1"></div></div>
</main>
<footer class="footer"><div class="wrap footer-grid"><div><strong>HolidayMaximizer.com</strong><div>Make your annual leave go further</div></div><div><a href="/about/">About</a><a href="/how-it-works/">Methodology</a><a href="/privacy/">Privacy</a><a href="#" data-open-consent>Cookie preferences</a><a href="/contact/">Contact</a><a href="/sources/">Sources &amp; data</a><a href="/legal/">Legal</a></div><div class="legal">Planning aid: confirm public-holiday dates and your entitlement with official/local sources and your employer.</div><div class="business-mini">Operated by Kattegat Studio · CVR 46761952</div></div></footer>
</body></html>`;

      const outDir = path.join(ROOT, slug, String(yr));
      await fs.mkdir(outDir, { recursive: true });
      await fs.writeFile(path.join(outDir, 'index.html'), pageHtml);

      if (yr === 2027) {
        const hubUrl = `https://holidaymaximizer.com/${slug}/`;
        const hubHtml = pageHtml
          .replace(`<meta name="robots" content="${robotsDirective}"/>`, `<meta name="robots" content="noindex,follow"/>`)
          .replace(`<link rel="canonical" href="${canonicalUrl}"/>`, `<link rel="canonical" href="${hubUrl}"/>`)
          .replace(`<meta property="og:url" content="${canonicalUrl}"/>`, `<meta property="og:url" content="${hubUrl}"/>`);
        await fs.writeFile(path.join(ROOT, slug, 'index.html'), hubHtml);
      }
    }
  }

  console.log('5. Updating Homepage (EN/FR), Countries Hub (EN/FR), & Privacy...');
  {
    const fEn = path.join(ROOT, 'index.html');
    let h = await fs.readFile(fEn, 'utf8');
    const regional2027Links = Object.entries(REGION_SLUGS)
      .filter(([k]) => SELF_CANONICAL_2027_REGIONS.has(k))
      .map(([k, slug]) => `<a href="/${slug}/2027/">${esc(data.locales[k]?.label || k)} 2027</a>`)
      .join('');

    const homeTitleEn = seoOverrides.pages?.['/']?.title || '2027 Annual Leave & PTO Maximizer: Bank Holiday Hacks | HolidayMaximizer';
    const homeDescEn = seoOverrides.pages?.['/']?.description || 'Turn your 2027 annual leave or PTO into double the days off. Interactive 12-month holiday bridge planner, custom company closures & .ics calendar export.';
    const homeSchemaEn = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: 'HolidayMaximizer — 2027 Annual Leave & PTO Maximizer',
          url: 'https://holidaymaximizer.com/',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'All',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'How do I maximize my annual leave or PTO in 2027?',
              acceptedAnswer: { '@type': 'Answer', text: 'Select your country, region, workweek pattern and leave budget. Mode 1 computes a non-overlapping full-year schedule across 2027 public holidays, while the 12-month visual calendar lets you toggle custom company free days like Dec 24 or Black Friday.' }
            },
            {
              '@type': 'Question',
              name: 'Can I export my 2027 holiday plan to Outlook, Google Calendar or Apple Calendar?',
              acceptedAnswer: { '@type': 'Answer', text: 'Yes. Every full-year schedule and single break includes a one-click RFC 5545 all-day .ics calendar download, a formatted HR leave request summary, and a downloadable 1200x630 PNG team cheat-sheet.' }
            }
          ]
        }
      ]
    };

    const homeGuideSection = `<section class="section guide-section"><div class="wrap">
      <h2>What does “maximizing 2027 leave &amp; PTO” mean?</h2>
      <p>Choose a country, your state or region, a planning year (defaulting to <strong>2027</strong> for peak new-year leave booking), the leave days you can book, your preferred trip length and your <strong>workweek pattern</strong> (standard <strong>Monday–Friday</strong>, <strong>4-day Monday–Thursday</strong>, <strong>Sunday–Thursday</strong> or <strong>Tuesday–Saturday</strong>). The planner counts each ordinary working day in your selected workweek as leave, then bridges those workdays across your scheduled weekly rest days and official public holidays.</p>
      <p>Your results appear in two distinct modes: <strong>Mode 1 (Combined full-year schedule)</strong> uses dynamic programming plus an interactive <strong>12-month visual calendar</strong> (where you can toggle employer-specific free days like Dec 24, Dec 31 or Black Friday in 1 click), while <strong>Mode 2 (Individual break alternatives)</strong> ranks standalone single breaks by efficiency multiplier.</p>
      <h2>Real examples: Ireland, 2027 (long weekend vs. full week)</h2>
      <div class="trip-card"><h3>Long weekend (3–5 days): 2 leave days → 5 consecutive days off (2.50× multiplier)</h3><p>St Patrick’s Day falls on <strong>Wednesday 17 March 2027</strong>. Book <strong>Thursday 18 and Friday 19 March 2027</strong> to bridge Wednesday’s public holiday into the weekend of 20–21 March for a 5-day break running <strong>17–21 March 2027</strong> (return to work: Monday 22 March 2027).</p><p>5 days = 2 leave days + 1 workday public holiday + 2 weekend days — ideal when your trip length is set to <em>Long weekend (3–5 days)</em>. <a href="/country/ie/">See all 10 Irish 2027 bank holidays and local rules</a>.</p><a href="/?country=IE&amp;year=2027&amp;leave=2&amp;range=3-5#planner">Open this 2-day St Patrick’s Day example in the planner →</a></div>
      <div class="trip-card"><h3>One-week break (6–9 days): 4 leave days → 9 consecutive days off (2.25× multiplier)</h3><p>Book <strong>30 March–2 April 2027</strong> (Tuesday–Friday). With Easter Monday on <strong>29 March 2027</strong> and the weekends of 27–28 March and 3–4 April, your break runs <strong>27 March–4 April 2027</strong> (return to work: Monday 5 April 2027).</p><p>9 days = 4 leave days + 1 workday public holiday + 4 weekend days. Good Friday is not assumed off in Ireland because it is not a statutory public holiday (toggle it on the 12-month grid if your employer closes). <a href="/country/ie/">Open the full Ireland 2027 10-day &amp; 20-day schedule</a>.</p><a href="/?country=IE&amp;year=2027&amp;leave=4&amp;range=6-9#planner">Open this 4-day Ireland Easter example in the planner →</a></div>
      <h2>Start with a worked 2027 country guide (20 flagship markets)</h2>
      <nav class="featured-guides" aria-label="Detailed 2027 country guides">${Object.entries(FLAGSHIP_CFG).map(([c, v]) => `<a href="/country/${c.toLowerCase()}/">${v.name} 2027</a>`).join('')}</nav>
      <h2>German DACH Brückentage 2027 &amp; Spanish Puentes 2027 Guides</h2>
      <nav class="featured-guides" aria-label="German and Spanish 2027 guides">
        <a href="/de/">🇩🇪 Brückentage 2027 Rechner</a>
        <a href="/de/country/de/">Deutschland Brückentage 2027</a>
        <a href="/de/country/at/">Österreich Fenstertage 2027</a>
        <a href="/de/country/ch/">Schweiz Brückentage 2027</a>
        <a href="/es/">🇪🇸 Calculadora de Puentes 2027</a>
        <a href="/es/country/es/">Puentes 2027 España (BOE)</a>
      </nav>
      <h2>Regional &amp; sub-national 2027 calendars</h2>
      <p>Public holidays differ by nation, state, province or Land in the UK, Germany, Australia, Canada and the US. Open a regional calendar directly:</p>
      <nav class="featured-guides" aria-label="Regional 2027 calendars">${regional2027Links}</nav>
      <h2>Statutory leave vs. public holidays, bank closures &amp; replacement days</h2>
      <p><strong>Statutory annual leave</strong> is your legal minimum paid vacation entitlement (for example 25 workdays in Denmark, France, Sweden and Austria, 22 in Portugal and Spain, or 20 in Germany, Italy, Belgium, Poland and Switzerland). <strong>Public holidays</strong> are calendar dates set by law or collective agreement, distinct from <strong>bank closure days</strong> and <strong>employer-specific days</strong> (toggleable directly on the 12-month mini-calendar).</p>
      <p><a href="/how-it-works/">How the ranking, workweek maths and annual schedules work</a> · <a href="/sources/">Official sources &amp; dataset notes</a></p>
    </div></section>`;

    h = h.replace(/<title>.*?<\/title>/, `<title>${esc(homeTitleEn)}</title>`);
    h = h.replace(/<meta[^>]*name="description"[^>]*>/, `<meta name="description" content="${esc(homeDescEn)}"/>`);
    h = h.replace(/<link[^>]*hreflang=[^>]*>/g, '');
    h = h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    h = h.replace(/(<link[^>]*rel="canonical"[^>]*>)/i, `$1<link rel="alternate" hreflang="en" href="https://holidaymaximizer.com/"/><link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com/fr/"/><link rel="alternate" hreflang="de" href="https://holidaymaximizer.com/de/"/><link rel="alternate" hreflang="es" href="https://holidaymaximizer.com/es/"/><link rel="alternate" hreflang="x-default" href="https://holidaymaximizer.com/"/><script type="application/ld+json">${JSON.stringify(homeSchemaEn)}</script>`);
    h = h.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/">EN</a><a href="/fr/">FR</a><a href="/de/">DE</a><a href="/es/">ES</a></div>`);
    h = h.replace(/<section class="section guide-section">[\s\S]*?<\/section>/, homeGuideSection);
    await fs.writeFile(fEn, h);

    // French homepage (/fr/index.html)
    const fFr = path.join(ROOT, 'fr', 'index.html');
    let hf = await fs.readFile(fFr, 'utf8');
    const homeTitleFr = seoOverrides.pages?.['/fr/']?.title || 'Ponts 2027 & Optimiseur de Congés Payés | HolidayMaximizer';
    const homeDescFr = seoOverrides.pages?.['/fr/']?.description || 'Ponts 2027 : doublez vos jours de repos en combinant congés payés, RTT, week-ends et jours fériés. Calendrier visuel 12 mois & export .ics gratuit.';
    const frOgUrl = fsSync.existsSync(path.join(ROOT, 'assets', 'og', 'og-fr.png'))
      ? 'https://holidaymaximizer.com/assets/og/og-fr.png'
      : 'https://holidaymaximizer.com/assets/og-card.png';
    const homeSchemaFr = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'HolidayMaximizer — Ponts 2027 & Optimiseur de Congés Payés',
      url: 'https://holidaymaximizer.com/fr/',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      inLanguage: 'fr',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }
    };
    const homeGuideSectionFr = `<section class="section guide-section"><div class="wrap">
      <h2>Comment profiter des Ponts 2027 pour doubler ses congés payés ?</h2>
      <p>Choisissez votre pays, votre région, l’année (<strong>2027</strong> par défaut pour préparer vos ponts de l’Ascension, du 14 juillet et de novembre), votre solde de congés payés ou RTT et votre <strong>rythme de travail</strong> (<strong>lundi–vendredi</strong>, <strong>semaine de 4 jours lundi–jeudi</strong>, <strong>dimanche–jeudi</strong> ou <strong>mardi–samedi</strong>).</p>
      <p>Le <strong>Mode 1 (Plan annuel combiné)</strong> assemble un calendrier complet sans chevauchement accompagné d’une <strong>carte visuelle sur 12 mois</strong> (où vous pouvez cocher vos jours offerts employeur comme le 24 ou le 31 décembre), tandis que le <strong>Mode 2</strong> classe chaque pont individuel selon son multiplicateur.</p>
      <h2>Guides Ponts 2027 par pays (20 pays vérifiés)</h2>
      <nav class="featured-guides" aria-label="Guides Ponts 2027 par pays">${Object.entries(FLAGSHIP_CFG).map(([c, v]) => `<a href="/fr/country/${c.toLowerCase()}/">Ponts ${v.nameFr} 2027</a>`).join('')}</nav>
      <h2>Congé légal, RTT, jours fériés et jours de remplacement</h2>
      <p>Le <strong>congé annuel payé légal</strong> est distinct des <strong>jours fériés</strong>, des fermetures d’entreprise et des RTT. Lorsqu’un jour férié tombe sur un jour de repos habituel, le modèle n’invente aucun report fictif : cochez vos éventuels jours de remplacement sur le calendrier interactif.</p>
      <p><a href="/fr/how-it-works/">Comprendre la méthodologie</a> · <a href="/fr/sources/">Sources officielles et données</a></p>
    </div></section>`;

    hf = hf.replace(/<title>.*?<\/title>/, `<title>${esc(homeTitleFr)}</title>`);
    hf = hf.replace(/<meta[^>]*name="description"[^>]*>/, `<meta name="description" content="${esc(homeDescFr)}"/>`);
    hf = hf.replace('data-default="DK"', 'data-default="FR"');
    hf = hf.replace(/<link[^>]*hreflang=[^>]*>/g, '');
    hf = hf.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    hf = hf.replace(/(<link[^>]*rel="canonical"[^>]*>)/i, `$1<link rel="alternate" hreflang="en" href="https://holidaymaximizer.com/"/><link rel="alternate" hreflang="fr" href="https://holidaymaximizer.com/fr/"/><link rel="alternate" hreflang="de" href="https://holidaymaximizer.com/de/"/><link rel="alternate" hreflang="es" href="https://holidaymaximizer.com/es/"/><link rel="alternate" hreflang="x-default" href="https://holidaymaximizer.com/"/><script type="application/ld+json">${JSON.stringify(homeSchemaFr)}</script>`);
    hf = hf.replace(/<div class="lang-switch">[\s\S]*?<\/div>/, `<div class="lang-switch"><a href="/">EN</a><a href="/fr/">FR</a><a href="/de/">DE</a><a href="/es/">ES</a></div>`);
    hf = hf.replaceAll('https://holidaymaximizer.com/assets/og-card.png', frOgUrl);
    if (hf.includes('<section class="section guide-section">')) {
      hf = hf.replace(/<section class="section guide-section">[\s\S]*?<\/section>/, homeGuideSectionFr);
    } else {
      hf = hf.replace(/<section class="section"><div class="wrap prose">[\s\S]*?<\/section>/, homeGuideSectionFr);
    }
    await fs.writeFile(fFr, hf);
  }

  // Update countries/index.html and fr/countries/index.html to link all 20 flagship guides, DE guides, and regional calendars
  {
    const f = path.join(ROOT, 'countries', 'index.html');
    let h = await fs.readFile(f, 'utf8');
    const regional2026And2027Html = `<section class="regional-hub-block" style="margin:24px 0">
      <h2>Regional &amp; Multi-Year Calendars (2026–2027)</h2>
      <p>Direct links to worked regional 2027 calendars and 2026 national/regional calendars:</p>
      <nav class="featured-guides" aria-label="Regional 2026 and 2027 planning calendars">
        ${Object.entries(REGION_SLUGS).flatMap(([k, slug]) => {
          const lbl = data.locales[k]?.label || k;
          const items = [];
          if (SELF_CANONICAL_2027_REGIONS.has(k)) items.push(`<a href="/${slug}/2027/">${esc(lbl)} 2027</a>`);
          items.push(`<a href="/${slug}/2026/">${esc(lbl)} 2026</a>`);
          return items;
        }).join('')}
      </nav>
    </section>`;
    h = h.replace(/<section class="regional-hub-block"[\s\S]*?<\/section>/g, '');
    h = h.replace(
      /<nav class="featured-guides" aria-label="2027 planning guides">[\s\S]*?<\/nav>/,
      `<nav class="featured-guides" aria-label="2027 planning guides">${Object.entries(FLAGSHIP_CFG).map(([c, v]) => `<a href="/country/${c.toLowerCase()}/">${v.name} 2027</a>`).join('')}</nav>${regional2026And2027Html}`
    );
    await fs.writeFile(f, h);

    const fFr = path.join(ROOT, 'fr', 'countries', 'index.html');
    let hf = await fs.readFile(fFr, 'utf8');
    hf = hf.replace(
      /<nav class="featured-guides"[^>]*>[\s\S]*?<\/nav>/,
      `<nav class="featured-guides" aria-label="Guides 2027 détaillés">${Object.entries(FLAGSHIP_CFG).map(([c, v]) => `<a href="/fr/country/${c.toLowerCase()}/">Ponts ${v.nameFr} 2027</a>`).join('')}</nav>`
    );
    await fs.writeFile(fFr, hf);
  }

  // Update Privacy Policy (EN) to accurately disclose cookieless D1 aggregate telemetry + Adsterra Domain 6176073
  {
    const enPriv = path.join(ROOT, 'privacy', 'index.html');
    let h = await fs.readFile(enPriv, 'utf8');
    h = h.replace(
      /<h2>Advertising[\s\S]*?(?=<h2>Why data may be processed<\/h2>)/,
      `<h2>Advertising, referrals, telemetry and cookies</h2><p>To keep HolidayMaximizer free without requiring accounts or subscriptions, selected pages display banner advertisements provided by our advertising partner, <strong>Adsterra</strong> (Domain ID 6176073). We do not use popunders, disguised social bars or adult advertisements. After dates are calculated, results also include clearly disclosed affiliate travel comparison links (via <strong>Travelpayouts</strong>, Partner Marker 826873); if you click a travel link and make a booking on a partner travel site, HolidayMaximizer may earn a referral commission at no extra cost to you.</p><p>For visitors in the European Economic Area (EEA) and the United Kingdom, non-essential advertising scripts are not loaded unless you grant consent via the privacy banner. You can change or withdraw your choice at any time using the <a href="#" data-open-consent>Cookie preferences</a> link in the site footer. To improve country coverage and planner reliability, HolidayMaximizer records strictly anonymous, cookieless aggregate event counts (such as selected country code, device category and whether a calendar export succeeded) in Cloudflare D1 without ever transmitting or storing personal leave dates, custom closure dates or IP addresses.</p>`
    );
    h = h.replace('6 November 2026', TODAY);
    await fs.writeFile(enPriv, h);
  }

  // Global pass across all HTML files in ROOT
  const allHtmlFiles = await walkHtml(ROOT);
  const indexedUrls = new Map(); // canonicalUrl -> lastmod

  for (let i = 0; i < allHtmlFiles.length; i += 32) {
    await Promise.all(allHtmlFiles.slice(i, i + 32).map(async f => {
      let h = await fs.readFile(f, 'utf8');
      const rel = path.relative(ROOT, f).replaceAll('\\', '/');
      const isFr = rel.startsWith('fr/');
      const isDe = rel.startsWith('de/');
      const isEs = rel.startsWith('es/');

      // Rewrite any CSS/JS asset references to current content-hashed bundle & canonicalize site contact email
      h = h
        .replace(/\/assets\/style(?:-v1[0-9a-z-]+)?\.css/g, `/assets/${cssAssetName}`)
        .replace(/\/assets\/app(?:-v1[0-9a-z-]+)?\.js/g, `/assets/${jsAssetName}`)
        .replaceAll('contact@kattegatstudio.dk', 'contact@holidaymaximizer.com');

      h = h.replace(/<meta[^>]*name="google-adsense-account"[^>]*>/gi, '');
      h = h.replace(/<script[^>]*pagead2\.googlesyndication\.com[^>]*><\/script>/gi, '');
      h = h.replace(/(<div class="ad-slot" data-ad-slot="B1"><\/div>\s*){2,}/g, '<div class="ad-slot" data-ad-slot="B1"></div>');

      if (h.includes('<header class="site-header">') && h.includes('class="skip-link"')) {
        const skipMatch = h.match(/<a[^>]*class="skip-link"[^>]*>[\s\S]*?<\/a>/i);
        if (skipMatch) {
          const skipTag = skipMatch[0];
          h = h.replace(skipTag, '');
          h = h.replace(/<body([^>]*)>\s*/i, `<body$1>${skipTag}`);
        }
      }

      if (rel === 'fr/compare/index.html' || rel === 'fr/ranking/index.html') {
        h = h.replace('<meta name="robots" content="noindex,follow"/>', '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/>');
      }

      // Ensure both GSC verification tags and consent-gated Travelpayouts verification loader are present
      if (!h.includes(GSC_VERIFICATION_DOMAIN)) {
        h = h.replace(/(<meta[^>]*name="viewport"[^>]*>)/i, `$1<meta name="google-site-verification" content="${GSC_VERIFICATION_DOMAIN}"/>`);
      }
      if (!h.includes(GSC_VERIFICATION_PREFIX)) {
        h = h.replace(/(<meta[^>]*name="google-site-verification"[^>]*>)/i, `$1<meta name="google-site-verification" content="${GSC_VERIFICATION_PREFIX}"/>`);
      }
      h = h.replace(/<script[^>]*data-tp-drive="1"[^>]*>[\s\S]*?<\/script>/gi, '');
      if (rel === 'index.html' || rel === 'fr/index.html' || rel === 'de/index.html' || rel === 'es/index.html') {
        const tpLoader = `<script data-tp-drive="1" data-noptimize="1" data-cfasync="false" data-cmp-ab="2">(function(){try{var q=location.search||'';if(q.indexOf('init_trs=621892')>-1){var s=document.createElement('script');s.async=1;s.setAttribute('data-cmp-ab','2');s.src='https://tpembars.com/NjIxODky.js?t=621892';document.head.appendChild(s);}}catch(e){}})();</script>`;
        h = h.replace('</head>', `${tpLoader}</head>`);
      }

      if (!h.includes('noindex') && rel !== '404.html') {
        if (!h.includes('name="robots"')) {
          h = h.replace('</head>', '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"/></head>');
        }
        const canonical = h.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1] || h.match(/<link[^>]*href="([^"]+)"[^>]*rel="canonical"/i)?.[1];
        const expectedUrl = `https://holidaymaximizer.com/${rel === 'index.html' ? '' : rel.replace(/index\.html$/, '')}`;
        if (canonical && canonical === expectedUrl) {
          const mainContent = h.match(/<main[\s\S]*?<\/main>/)?.[0] || h;
          const cHash = shortHash(mainContent);
          const prev = lastmodManifest[canonical];
          const lastmod = prev && prev.hash === cHash ? prev.lastmod : TODAY;
          lastmodManifest[canonical] = { hash: cHash, lastmod };
          indexedUrls.set(canonical, lastmod);
        }
      }

      if (!h.includes('data-open-consent')) {
        if (isFr) {
          h = h.replace('<a href="/fr/privacy/">Confidentialité</a>', '<a href="/fr/privacy/">Confidentialité</a><a href="#" data-open-consent>Préférences cookies</a>');
        } else if (!isDe && !isEs) {
          h = h.replace('<a href="/privacy/">Privacy</a>', '<a href="/privacy/">Privacy</a><a href="#" data-open-consent>Cookie preferences</a>');
        }
      }

      await fs.writeFile(f, h);
    }));
  }

  await fs.writeFile(manifestPath, JSON.stringify(lastmodManifest, null, 2));

  const sortedEntries = [...indexedUrls.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sortedEntries.map(([u, lm]) => `  <url><loc>${u}</loc><lastmod>${lm}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  await fs.writeFile(path.join(ROOT, 'sitemap.xml'), sitemapXml);

  await fs.writeFile(
    path.join(ROOT, 'ads.txt'),
    `# HolidayMaximizer.com — Advertising Authorization Notice\n# Active display partner: Adsterra Direct Publisher (Domain ID: 6176073, Publisher ID: 3529548)\n# Note: Standard Adsterra direct display banner units (728x90, 300x250, 320x50) do not require or issue IAB ads.txt seller lines.\n`
  );
  await fs.writeFile(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: https://holidaymaximizer.com/sitemap.xml\n`);
  await fs.writeFile(path.join(ROOT, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
  await fs.writeFile(
    path.join(ROOT, '_headers'),
    `/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: geolocation=(), camera=(), microphone=()\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/data/*\n  Cache-Control: public, max-age=3600\n\n/ads.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: public, max-age=300\n\n/robots.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: public, max-age=300\n\n/${INDEXNOW_KEY}.txt\n  Content-Type: text/plain; charset=utf-8\n  Cache-Control: public, max-age=86400\n`
  );

  const summary = {
    version: 'V14.0',
    releaseDate: TODAY,
    jsBundle: `/assets/${jsAssetName}`,
    cssBundle: `/assets/${cssAssetName}`,
    totalHtmlPages: allHtmlFiles.length,
    indexableSitemapUrls: sortedEntries.length,
    workedFlagshipGuidesEn: Object.keys(FLAGSHIP_CFG).length,
    workedFlagshipGuidesFr: Object.keys(FLAGSHIP_CFG).length,
    workedFlagshipGuidesDe: DACH_DE_COUNTRIES.size + 1,
    workedFlagshipGuidesEs: 2,
    selfCanonicalRegional2027Pages: SELF_CANONICAL_2027_REGIONS.size,
    consolidatedSingleCalendar2027Pages: Object.keys(REGION_SLUGS).length - SELF_CANONICAL_2027_REGIONS.size,
    indexNowKeyFile: `/${INDEXNOW_KEY}.txt`,
    d1DatabaseId: '35d7d143-dd9d-4593-90df-2509807f7d18',
    adsterraDomainId: 6176073,
    adsterraPlacements: [
      '728x90_1 (8da4f60a736e13046a9c88be9b8de6bd)',
      '300x250_1 (17d46e7ef75e864b11e99a78a4ef5046)',
      '320x50_1 (5302600cb2f933f200f0cf885a9bf708)'
    ]
  };
  await fs.writeFile(path.join(ROOT, 'BUILD-SUMMARY.json'), JSON.stringify(summary, null, 2));
  console.log('BUILD SUMMARY:', summary);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
