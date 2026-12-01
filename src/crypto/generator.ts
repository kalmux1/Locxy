/**
 * Locxy — Secure random generators.
 *
 * Every random decision flows through `secureRandomInt()`, which uses
 * `crypto.getRandomValues()` with rejection sampling to eliminate the
 * modulo bias you get from a naive `byte % n`.
 *
 * Entropy helpers are exported so the UI can show the user an honest
 * strength estimate (bits) alongside the generated secret.
 */

import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  DEFAULT_USERNAME_OPTIONS,
  type PassphraseGeneratorOptions,
  type PasswordGeneratorOptions,
  type UsernameGeneratorOptions,
  type UsernameStyle
} from '@/types/vault';

/* ================================================================== *
 *  Character pools
 * ================================================================== */

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.<>/?~';

/** Ambiguous glyphs removed when `avoidAmbiguous` is on. */
const AMBIGUOUS = new Set(['0', 'O', 'o', '1', 'l', 'I', '|', '`', '"', "'"]);

/* ================================================================== *
 *  Secure randomness — rejection sampling, no modulo bias
 * ================================================================== */

function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('secureRandomInt: maxExclusive must be a positive integer');
  }
  if (maxExclusive === 1) return 0;
  if (maxExclusive > 0x1_0000_0000) {
    throw new Error('secureRandomInt: range exceeds 32 bits');
  }

  // Number of random bytes needed to cover the range.
  const bitsNeeded = Math.ceil(Math.log2(maxExclusive));
  const bytesNeeded = Math.max(1, Math.ceil(bitsNeeded / 8));
  const space = 2 ** (bytesNeeded * 8);
  const limit = space - (space % maxExclusive); // largest multiple of max

  const buf = new Uint8Array(bytesNeeded);
  // Expected number of iterations < 2 for well-chosen ranges.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    crypto.getRandomValues(buf);
    let value = 0;
    for (let i = 0; i < bytesNeeded; i++) value = value * 256 + buf[i];
    if (value < limit) {
      buf.fill(0);
      return value % maxExclusive;
    }
  }
}

function secureRandomChoice<T>(items: ArrayLike<T>): T {
  if (items.length === 0) throw new Error('Cannot choose from an empty list');
  return items[secureRandomInt(items.length)];
}

function secureShuffle<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/* ================================================================== *
 *  Password generator
 * ================================================================== */

export function generatePassword(opts: PasswordGeneratorOptions = DEFAULT_PASSWORD_OPTIONS): string {
  if (opts.length < 4) throw new Error('Password length must be at least 4');
  if (opts.length > 1024) throw new Error('Password length must be at most 1024');

  const baseClasses: string[] = [];
  if (opts.uppercase) baseClasses.push(UPPERCASE);
  if (opts.lowercase) baseClasses.push(LOWERCASE);
  if (opts.numbers) baseClasses.push(DIGITS);
  if (opts.symbols) baseClasses.push(SYMBOLS);

  if (baseClasses.length === 0) {
    throw new Error('Enable at least one character class');
  }

  const filter = (pool: string): string =>
    opts.avoidAmbiguous ? [...pool].filter((c) => !AMBIGUOUS.has(c)).join('') : pool;

  const classes = baseClasses.map(filter).filter((p) => p.length > 0);
  if (classes.length === 0) {
    throw new Error('All selected character pools are empty after filtering');
  }

  const pool = classes.join('');

  // Guarantee one character from each enabled class, capped by length.
  const requiredCount = Math.min(classes.length, opts.length);
  const required: string[] = [];
  for (let i = 0; i < requiredCount; i++) {
    required.push(secureRandomChoice(classes[i]));
  }

  const remainder = opts.length - required.length;
  const filler: string[] = new Array(remainder);
  for (let i = 0; i < remainder; i++) {
    filler[i] = secureRandomChoice(pool);
  }

  // Shuffle so required chars aren't always at the front.
  return secureShuffle([...required, ...filler]).join('');
}

export function passwordEntropyBits(opts: PasswordGeneratorOptions): number {
  const poolSize =
    (opts.uppercase ? 26 : 0) +
    (opts.lowercase ? 26 : 0) +
    (opts.numbers ? 10 : 0) +
    (opts.symbols ? SYMBOLS.length : 0);

  const effectivePool = opts.avoidAmbiguous ? Math.max(0, poolSize - AMBIGUOUS.size) : poolSize;
  if (effectivePool <= 1 || opts.length <= 0) return 0;
  return Math.round(opts.length * Math.log2(effectivePool) * 10) / 10;
}

/* ================================================================== *
 *  Wordlist — EFF-style curated list (~700 common English words).
 *  Duplicates and short words are filtered out at module init.
 *
 *  For production hardening you can swap this for the EFF Long Wordlist
 *  (7776 words, 12.9 bits/word). The entropy calculator below will
 *  automatically update with the new length.
 * ================================================================== */

const WORDLIST_SOURCE = `
acorn actor adobe agile alarm album alert alley alloy alpha alter amber ample angel angle
ankle annex annoy anvil apple apron arbor arcade archer arctic argue arise armor aroma
arrow ascot ashen aside atlas attic auburn audio auger august aunt author autumn avatar
avenue avocado aware awful bacon badge bagel baker balmy bamboo banjo barge basil basin
batch beach beard beast begin being belly below bench berry binary birch bird birth bison
bistro blade blame bland blaze bleak blend bless blind blink bliss block bloom blue bluff
blunt blush board boast boat boiler bold bolt bonus boost booth boots borax bosom boss
bough boxer braid brain brake brand brass brave bread break breed brick bride brief bring
brink brisk broad broil broke brook broom brown brush bugle build built bulb bulge bulk
bullet bump bunny burly burnt burst bushy buyer cabin cable cache cactus cadet cagey cameo
canal candy canoe canopy canvas caper cargo carol carry carve caste catch cater cause
cedar cell cellar census cereal chalk charm chart chase cheap check cheek cheer chess
chest chick chief child chill chime china chirp chive choir choke chord chore chose chunk
cider cigar cinch civic civil clack claim clamp clang clank clash clasp class clean clear
clerk click cliff climb cling cloak clock clone close cloth cloud clout clove clown club
cluck clump coach coast cobra cocoa colon color comet comic comma coral couch cough count
court cover crab crack craft cramp crane crank crash crate crave crawl crazy cream creek
creep crest cried crimp crisp crock crook cross crowd crown crude cruel crumb crush crypt
cubic cumin curly curry curse curve cycle daily dairy daisy dance dandy darts dated dealt
debit debug decor decoy decry defer deity delay delta demon denim dense depot depth derby
detox devil diary dicey digit dimly diner dingy dirty disco ditch diver dizzy dodge doing
dolly donor donut doubt dough dowel downy dozen draft drain drama drank drape drawl drawn
dread dream dress dried drift drill drink drive drone drove drown druid drunk dryer dummy
dunes dusky dusty dwarf dwell dying eager eagle early earth easel eaten eater ebony edict
edify eerie eight eject elate elbow elder elect elegy elite elope elude embed ember emcee
empty enact endow enemy enjoy enrol ensue enter entry envoy epoch equal equip erase erect
erode error erupt essay ester ethic ethos evade event every evict evoke exact exalt excel
exert exile exist expel extol extra exult fable faced facet faint fairy faith false famed
fancy fangs farce fared fatal fated fault fauna favor feast feign felon femur fence feral
ferry fetal fetch fever fewer fiber field fiend fiery fifth fifty fight filet filly filmy
final finch finer first fishy fizzy flail flair flake flaky flame flank flare flash flask
fleck fleet flesh flick flier fling flint flirt float flock flood floor flora flour flown
fluid fluke flung flunk flush flute foamy focal focus foggy foist folio folly force forge
forgo forte forty forum found foyer frail frame franc frank fraud freak freed freer fresh
friar fried frill frisk frock frond front frost froth frown froze fruit fudge fugue fully
fungi funky furry fussy fuzzy gaffe gaily gamer gamma gamut gassy gaudy gauge gaunt gauze
gavel gecko genie genre ghost ghoul giant giddy girth given giver gizmo glade gland glare
glass glaze gleam glean glide glint gloat globe gloom glory gloss glove glued gnome godly
going golem golly goner goody gooey goofy goose gorge gouge gourd grace grade graft grail
grain grand grant grape graph grasp grass grate grave gravy graze great greed green greet
grief grill grime grimy grind gripe groan groom grope gross group grout grove growl grown
gruel gruff grunt guard guava guess guest guide guild guile guise gulch gully gumbo gummy
guppy gusto gusty habit hairy halve handy happy hardy harem harsh haste hasty hatch hater
haven havoc hazel heady heard heart heath heave heavy hedge hefty heist helix hello hence
heron hilly hinge hippo hitch hoard hobby hoist holly homer honey honor horde horny horse
hotel hotly hound house hovel hover human humid humor hunch hurry husky hutch hydro hyena
hyper icing ideal idiom idiot idler igloo image imbue impel imply inane inbox incur index
inept inert infer ingot inlay inlet inner input inter intro inure irate irony islet issue
itchy ivory jaunt jazzy jeans jelly jerky jetty jewel jiffy joint joist joker jolly joust
judge juice juicy jumbo jumpy junta juror karma kayak kebab khaki kinky kiosk kitty knack
knave knead kneel knelt knife knock knoll known koala krill label labor laden ladle lager
lance lanky lapel lapse large larva laser lasso latch later lathe latte laugh layer leach
leafy leaky leaps learn lease leash least leave ledge leech leery lefty legal lemon lemur
level lever libel light liken lilac limbo limit linen liner lingo lipid lithe liver livid
llama loamy loath lobby local locus lodge lofty logic loose lorry loser louse lousy lover
lower lowly loyal lucid lucky lumen lumpy lunar lunch lunge lupus lurch lurid lusty lying
lymph lyric macaw macho macro madam madly mafia magic magma maize major maker mambo mango
mangy mania manic manly manor maple march marry marsh mason match matey mauve maxim maybe
mayor mealy meant meaty mecca medal media melon mercy merge merit merry metal meter metro
micro midge midst might milky mimic mince miner minor minus mirth miser missy mocha modal
model modem mogul moist molar moldy money month moody moose moral morph mossy motel motif
motor motto mound mount mourn mouse mouth movie mower mucky mucus muddy mulch mummy munch
mural murky mushy music musky musty myrrh nacho nadir naive nanny nasal nasty naval navel
needy neigh nerdy nerve never newer newly nicer niche niece night ninja ninth noble nobly
noise noisy nomad nook noose north nosey notch novel nudge nurse nutty nylon nymph oaken
obese occur ocean octal octet odder oddly offal offer often olden older olive omega onion
onset opera opine opium optic orbit order organ other otter ought ounce outdo outer outgo
ovary overt ovine owner oxide ozone paddy pagan paint paler palsy panel panic pansy papal
parka parry parse party pasta paste pasty patch patio patsy patty pause payee payer peach
pearl pecan pedal penal pence penny perch peril perky pesky pesto petal petty phase phone
photo phony piano picky piece piety piggy pilot pinch pined pinky pinto piper pique pitch
pithy pivot pixel pizza place plaid plain plait plane plank plant plate plaza plead pleat
plied pluck plumb plume plump plunk plush poesy point poise poker polar polka polyp pooch
poppy porch poser posit posse pouch pound pouty power prank prawn preen press price prick
pride pried prime primo print prior prism privy prize probe prone prong proof props prose
proud prove prowl proxy prude prune psalm pudgy puffy pulpy pulse punch pupil puppy puree
purer purge purse pushy putty pygmy quack quail quake qualm quark quart quash quasi queen
queer quell query quest queue quick quiet quill quilt quirk quite quota quote rabbi rabid
racer radar radio rainy raise rally ramen ranch randy range rapid raspy ratio ratty raven
rayon reach react ready realm rearm rebar rebel rebut recap recur recut reedy refer refit
regal rehab reign relax relay relic remit renal renew repay repel reply rerun reset resin
retch retro retry reuse revel revue rhino rhyme rider ridge rifle right rigid rigor rinse
ripen riper risen riser risky rival river rivet roach roast robin robot rocky rodeo rogue
roomy roost rotor rouge rough round rouse route rover rowdy rower royal ruddy ruder rugby
ruler rumba rumor rupee rural rusty sadly safer saint salad sally salon salsa salty salve
salvo sandy saner sappy sassy satin satyr sauce saucy sauna saute savor savvy scald scale
scalp scaly scamp scant scare scarf scary scene scent scion scoff scold scone scoop scope
score scorn scour scout scowl scram scrap scree screw scrub scrum scuba sedan seedy segue
seize sense sepia serum serve setup seven sever sewer shaky shale shall shalt shame shank
shape shard share shark sharp shave shawl sheaf shear sheen sheep sheer sheet sheik shelf
shell shied shift shine shiny shire shirk shirt shoal shock shone shook shoot shore shorn
short shout shove shown showy shrew shrub shrug shuck shunt shush shyly siege sieve sight
sigma silky silly since sinew singe siren sissy sixth sixty skate skier skiff skill skimp
skirt skulk skull skunk slack slain slang slant slash slate slave sleek sleep sleet slept
slice slick slide slime slimy sling slink slope slosh sloth slump slung slunk slurp slush
slyly smack small smart smash smear smell smelt smile smirk smite smith smock smoke smoky
smote snack snail snake snaky snare snarl sneak sneer snide sniff snipe snoop snore snort
snout snowy snuck snuff soapy sober soggy solar solid solve sonar sonic sooth sooty sorry
sound south sower space spade spank spare spark spasm spawn speak spear speck speed spell
spelt spend spent sperm spice spicy spied spiel spike spiky spill spilt spine spiny spire
spite splat split spoil spoke spoof spook spool spoon spore sport spout spray spree sprig
spunk spurn spurt squad squat squib stack staff stage staid stain stair stake stale stalk
stall stamp stand stank stare stark start stash state stave stead steak steal steam steed
steel steep steer stein stern stick stiff still stilt sting stink stint stock stoic stoke
stole stomp stone stony stood stool stoop store stork storm story stout stove strap straw
stray strip strut stuck study stuff stump stung stunk stunt style suave sugar suing suite
sulky sully sumac sunny super surer surge surly sushi swami swamp swarm swash swath swear
sweat sweep sweet swell swept swift swill swine swing swipe swirl swish swoon swoop sword
swore sworn swung synod syrup tabby table taboo tacit tacky taffy taint taken taker tally
talon tamer tango tangy taper tapir tardy tarot taste tasty taunt tawny teach teary tease
teddy teeth tempo tenet tenor tense tenth tepee tepid terse testy thank theft their theme
there these theta thick thief thigh thing think third thong thorn those three threw throb
throw thrum thumb thump thyme tiara tibia tidal tiger tight tilde timer timid tipsy titan
tithe title toast today toddy token tonal tonic tooth topaz topic torch torso torus total
totem touch tough towel tower toxic toxin trace track tract trade trail train trait tramp
trash trawl tread treat trend triad trial tribe trice trick tried tripe trite troll troop
trope trout trove truce truck truly trump trunk truss trust truth tryst tubal tuber tulip
tulle tummy tumor tunic turbo tutor twang tweak tweed tweet twice twine twirl twist tying
udder ulcer ultra umbra uncle uncut under undid undue unfit unify union unite unity unlit
unmet until unwed unzip upper upset urban urged usage usher using usual usurp utter vague
valet valid valor value valve vapid vapor vault vaunt velum venom venue verge verse verso
verve vicar video vigil vigor villa viola viper viral virus visit visor vista vital vivid
vixen vocal vodka vogue voice vomit voter vouch vowel wafer wager wagon waist waive waltz
warty waste watch water waver waxen weary weave wedge weedy weigh weird welsh wench whack
whale wharf wheat wheel whelp where which whiff while whine whiny whirl whisk white whole
whoop whose widen wider widow width wield wimpy wince winch windy wiser wispy witch witty
woken woman women woody wooer wooly woozy wordy world worry worse worst worth would wound
woven wrack wrath wreak wreck wrest wring wrist write wrong wrote wrung wryly yacht yearn
yeast yield young yours youth zebra zesty zonal
`;

export const WORDLIST: readonly string[] = Object.freeze(
  Array.from(
    new Set(
      WORDLIST_SOURCE.split(/\s+/)
        .map((w) => w.trim().toLowerCase())
        .filter((w) => w.length >= 4 && w.length <= 9)
    )
  ).sort()
);

/* ================================================================== *
 *  Passphrase generator
 * ================================================================== */

export function generatePassphrase(
  opts: PassphraseGeneratorOptions = DEFAULT_PASSPHRASE_OPTIONS
): string {
  if (opts.words < 3) throw new Error('Passphrase must use at least 3 words');
  if (opts.words > 20) throw new Error('Passphrase may use at most 20 words');
  if (WORDLIST.length < 256) throw new Error('Wordlist is too small');

  const separator = opts.separator ?? '-';

  const parts: string[] = [];
  for (let i = 0; i < opts.words; i++) {
    let word = secureRandomChoice(WORDLIST);
    if (opts.capitalize) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
    parts.push(word);
  }

  if (opts.includeNumber) {
    const idx = secureRandomInt(parts.length);
    const digit = secureRandomInt(10).toString();
    parts[idx] = parts[idx] + digit;
  }

  return parts.join(separator);
}

export function passphraseEntropyBits(opts: PassphraseGeneratorOptions): number {
  const bitsPerWord = Math.log2(WORDLIST.length);
  let bits = bitsPerWord * opts.words;
  if (opts.includeNumber) bits += Math.log2(10);
  return Math.round(bits * 10) / 10;
}

/* ================================================================== *
 *  Username / email alias generator
 * ================================================================== */

const ADJECTIVES = [
  'silent', 'brave', 'clever', 'cosmic', 'crimson', 'curious', 'daring', 'electric',
  'fancy', 'fierce', 'gentle', 'golden', 'hidden', 'icy', 'jolly', 'keen', 'lucky',
  'mellow', 'neon', 'proud', 'rapid', 'shiny', 'silver', 'steady', 'swift', 'tidy',
  'vivid', 'witty', 'young', 'zesty'
] as const;

const NOUNS = [
  'arrow', 'badger', 'bison', 'bloom', 'canyon', 'cedar', 'comet', 'coral', 'crane',
  'delta', 'ember', 'falcon', 'fern', 'flame', 'frost', 'glade', 'harbor', 'hawk',
  'ivory', 'jade', 'kite', 'lark', 'leaf', 'lunar', 'maple', 'meadow', 'moon', 'nectar',
  'oak', 'orbit', 'pearl', 'pine', 'prism', 'quill', 'rain', 'reef', 'river', 'robin',
  'sage', 'solar', 'spark', 'star', 'stone', 'tide', 'trail', 'vale', 'wave', 'willow',
  'wind', 'zephyr'
] as const;

function maybeCapitalize(value: string, capitalize: boolean): string {
  return capitalize ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function generateUsername(
  opts: UsernameGeneratorOptions = DEFAULT_USERNAME_OPTIONS
): string {
  const adjective = secureRandomChoice(ADJECTIVES);
  const noun = secureRandomChoice(NOUNS);
  const style: UsernameStyle = opts.style;
  const sep = opts.separator || '-';

  if (style === 'word') {
    const num = secureRandomInt(1000);
    const parts = [adjective, noun, num.toString()];
    return parts.map((p) => maybeCapitalize(p, opts.capitalize)).join(sep);
  }

  if (style === 'email') {
    const domain = opts.domain?.trim() || 'locxy.me';
    const emailSep = opts.separator || '.';
    const local = `${adjective}${emailSep}${noun}${secureRandomInt(100)}`;
    return `${maybeCapitalize(local, opts.capitalize)}@${domain}`;
  }

  // alias — short, unique-looking handle
  const suffix = secureRandomInt(0x1000000).toString(16).padStart(6, '0');
  const base = `${adjective}${sep}${noun}`;
  return `${maybeCapitalize(base, opts.capitalize)}${sep}${suffix}`;
}